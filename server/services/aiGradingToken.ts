import crypto from 'node:crypto';
import { openToken, sealToken } from './geminiFileUpload';
import {
  cleanSafeText,
  sanitizeStoredAiGradingMetadata,
  type AiAssignmentGradingResult,
  type AiGradeAssignmentItemInput,
  type StoredAiGradingMetadata,
} from '../../src/utils/assignmentGrading';

export const AI_GRADING_TOKEN_KIND = 'ai-assignment-grade' as const;
export const AI_GRADING_TOKEN_TTL_MS = 30 * 60_000;
/** Cho phép tối đa 20 câu tự luận kèm câu sửa và giải thích tiếng Việt sau khi mã hóa base64url. */
export const AI_GRADING_TOKEN_MAX_LEN = 32_768;

const ASSIGNMENT_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

export interface SealedAiAssignmentGradingPayload extends Record<string, unknown> {
  kind: typeof AI_GRADING_TOKEN_KIND;
  uid: string;
  classId: string;
  assignmentId: string;
  questionIds: string[];
  answersHash: string;
  aiGrading: StoredAiGradingMetadata;
}

export type AiGradingTokenVerificationReason =
  | 'missing'
  | 'invalid_or_expired'
  | 'uid_mismatch'
  | 'class_mismatch'
  | 'assignment_mismatch'
  | 'answers_mismatch'
  | 'invalid_payload';

export interface VerifiedAiGradingResult {
  verified: boolean;
  reason?: AiGradingTokenVerificationReason;
  aiGrading: StoredAiGradingMetadata;
}

export function normalizeAssignmentId(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  return ASSIGNMENT_ID_RE.test(value) ? value : 'default-assignment';
}

const CLASS_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function normalizeClassId(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  return CLASS_ID_RE.test(value) ? value : '';
}

/**
 * Tạo mã băm SHA-256 ổn định của các câu trả lời tự luận đã được AI chấm.
 * Sắp xếp theo `questionId` và chuẩn hóa bằng `cleanSafeText(..., 500)` để khớp tuyệt đối
 * giữa `/api/ai/grade-assignment` và `/api/submissions`.
 */
export function computeGradedEssayAnswersHash(
  entries: Array<{ questionId: string; studentAnswer: string }>
): string {
  const byId = new Map<string, string>();
  for (const entry of entries) {
    const qId = cleanSafeText(entry.questionId, 80).replace(/[^a-zA-Z0-9_.:-]/g, '');
    if (!qId) continue;
    byId.set(qId, cleanSafeText(entry.studentAnswer, 500));
  }
  const canonical = Array.from(byId.entries()).sort(([a], [b]) => a.localeCompare(b));
  return crypto.createHash('sha256').update(JSON.stringify(canonical), 'utf8').digest('hex');
}

export function extractSubmittedEssayAnswersForHash(
  answers: Record<string, unknown>,
  gradedQuestionIds: string[]
): Array<{ questionId: string; studentAnswer: string }> {
  const rawEssay =
    answers?.essayAnswers &&
    typeof answers.essayAnswers === 'object' &&
    !Array.isArray(answers.essayAnswers)
      ? (answers.essayAnswers as Record<string, unknown>)
      : {};

  const allIds = new Set<string>();
  for (const qId of gradedQuestionIds) {
    const cleanId = cleanSafeText(qId, 80).replace(/[^a-zA-Z0-9_.:-]/g, '');
    if (cleanId) allIds.add(cleanId);
  }
  for (const [key, val] of Object.entries(rawEssay)) {
    const cleanId = cleanSafeText(key, 80).replace(/[^a-zA-Z0-9_.:-]/g, '');
    if (cleanId && cleanSafeText(val, 500).length > 0) {
      allIds.add(cleanId);
    }
  }

  return Array.from(allIds)
    .sort((a, b) => a.localeCompare(b))
    .map((questionId) => ({
      questionId,
      studentAnswer: cleanSafeText(rawEssay[questionId] ?? '', 500),
    }));
}

export function buildUnverifiedAiGrading(gradedAt = new Date().toISOString()): StoredAiGradingMetadata {
  return {
    status: 'unverified',
    gradedAt,
    averageScore: null,
    correctCount: 0,
    totalCount: 0,
    results: [],
  };
}

/**
 * Niêm phong kết quả chấm bài tự luận bằng AES-256-GCM (qua `sealToken`),
 * gắn chặt với `uid`, `classId`, `assignmentId` và mã băm SHA-256 của bài làm
 * tự luận, để token không dùng chéo lớp hay chéo đề được.
 */
export function sealAiAssignmentGradingToken(params: {
  uid: string;
  classId: string;
  assignmentId: string;
  items: AiGradeAssignmentItemInput[];
  grading: AiAssignmentGradingResult;
  gradedAt?: string;
  now?: number;
  ttlMs?: number;
}): string {
  const now = params.now ?? Date.now();
  const gradedAt = params.gradedAt || new Date(now).toISOString();
  const normalizedClassId = normalizeClassId(params.classId);
  if (!normalizedClassId) {
    throw new Error('classId không hợp lệ khi niêm phong token chấm bài.');
  }
  const normalizedAssignmentId = normalizeAssignmentId(params.assignmentId);
  const questionIds = Array.from(
    new Set(
      params.items
        .map((i) => cleanSafeText(i.questionId, 80).replace(/[^a-zA-Z0-9_.:-]/g, ''))
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));

  const answersHash = computeGradedEssayAnswersHash(
    params.items.map((item) => ({
      questionId: item.questionId,
      studentAnswer: item.studentAnswer,
    }))
  );

  const storedGrading: StoredAiGradingMetadata = sanitizeStoredAiGradingMetadata({
    status: 'graded',
    gradedAt,
    averageScore: params.grading.averageScore,
    correctCount: params.grading.correctCount,
    totalCount: params.grading.totalCount,
    results: params.grading.results,
  }) || {
    status: 'graded',
    gradedAt,
    averageScore: params.grading.averageScore,
    correctCount: params.grading.correctCount,
    totalCount: params.grading.totalCount,
    results: params.grading.results,
  };

  const payload: SealedAiAssignmentGradingPayload = {
    kind: AI_GRADING_TOKEN_KIND,
    uid: params.uid.trim(),
    classId: normalizedClassId,
    assignmentId: normalizedAssignmentId,
    questionIds,
    answersHash,
    aiGrading: storedGrading,
  };

  return sealToken(payload, now, params.ttlMs ?? AI_GRADING_TOKEN_TTL_MS);
}

/**
 * Mở và xác thực `gradingToken` khi học sinh nộp bài (`POST /api/submissions`).
 * Chỉ trả về điểm AI lấy TỪ TOKEN khi uid, classId, assignmentId, hạn dùng và mã băm câu trả lời đều khớp.
 * Token cũ không có `classId` (trước bản vá này, hạn 30 phút) sẽ bị từ chối như token khác lớp.
 * Mọi trường hợp thiếu/sai/hết hạn/bị sửa đều trả về `status: 'unverified'` không có điểm AI.
 */
export function verifyAiAssignmentGradingToken(params: {
  token: unknown;
  uid: string;
  classId: string;
  assignmentId: string;
  answers: Record<string, unknown>;
  now?: number;
}): VerifiedAiGradingResult {
  const now = params.now ?? Date.now();
  const nowIso = new Date(now).toISOString();

  if (typeof params.token !== 'string' || !params.token.trim()) {
    return {
      verified: false,
      reason: 'missing',
      aiGrading: buildUnverifiedAiGrading(nowIso),
    };
  }

  const opened = openToken<SealedAiAssignmentGradingPayload>(
    params.token.trim(),
    now,
    AI_GRADING_TOKEN_MAX_LEN
  );

  if (!opened || opened.kind !== AI_GRADING_TOKEN_KIND) {
    return {
      verified: false,
      reason: 'invalid_or_expired',
      aiGrading: buildUnverifiedAiGrading(nowIso),
    };
  }

  if (typeof opened.uid !== 'string' || opened.uid !== params.uid.trim()) {
    return {
      verified: false,
      reason: 'uid_mismatch',
      aiGrading: buildUnverifiedAiGrading(nowIso),
    };
  }

  const normalizedClassId = normalizeClassId(params.classId);
  if (
    !normalizedClassId ||
    typeof opened.classId !== 'string' ||
    opened.classId !== normalizedClassId
  ) {
    return {
      verified: false,
      reason: 'class_mismatch',
      aiGrading: buildUnverifiedAiGrading(nowIso),
    };
  }

  const normalizedAssignmentId = normalizeAssignmentId(params.assignmentId);
  if (typeof opened.assignmentId !== 'string' || opened.assignmentId !== normalizedAssignmentId) {
    return {
      verified: false,
      reason: 'assignment_mismatch',
      aiGrading: buildUnverifiedAiGrading(nowIso),
    };
  }

  if (
    !Array.isArray(opened.questionIds) ||
    typeof opened.answersHash !== 'string' ||
    !SHA256_HEX_RE.test(opened.answersHash)
  ) {
    return {
      verified: false,
      reason: 'invalid_payload',
      aiGrading: buildUnverifiedAiGrading(nowIso),
    };
  }

  const submittedEntries = extractSubmittedEssayAnswersForHash(
    params.answers,
    opened.questionIds.map((id) => String(id))
  );
  const submittedHash = computeGradedEssayAnswersHash(submittedEntries);

  const expectedBuf = Buffer.from(opened.answersHash, 'hex');
  const actualBuf = Buffer.from(submittedHash, 'hex');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return {
      verified: false,
      reason: 'answers_mismatch',
      aiGrading: buildUnverifiedAiGrading(nowIso),
    };
  }

  const sanitized = sanitizeStoredAiGradingMetadata(opened.aiGrading);
  if (!sanitized || sanitized.status !== 'graded') {
    return {
      verified: false,
      reason: 'invalid_payload',
      aiGrading: buildUnverifiedAiGrading(nowIso),
    };
  }

  return {
    verified: true,
    aiGrading: sanitized,
  };
}
