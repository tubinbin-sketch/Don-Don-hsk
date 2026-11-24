import express, { Express, Request, Response } from 'express';
import { Readable } from 'node:stream';
import { randomBytes } from 'node:crypto';
import { del, get, put } from '@vercel/blob';
import { authenticateBearerRequest } from '../middleware/authAndRateLimitMiddleware';
import { getActiveServerStore, sanitizeForLog } from '../services/storeAndGradingService';
import type { VerifiedFirebaseUser } from '../middleware/authAndRateLimitMiddleware';
import { CLASS_EXAM_MAX_FILE_BYTES, CLASS_EXAM_MAX_TESTS, sanitizeClassExamInput } from '../../src/utils/classExam';

/**
 * Đề của lớp: giáo viên tải file đề (PDF) và file nghe lên kho Vercel Blob riêng tư.
 * Chỉ giáo viên của lớp và học viên đã vào lớp mới tải được file, qua máy chủ.
 */
export const CLASS_EXAM_FILE_UPLOAD_PATH = '/api/classes/:classId/exam-files';

/** File gửi dạng nhị phân. Gắn TRƯỚC bộ đọc JSON 1 MB chung. */
export const classExamFileBodyParser = express.raw({
  type: ['application/pdf', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav', 'audio/ogg', 'application/octet-stream'],
  limit: CLASS_EXAM_MAX_FILE_BYTES + 1024,
});

const ALLOWED_FILE_TYPES = new Set(['application/pdf', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav', 'audio/ogg']);
const CLASS_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

type Membership = 'teacher' | 'student';

async function resolveMembership(
  req: Request,
  res: Response
): Promise<{ user: VerifiedFirebaseUser; classId: string; role: Membership } | null> {
  const user = await authenticateBearerRequest(req, res);
  if (!user) return null;
  const classId = String(req.params.classId || '').trim();
  if (!CLASS_ID_PATTERN.test(classId)) {
    res.status(400).json({ error: 'Mã lớp không hợp lệ.' });
    return null;
  }
  const store = getActiveServerStore();
  const classDoc = await store.getDoc(`classes/${classId}`);
  if (!classDoc) {
    res.status(404).json({ error: 'Không tìm thấy lớp học.' });
    return null;
  }
  if (classDoc.teacherUid === user.uid) return { user, classId, role: 'teacher' };
  const studentDoc = await store.getDoc(`classes/${classId}/students/${user.uid}`);
  if (!studentDoc) {
    res.status(403).json({ error: 'Bạn không thuộc lớp học này.' });
    return null;
  }
  return { user, classId, role: 'student' };
}

function fileBelongsToClass(pathname: unknown, classId: string): pathname is string {
  return (
    typeof pathname === 'string' &&
    pathname.startsWith(`class-exams/${classId}/`) &&
    !pathname.includes('..') &&
    pathname.length <= 300
  );
}

function safeFileName(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[^\w.\-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(-80);
  return cleaned || 'file';
}

export function registerClassExamRoutes(app: Express): void {
  /** Danh sách đề của lớp (giáo viên và học viên). */
  app.get('/api/classes/:classId/exams', async (req, res) => {
    const member = await resolveMembership(req, res);
    if (!member) return;
    try {
      const docs = await getActiveServerStore().listCollection(`classes/${member.classId}/classExams`);
      const exams = docs
        .map((d) => ({ ...(d.data || {}), id: d.id }))
        .sort((a: any, b: any) =>
          String(a.collectionId).localeCompare(String(b.collectionId)) || Number(a.order || 0) - Number(b.order || 0)
        );
      res.json({ exams, role: member.role });
    } catch (error) {
      console.error('[class-exams] list error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không tải được danh sách đề của lớp.' });
    }
  });

  /** Giáo viên tải một file đề hoặc file nghe lên. Trả về mã file để gắn vào đề. */
  app.post(CLASS_EXAM_FILE_UPLOAD_PATH, async (req, res) => {
    const member = await resolveMembership(req, res);
    if (!member) return;
    if (member.role !== 'teacher') {
      res.status(403).json({ error: 'Chỉ giáo viên của lớp mới tải đề lên được.' });
      return;
    }
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: 'Không nhận được file.' });
      return;
    }
    if (body.length > CLASS_EXAM_MAX_FILE_BYTES) {
      res.status(413).json({ error: 'File quá lớn.' });
      return;
    }
    const contentType = String(req.query.type || '').trim();
    if (!ALLOWED_FILE_TYPES.has(contentType)) {
      res.status(400).json({ error: 'Chỉ nhận file PDF hoặc file âm thanh.' });
      return;
    }
    const name = safeFileName(String(req.query.name || 'file'));
    const pathname = `class-exams/${member.classId}/${randomBytes(8).toString('hex')}-${name}`;
    try {
      await put(pathname, body, { access: 'private', contentType, addRandomSuffix: false });
      res.json({ fileId: pathname, size: body.length });
    } catch (error) {
      console.error('[class-exams] upload error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không lưu được file. Kiểm tra kho Vercel Blob đã kết nối với dự án.' });
    }
  });

  /** Giáo viên lưu thông tin các đề sau khi đã tải file lên. */
  app.post('/api/classes/:classId/exams', async (req, res) => {
    const member = await resolveMembership(req, res);
    if (!member) return;
    if (member.role !== 'teacher') {
      res.status(403).json({ error: 'Chỉ giáo viên của lớp mới thêm đề được.' });
      return;
    }
    const tests = Array.isArray(req.body?.tests) ? req.body.tests.slice(0, CLASS_EXAM_MAX_TESTS) : [];
    const collectionName = String(req.body?.collectionName || '').trim().slice(0, 160) || 'Bộ đề của lớp';
    const collectionId = `bo-${Date.now().toString(36)}`;
    const nowIso = new Date().toISOString();
    const saved: string[] = [];
    try {
      const store = getActiveServerStore();
      for (const [index, raw] of tests.entries()) {
        const exam = sanitizeClassExamInput(raw);
        if (!exam) continue;
        if (!fileBelongsToClass(exam.fileId, member.classId)) continue;
        if (exam.audioFileId && !fileBelongsToClass(exam.audioFileId, member.classId)) exam.audioFileId = '';
        const id = `${collectionId}-${String(index + 1).padStart(2, '0')}`;
        await store.setDoc(`classes/${member.classId}/classExams/${id}`, {
          ...exam,
          id,
          collectionId,
          collectionName,
          order: index,
          createdBy: member.user.uid,
          createdAt: nowIso,
        });
        saved.push(id);
      }
      if (saved.length === 0) {
        res.status(400).json({ error: 'Không có đề hợp lệ để lưu.' });
        return;
      }
      res.json({ saved, collectionId });
    } catch (error) {
      console.error('[class-exams] save error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không lưu được đề.' });
    }
  });

  /** Giáo viên xóa một đề và file của đề đó. */
  app.delete('/api/classes/:classId/exams/:examId', async (req, res) => {
    const member = await resolveMembership(req, res);
    if (!member) return;
    if (member.role !== 'teacher') {
      res.status(403).json({ error: 'Chỉ giáo viên của lớp mới xóa đề được.' });
      return;
    }
    const examId = String(req.params.examId || '');
    if (!CLASS_ID_PATTERN.test(examId)) {
      res.status(400).json({ error: 'Mã đề không hợp lệ.' });
      return;
    }
    try {
      const store = getActiveServerStore();
      const path = `classes/${member.classId}/classExams/${examId}`;
      const exam = await store.getDoc(path);
      if (!exam) {
        res.status(404).json({ error: 'Không tìm thấy đề.' });
        return;
      }
      const files = [exam.fileId, exam.audioFileId].filter((p) => fileBelongsToClass(p, member.classId));
      if (files.length) await del(files);
      await store.deleteDoc(path);
      res.json({ ok: true });
    } catch (error) {
      console.error('[class-exams] delete error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không xóa được đề.' });
    }
  });

  /** Tải file đề hoặc file nghe. Kiểm tra thành viên lớp ở mỗi lần tải. */
  app.get('/api/classes/:classId/exam-file', async (req, res) => {
    const member = await resolveMembership(req, res);
    if (!member) return;
    const pathname = String(req.query.path || '');
    if (!fileBelongsToClass(pathname, member.classId)) {
      res.status(400).json({ error: 'File không thuộc lớp này.' });
      return;
    }
    try {
      const result = await get(pathname, { access: 'private' });
      if (!result || result.statusCode !== 200 || !result.stream) {
        res.status(404).json({ error: 'Không tìm thấy file.' });
        return;
      }
      res.setHeader('Content-Type', result.blob.contentType || 'application/octet-stream');
      if (result.blob.size) res.setHeader('Content-Length', String(result.blob.size));
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      Readable.fromWeb(result.stream as any).pipe(res);
    } catch (error) {
      console.error('[class-exams] download error', sanitizeForLog(error));
      if (!res.headersSent) res.status(500).json({ error: 'Không tải được file.' });
    }
  });
}
