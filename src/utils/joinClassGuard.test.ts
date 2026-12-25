import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  app,
  buildPrivacySafeRateLimitBucketId,
  checkJoinClassFailureLimit,
  createInMemoryServerStoreAdapter,
  JOIN_CLASS_IP_CODE_MAX_FAILURES,
  JOIN_CLASS_UNIFORM_ERROR,
  recordJoinClassFailure,
  resetAllRateLimitersForTest,
  setFirebaseTokenVerifierForTest,
  setServerStoreAdapterForTest,
} from '../../server';
import { validateCustomClassCode } from './classCodePolicy';
import { generateRandomJoinCode, generateRandomStudentCode } from './chineseEngine';

async function startEphemeralServer(): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  return await new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise<void>((resClose) => {
            server.close(() => resClose());
          }),
      });
    });
  });
}

test('Chống dò mã lớp: lỗi đồng nhất, rate limit IP+mã đích, mã mới mạnh, mã cũ vẫn dùng được', async (t) => {
  const prevAllowlist = process.env.TEACHER_EMAIL_ALLOWLIST;
  process.env.TEACHER_EMAIL_ALLOWLIST = 'teacher.guard@example.com';
  const store = createInMemoryServerStoreAdapter();
  setServerStoreAdapterForTest(store);
  resetAllRateLimitersForTest();

  setFirebaseTokenVerifierForTest(async (token: string) => {
    if (token === 'token-teacher-guard') {
      return {
        uid: 'teacher-guard-1',
        email: 'teacher.guard@example.com',
        emailVerified: true,
        name: 'Giáo viên',
        role: 'teacher',
      };
    }
    if (token.startsWith('tok-')) {
      return { uid: token.slice(4), name: 'Học viên', signInProvider: 'anonymous' };
    }
    throw new Error('Invalid token');
  });

  const { baseUrl, close } = await startEphemeralServer();
  t.after(async () => {
    if (prevAllowlist === undefined) delete process.env.TEACHER_EMAIL_ALLOWLIST;
    else process.env.TEACHER_EMAIL_ALLOWLIST = prevAllowlist;
    setFirebaseTokenVerifierForTest(null);
    setServerStoreAdapterForTest(null);
    await close();
  });

  // Lớp cũ với mã ngắn kiểu cũ (6 ký tự): phải vẫn vào được sau thay đổi.
  await store.setDoc('classes/class-guard', {
    teacherUid: 'teacher-guard-1',
    teacherName: 'Giáo viên',
    name: 'Lớp Guard',
    hskLevel: 'HSK 3',
    joinCode: 'HSK123',
    createdAt: '2026-03-29T00:00:00.000Z',
  });
  await store.setDoc('joinCodes/HSK123', { classId: 'class-guard', teacherUid: 'teacher-guard-1' });
  await store.setDoc('classes/class-guard/students/slot-hv1234', {
    studentUid: '',
    studentCode: 'HV1234',
    name: 'Học Viên Cũ',
    hskLevel: 'HSK 3',
    totalPoints: 0,
    streak: 0,
  });
  await store.setDoc('classes/class-guard/students/slot-hv9999', {
    studentUid: 'someone-else',
    studentCode: 'HV9999',
    name: 'Học Viên Đã Kích Hoạt',
    hskLevel: 'HSK 3',
    totalPoints: 0,
    streak: 0,
  });
  await store.setDoc('teachers/teacher-guard-1', { role: 'teacher' });

  const join = async (uid: string, joinCode: string, studentCode: string) => {
    const res = await fetch(`${baseUrl}/api/classes/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer tok-${uid}` },
      body: JSON.stringify({ joinCode, studentCode }),
    });
    return { status: res.status, payload: await res.json().catch(() => ({})) };
  };

  await t.test('lỗi vào lớp đồng nhất cho mọi trường hợp sai (không oracle)', async () => {
    const cases = [
      await join('anon-a', 'SAI123', 'HV1234'), // mã lớp không tồn tại
      await join('anon-b', 'HSK123', 'HV0000'), // mã học viên chưa được cấp
      await join('anon-c', 'HSK123', 'HV9999'), // mã học viên đã kích hoạt bởi người khác
      await join('anon-d', 'HSK123', 'HV'), // mã học viên quá ngắn
      await join('anon-e', 'HS', 'HV1234'), // mã lớp quá ngắn
    ];
    for (const c of cases) {
      assert.equal(c.status, 400);
      assert.equal(c.payload.error, JOIN_CLASS_UNIFORM_ERROR);
      assert.ok(!String(c.payload.error).includes('HSK123'), 'không echo mã lớp');
      assert.ok(!String(c.payload.error).includes('Lớp Guard'), 'không lộ tên lớp');
    }
  });

  await t.test('mã lớp/mã học viên cũ (ngắn) vẫn vào lớp được', async () => {
    const ok = await join('student-old-code', 'HSK123', 'HV1234');
    assert.equal(ok.status, 200);
    assert.equal(ok.payload.classroom.id, 'class-guard');
  });

  await t.test('rate limit thất bại theo IP+mã đích không reset khi đổi UID ẩn danh', async () => {
    // Giả lập IP này đã thất bại đủ ngưỡng với mã đích ZZZ999.
    const bucketId = buildPrivacySafeRateLimitBucketId(
      'join_class',
      'ip-code-fail:127.0.0.1:ZZZ999'
    );
    await store.setDoc(`rateLimits/${bucketId}`, {
      bucketId,
      scope: 'join_class',
      count: JOIN_CLASS_IP_CODE_MAX_FAILURES,
      resetAt: Date.now() + 10 * 60_000,
    });
    // UID hoàn toàn mới vẫn bị chặn với cùng IP + mã đích.
    const blocked = await join('anon-brand-new-uid', 'ZZZ999', 'HV1234');
    assert.equal(blocked.status, 429);
    // Mã đích khác từ cùng IP không bị khóa theo (không khóa oan cả trường).
    const otherCode = await join('anon-other-code', 'YYY888', 'HV1234');
    assert.equal(otherCode.status, 400);
    assert.equal(otherCode.payload.error, JOIN_CLASS_UNIFORM_ERROR);
  });

  await t.test('record/check thất bại kích hoạt sau ngưỡng, tách theo IP', async () => {
    const limits = [{ windowMs: 10 * 60_000, maxFailures: 3, keyPrefix: 'ip-code-fail-test' }];
    const nowMs = Date.now();
    for (let i = 0; i < 3; i++) {
      await recordJoinClassFailure({ ip: '203.0.113.7', joinCode: 'ABC123', nowMs, limits });
    }
    const blocked = await checkJoinClassFailureLimit({
      ip: '203.0.113.7',
      joinCode: 'ABC123',
      nowMs,
      limits,
    });
    assert.equal(blocked.allowed, false);
    const otherIp = await checkJoinClassFailureLimit({
      ip: '203.0.113.8',
      joinCode: 'ABC123',
      nowMs,
      limits,
    });
    assert.equal(otherIp.allowed, true);
    const afterWindow = await checkJoinClassFailureLimit({
      ip: '203.0.113.7',
      joinCode: 'ABC123',
      nowMs: nowMs + 11 * 60_000,
      limits,
    });
    assert.equal(afterWindow.allowed, true);
  });

  await t.test('mã tự đặt yếu bị từ chối, mã mạnh và mã sinh tự động đạt chuẩn', async () => {
    assert.equal(validateCustomClassCode('HSK123').ok, false);
    assert.equal(validateCustomClassCode('LOPHOC2026').ok, false); // 10 ký tự
    assert.equal(validateCustomClassCode('AAAAAAAAAAAA').ok, false); // không có số, ít ký tự khác nhau
    assert.equal(validateCustomClassCode('HSK3-LOP-2026').ok, true);
    assert.match(generateRandomJoinCode('HSK'), /^HSK-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
    assert.match(generateRandomStudentCode('HV'), /^HV-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);

    // Route cấp lại mã: mã học viên tự đặt yếu bị từ chối phía server.
    const weakRes = await fetch(
      `${baseUrl}/api/classes/class-guard/students/HV9999/reset-slot`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-teacher-guard',
        },
        body: JSON.stringify({ regenerateCode: false, newStudentCode: 'HV123456' }),
      }
    );
    assert.equal(weakRes.status, 400);
  });
});
