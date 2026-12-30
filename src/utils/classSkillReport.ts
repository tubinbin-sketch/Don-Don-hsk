import type { ClassStudent, ClassSubmissionRecord } from '../components/classroom/classroomRosterData';
import type { UploadedAssignmentPackage } from './assignmentParser';
import { gradeObjectiveAssignmentLocally, type ObjectiveQuestionResult } from './assignmentGrading';

const labels = { meaning: 'Nghĩa của từ', 'fill-blank': 'Điền từ', order: 'Sắp xếp câu' } as const;
type Skill = keyof typeof labels;
type Row = { id: string; skill: Skill; text: string; word: string; count: number; errors: number };

export function averagePercent(values: unknown[]) {
  const scores = values.filter((v): v is number => typeof v === 'number' && v >= 0 && v <= 100);
  return scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) + '%' : 'Chưa có dữ liệu';
}

function rowsFor(pkg: UploadedAssignmentPackage) {
  const rows: Row[] = [];
  for (const q of pkg.multipleChoiceList) {
    if (q.options.filter(o => o.isCorrect).length !== 1 || !q.options.some(o => !o.isCorrect)) continue;
    rows.push({ id: q.id, skill: q.type, text: q.question, word: q.targetWord, count: 0, errors: 0 });
  }
  for (const q of pkg.sentenceOrderingList) {
    if (!q.correctTokens.length) continue;
    rows.push({ id: q.id, skill: 'order', text: q.vietnameseMeaning, word: q.targetWord, count: 0, errors: 0 });
  }
  return rows;
}

// Only current, identifiable class members count. Shared display names cannot
// merge two students, and a resubmission replaces rather than adds an attempt.
function latestByStudent(pkg: UploadedAssignmentPackage, students: ClassStudent[], submissions: ClassSubmissionRecord[]) {
  const ids = new Set(students.map(s => s.id).filter(Boolean));
  const codes = new Map<string, string | null>();
  for (const student of students) {
    const code = student.studentCode?.trim().toUpperCase();
    if (code && student.id) codes.set(code, codes.has(code) ? null : student.id);
  }
  const latest = new Map<string, ClassSubmissionRecord>();
  for (const sub of submissions) {
    if (!pkg.id || sub.assignmentId !== pkg.id || !sub.answers) continue;
    const codeId = codes.get(sub.studentCode?.trim().toUpperCase() ?? '');
    const uid = ids.has(sub.studentUid) ? sub.studentUid : codeId;
    if (!uid || (codeId && uid !== codeId)) continue;
    const before = latest.get(uid);
    if (!before || (Date.parse(sub.submittedAt) || 0) > (Date.parse(before.submittedAt) || 0)) latest.set(uid, sub);
  }
  return latest;
}

export function classSkillReport(pkg: UploadedAssignmentPackage, students: ClassStudent[], submissions: ClassSubmissionRecord[]) {
  const latest = latestByStudent(pkg, students, submissions);
  const rows = rowsFor(pkg);
  const mc = new Map(rows.filter(q => q.skill !== 'order').map(q => [q.id, q]));
  const order = new Map(rows.filter(q => q.skill === 'order').map(q => [q.id, q]));
  const answers = new Set<string>();
  for (const [student, sub] of latest) {
    const mcAnswers: Record<string, string> = {};
    const selectedTokensMap: Record<string, string[]> = {};
    const { mcAnswers: raw, selectedTokensMap: tokens } = sub.answers;
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const [key, value] of Object.entries(raw)) {
        if (mc.has(key) && typeof value === 'string') mcAnswers[key] = value;
      }
    }
    if (tokens && typeof tokens === 'object' && !Array.isArray(tokens)) {
      for (const [key, value] of Object.entries(tokens)) {
        if (order.has(key) && Array.isArray(value) && value.every(v => typeof v === 'string')) selectedTokensMap[key] = value;
      }
    }
    const results = gradeObjectiveAssignmentLocally({ assignmentPackage: pkg, mcAnswers, selectedTokensMap });
    function count(row: Row | undefined, answer: ObjectiveQuestionResult) {
      if (!row || !answer.hasAnswerKey || !answer.isAnswered) return;
      row.count++;
      if (!answer.isCorrect) row.errors++;
      answers.add(student);
    }
    for (const result of Object.values(results.mcResults)) count(mc.get(result.questionId), result);
    for (const result of Object.values(results.soResults)) count(order.get(result.questionId), result);
  }
  const skills = (Object.keys(labels) as Skill[]).flatMap(skill => {
    const items = rows.filter(row => row.skill === skill);
    const total = items.reduce((a, b) => a + b.count, 0);
    const missed = items.reduce((a, b) => a + b.errors, 0);
    return total ? [{ label: labels[skill], total, missed, share: missed / total }] : [];
  }).sort((a,b) => b.share - a.share || b.missed - a.missed);
  const retry = rows.filter(row => row.errors > 0)
    .sort((a,b) => b.errors - a.errors || a.count - b.count).slice(0, 6);
  return { students: answers.size, skills, retry };
}

// Project only the selected exercises. No submissions, names, raw upload,
// essays, notes or other class data are copied to the new assignment.
export function reviewAssignment(pkg: UploadedAssignmentPackage, retry: Row[],
  options: { title: string; due: string; teacher: string }, now = Date.now()): UploadedAssignmentPackage {
  const mc = new Set(retry.filter(q => q.skill !== 'order').map(q => q.id));
  const order = new Set(retry.filter(q => q.skill === 'order').map(q => q.id));
  return {
    id: 'review-' + now, fileName: 'On_tap_bo_tro.txt', fileType: 'pasted',
    sessionTitle: options.title.trim().slice(0, 110) || 'Ôn tập bổ trợ',
    uploadedAt: new Date(now).toISOString(), sessionNumber: (pkg.sessionNumber || 0) + 1,
    dueDate: options.due, teacherName: options.teacher,
    multipleChoiceList: pkg.multipleChoiceList.filter(q => mc.has(q.id)),
    sentenceOrderingList: pkg.sentenceOrderingList.filter(q => order.has(q.id)), essayList: [],
  };
}
