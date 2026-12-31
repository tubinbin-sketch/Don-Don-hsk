import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { registerSharedExamRoutes, sharedExamFileBodyParser, SHARED_EXAM_FILE_UPLOAD_PATH } from '../../server/routes/sharedExamRoutes';
import {
  setAppCheckVerifierForTest,
  setFirebaseTokenVerifierForTest,
} from '../../server/middleware/authAndRateLimitMiddleware';
import {
  createInMemoryServerStoreAdapter,
  setServerStoreAdapterForTest,
} from '../../server/services/storeAndGradingService';

test('Shared exam routes enforce upload ownership, hide teacher emails, and clean upload metadata', async (t) => {
  const prevAllowlist = process.env.TEACHER_EMAIL_ALLOWLIST;
  const prevAppCheck = process.env.ENFORCE_APP_CHECK;
  process.env.TEACHER_EMAIL_ALLOWLIST = 'teacher-a@example.com,teacher-b@example.com';
  process.env.ENFORCE_APP_CHECK = 'true';

  const store = createInMemoryServerStoreAdapter();
  setServerStoreAdapterForTest(store);
  setAppCheckVerifierForTest(async (tok) => {
    if (tok !== 'valid-app') throw new Error('bad app check');
    return { appId: 'test-app' };
  });
  setFirebaseTokenVerifierForTest(async (tok) => {
    if (tok === 'tok-a') {
      return { uid: 'uid-a', email: 'teacher-a@example.com', emailVerified: true, role: 'teacher' };
    }
    if (tok === 'tok-b') {
      return { uid: 'uid-b', email: 'teacher-b@example.com', emailVerified: true, role: 'teacher' };
    }
    if (tok === 'tok-student') {
      return { uid: 'uid-student', email: 'student@example.com', emailVerified: true };
    }
    throw new Error('invalid token');
  });

  const app = express();
  app.use(SHARED_EXAM_FILE_UPLOAD_PATH, sharedExamFileBodyParser);
  app.use(express.json());
  registerSharedExamRoutes(app);

  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    if (prevAllowlist === undefined) delete process.env.TEACHER_EMAIL_ALLOWLIST;
    else process.env.TEACHER_EMAIL_ALLOWLIST = prevAllowlist;
    if (prevAppCheck === undefined) delete process.env.ENFORCE_APP_CHECK;
    else process.env.ENFORCE_APP_CHECK = prevAppCheck;
    setAppCheckVerifierForTest(null);
    setFirebaseTokenVerifierForTest(null);
    setServerStoreAdapterForTest(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  await once(server, 'listening');
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  // Seed an existing upload owned by Teacher A (avoids calling Vercel Blob network API during chunk upload).
  const base = 'shared-exams/0123456789abcdef-demo.pdf';
  await store.setDoc('sharedExamUploads/0123456789abcdef-demo.pdf', {
    ownerUid: 'uid-a',
    base,
    createdAt: new Date().toISOString(),
  });

  // Teacher B must NOT overwrite part 1 (or part 0 with existing base) of Teacher A's upload.
  const overwriteRes = await fetch(
    `${baseUrl}/api/shared-exam-files?part=1&type=application/pdf&base=${encodeURIComponent(base)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Firebase-AppCheck': 'valid-app',
        Authorization: 'Bearer tok-b',
      },
      body: Buffer.from('tampered'),
    }
  );
  assert.equal(overwriteRes.status, 403);
  const overwriteBody = (await overwriteRes.json()) as { error?: string };
  assert.match(overwriteBody.error || '', /quyền ghi vào tệp tải lên/i);

  // Teacher B must NOT link Teacher A's uploaded file into a new shared exam.
  const hijackSave = await fetch(`${baseUrl}/api/shared-exams`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Firebase-AppCheck': 'valid-app',
      Authorization: 'Bearer tok-b',
    },
    body: JSON.stringify({
      collectionName: 'Hijack',
      tests: [
        {
          title: 'HSK 1 Hijack',
          level: 1,
          fileId: `${base}~1`,
          fileName: 'demo.pdf',
          fileType: 'application/pdf',
          rows: [{ from: 1, to: 10, type: 'judge' }],
        },
      ],
    }),
  });
  assert.equal(hijackSave.status, 400);

  // Teacher A saves successfully, and createdByName does NOT leak Teacher A's email address.
  const okSave = await fetch(`${baseUrl}/api/shared-exams`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Firebase-AppCheck': 'valid-app',
      Authorization: 'Bearer tok-a',
    },
    body: JSON.stringify({
      collectionName: 'Bộ đề chuẩn',
      tests: [
        {
          title: 'HSK 1 Đề 1',
          level: 1,
          fileId: `${base}~1`,
          fileName: 'demo.pdf',
          fileType: 'application/pdf',
          rows: [{ from: 1, to: 10, type: 'judge' }],
        },
      ],
    }),
  });
  assert.equal(okSave.status, 200);
  const savedData = (await okSave.json()) as { saved: string[] };
  assert.equal(savedData.saved.length, 1);

  const listRes = await fetch(`${baseUrl}/api/shared-exams`, {
    headers: {
      'X-Firebase-AppCheck': 'valid-app',
      Authorization: 'Bearer tok-student',
    },
  });
  assert.equal(listRes.status, 200);
  const listData = (await listRes.json()) as { exams: Array<{ createdByName: string }> };
  assert.equal(listData.exams.length, 1);
  assert.equal(listData.exams[0].createdByName, 'Giáo viên');
  assert.ok(!listData.exams[0].createdByName.includes('@'));
});
