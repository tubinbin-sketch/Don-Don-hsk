import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyKeys, learnerKey } from '../learnerStorage';
import { progressOwner, progressRecordName, selectExportKeys, selectResetKeys } from '../personalDataScope';

const keys = [
  'hanu_student_srs_mistake_book_v2_UID_A',
  'hanu_student_srs_mistake_book_v2_UID_B',
  'hanu_student_learned_slides_v2_UID_A',
  'hanu_student_learned_slides_v2_UID_B',
  'hanu_classroom_students_roster_v2',
  'hanu_daily_study_progress_v1',
  'dondon_learning_profile_v1',
  'hanu_theme',
  'other_app_key',
];

test('export only includes the current learner namespaced keys', () => {
  const out = selectExportKeys(keys, 'UID_A');
  assert.ok(out.includes('hanu_student_srs_mistake_book_v2_UID_A'));
  assert.ok(out.includes('hanu_student_learned_slides_v2_UID_A'));
  assert.ok(!out.some((k) => k.endsWith('UID_B')));
  assert.ok(!out.includes('hanu_classroom_students_roster_v2'));
  assert.ok(!out.includes('other_app_key'));
});

test('reset never removes another account data or class rosters', () => {
  const out = selectResetKeys(keys, 'UID_A');
  assert.ok(out.includes('hanu_student_srs_mistake_book_v2_UID_A'));
  assert.ok(!out.some((k) => k.endsWith('UID_B')));
  assert.ok(!out.includes('hanu_classroom_students_roster_v2'));
  assert.ok(!out.includes('hanu_theme'));
});

test('without an owner id no namespaced key is exported or removed', () => {
  assert.ok(!selectExportKeys(keys, '').some((k) => k.includes('UID_')));
  assert.ok(!selectResetKeys(keys, '  ').some((k) => k.includes('UID_')));
});

test('a shared device keeps weekly logs and daily progress separate for guests and accounts', () => {
  const all = dailyKeys.flatMap(base => [base, learnerKey(base, 'A'), learnerKey(base, 'B')]);
  for (const fn of [selectExportKeys, selectResetKeys]) {
    assert.deepEqual(fn(all, 'An', 'A'), dailyKeys.map(base => learnerKey(base, 'A')));
    assert.deepEqual(fn(all, 'An'), dailyKeys);
  }
});

test('không xuất hoặc xóa phiên đăng nhập, danh sách lớp, bài nộp hay bản nháp dùng chung', () => {
  const shared = ['hanu_classroom_students_roster_v2', 'hanu_active_classroom_session_v1', 'hanu_active_student_id_v1',
    'hanu_classroom_submissions_v1', 'hanu_active_assignment_package_v2', 'hanu_openquiz_video_library_v1',
    'hanu_daily_other_learner', 'dondon_progress_unknown', 'hanu_student_reading_eval_history_v2', 'dondon_session_token'];
  const own = learnerKey('dondon_tutor_progress_v1', 'A');
  for (const select of [selectExportKeys, selectResetKeys]) {
    assert.deepEqual(select([...shared, own], 'A', 'A'), [own]);
    assert.deepEqual(select([...shared, own], ''), []);
  }
});

test('xác nhận trên tài khoản cũ, mã học viên khác lớp và tên khách tự đặt không cấp quyền', () => {
  const account = { name: 'An', role: 'student' as const, uid: 'UID_A' };
  const profile = { ...account, classId: 'class-a', studentCode: 'HV-100' };
  const session = { ...profile, className: 'QA', joinCode: 'QA' };
  assert.deepEqual(progressOwner(profile, 'UID_A', session), { uid: 'UID_A', ownerId: 'HV-100' });
  assert.equal(progressOwner(account, 'UID_B', null), null);
  assert.equal(progressOwner(account, null, null), null);
  assert.equal(progressOwner(profile, 'UID_A', { ...session, uid: 'UID_B' }), null);
  assert.equal(progressOwner(profile, 'UID_A', { ...session, classId: 'class-b' }), null);
  assert.equal(progressOwner(profile, 'UID_A', { ...session, studentCode: 'HV-101' }), null);
  assert.equal(progressOwner(profile, 'UID_A', null), null);
  assert.equal(progressOwner({ name: 'UID_A', role: 'student' }, null, null)?.ownerId, '');
  assert.deepEqual(progressOwner(account, account.uid, null), { uid: account.uid, ownerId: account.uid });
});

test('tên các mục trong bản tải xuống không chứa mã học viên hoặc mã tài khoản', () => {
  assert.equal(progressRecordName('hanu_student_learned_slides_v2_HV-TEST123'), 'hanu_student_learned_slides_v2');
  assert.equal(progressRecordName('hanu_student_srs_mistake_book_v2_HV-TEST123'), 'hanu_student_srs_mistake_book_v2');
  assert.deepEqual(dailyKeys.map(k => progressRecordName(learnerKey(k, 'UID_A'))), dailyKeys);
  assert.deepEqual(dailyKeys.map(progressRecordName), dailyKeys);
});
