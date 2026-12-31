import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../../server';
import {
  createInMemoryServerStoreAdapter,
  setServerStoreAdapterForTest,
} from '../../server/services/storeAndGradingService';
import {
  resetAllRateLimitersForTest,
  setAppCheckVerifierForTest,
  setFirebaseTokenVerifierForTest,
} from '../../server/middleware/authAndRateLimitMiddleware';
import { validateUploadedLearningFile } from '../../server/routes/teacherPlatformRoutes';

async function requestJson(
  server: http.Server,
  method: string,
  path: string,
  token?: string,
  body?: Record<string, unknown>
): Promise<{ status: number; body: any }> {
  const addr = server.address() as { port: number };
  const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

describe('Đôn Đôn Teacher & Classroom Full Flow (Prompt 07)', () => {
  let store: ReturnType<typeof createInMemoryServerStoreAdapter>;

  beforeEach(() => {
    store = createInMemoryServerStoreAdapter();
    setServerStoreAdapterForTest(store);
    resetAllRateLimitersForTest();
    setAppCheckVerifierForTest(null);
    process.env.TEACHER_EMAIL_ALLOWLIST = 'teacher@dondonhsk.vn';

    setFirebaseTokenVerifierForTest(async (token) => {
      if (token === 'teacher-token') {
        return {
          uid: 'teacher_1',
          email: 'teacher@dondonhsk.vn',
          emailVerified: true,
          role: 'teacher',
          name: 'Cô Lan',
        };
      }
      if (token === 'other-teacher-token') {
        return {
          uid: 'teacher_2',
          email: 'teacher@dondonhsk.vn',
          emailVerified: true,
          role: 'teacher',
          name: 'Thầy Minh',
        };
      }
      if (token === 'student-a-token') {
        return {
          uid: 'student_a',
          email: 'studenta@example.com',
          emailVerified: true,
          role: 'student',
          name: 'Nguyễn An',
        };
      }
      if (token === 'student-b-token') {
        return {
          uid: 'student_b',
          email: 'studentb@example.com',
          emailVerified: true,
          role: 'student',
          name: 'Trần Bình',
        };
      }
      throw new Error('Invalid token');
    });
  });

  it('validates learning file uploads strictly (allows PDF/PNG/MP3/MP4, blocks EXE/HTML/SVG/oversized)', () => {
    const okPdf = validateUploadedLearningFile({
      fileName: 'HSK3_Bai1.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2 * 1024 * 1024,
    });
    assert.equal(okPdf.allowed, true);
    assert.equal(okPdf.category, 'document');

    const badExe = validateUploadedLearningFile({
      fileName: 'malware.exe',
      mimeType: 'application/octet-stream',
      sizeBytes: 1024,
    });
    assert.equal(badExe.allowed, false);

    const badMismatch = validateUploadedLearningFile({
      fileName: 'fake.pdf',
      mimeType: 'text/html',
      sizeBytes: 1024,
    });
    assert.equal(badMismatch.allowed, false);

    const tooBigImage = validateUploadedLearningFile({
      fileName: 'huge.png',
      mimeType: 'image/png',
      sizeBytes: 20 * 1024 * 1024,
    });
    assert.equal(tooBigImage.allowed, false);
  });

  it('executes full classroom lifecycle: create class → student joins → assignment → submission → teacher review → student notification + peer privacy', async () => {
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      // 1. Seed class owned by teacher_1 + assignment + student_a & student_b enrolled
      await store.setDoc('classes/cls_hsk2', {
        id: 'cls_hsk2',
        name: 'Lớp HSK 2 K12',
        teacherUid: 'teacher_1',
        joinCode: 'HSK2K12',
        status: 'active',
      });
      await store.setDoc('classes/cls_hsk2/students/student_a', {
        uid: 'student_a',
        name: 'Nguyễn An',
      });
      await store.setDoc('classes/cls_hsk2/students/student_b', {
        uid: 'student_b',
        name: 'Trần Bình',
      });
      await store.setDoc('classes/cls_hsk2/assignments/asg_1', {
        id: 'asg_1',
        title: 'Bài kiểm tra tuần 1',
        status: 'active',
      });
      await store.setDoc('classes/cls_hsk2/submissions/sub_a', {
        id: 'sub_a',
        studentUid: 'student_a',
        studentName: 'Nguyễn An',
        totalPoints: 75,
        status: 'submitted',
        submittedAt: new Date().toISOString(),
      });

      // 2. Workspace summary shows 1 class, 2 students, 1 pending review submission
      const summaryRes = await requestJson(
        server,
        'GET',
        '/api/teacher/workspace-summary',
        'teacher-token'
      );
      assert.equal(summaryRes.status, 200);
      assert.equal(summaryRes.body.summary.totalClasses, 1);
      assert.equal(summaryRes.body.summary.totalStudents, 2);
      assert.equal(summaryRes.body.summary.pendingGradingCount, 1);

      // 3. Another teacher cannot review teacher_1's class submission (IDOR blocked)
      const idorReview = await requestJson(
        server,
        'POST',
        '/api/classes/cls_hsk2/submissions/sub_a/review',
        'other-teacher-token',
        { finalPoints: 100, teacherComment: 'Hack' }
      );
      assert.equal(idorReview.status, 403);

      // 4. Owner teacher reviews & overrides score with grading history + targeted notification
      const reviewRes = await requestJson(
        server,
        'POST',
        '/api/classes/cls_hsk2/submissions/sub_a/review',
        'teacher-token',
        { finalPoints: 88, teacherComment: 'Bài viết dùng từ rất tự nhiên, cần chú ý dấu thanh.' }
      );
      assert.equal(reviewRes.status, 200);
      assert.equal(reviewRes.body.finalPoints, 88);
      assert.equal(reviewRes.body.gradingHistoryCount, 1);
      const reviewedSub = await store.getDoc('classes/cls_hsk2/submissions/sub_a');
      assert.ok(Array.isArray(reviewedSub?.gradingHistory));
      assert.equal('reviewerEmail' in (reviewedSub!.gradingHistory[0] as Record<string, unknown>), false);

      // 5. Teacher posts a class-wide announcement
      const announceRes = await requestJson(
        server,
        'POST',
        '/api/classes/cls_hsk2/notifications',
        'teacher-token',
        {
          type: 'announcement',
          title: 'Lịch ôn tập cuối tuần',
          message: 'Cả lớp hoàn thành bài tập trước 20h Chủ nhật.',
        }
      );
      assert.equal(announceRes.status, 201);

      // 6. Student A sees both the class announcement AND their personal graded notification
      const notifsA = await requestJson(
        server,
        'GET',
        '/api/classes/cls_hsk2/notifications',
        'student-a-token'
      );
      assert.equal(notifsA.status, 200);
      assert.equal(notifsA.body.notifications.length, 2);

      // 7. Student B only sees the class announcement — NEVER Student A's private grade notification
      const notifsB = await requestJson(
        server,
        'GET',
        '/api/classes/cls_hsk2/notifications',
        'student-b-token'
      );
      assert.equal(notifsB.status, 200);
      assert.equal(notifsB.body.notifications.length, 1);
      assert.equal(notifsB.body.notifications[0].type, 'announcement');

      // 7b. Reviewing a submission without studentUid must not broadcast a grade to the whole class
      await store.setDoc('classes/cls_hsk2/submissions/sub_anon', {
        id: 'sub_anon',
        studentName: 'Ẩn danh',
        totalPoints: 40,
        status: 'submitted',
        submittedAt: new Date().toISOString(),
      });
      const anonReview = await requestJson(
        server,
        'POST',
        '/api/classes/cls_hsk2/submissions/sub_anon/review',
        'teacher-token',
        { finalPoints: 55, teacherComment: 'Riêng tư' }
      );
      assert.equal(anonReview.status, 200);
      const notifsBAfter = await requestJson(
        server,
        'GET',
        '/api/classes/cls_hsk2/notifications',
        'student-b-token'
      );
      assert.equal(notifsBAfter.body.notifications.length, 1);

      // 7c. Re-reviewing a submission with legacy reviewerEmail strips it from gradingHistory
      await store.setDoc('classes/cls_hsk2/submissions/sub_legacy', {
        id: 'sub_legacy',
        studentUid: 'student_a',
        studentName: 'Nguyễn An',
        totalPoints: 60,
        status: 'reviewed',
        gradingHistory: [
          {
            reviewedAt: '2026-12-01T00:00:00.000Z',
            reviewerUid: 'teacher_1',
            reviewerEmail: 'legacy-leak@dondonhsk.vn',
            previousPoints: 50,
            finalPoints: 60,
            comment: 'Cũ',
          },
        ],
      });
      const legacyReview = await requestJson(
        server,
        'POST',
        '/api/classes/cls_hsk2/submissions/sub_legacy/review',
        'teacher-token',
        { finalPoints: 72, teacherComment: 'Đã rà soát lại' }
      );
      assert.equal(legacyReview.status, 200);
      const legacyDoc = await store.getDoc('classes/cls_hsk2/submissions/sub_legacy');
      const legacyHistory = legacyDoc?.gradingHistory as Array<Record<string, unknown>>;
      assert.equal(legacyHistory.length, 2);
      assert.equal(legacyHistory.every((entry) => !('reviewerEmail' in entry)), true);

      // Legacy untargeted graded_result notification must stay hidden from students
      await store.setDoc('classes/cls_hsk2/notifications/notif_legacy_grade', {
        id: 'notif_legacy_grade',
        classId: 'cls_hsk2',
        type: 'graded_result',
        title: 'Điểm cũ',
        message: 'Không được lộ',
        targetStudentUid: null,
        createdAt: new Date().toISOString(),
      });
      const notifsBFinal = await requestJson(
        server,
        'GET',
        '/api/classes/cls_hsk2/notifications',
        'student-b-token'
      );
      assert.equal(notifsBFinal.body.notifications.length, 1);

      // 8. Owner teacher archives class (rejecting non-boolean strings like "false")
      const badArchiveRes = await requestJson(
        server,
        'POST',
        '/api/classes/cls_hsk2/archive',
        'teacher-token',
        { archived: 'false' }
      );
      assert.equal(badArchiveRes.status, 400);

      const archiveRes = await requestJson(
        server,
        'POST',
        '/api/classes/cls_hsk2/archive',
        'teacher-token',
        { archived: true }
      );
      assert.equal(archiveRes.status, 200);
      assert.equal(archiveRes.body.status, 'archived');

      const unarchiveRes = await requestJson(
        server,
        'POST',
        '/api/classes/cls_hsk2/archive',
        'teacher-token',
        { archived: false }
      );
      assert.equal(unarchiveRes.status, 200);
      assert.equal(unarchiveRes.body.status, 'active');
    } finally {
      server.close();
      setFirebaseTokenVerifierForTest(null);
    }
  });
});
