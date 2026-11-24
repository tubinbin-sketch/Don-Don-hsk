import express, { Express, Request, Response } from 'express';
import { Readable } from 'node:stream';
import { randomBytes } from 'node:crypto';
import { del, get, put } from '@vercel/blob';
import {
  authenticateBearerRequest,
  isTeacherUserAuthorized,
  type VerifiedFirebaseUser,
} from '../middleware/authAndRateLimitMiddleware';
import { isSuperAdminAuthorized } from '../services/adminAndAuditService';
import { getActiveServerStore, sanitizeForLog } from '../services/storeAndGradingService';
import {
  SHARED_EXAM_FILE_TYPES,
  SHARED_EXAM_MAX_FILE_BYTES,
  SHARED_EXAM_MAX_TESTS,
  sanitizeSharedExamInput,
} from '../../src/utils/sharedExam';

/**
 * Đề HSK chung: giáo viên hoặc admin tải đề (đã tách theo đề) và file nghe lên kho Vercel Blob riêng tư.
 * Mọi người dùng đã đăng nhập làm được đề. File đi qua máy chủ, không có đường link công khai.
 */
export const SHARED_EXAM_FILE_UPLOAD_PATH = '/api/shared-exam-files';

/** File gửi dạng nhị phân. Gắn TRƯỚC bộ đọc JSON 1 MB chung. */
export const sharedExamFileBodyParser = express.raw({
  type: () => true,
  limit: SHARED_EXAM_MAX_FILE_BYTES + 1024,
});

const ALLOWED_FILE_TYPES = new Set<string>(SHARED_EXAM_FILE_TYPES);
const EXAM_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const COLLECTION = 'sharedExams';
const BLOB_PREFIX = 'shared-exams/';

async function canUpload(user: VerifiedFirebaseUser): Promise<boolean> {
  return isSuperAdminAuthorized(user) || (await isTeacherUserAuthorized(user));
}

async function requireUploader(req: Request, res: Response): Promise<VerifiedFirebaseUser | null> {
  const user = await authenticateBearerRequest(req, res);
  if (!user) return null;
  if (!(await canUpload(user))) {
    res.status(403).json({ error: 'Chỉ giáo viên hoặc admin mới tải đề HSK chung lên được.' });
    return null;
  }
  return user;
}

function isSharedBlobPath(pathname: unknown): pathname is string {
  return typeof pathname === 'string' && pathname.startsWith(BLOB_PREFIX) && !pathname.includes('..') && pathname.length <= 300;
}

function safeFileName(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[^\w.\-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(-80);
  return cleaned || 'file';
}

export function registerSharedExamRoutes(app: Express): void {
  /** Danh sách đề HSK chung. canUpload cho biết người xem có được thêm, xóa đề không. */
  app.get('/api/shared-exams', async (req, res) => {
    const user = await authenticateBearerRequest(req, res);
    if (!user) return;
    try {
      const [docs, uploader] = await Promise.all([getActiveServerStore().listCollection(COLLECTION), canUpload(user)]);
      const exams = docs
        .map((d) => ({ ...(d.data || {}), id: d.id }))
        .sort(
          (a: any, b: any) =>
            Number(a.level || 0) - Number(b.level || 0) ||
            String(a.createdAt).localeCompare(String(b.createdAt)) ||
            Number(a.order || 0) - Number(b.order || 0)
        );
      res.json({ exams, canUpload: uploader, uid: user.uid, isAdmin: isSuperAdminAuthorized(user) });
    } catch (error) {
      console.error('[shared-exams] list error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không tải được đề HSK chung.' });
    }
  });

  /** Tải một file (đề đã tách hoặc file nghe) lên. Trả về mã file để gắn vào đề. */
  app.post(SHARED_EXAM_FILE_UPLOAD_PATH, async (req, res) => {
    const user = await requireUploader(req, res);
    if (!user) return;
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: 'Không nhận được file.' });
      return;
    }
    if (body.length > SHARED_EXAM_MAX_FILE_BYTES) {
      res.status(413).json({ error: 'File quá lớn.' });
      return;
    }
    const contentType = String(req.query.type || '').trim();
    if (!ALLOWED_FILE_TYPES.has(contentType)) {
      res.status(400).json({ error: 'Chỉ nhận file PDF, ảnh hoặc file âm thanh.' });
      return;
    }
    const name = safeFileName(String(req.query.name || 'file'));
    const pathname = `${BLOB_PREFIX}${randomBytes(8).toString('hex')}-${name}`;
    try {
      await put(pathname, body, { access: 'private', contentType, addRandomSuffix: false });
      res.json({ fileId: pathname, size: body.length });
    } catch (error) {
      console.error('[shared-exams] upload error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không lưu được file. Kiểm tra kho Vercel Blob đã kết nối với dự án.' });
    }
  });

  /** Lưu các đề sau khi đã tải file lên. */
  app.post('/api/shared-exams', async (req, res) => {
    const user = await requireUploader(req, res);
    if (!user) return;
    const tests = Array.isArray(req.body?.tests) ? req.body.tests.slice(0, SHARED_EXAM_MAX_TESTS) : [];
    const collectionName = String(req.body?.collectionName || '').trim().slice(0, 160) || 'Bộ đề HSK';
    const collectionId = `bo-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const saved: string[] = [];
    try {
      const store = getActiveServerStore();
      for (const [index, raw] of tests.entries()) {
        const exam = sanitizeSharedExamInput(raw);
        if (!exam || !isSharedBlobPath(exam.fileId)) continue;
        if (exam.audioFileId && !isSharedBlobPath(exam.audioFileId)) exam.audioFileId = '';
        const id = `${collectionId}-${String(index + 1).padStart(2, '0')}`;
        await store.setDoc(`${COLLECTION}/${id}`, {
          ...exam,
          id,
          collectionId,
          collectionName,
          order: index,
          createdBy: user.uid,
          createdByName: String(user.name || user.email || '').slice(0, 120),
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
      console.error('[shared-exams] save error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không lưu được đề.' });
    }
  });

  /** Xóa một đề: admin xóa mọi đề, giáo viên xóa đề mình đã tải lên. */
  app.delete('/api/shared-exams/:examId', async (req, res) => {
    const user = await requireUploader(req, res);
    if (!user) return;
    const examId = String(req.params.examId || '');
    if (!EXAM_ID_PATTERN.test(examId)) {
      res.status(400).json({ error: 'Mã đề không hợp lệ.' });
      return;
    }
    try {
      const store = getActiveServerStore();
      const exam = await store.getDoc(`${COLLECTION}/${examId}`);
      if (!exam) {
        res.status(404).json({ error: 'Không tìm thấy đề.' });
        return;
      }
      if (exam.createdBy !== user.uid && !isSuperAdminAuthorized(user)) {
        res.status(403).json({ error: 'Bạn chỉ xóa được đề do mình tải lên.' });
        return;
      }
      // File nghe có thể dùng chung cho nhiều đề trong bộ: chỉ xóa khi không đề nào khác dùng.
      const others = (await store.listCollection(COLLECTION)).filter((d) => d.id !== examId);
      const stillUsed = new Set(others.flatMap((d) => [d.data?.fileId, d.data?.audioFileId]));
      const files = [exam.fileId, exam.audioFileId].filter((p) => isSharedBlobPath(p) && !stillUsed.has(p));
      if (files.length) await del(files);
      await store.deleteDoc(`${COLLECTION}/${examId}`);
      res.json({ ok: true });
    } catch (error) {
      console.error('[shared-exams] delete error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không xóa được đề.' });
    }
  });

  /** Tải file đề hoặc file nghe về cho người dùng đã đăng nhập. */
  app.get('/api/shared-exam-file', async (req, res) => {
    const user = await authenticateBearerRequest(req, res);
    if (!user) return;
    const pathname = String(req.query.path || '');
    if (!isSharedBlobPath(pathname)) {
      res.status(400).json({ error: 'Đường dẫn file không hợp lệ.' });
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
      console.error('[shared-exams] download error', sanitizeForLog(error));
      if (!res.headersSent) res.status(500).json({ error: 'Không tải được file.' });
    }
  });
}
