import { Express } from 'express';
import {
  authenticateBearerRequest,
  checkJoinClassFailureLimit,
  checkJoinClassRateLimit,
  checkSharedRateLimit,
  getTeacherEmailAllowlist,
  isEmailInTeacherAllowlist,
  isTeacherUserAuthorized,
  JOIN_CLASS_UNIFORM_ERROR,
  RATE_LIMIT_SCOPES,
  recordJoinClassFailure,
  resolveClientIp,
} from '../middleware/authAndRateLimitMiddleware';
import { validateCustomClassCode } from '../../src/utils/classCodePolicy';
import {
  CLIENT_FIREBASE_PROJECT_ID,
  defaultFirebaseProjectId,
  firebaseAdminApp,
  getActiveServerStore,
} from '../services/storeAndGradingService';
import { verifyAiAssignmentGradingToken } from '../services/aiGradingToken';

function sanitizeClientSubmittedAnswers(rawAnswers: Record<string, any>): Record<string, any> {
  const cleaned: Record<string, any> = {};
  const forbiddenKeys = new Set([
    '__proto__',
    'constructor',
    'prototype',
    'answerKey',
    'vocabScore',
    'writingScore',
    'quizScore',
    'totalPoints',
    'attemptCount',
    'maxAttempts',
    'status',
    'timeSeconds',
    'teacherUid',
  ]);
  for (const [key, value] of Object.entries(rawAnswers)) {
    if (forbiddenKeys.has(key)) continue;
    cleaned[key] = value;
  }
  return cleaned;
}

export function registerClassroomRoutes(app: Express): void {
  /**
   * 4A. Teacher Bootstrap Route: POST /api/teachers/bootstrap
   * Verifies that the authenticated user's email is verified (`emailVerified === true`)
   * AND present in TEACHER_EMAIL_ALLOWLIST, sets custom claim `role = 'teacher'`,
   * and creates/updates `/teachers/{uid}`.
   */
  app.post('/api/teachers/bootstrap', async (req, res) => {
    const verifiedUser = await authenticateBearerRequest(req, res);
    if (!verifiedUser) return;

    const rateKey = `${verifiedUser.uid}:${resolveClientIp(req)}`;
    const bootstrapRate = await checkSharedRateLimit({
      scope: 'teacher_bootstrap',
      key: rateKey,
      maxRequests: RATE_LIMIT_SCOPES.teacher_bootstrap.maxRequests,
      windowMs: RATE_LIMIT_SCOPES.teacher_bootstrap.windowMs,
      memoryCheck: () => checkJoinClassRateLimit(`bootstrap:${rateKey}`),
    });
    if (!bootstrapRate.allowed) {
      res.status(bootstrapRate.httpStatus || 429).json({
        error:
          bootstrapRate.error ||
          'Bạn đã gửi quá nhiều yêu cầu xác thực Giảng viên. Vui lòng thử lại sau ít phút.',
      });
      return;
    }

    const email = (verifiedUser.email || '').trim().toLowerCase();
    if (verifiedUser.emailVerified !== true) {
      res.status(403).json({
        error: 'Email tài khoản chưa được xác thực (yêu cầu emailVerified === true).',
      });
      return;
    }
    if (getTeacherEmailAllowlist().length === 0) {
      // Máy chủ chưa có danh sách giáo viên: lỗi cấu hình, không phải lỗi của tài khoản.
      console.error('[server] /api/teachers/bootstrap: TEACHER_EMAIL_ALLOWLIST is not set');
      res.status(503).json({
        error:
          'Máy chủ chưa cấu hình danh sách Giảng viên (biến môi trường TEACHER_EMAIL_ALLOWLIST). ' +
          'Quản trị viên cần thêm email giáo viên trong Vercel → Settings → Environment Variables rồi Redeploy.',
      });
      return;
    }
    if (!isEmailInTeacherAllowlist(email)) {
      res.status(403).json({
        error: `Email "${email || '(ẩn danh)'}" không nằm trong danh sách Giảng viên được cấp phép (TEACHER_EMAIL_ALLOWLIST).`,
      });
      return;
    }

    const activeServerStore = getActiveServerStore();
    try {
      await activeServerStore.setTeacherCustomClaim(verifiedUser.uid);
      const nowIso = new Date().toISOString();
      const displayName = String(
        req.body?.displayName || verifiedUser.name || email.split('@')[0] || 'Giáo viên Don Don'
      )
        .trim()
        .slice(0, 120);

      const teacherDoc = {
        uid: verifiedUser.uid,
        email,
        displayName,
        role: 'teacher',
        updatedAt: nowIso,
      };

      await activeServerStore.setDoc(`teachers/${verifiedUser.uid}`, teacherDoc, { merge: true });

      res.status(200).json({
        ok: true,
        role: 'teacher',
        projectId:
          firebaseAdminApp?.options?.projectId ||
          defaultFirebaseProjectId ||
          CLIENT_FIREBASE_PROJECT_ID,
        teacher: teacherDoc,
      });
    } catch (err) {
      console.error('[server] /api/teachers/bootstrap error', err);
      if (!(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim()) {
        // Không có khóa Firebase Admin thì máy chủ không gán được quyền giáo viên (custom claim).
        res.status(503).json({
          error:
            'Máy chủ chưa có khóa Firebase Admin (biến môi trường FIREBASE_SERVICE_ACCOUNT_JSON) nên chưa cấp được quyền Giảng viên. ' +
            'Quản trị viên cần thêm khóa này trong Vercel → Settings → Environment Variables rồi Redeploy.',
        });
        return;
      }
      res.status(500).json({
        error: 'Không thể thiết lập quyền Giảng viên lúc này. Vui lòng thử lại sau.',
      });
    }
  });

  /**
   * 4B. Server-Mediated Class Joining Route: POST /api/classes/join
   * Body: { joinCode: string, studentCode?: string }
   * Uses an atomic transaction (`claimStudentSlotTransaction`) to verify joinCode -> classId,
   * enforce studentCode slot uniqueness against race conditions, and write `classes/{classId}/students/{uid}`.
   */
  app.post('/api/classes/join', async (req, res) => {
    const verifiedUser = await authenticateBearerRequest(req, res);
    if (!verifiedUser) return;

    const clientIp = resolveClientIp(req);
    const cleanJoinCode = String(req.body?.joinCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    const cleanStudentCode = String(req.body?.studentCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');

    // Lớp 1: giới hạn theo UID+IP như trước (mọi lần thử).
    const rateKey = `${verifiedUser.uid}:${clientIp}`;
    const joinRate = await checkSharedRateLimit({
      scope: 'join_class',
      key: rateKey,
      maxRequests: RATE_LIMIT_SCOPES.join_class.maxRequests,
      windowMs: RATE_LIMIT_SCOPES.join_class.windowMs,
      memoryCheck: () => checkJoinClassRateLimit(rateKey),
    });
    if (!joinRate.allowed) {
      res.status(joinRate.httpStatus || 429).json({
        error:
          joinRate.error ||
          'Bạn đã thử nhập mã lớp quá nhiều lần. Vui lòng đợi 10 phút trước khi thử lại.',
      });
      return;
    }

    // Lớp 2: giới hạn lần THẤT BẠI theo IP + mã lớp đích. Không gắn UID nên
    // tạo UID ẩn danh mới không reset được; chỉ đếm thất bại nên cả lớp chung
    // IP trường học vào thành công không bị khóa oan.
    const failureLimit = await checkJoinClassFailureLimit({
      ip: clientIp,
      joinCode: cleanJoinCode,
    });
    if (!failureLimit.allowed) {
      if (failureLimit.httpStatus === 429) {
        res.setHeader(
          'Retry-After',
          String(Math.max(1, Math.ceil((failureLimit.resetAt - Date.now()) / 1000)))
        );
      }
      res.status(failureLimit.httpStatus || 429).json({
        error:
          failureLimit.error ||
          'Đã có quá nhiều lần nhập mã chưa đúng từ mạng này. Vui lòng đợi một lúc rồi thử lại, hoặc liên hệ giáo viên.',
      });
      return;
    }

    const rejectJoin = async (internalStatus: number) => {
      // Chi tiết phân biệt chỉ ở log server (mã trạng thái nội bộ, không ghi
      // mã lớp/mã học viên); người dùng luôn thấy một thông báo đồng nhất.
      console.warn(`[server] /api/classes/join rejected (internal status ${internalStatus})`);
      await recordJoinClassFailure({ ip: clientIp, joinCode: cleanJoinCode });
      res.status(400).json({ error: JOIN_CLASS_UNIFORM_ERROR });
    };

    if (cleanJoinCode.length < 6 || cleanJoinCode.length > 32) {
      await rejectJoin(400);
      return;
    }

    const activeServerStore = getActiveServerStore();
    try {
      const nowIso = new Date().toISOString();
      if (typeof activeServerStore.claimStudentSlotTransaction === 'function') {
        const txResult = await activeServerStore.claimStudentSlotTransaction({
          joinCode: cleanJoinCode,
          studentCode: cleanStudentCode,
          uid: verifiedUser.uid,
          userName: verifiedUser.name,
          nowIso,
        });

        if (txResult.status === 'error') {
          await rejectJoin(txResult.httpStatus);
          return;
        }

        res.status(200).json({
          classroom: txResult.classroom,
          studentRecord: txResult.studentRecord,
        });
        return;
      }

      res.status(500).json({
        error: 'Cơ chế giao dịch nhận lớp chưa sẵn sàng.',
      });
    } catch (err) {
      console.error('[server] /api/classes/join error', err);
      res.status(500).json({
        error: 'Không thể tham gia lớp học lúc này. Vui lòng thử lại sau.',
      });
    }
  });

  /**
   * 4C. Teacher Reset / Re-issue Student Code Slot (P1 Atomic Transaction):
   * POST /api/classes/:classId/students/:studentCode/reset-slot
   * Atomically unbinds `studentUid`, enforces `studentCode` uniqueness, updates locks,
   * and preserves all student submission/score/learning history.
   */
  app.post('/api/classes/:classId/students/:studentCode/reset-slot', async (req, res) => {
    const verifiedUser = await authenticateBearerRequest(req, res);
    if (!verifiedUser) return;

    const rateKey = `${verifiedUser.uid}:${resolveClientIp(req)}`;
    const resetRate = await checkSharedRateLimit({
      scope: 'reset_student_slot',
      key: rateKey,
      maxRequests: RATE_LIMIT_SCOPES.reset_student_slot.maxRequests,
      windowMs: RATE_LIMIT_SCOPES.reset_student_slot.windowMs,
    });
    if (!resetRate.allowed) {
      res.status(resetRate.httpStatus || 429).json({
        error:
          resetRate.error ||
          'Bạn đã gửi quá nhiều yêu cầu cấp lại mã học viên. Vui lòng thử lại sau ít phút.',
      });
      return;
    }

    if (!(await isTeacherUserAuthorized(verifiedUser))) {
      res.status(403).json({
        error:
          'Forbidden: Tài khoản Giảng viên chưa được cấp quyền hoặc đã bị thu hồi khỏi TEACHER_EMAIL_ALLOWLIST.',
      });
      return;
    }

    const classId = String(req.params.classId || '').trim();
    const targetCode = String(req.params.studentCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    const regenerateCode = Boolean(req.body?.regenerateCode);
    const requestedNewCode =
      typeof req.body?.newStudentCode === 'string' ? req.body.newStudentCode.trim() : undefined;

    if (
      !classId ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(classId) ||
      !targetCode ||
      targetCode.length > 32
    ) {
      res.status(400).json({ error: 'Thiếu hoặc sai định dạng classId / studentCode.' });
      return;
    }

    // Mã học viên MỚI do giáo viên tự đặt phải đủ mạnh (mã cũ đang dùng không
    // bị ảnh hưởng; để trống thì hệ thống tự sinh mã ngẫu nhiên khi regenerate).
    if (requestedNewCode) {
      const validation = validateCustomClassCode(requestedNewCode);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }
    }

    const activeServerStore = getActiveServerStore();
    try {
      if (typeof activeServerStore.resetStudentSlotTransaction === 'function') {
        const txResult = await activeServerStore.resetStudentSlotTransaction({
          classId,
          targetStudentCode: targetCode,
          teacherUid: verifiedUser.uid,
          regenerateCode,
          requestedNewCode,
          nowIso: new Date().toISOString(),
        });

        if (txResult.status === 'error') {
          res.status(txResult.httpStatus).json({ error: txResult.error });
          return;
        }

        res.status(200).json({
          ok: true,
          previousStudentCode: txResult.previousStudentCode,
          studentCode: txResult.studentCode,
          slotId: txResult.slotId,
          preservedRecord: txResult.preservedRecord,
        });
        return;
      }

      res.status(500).json({
        error: 'Cơ chế giao dịch cấp lại mã học viên chưa sẵn sàng.',
      });
    } catch (err) {
      console.error('[server] reset-slot error', err);
      res.status(500).json({
        error: 'Không thể cấp lại mã học viên lúc này. Vui lòng thử lại sau.',
      });
    }
  });

  /**
   * 4D-Start. Server-Side Assignment Timer Start Route (P1 Hardened):
   * POST /api/assignments/start
   * Body: { classId, assignmentId }
   * Verifies student enrollment, assignment existence, teacher ownership, active status,
   * and records an authoritative server-side `startedAtMs` timestamp at
   * `classes/{classId}/assignmentStarts/{assignmentId}_{uid}`.
   */
  app.post('/api/assignments/start', async (req, res) => {
    const verifiedUser = await authenticateBearerRequest(req, res);
    if (!verifiedUser) return;

    const rateKey = `${verifiedUser.uid}:${resolveClientIp(req)}`;
    const startRate = await checkSharedRateLimit({
      scope: 'assignment_start',
      key: rateKey,
      maxRequests: RATE_LIMIT_SCOPES.assignment_start.maxRequests,
      windowMs: RATE_LIMIT_SCOPES.assignment_start.windowMs,
    });
    if (!startRate.allowed) {
      res.status(startRate.httpStatus || 429).json({
        error:
          startRate.error ||
          'Bạn đã gửi quá nhiều yêu cầu bắt đầu làm bài. Vui lòng đợi 1 phút trước khi thử lại.',
      });
      return;
    }

    if (
      req.body?.studentUid !== undefined &&
      String(req.body.studentUid).trim() !== '' &&
      String(req.body.studentUid).trim() !== verifiedUser.uid
    ) {
      res.status(403).json({
        error: 'Forbidden: Không được phép giả mạo studentUid của học viên khác.',
      });
      return;
    }

    const classId = String(req.body?.classId || '').trim();
    const assignmentId = String(req.body?.assignmentId || 'default-assignment').trim();

    if (!classId || !/^[a-zA-Z0-9_-]{1,128}$/.test(classId)) {
      res.status(400).json({ error: 'classId không hợp lệ.' });
      return;
    }
    if (!assignmentId || !/^[a-zA-Z0-9_-]{1,128}$/.test(assignmentId)) {
      res.status(400).json({ error: 'assignmentId không hợp lệ.' });
      return;
    }

    const activeServerStore = getActiveServerStore();
    try {
      if (typeof activeServerStore.startAssignmentTransaction === 'function') {
        const txResult = await activeServerStore.startAssignmentTransaction({
          classId,
          assignmentId,
          uid: verifiedUser.uid,
          nowMs: Date.now(),
        });

        if (txResult.status === 'error') {
          res.status(txResult.httpStatus).json({ error: txResult.error });
          return;
        }

        res.status(200).json({
          ok: true,
          classId: txResult.classId,
          assignmentId: txResult.assignmentId,
          startedAtMs: txResult.startedAtMs,
          startedAt: txResult.startedAt,
        });
        return;
      }

      res.status(500).json({
        error: 'Cơ chế khởi tạo phiên làm bài chưa sẵn sàng.',
      });
    } catch (err) {
      console.error('[server] /api/assignments/start error', err);
      res.status(500).json({
        error: 'Không thể khởi tạo phiên làm bài lúc này.',
      });
    }
  });

  /**
   * 4D. Server-Side Homework Grading Route (P1 Hardened): POST /api/submissions
   * Body: { classId, assignmentId, answers, submissionNonce? }
   * Executes a single atomic transaction (`submitAssignmentTransaction`) that verifies
   * student membership, assignment/answerKey ownership & active status, checks `attemptCount < maxAttempts`,
   * blocks replay nonces, grades against `classes/{classId}/answerKeys/{assignmentId}`,
   * computes server-authoritative `timeSeconds`, and writes `submissions`, `leaderboard`, and `students`.
   */
  app.post('/api/submissions', async (req, res) => {
    const verifiedUser = await authenticateBearerRequest(req, res);
    if (!verifiedUser) return;

    // Nộp bài là route nhạy cảm: đếm bằng Firestore, dùng chung giữa các instance.
    const submitRate = await checkSharedRateLimit({
      scope: 'submission',
      key: `${verifiedUser.uid}:${resolveClientIp(req)}`,
      maxRequests: RATE_LIMIT_SCOPES.submission.maxRequests,
      windowMs: RATE_LIMIT_SCOPES.submission.windowMs,
    });
    if (!submitRate.allowed) {
      res.status(submitRate.httpStatus || 429).json({
        error:
          submitRate.error ||
          'Bạn đã gửi quá nhiều lượt nộp bài. Vui lòng đợi 1 phút trước khi thử lại.',
      });
      return;
    }

    if (
      req.body?.studentUid !== undefined &&
      String(req.body.studentUid).trim() !== '' &&
      String(req.body.studentUid).trim() !== verifiedUser.uid
    ) {
      res.status(403).json({
        error: 'Forbidden: Không được phép nộp bài thay cho studentUid khác.',
      });
      return;
    }

    if (
      req.body?.answerKey !== undefined ||
      (req.body?.answers &&
        typeof req.body.answers === 'object' &&
        'answerKey' in req.body.answers)
    ) {
      res.status(400).json({
        error: 'Bad Request: Không chấp nhận answerKey do client gửi lên.',
      });
      return;
    }

    const classId = String(req.body?.classId || '').trim();
    const assignmentId = String(req.body?.assignmentId || 'default-assignment').trim();
    const rawAnswers =
      req.body?.answers &&
      typeof req.body.answers === 'object' &&
      !Array.isArray(req.body.answers)
        ? (req.body.answers as Record<string, any>)
        : null;

    if (!classId || !/^[a-zA-Z0-9_-]{1,128}$/.test(classId)) {
      res.status(400).json({ error: 'classId không hợp lệ.' });
      return;
    }
    if (!assignmentId || !/^[a-zA-Z0-9_-]{1,128}$/.test(assignmentId)) {
      res.status(400).json({ error: 'assignmentId không hợp lệ.' });
      return;
    }
    if (!rawAnswers) {
      res.status(400).json({ error: 'Thiếu dữ liệu bài làm (answers).' });
      return;
    }

    const answers = sanitizeClientSubmittedAnswers(rawAnswers);
    // Tuyệt đối không đọc aiGrading do trình duyệt gửi lên; chỉ lấy từ gradingToken đã niêm phong trên server.
    const verifiedAiGrading = verifyAiAssignmentGradingToken({
      token: req.body?.gradingToken,
      uid: verifiedUser.uid,
      classId,
      assignmentId,
      answers,
    });
    const aiGrading = verifiedAiGrading.aiGrading;
    const rawNonce =
      typeof req.body?.submissionNonce === 'string'
        ? req.body.submissionNonce
        : typeof req.headers['x-submission-nonce'] === 'string'
        ? req.headers['x-submission-nonce']
        : '';
    const submissionNonce = rawNonce.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);

    const activeServerStore = getActiveServerStore();
    try {
      const configuredMax = Number(process.env.MAX_SUBMISSION_ATTEMPTS || 1);
      if (typeof activeServerStore.submitAssignmentTransaction === 'function') {
        const txResult = await activeServerStore.submitAssignmentTransaction({
          classId,
          assignmentId,
          uid: verifiedUser.uid,
          userName: verifiedUser.name,
          answers,
          aiGrading,
          configuredMaxAttempts: configuredMax,
          nowMs: Date.now(),
          submissionNonce: submissionNonce || undefined,
        });

        if (txResult.status === 'error') {
          res.status(txResult.httpStatus).json({ error: txResult.error });
          return;
        }

        res.status(200).json(txResult.payload);
        return;
      }

      res.status(500).json({
        error: 'Cơ chế giao dịch chấm bài chưa sẵn sàng.',
      });
    } catch (err) {
      console.error('[server] /api/submissions error', err);
      res.status(500).json({
        error: 'Không thể chấm bài trên server lúc này. Vui lòng thử lại sau.',
      });
    }
  });
}

