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
  SHARED_EXAM_MAX_PARTS,
  SHARED_EXAM_MAX_TESTS,
  SHARED_EXAM_PART_BYTES,
  isSharedFileBase,
  parseSharedFileId,
  sanitizeSharedExamInput,
  sharedFileBlobPaths,
} from '../../src/utils/sharedExam';

/**
 * Đề HSK chung: giáo viên hoặc admin tải đề (đã tách theo đề) và file nghe lên kho Vercel Blob riêng tư.
 * Mọi người dùng đã đăng nhập làm được đề. File đi qua máy chủ, không có đường link công khai.
 */
export const SHARED_EXAM_FILE_UPLOAD_PATH = '/api/shared-exam-files';

/** Mỗi phần file gửi dạng nhị phân, tối đa 4 MB. Gắn TRƯỚC bộ đọc JSON 1 MB chung. */
export const sharedExamFileBodyParser = express.raw({
  type: () => true,
  limit: SHARED_EXAM_PART_BYTES + 1024,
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

function isSharedFileId(fileId: unknown): fileId is string {
  return typeof fileId === 'string' && parseSharedFileId(fileId) !== null;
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

  /**
   * Tải một phần (tối đa 4 MB) của file đề hoặc file nghe lên.
   * Phần 0 không gửi base: máy chủ tạo base mới và trả về. Các phần sau gửi lại base đó.
   */
  app.post(SHARED_EXAM_FILE_UPLOAD_PATH, async (req, res) => {
    const user = await requireUploader(req, res);
    if (!user) return;
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: 'Không nhận được file.' });
      return;
    }
    if (body.length > SHARED_EXAM_PART_BYTES) {
      res.status(413).json({ error: 'Phần file quá lớn.' });
      return;
    }
    const contentType = String(req.query.type || '').trim();
    if (!ALLOWED_FILE_TYPES.has(contentType)) {
      res.status(400).json({ error: 'Chỉ nhận file PDF, ảnh hoặc file âm thanh.' });
      return;
    }
    const part = Number(req.query.part ?? 0);
    if (!Number.isInteger(part) || part < 0 || part >= SHARED_EXAM_MAX_PARTS) {
      res.status(400).json({ error: 'Số thứ tự phần file không hợp lệ.' });
      return;
    }
    let base = String(req.query.base || '');
    if (part === 0 && !base) {
      base = `${BLOB_PREFIX}${randomBytes(8).toString('hex')}-${safeFileName(String(req.query.name || 'file'))}`;
    } else if (!isSharedFileBase(base)) {
      res.status(400).json({ error: 'Mã file không hợp lệ.' });
      return;
    }
    const uploadKey = base.slice(BLOB_PREFIX.length);
    const store = getActiveServerStore();
    try {
      if (part === 0 && !req.query.base) {
        await store.setDoc(`sharedExamUploads/${uploadKey}`, {
          ownerUid: user.uid,
          base,
          createdAt: new Date().toISOString(),
        });
      } else {
        const meta = await store.getDoc(`sharedExamUploads/${uploadKey}`);
        if (!meta || (meta.ownerUid !== user.uid && !isSuperAdminAuthorized(user))) {
          res.status(403).json({ error: 'Bạn không có quyền ghi vào tệp tải lên này.' });
          return;
        }
      }
      await put(`${base}/p${part}`, body, { access: 'private', contentType, addRandomSuffix: false, allowOverwrite: true });
      res.json({ base, part, size: body.length });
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
    const canUseFile = async (store: ReturnType<typeof getActiveServerStore>, fileId: string) => {
      if (isSuperAdminAuthorized(user)) return true;
      const base = fileId.split('~')[0];
      if (!isSharedFileBase(base)) return false;
      const meta = await store.getDoc(`sharedExamUploads/${base.slice(BLOB_PREFIX.length)}`);
      return Boolean(meta && meta.ownerUid === user.uid);
    };
    try {
      const store = getActiveServerStore();
      for (const [index, raw] of tests.entries()) {
        const exam = sanitizeSharedExamInput(raw);
        if (!exam || !isSharedFileId(exam.fileId)) continue;
        if (!(await canUseFile(store, exam.fileId))) continue;
        if (exam.audioFileId && (!isSharedFileId(exam.audioFileId) || !(await canUseFile(store, exam.audioFileId)))) {
          exam.audioFileId = '';
        }
        const id = `${collectionId}-${String(index + 1).padStart(2, '0')}`;
        await store.setDoc(`${COLLECTION}/${id}`, {
          ...exam,
          id,
          collectionId,
          collectionName,
          order: index,
          createdBy: user.uid,
          createdByName: String(user.name || 'Giáo viên').slice(0, 120),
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
      const removableIds = [exam.fileId, exam.audioFileId].filter(
        (p) => isSharedFileId(p) && !stillUsed.has(p)
      ) as string[];
      const files = removableIds.flatMap((p) => sharedFileBlobPaths(p));
      if (files.length) await del(files);
      await Promise.all(
        removableIds.map((fileId) => {
          const base = fileId.split('~')[0];
          return isSharedFileBase(base)
            ? store.deleteDoc(`sharedExamUploads/${base.slice(BLOB_PREFIX.length)}`)
            : Promise.resolve();
        })
      );
      await store.deleteDoc(`${COLLECTION}/${examId}`);
      res.json({ ok: true });
    } catch (error) {
      console.error('[shared-exams] delete error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không xóa được đề.' });
    }
  });

  /** Tải một phần của file đề hoặc file nghe về cho người dùng đã đăng nhập. X-Part-Count cho biết số phần. */
  app.get('/api/shared-exam-file', async (req, res) => {
    const user = await authenticateBearerRequest(req, res);
    if (!user) return;
    const paths = sharedFileBlobPaths(String(req.query.path || ''));
    const part = Number(req.query.part ?? 0);
    if (!paths.length || !Number.isInteger(part) || part < 0 || part >= paths.length) {
      res.status(400).json({ error: 'Đường dẫn file không hợp lệ.' });
      return;
    }
    try {
      const result = await get(paths[part], { access: 'private' });
      if (!result || result.statusCode !== 200 || !result.stream) {
        res.status(404).json({ error: 'Không tìm thấy file.' });
        return;
      }
      res.setHeader('Content-Type', result.blob.contentType || 'application/octet-stream');
      if (result.blob.size) res.setHeader('Content-Length', String(result.blob.size));
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Part-Count', String(paths.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      Readable.fromWeb(result.stream as any).pipe(res);
    } catch (error) {
      console.error('[shared-exams] download error', sanitizeForLog(error));
      if (!res.headersSent) res.status(500).json({ error: 'Không tải được file.' });
    }
  });
}
