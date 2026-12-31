import { randomBytes } from 'node:crypto';
import { Express } from 'express';
import {
  authenticateBearerRequest,
  isTeacherUserAuthorized,
} from '../middleware/authAndRateLimitMiddleware';
import { getActiveServerStore, sanitizeForLog } from '../services/storeAndGradingService';

export interface FileUploadValidationInput {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface FileUploadValidationResult {
  allowed: boolean;
  safeFileName?: string;
  category?: 'document' | 'image' | 'audio' | 'video';
  error?: string;
}

const ALLOWED_UPLOAD_RULES: Array<{
  category: 'document' | 'image' | 'audio' | 'video';
  extensions: string[];
  mimeTypes: string[];
  maxBytes: number;
}> = [
  {
    category: 'document',
    extensions: ['.pdf', '.docx', '.pptx', '.xlsx'],
    mimeTypes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    maxBytes: 15 * 1024 * 1024,
  },
  {
    category: 'image',
    extensions: ['.png', '.jpg', '.jpeg', '.webp'],
    mimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    maxBytes: 8 * 1024 * 1024,
  },
  {
    category: 'audio',
    extensions: ['.mp3', '.wav', '.m4a', '.ogg'],
    mimeTypes: ['audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/ogg', 'audio/x-m4a'],
    maxBytes: 25 * 1024 * 1024,
  },
  {
    category: 'video',
    extensions: ['.mp4', '.webm'],
    mimeTypes: ['video/mp4', 'video/webm'],
    maxBytes: 50 * 1024 * 1024,
  },
];

export function validateUploadedLearningFile(
  input: FileUploadValidationInput
): FileUploadValidationResult {
  const rawName = String(input.fileName || '').trim();
  const mime = String(input.mimeType || '').trim().toLowerCase();
  const sizeBytes = Number(input.sizeBytes);

  if (!rawName || rawName.length > 180) {
    return { allowed: false, error: 'Tên tệp không hợp lệ.' };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { allowed: false, error: 'Tệp trống hoặc dung lượng không hợp lệ.' };
  }
  const baseName = rawName.replace(/^.*[\\/]/, '');
  const dotIdx = baseName.lastIndexOf('.');
  if (dotIdx <= 0) {
    return { allowed: false, error: 'Tệp phải có phần mở rộng hợp lệ.' };
  }
  const ext = baseName.slice(dotIdx).toLowerCase();
  const rule = ALLOWED_UPLOAD_RULES.find(
    (r) => r.extensions.includes(ext) && r.mimeTypes.includes(mime)
  );
  if (!rule) {
    return {
      allowed: false,
      error: `Định dạng tệp "${ext}" (${mime || 'unknown'}) không nằm trong danh sách học liệu cho phép.`,
    };
  }
  if (sizeBytes > rule.maxBytes) {
    const maxMb = Math.round(rule.maxBytes / (1024 * 1024));
    return {
      allowed: false,
      error: `Dung lượng tệp vượt quá giới hạn ${maxMb} MB cho nhóm ${rule.category}.`,
    };
  }

  const safeStem = baseName
    .slice(0, dotIdx)
    .replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF\u4E00-\u9FFF _-]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 80) || 'hoc-lieu';

  return {
    allowed: true,
    safeFileName: `${safeStem}${ext}`,
    category: rule.category,
  };
}

export interface ClassNotificationRecord {
  id: string;
  classId: string;
  type: 'new_assignment' | 'deadline_approaching' | 'graded_result' | 'teacher_feedback' | 'announcement';
  title: string;
  message: string;
  createdByUid: string;
  createdAt: string;
}

const SAFE_DOC_ID = /^[A-Za-z0-9_-]{1,128}$/;

export function registerTeacherPlatformRoutes(app: Express): void {
  app.get('/api/teacher/workspace-summary', async (req, res) => {
    const verifiedUser = await authenticateBearerRequest(req, res);
    if (!verifiedUser) return;
    if (!(await isTeacherUserAuthorized(verifiedUser))) {
      res.status(403).json({ error: 'Chỉ giáo viên đã xác thực mới có quyền xem bảng điều khiển giảng dạy.' });
      return;
    }

    try {
      const store = getActiveServerStore();
      const allClasses = await store.listCollection('classes');
      const ownedClasses = allClasses.filter((c) => c.data?.teacherUid === verifiedUser.uid);

      const perClassStats = await Promise.all(
        ownedClasses.map(async (cls) => {
          const [students, assignments, submissions] = await Promise.all([
            store.listCollection(`classes/${cls.id}/students`),
            store.listCollection(`classes/${cls.id}/assignments`),
            store.listCollection(`classes/${cls.id}/submissions`),
          ]);
          let pending = 0;
          const activity: Array<{
            type: 'submission' | 'class';
            title: string;
            classId: string;
            timestamp: string;
          }> = [];
          for (const sub of submissions) {
            const reviewed = Boolean(sub.data?.teacherReviewedAt);
            if (!reviewed && sub.data?.status !== 'reviewed') {
              pending += 1;
            }
            activity.push({
              type: 'submission',
              title: `${String(sub.data?.studentName || 'Học viên')} đã nộp bài (${sub.data?.totalPoints ?? 0} điểm)`,
              classId: cls.id,
              timestamp: String(sub.data?.submittedAt || sub.data?.updatedAt || ''),
            });
          }
          return {
            students: students.length,
            activeAssignments: assignments.filter((a) => a.data?.status !== 'archived').length,
            submissions: submissions.length,
            pending,
            activity,
          };
        })
      );

      let totalStudents = 0;
      let activeAssignments = 0;
      let totalSubmissions = 0;
      let pendingGradingCount = 0;
      const recentActivity: Array<{
        type: 'submission' | 'class';
        title: string;
        classId: string;
        timestamp: string;
      }> = [];
      for (const row of perClassStats) {
        totalStudents += row.students;
        activeAssignments += row.activeAssignments;
        totalSubmissions += row.submissions;
        pendingGradingCount += row.pending;
        recentActivity.push(...row.activity);
      }

      const expectedSubmissions = totalStudents * Math.max(1, activeAssignments);
      const completionRatePct =
        totalStudents > 0 && activeAssignments > 0
          ? Math.min(100, Math.round((totalSubmissions / expectedSubmissions) * 100))
          : 0;

      recentActivity.sort((a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0));

      res.status(200).json({
        ok: true,
        summary: {
          totalClasses: ownedClasses.length,
          activeClasses: ownedClasses.filter((c) => c.data?.status !== 'archived').length,
          archivedClasses: ownedClasses.filter((c) => c.data?.status === 'archived').length,
          totalStudents,
          activeAssignments,
          totalSubmissions,
          pendingGradingCount,
          completionRatePct,
        },
        recentActivity: recentActivity.slice(0, 10),
      });
    } catch (error) {
      console.error('[teacher] workspace-summary error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể tổng hợp số liệu bảng điều khiển giáo viên.' });
    }
  });

  app.post('/api/classes/:classId/archive', async (req, res) => {
    const verifiedUser = await authenticateBearerRequest(req, res);
    if (!verifiedUser) return;
    if (!(await isTeacherUserAuthorized(verifiedUser))) {
      res.status(403).json({ error: 'Không có quyền thay đổi trạng thái lớp học.' });
      return;
    }

    const classId = String(req.params.classId || '').trim();
    if (!SAFE_DOC_ID.test(classId)) {
      res.status(400).json({ error: 'Mã lớp học không hợp lệ.' });
      return;
    }
    if (typeof req.body?.archived !== 'boolean') {
      res.status(400).json({ error: 'Trạng thái lưu trữ phải là true hoặc false.' });
      return;
    }
    const archived = req.body.archived;

    try {
      const store = getActiveServerStore();
      const classDoc = await store.getDoc(`classes/${classId}`);
      if (!classDoc) {
        res.status(404).json({ error: 'Không tìm thấy lớp học.' });
        return;
      }
      if (classDoc.teacherUid !== verifiedUser.uid) {
        res.status(403).json({ error: 'Bạn không phải giáo viên phụ trách lớp học này.' });
        return;
      }

      const nowIso = new Date().toISOString();
      await store.setDoc(
        `classes/${classId}`,
        {
          status: archived ? 'archived' : 'active',
          archivedAt: archived ? nowIso : null,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      res.status(200).json({
        ok: true,
        classId,
        status: archived ? 'archived' : 'active',
      });
    } catch (error) {
      console.error('[teacher] archive class error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể cập nhật trạng thái lưu trữ lớp học.' });
    }
  });

  app.post('/api/classes/:classId/submissions/:submissionId/review', async (req, res) => {
    const verifiedUser = await authenticateBearerRequest(req, res);
    if (!verifiedUser) return;
    if (!(await isTeacherUserAuthorized(verifiedUser))) {
      res.status(403).json({ error: 'Chỉ giáo viên mới có quyền duyệt và chấm lại bài nộp.' });
      return;
    }

    const classId = String(req.params.classId || '').trim();
    const submissionId = String(req.params.submissionId || '').trim();
    const overridePoints =
      typeof req.body?.finalPoints === 'number' && Number.isFinite(req.body.finalPoints)
        ? Math.max(0, Math.min(100, Math.round(req.body.finalPoints)))
        : undefined;
    const teacherComment = String(req.body?.teacherComment || '').trim().slice(0, 1200);

    if (!SAFE_DOC_ID.test(classId) || !SAFE_DOC_ID.test(submissionId)) {
      res.status(400).json({ error: 'Thông tin lớp học hoặc mã bài nộp không hợp lệ.' });
      return;
    }

    try {
      const store = getActiveServerStore();
      const classDoc = await store.getDoc(`classes/${classId}`);
      if (!classDoc) {
        res.status(404).json({ error: 'Không tìm thấy lớp học.' });
        return;
      }
      if (classDoc.teacherUid !== verifiedUser.uid) {
        res.status(403).json({ error: 'Bạn không có quyền chấm bài của lớp học khác.' });
        return;
      }

      const subPath = `classes/${classId}/submissions/${submissionId}`;
      const existing = await store.getDoc(subPath);
      if (!existing) {
        res.status(404).json({ error: 'Không tìm thấy bài nộp cần duyệt.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const previousPoints = Number(existing.totalPoints ?? 0);
      const finalPoints = overridePoints !== undefined ? overridePoints : previousPoints;
      const previousHistory = Array.isArray(existing.gradingHistory) ? existing.gradingHistory : [];
      const sanitizedPreviousHistory = previousHistory
        .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
        .map((entry) => ({
          reviewedAt: String(entry.reviewedAt || ''),
          reviewerUid: String(entry.reviewerUid || ''),
          previousPoints: Number(entry.previousPoints ?? 0),
          finalPoints: Number(entry.finalPoints ?? 0),
          comment: String(entry.comment || ''),
        }));

      const nextHistory = [
        ...sanitizedPreviousHistory,
        {
          reviewedAt: nowIso,
          reviewerUid: verifiedUser.uid,
          previousPoints,
          finalPoints,
          comment: teacherComment,
        },
      ].slice(-20);

      await store.setDoc(
        subPath,
        {
          score: finalPoints,
          totalPoints: finalPoints,
          teacherReviewedAt: nowIso,
          teacherReviewedBy: verifiedUser.uid,
          teacherComment,
          status: 'reviewed',
          gradingHistory: nextHistory,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      if (typeof existing.studentUid === 'string' && SAFE_DOC_ID.test(existing.studentUid.trim())) {
        const studentUid = existing.studentUid.trim();
        await store.setDoc(
          `classes/${classId}/students/${studentUid}`,
          {
            totalPoints: finalPoints,
            status: finalPoints < 60 ? 'Cần kèm thêm' : 'Đã duyệt',
            feedback:
              teacherComment ||
              `Giáo viên đã duyệt bài (${finalPoints}/100 điểm).`,
            teacherComment,
            teacherReviewedAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        );
        await store.setDoc(
          `classes/${classId}/leaderboard/${studentUid}`,
          {
            score: finalPoints,
            updatedAt: nowIso,
          },
          { merge: true }
        );
        const notifId = `notif_${Date.now()}_${randomBytes(4).toString('hex')}`;
        await store.setDoc(`classes/${classId}/notifications/${notifId}`, {
          id: notifId,
          classId,
          type: 'graded_result',
          title: `Giáo viên đã duyệt bài (${finalPoints} điểm)`,
          message: teacherComment || 'Bài nộp của bạn đã được giáo viên xác nhận điểm.',
          targetStudentUid: studentUid,
          createdByUid: verifiedUser.uid,
          createdAt: nowIso,
        });
      }

      res.status(200).json({
        ok: true,
        submissionId,
        finalPoints,
        teacherComment,
        teacherReviewedAt: nowIso,
        gradingHistoryCount: nextHistory.length,
      });
    } catch (error) {
      console.error('[teacher] submission review error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể lưu kết quả duyệt bài.' });
    }
  });

  app.get('/api/classes/:classId/notifications', async (req, res) => {
    const verifiedUser = await authenticateBearerRequest(req, res);
    if (!verifiedUser) return;

    const classId = String(req.params.classId || '').trim();
    if (!SAFE_DOC_ID.test(classId)) {
      res.status(400).json({ error: 'Mã lớp học không hợp lệ.' });
      return;
    }

    try {
      const store = getActiveServerStore();
      const classDoc = await store.getDoc(`classes/${classId}`);
      if (!classDoc) {
        res.status(404).json({ error: 'Không tìm thấy lớp học.' });
        return;
      }

      const isOwnerTeacher = classDoc.teacherUid === verifiedUser.uid;
      if (!isOwnerTeacher) {
        const studentDoc = await store.getDoc(`classes/${classId}/students/${verifiedUser.uid}`);
        if (!studentDoc) {
          res.status(403).json({ error: 'Bạn không thuộc lớp học này.' });
          return;
        }
      }

      const docs = await store.listCollection(`classes/${classId}/notifications`);
      const visible = docs
        .map((d) => ({ id: d.id, ...(d.data || {}) }))
        .filter((item: any) => {
          if (isOwnerTeacher) return true;
          if (item.type === 'graded_result') {
            return item.targetStudentUid === verifiedUser.uid;
          }
          return !item.targetStudentUid || item.targetStudentUid === verifiedUser.uid;
        })
        .sort(
          (a: any, b: any) =>
            (Date.parse(String(b.createdAt || '')) || 0) -
            (Date.parse(String(a.createdAt || '')) || 0)
        )
        .slice(0, 30);

      res.status(200).json({ ok: true, notifications: visible });
    } catch (error) {
      console.error('[teacher] list notifications error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể tải danh sách thông báo lớp.' });
    }
  });

  app.post('/api/classes/:classId/notifications', async (req, res) => {
    const verifiedUser = await authenticateBearerRequest(req, res);
    if (!verifiedUser) return;
    if (!(await isTeacherUserAuthorized(verifiedUser))) {
      res.status(403).json({ error: 'Chỉ giáo viên mới có quyền gửi thông báo lớp.' });
      return;
    }

    const classId = String(req.params.classId || '').trim();
    const title = String(req.body?.title || '').trim().slice(0, 140);
    const message = String(req.body?.message || '').trim().slice(0, 1000);
    const type = ['new_assignment', 'deadline_approaching', 'teacher_feedback', 'announcement'].includes(
      String(req.body?.type || '')
    )
      ? String(req.body.type)
      : 'announcement';

    if (!SAFE_DOC_ID.test(classId) || !title || !message) {
      res.status(400).json({ error: 'Vui lòng nhập đầy đủ mã lớp hợp lệ, tiêu đề và nội dung thông báo.' });
      return;
    }

    try {
      const store = getActiveServerStore();
      const classDoc = await store.getDoc(`classes/${classId}`);
      if (!classDoc) {
        res.status(404).json({ error: 'Không tìm thấy lớp học.' });
        return;
      }
      if (classDoc.teacherUid !== verifiedUser.uid) {
        res.status(403).json({ error: 'Bạn không phải giáo viên phụ trách lớp này.' });
        return;
      }

      const id = `notif_${Date.now()}_${randomBytes(4).toString('hex')}`;
      const nowIso = new Date().toISOString();
      const record: ClassNotificationRecord = {
        id,
        classId,
        type: type as ClassNotificationRecord['type'],
        title,
        message,
        createdByUid: verifiedUser.uid,
        createdAt: nowIso,
      };
      await store.setDoc(`classes/${classId}/notifications/${id}`, record);
      res.status(201).json({ ok: true, notification: record });
    } catch (error) {
      console.error('[teacher] create notification error', sanitizeForLog(error));
      res.status(500).json({ error: 'Không thể gửi thông báo lớp học.' });
    }
  });
}
