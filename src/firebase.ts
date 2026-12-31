import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  getToken as getAppCheckToken,
  type AppCheck,
} from 'firebase/app-check';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInAnonymously,
  linkWithPopup,
  signOut,
  onAuthStateChanged,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseAppletConfig from '../firebase-applet-config.json';
import {
  INITIAL_VOCAB_SLIDES,
  type VocabSlide,
} from './data/chineseData';
import {
  AI_GRADE_ASSIGNMENT_TIMEOUT_MS,
  MAX_AI_GRADE_QUESTIONS,
  sanitizeAiGradeAssignmentResponse,
  sanitizeStoredAiGradingMetadata,
  type AiAssignmentGradingResult,
  type AiGradeAssignmentItemInput,
  type StoredAiGradingMetadata,
} from './utils/assignmentGrading';
import {
  ClassStudentRecord,
  generateRandomJoinCode,
  generateRandomStudentCode,
  registerFirebaseAppCheckGetter,
  registerFirebaseTokenGetter,
} from './utils/chineseEngine';
import { validateCustomClassCode } from './utils/classCodePolicy';
import {
  EMPTY_ASSIGNMENT,
  extractAssignmentAnswerKey,
  sanitizeAssignmentForPublic,
  type UploadedAssignmentPackage,
} from './utils/assignmentParser';
import {
  encodeFirestoreSrsWordId,
  type SrsWordRecord,
} from './utils/hskStudyHelpers';
export { encodeFirestoreSrsWordId };

const envConfig =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env
    : ({} as Record<string, string>);

function resolveValidDatabaseId(candidate?: string, fallback?: string): string {
  const cleanFallback = (fallback || '').trim();
  if (cleanFallback && !cleanFallback.includes('.')) {
    return cleanFallback;
  }
  const cleanCandidate = (candidate || '').trim();
  if (cleanCandidate && !cleanCandidate.includes('.')) {
    return cleanCandidate;
  }
  return '(default)';
}

export const firebaseConfig = {
  apiKey: firebaseAppletConfig.apiKey || envConfig.VITE_FIREBASE_API_KEY,
  authDomain: firebaseAppletConfig.authDomain || envConfig.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: firebaseAppletConfig.projectId || envConfig.VITE_FIREBASE_PROJECT_ID,
  storageBucket: firebaseAppletConfig.storageBucket || envConfig.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId:
    firebaseAppletConfig.messagingSenderId || envConfig.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: firebaseAppletConfig.appId || envConfig.VITE_FIREBASE_APP_ID,
  firestoreDatabaseId: resolveValidDatabaseId(
    envConfig.VITE_FIRESTORE_DATABASE_ID,
    (firebaseAppletConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId
  ),
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  if (typeof window !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        {
          experimentalAutoDetectLongPolling: true,
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      // Fallback if Firestore was already initialized in this tab
    }
  }
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

let appCheckInstance: AppCheck | null = null;
let runtimeAppCheckInitPromise: Promise<AppCheck | null> | null = null;

function isValidClientRecaptchaSiteKey(candidate: string): boolean {
  const clean = candidate.trim();
  return (
    clean.length >= 20 &&
    clean.toLowerCase() !== 'disabled' &&
    clean.toLowerCase() !== 'false' &&
    clean.toLowerCase() !== 'none'
  );
}

function tryInitAppCheckWithKey(siteKey: string): AppCheck | null {
  if (appCheckInstance) return appCheckInstance;
  if (typeof window === 'undefined' || !isValidClientRecaptchaSiteKey(siteKey)) {
    return null;
  }
  try {
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey.trim()),
      isTokenAutoRefreshEnabled: true,
    });
    return appCheckInstance;
  } catch {
    return appCheckInstance;
  }
}

if (typeof window !== 'undefined') {
  const bundledRecaptchaSiteKey = (
    envConfig.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY ||
    (firebaseAppletConfig as { recaptchaSiteKey?: string }).recaptchaSiteKey ||
    ''
  ).trim();
  if (isValidClientRecaptchaSiteKey(bundledRecaptchaSiteKey)) {
    tryInitAppCheckWithKey(bundledRecaptchaSiteKey);
  }
}

async function ensureAppCheckInitialized(): Promise<AppCheck | null> {
  if (appCheckInstance) return appCheckInstance;
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  if (!runtimeAppCheckInitPromise) {
    runtimeAppCheckInitPromise = (async () => {
      try {
        const res = await fetch('/api/public-config', {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { recaptchaEnterpriseSiteKey?: string };
        const runtimeKey = String(data?.recaptchaEnterpriseSiteKey || '').trim();
        if (isValidClientRecaptchaSiteKey(runtimeKey)) {
          return tryInitAppCheckWithKey(runtimeKey);
        }
      } catch {
        // Ignore network errors during runtime config check
      }
      return null;
    })().finally(() => {
      // A failed offline request must not disable App Check after reconnecting.
      runtimeAppCheckInitPromise = null;
    });
  }
  return runtimeAppCheckInitPromise;
}

let emulatorsConnected = false;
if (
  typeof window !== 'undefined' &&
  !emulatorsConnected &&
  envConfig.VITE_USE_FIREBASE_EMULATOR === 'true'
) {
  emulatorsConnected = true;
  try {
    connectAuthEmulator(
      auth,
      envConfig.VITE_FIREBASE_AUTH_EMULATOR_URL || 'http://127.0.0.1:9099',
      { disableWarnings: true }
    );
    connectFirestoreEmulator(
      db,
      envConfig.VITE_FIRESTORE_EMULATOR_HOST || '127.0.0.1',
      Number(envConfig.VITE_FIRESTORE_EMULATOR_PORT || 8080)
    );
  } catch {
    // Emulator already connected
  }
}

// Register Firebase ID Token & App Check Token providers for Gemini AI server routes (/api/hanzi/enrich, /api/hanzi/suggest, /api/binbin/chat)
registerFirebaseTokenGetter(async (forceRefresh = false) => {
  if (auth.currentUser) {
    return await auth.currentUser.getIdToken(Boolean(forceRefresh));
  }
  return null;
});

registerFirebaseAppCheckGetter(async () => {
  const instance = appCheckInstance || (await ensureAppCheckInitialized());
  if (!instance) return '';
  try {
    const appCheckTokenResult = await getAppCheckToken(instance, false);
    return appCheckTokenResult?.token || '';
  } catch {
    return '';
  }
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// (A start-up probe that read /test/connection used to run here on every page
// load. No rule allows that read, so it only produced a denied request; the
// SDK reports connectivity problems on real reads anyway.)
if (typeof window !== 'undefined' && (!firebaseConfig.apiKey || !firebaseConfig.projectId)) {
  console.warn('Firebase chưa được cấu hình: thiếu apiKey hoặc projectId.');
}

export interface ClassroomMetadata {
  id: string;
  teacherUid: string;
  teacherName?: string;
  name: string;
  hskLevel: string;
  joinCode: string;
  createdAt: string;
  updatedAt?: string;
}

export interface FirestoreSubmissionDoc {
  id: string;
  studentUid: string;
  studentCode?: string;
  studentName?: string;
  assignmentId: string;
  score: number;
  answers: Record<string, unknown>;
  aiGrading?: StoredAiGradingMetadata;
  submittedAt: string;
  status?: string;
  teacherComment?: string;
  teacherReviewedAt?: string;
}

export interface FirestoreLeaderboardDoc {
  studentUid: string;
  studentCode: string;
  name: string;
  hskLevel: string;
  score: number;
  timeSeconds: number;
  streak: number;
  updatedAt?: string;
}

/**
 * Returns Authorization header with current Firebase user's ID Token
 * and X-Firebase-AppCheck header (when App Check is configured) for server routes.
 * Pass `forceRefresh = true` to force `await user.getIdToken(true)` instead of cached token.
 */
export async function getFirebaseAuthHeaders(
  forceRefresh = false
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'X-Firebase-AppCheck': '',
  };
  try {
    if (auth.currentUser) {
      const token = await auth.currentUser.getIdToken(Boolean(forceRefresh));
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    if (forceRefresh && auth.currentUser) {
      try {
        const fallbackToken = await auth.currentUser.getIdToken(false);
        if (fallbackToken) {
          headers.Authorization = `Bearer ${fallbackToken}`;
        }
      } catch {
        // Ignore token refresh errors
      }
    }
  }

  const instance = appCheckInstance || (await ensureAppCheckInitialized());
  if (instance) {
    try {
      const appCheckTokenResult = await getAppCheckToken(instance, false);
      if (appCheckTokenResult?.token) {
        headers['X-Firebase-AppCheck'] = appCheckTokenResult.token;
      }
    } catch {
      // Ignore App Check token errors when not enforced
    }
  }

  return headers;
}

/**
 * Performs an authenticated `fetch` with Firebase Bearer & App Check headers.
 * If the server returns HTTP 401 (e.g., cached token expired or rotated),
 * automatically calls `await user.getIdToken(true)` (`forceRefresh = true`) and retries once.
 */
export async function authenticatedFetchWithTokenRetry(
  url: string,
  init: RequestInit = {},
  forceRefreshInitial = false
): Promise<Response> {
  const initialAuthHeaders = await getFirebaseAuthHeaders(forceRefreshInitial);
  const baseHeaders =
    init.headers && typeof init.headers === 'object' && !Array.isArray(init.headers)
      ? (init.headers as Record<string, string>)
      : {};

  let response = await fetch(url, {
    ...init,
    headers: {
      ...baseHeaders,
      ...initialAuthHeaders,
    },
  });

  if (response.status === 401 && auth.currentUser) {
    try {
      await auth.currentUser.getIdToken(true);
    } catch {
      // ignore
    }
    const refreshedAuthHeaders = await getFirebaseAuthHeaders(true);
    response = await fetch(url, {
      ...init,
      headers: {
        ...baseHeaders,
        ...refreshedAuthHeaders,
      },
    });
  }

  return response;
}

export function formatFirebaseAuthClientError(err: unknown): string {
  const code =
    typeof (err as { code?: unknown })?.code === 'string'
      ? String((err as { code: string }).code)
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');

  if (code === 'auth/popup-blocked' || rawMessage.includes('auth/popup-blocked')) {
    return 'Trình duyệt đã chặn cửa sổ đăng nhập Google (popup). Vui lòng cho phép mở popup trên thanh địa chỉ trình duyệt hoặc mở ứng dụng ở tab mới rồi bấm lại "Tiếp tục với Google".';
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    rawMessage.includes('auth/popup-closed-by-user') ||
    rawMessage.includes('auth/cancelled-popup-request')
  ) {
    return 'Cửa sổ đăng nhập Google đã đóng trước khi hoàn tất. Vui lòng bấm lại "Tiếp tục với Google".';
  }
  const accountMessages: Record<string, string> = {
    'auth/email-already-in-use': 'Email này đã có tài khoản. Hãy chuyển sang "Đăng nhập".',
    'auth/invalid-email': 'Email chưa đúng định dạng.',
    'auth/weak-password': 'Mật khẩu cần ít nhất 6 ký tự.',
    'auth/missing-password': 'Vui lòng nhập mật khẩu.',
    'auth/invalid-credential': 'Email hoặc mật khẩu không đúng.',
    'auth/wrong-password': 'Email hoặc mật khẩu không đúng.',
    'auth/user-not-found': 'Email hoặc mật khẩu không đúng.',
    'auth/user-disabled': 'Tài khoản này đã bị khóa.',
    'auth/too-many-requests': 'Bạn thử sai quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.',
    'auth/network-request-failed': 'Không kết nối được máy chủ đăng nhập. Kiểm tra mạng rồi thử lại.',
    'auth/operation-not-allowed':
      'Đăng nhập bằng email chưa được bật. Quản trị viên cần bật "Email/Password" trong Firebase Authentication → Sign-in method.',
  };
  if (accountMessages[code]) return accountMessages[code];

  if (code === 'auth/unauthorized-domain' || rawMessage.includes('auth/unauthorized-domain')) {
    return 'Tên miền hiện tại chưa được thêm vào Authorized Domains trong Firebase Authentication Console.';
  }
  if (
    rawMessage.includes('Unauthorized: Invalid or expired Firebase ID Token') ||
    code === 'auth/id-token-expired'
  ) {
    return 'Phiên xác thực Firebase vừa hết hạn hoặc đang làm mới. Vui lòng bấm lại "Tiếp tục với Google" để lấy token mới.';
  }
  return rawMessage || 'Không thể đăng nhập Google lúc này. Vui lòng thử lại.';
}

async function signInWithGooglePopupResilient(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const cred = await signInWithPopup(auth, provider);
    await cred.user.getIdToken(true);
    return cred.user;
  } catch (err) {
    const code =
      typeof (err as { code?: unknown })?.code === 'string'
        ? String((err as { code: string }).code)
        : '';

    // When running in an iframe (e.g., AI Studio preview), if a popup was blocked/cancelled
    // but the user already has a valid non-anonymous Google session in Firebase Auth, refresh & reuse it
    if (
      auth.currentUser &&
      !auth.currentUser.isAnonymous &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/operation-not-supported-in-this-environment')
    ) {
      await auth.currentUser.getIdToken(true);
      return auth.currentUser;
    }

    if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
      try {
        const fallbackProvider = new GoogleAuthProvider();
        const retryCred = await signInWithPopup(auth, fallbackProvider);
        await retryCred.user.getIdToken(true);
        return retryCred.user;
      } catch (retryErr) {
        throw new Error(formatFirebaseAuthClientError(retryErr));
      }
    }

    throw new Error(formatFirebaseAuthClientError(err));
  }
}

const ALLOWED_STUDENT_STATUSES = new Set([
  'Đã chấm tự động',
  'Đã chấm AI',
  'Đã duyệt',
  'Đang nộp bài',
  'Cần kèm thêm',
  'Chưa nộp',
]);

function normalizeStudentStatus(rawStatus: unknown, points: number): string {
  const s = String(rawStatus || '').trim();
  if (ALLOWED_STUDENT_STATUSES.has(s)) return s;
  return points > 0 ? 'Đã chấm tự động' : 'Chưa nộp';
}

/**
 * Teacher Google Sign-In via Firebase Auth Popup.
 * Calls server `/api/teachers/bootstrap` to verify `TEACHER_EMAIL_ALLOWLIST` and set custom claim `role = 'teacher'`,
 * refreshes the ID token so Firestore security rules recognize `request.auth.token.role == 'teacher'`,
 * and ensures at least one default class exists for the teacher.
 */
export async function signInTeacherWithGoogle(): Promise<{
  user: User;
  classroom: ClassroomMetadata;
  allClasses: ClassroomMetadata[];
}> {
  const user = await signInWithGooglePopupResilient();
  const displayName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Giáo viên Don Don'
  ).slice(0, 120);

  // Always force-refresh the token right after Google sign-in and auto-retry on 401
  const bootstrapRes = await authenticatedFetchWithTokenRetry(
    '/api/teachers/bootstrap',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ displayName }),
    },
    true
  );

  if (!bootstrapRes.ok) {
    let errMsg = `Máy chủ không xác thực được Giảng viên (mã lỗi ${bootstrapRes.status}). Tải lại trang rồi thử lại sau ít phút.`;
    try {
      const errData = await bootstrapRes.json();
      if (errData?.error) errMsg = String(errData.error);
    } catch {
      // ignore
    }
    throw new Error(formatFirebaseAuthClientError(new Error(errMsg)));
  }

  // Force token refresh so custom claim `role: 'teacher'` is immediately available to Firestore rules
  await user.getIdToken(true);

  let allClasses: ClassroomMetadata[] = [];
  try {
    allClasses = await fetchTeacherClasses(user.uid, displayName);
  } catch {
    const nowIso = new Date().toISOString();
    const fallbackClass: ClassroomMetadata = {
      id: `lop-hsk3-${user.uid.slice(0, 8).toLowerCase()}`,
      teacherUid: user.uid,
      teacherName: displayName,
      name: 'Lớp Don Don HSK',
      hskLevel: 'HSK 3',
      joinCode: generateRandomJoinCode('DD'),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    allClasses = [fallbackClass];
  }

  return {
    user,
    classroom: allClasses[0],
    allClasses,
  };
}

export async function fetchTeacherClasses(
  teacherUid: string,
  teacherDisplayName = 'Giáo viên Don Don'
): Promise<ClassroomMetadata[]> {
  const classesPath = 'classes';
  try {
    const q = query(collection(db, 'classes'), where('teacherUid', '==', teacherUid));
    const snap = await getDocs(q);
    const list: ClassroomMetadata[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Omit<ClassroomMetadata, 'id'>;
      list.push({
        ...data,
        id: docSnap.id,
      });
    });

    if (list.length > 0) {
      return list;
    }

    // Bootstrap a default class for this teacher using a random joinCode (never derived from uid)
    const classId = `lop-hsk3-${Date.now().toString(36)}`;
    const randomJoinCode = generateRandomJoinCode('DD');
    const nowIso = new Date().toISOString();
    const newClass: ClassroomMetadata = {
      id: classId,
      teacherUid,
      teacherName: teacherDisplayName.slice(0, 120),
      name: 'Lớp Don Don HSK',
      hskLevel: 'HSK 3',
      joinCode: randomJoinCode,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const initBatch = writeBatch(db);
    initBatch.set(doc(db, 'classes', classId), {
      teacherUid: newClass.teacherUid,
      teacherName: newClass.teacherName,
      name: newClass.name,
      hskLevel: newClass.hskLevel,
      joinCode: newClass.joinCode,
      createdAt: newClass.createdAt,
      updatedAt: newClass.updatedAt,
    });
    initBatch.set(doc(db, 'joinCodes', randomJoinCode), {
      classId,
      teacherUid,
      createdAt: nowIso,
    });
    await initBatch.commit();

    // Seed default vocabulary deck ONLY (do NOT auto-create Buổi 14 assignment; teacher chooses via "Thêm bài mẫu")
    await setDoc(doc(db, 'classes', classId, 'decks', 'main'), {
      id: 'main',
      title: 'Bộ từ vựng HSK 3.0 Trọng tâm',
      hskLevel: 'HSK 3',
      teacherUid,
      slides: INITIAL_VOCAB_SLIDES,
      updatedAt: nowIso,
    });

    return [newClass];
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, classesPath);
  }
}

export async function createNewTeacherClass(
  paramsOrName:
    | {
        teacherUid?: string;
        teacherName?: string;
        name: string;
        hskLevel: string;
        joinCode?: string;
      }
    | string,
  hskLevelArg = 'HSK 1–3'
): Promise<ClassroomMetadata> {
  const currentUser = auth.currentUser;
  const params =
    typeof paramsOrName === 'string'
      ? {
          teacherUid: currentUser?.uid || 'teacher',
          teacherName: currentUser?.displayName || 'Giáo viên HSK',
          name: paramsOrName,
          hskLevel: hskLevelArg,
        }
      : {
          teacherUid: paramsOrName.teacherUid || currentUser?.uid || 'teacher',
          teacherName: paramsOrName.teacherName || currentUser?.displayName || 'Giáo viên HSK',
          name: paramsOrName.name,
          hskLevel: paramsOrName.hskLevel || 'HSK 3',
          joinCode: paramsOrName.joinCode,
        };

  // Mã lớp giáo viên tự đặt cho lớp MỚI phải đủ mạnh; mã lớp hiện có của các
  // lớp cũ không bị ảnh hưởng. Không tự đặt thì hệ thống sinh mã ngẫu nhiên.
  const customJoinCode = params.joinCode?.trim();
  if (customJoinCode) {
    const validation = validateCustomClassCode(customJoinCode);
    if (!validation.ok) {
      throw new Error(validation.error);
    }
  }
  const candidateJoinCode = (customJoinCode || generateRandomJoinCode('HSK'))
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');

  const safeJoinCode = candidateJoinCode.slice(0, 32);

  const classId = `lop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const nowIso = new Date().toISOString();
  const metadata: ClassroomMetadata = {
    id: classId,
    teacherUid: params.teacherUid,
    teacherName: params.teacherName.slice(0, 120),
    name: params.name.trim().slice(0, 160),
    hskLevel: params.hskLevel.trim().slice(0, 40) || 'HSK 3',
    joinCode: safeJoinCode,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    const classBatch = writeBatch(db);
    classBatch.set(doc(db, 'classes', classId), {
      teacherUid: metadata.teacherUid,
      teacherName: metadata.teacherName,
      name: metadata.name,
      hskLevel: metadata.hskLevel,
      joinCode: metadata.joinCode,
      createdAt: metadata.createdAt,
      updatedAt: metadata.updatedAt,
    });
    classBatch.set(doc(db, 'joinCodes', safeJoinCode), {
      classId,
      teacherUid: metadata.teacherUid,
      createdAt: nowIso,
    });
    await classBatch.commit();

    await setDoc(doc(db, 'classes', classId, 'decks', 'main'), {
      id: 'main',
      title: `Bài giảng ${metadata.name}`,
      hskLevel: metadata.hskLevel,
      teacherUid: metadata.teacherUid,
      slides: INITIAL_VOCAB_SLIDES,
      updatedAt: nowIso,
    });

    return metadata;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `classes/${classId}`);
  }
}

/**
 * Student joins a class exclusively through the server (`POST /api/classes/join`).
 * The server verifies the Firebase ID token, checks `joinCodes/{joinCode}`, verifies the
 * teacher-issued `studentCode` slot is unclaimed, and writes `classes/{classId}/students/{uid}`.
 */
export async function joinClassAsStudent(params: {
  joinCode: string;
  studentCode?: string;
  useGooglePopup?: boolean;
}): Promise<{
  user: User;
  classroom: ClassroomMetadata;
  studentRecord: ClassStudentRecord;
}> {
  const cleanJoinCode = params.joinCode.trim().toUpperCase();
  const cleanStudentCode = (params.studentCode || '').trim().toUpperCase();

  if (!cleanJoinCode || cleanJoinCode.length < 6) {
    throw new Error('Vui lòng nhập Mã lớp hợp lệ (tối thiểu 6 ký tự) do Giảng viên cung cấp.');
  }

  let currentUser = auth.currentUser;
  if (params.useGooglePopup) {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    if (currentUser && currentUser.isAnonymous) {
      try {
        const linked = await linkWithPopup(currentUser, provider);
        currentUser = linked.user;
        await currentUser.getIdToken(true);
      } catch {
        currentUser = await signInWithGooglePopupResilient();
      }
    } else {
      currentUser = await signInWithGooglePopupResilient();
    }
  } else if (!currentUser) {
    try {
      const anonCred = await signInAnonymously(auth);
      currentUser = anonCred.user;
    } catch {
      currentUser = await signInWithGooglePopupResilient();
    }
  }

  if (!currentUser) {
    throw new Error('Không thể khởi tạo phiên xác thực Firebase cho học viên.');
  }

  const response = await authenticatedFetchWithTokenRetry(
    '/api/classes/join',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        joinCode: cleanJoinCode,
        studentCode: cleanStudentCode || undefined,
      }),
    },
    Boolean(params.useGooglePopup)
  );

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      formatFirebaseAuthClientError(
        new Error(
          String(
            payload?.error ||
              'Không thể tham gia lớp học. Vui lòng kiểm tra lại Mã lớp và Mã học sinh.'
          )
        )
      )
    );
  }

  return {
    user: currentUser,
    classroom: payload.classroom as ClassroomMetadata,
    studentRecord: payload.studentRecord as ClassStudentRecord,
  };
}

/**
 * Links an anonymous student account to Google via `linkWithPopup` so their UID,
 * SRS flashcards, and class progress are preserved across devices.
 */
export async function linkAnonymousStudentWithGoogle(): Promise<User> {
  const currentUser = auth.currentUser;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  if (!currentUser) {
    return await signInWithGooglePopupResilient();
  }

  if (!currentUser.isAnonymous) {
    await currentUser.getIdToken(true);
    return currentUser;
  }

  try {
    const linkedCred = await linkWithPopup(currentUser, provider);
    await linkedCred.user.getIdToken(true);
    return linkedCred.user;
  } catch (err) {
    throw new Error(formatFirebaseAuthClientError(err));
  }
}

/**
 * Teacher resets or re-issues a student's code slot (`POST /api/classes/:classId/students/:studentCode/reset-slot`)
 * so the student can bind a new device if they lost an unlinked anonymous session.
 */
export async function resetTeacherStudentSlotInFirestore(
  classId: string,
  studentCode: string,
  regenerateCode = true
): Promise<{ studentCode: string; slotId: string }> {
  const response = await authenticatedFetchWithTokenRetry(
    `/api/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(
      studentCode
    )}/reset-slot`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ regenerateCode }),
    }
  );

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      String(payload?.error || 'Không thể cấp lại mã học viên lúc này.')
    );
  }

  return {
    studentCode: String(payload.studentCode || studentCode),
    slotId: String(payload.slotId || ''),
  };
}

export async function signOutFirebaseUser(): Promise<void> {
  await signOut(auth);
}

/** Đăng ký tài khoản học viên tự học bằng email và mật khẩu (không cần mã lớp). */
export async function signUpWithEmail(params: {
  name: string;
  email: string;
  password: string;
}): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
  const name = params.name.replace(/\s+/g, ' ').trim();
  if (name) await updateProfile(cred.user, { displayName: name });
  await cred.user.getIdToken(true);
  return cred.user;
}

export async function signInWithEmail(params: { email: string; password: string }): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, params.email.trim(), params.password);
  return cred.user;
}

/** Đăng nhập Google cho tài khoản học viên thường (không mở quyền giáo viên). */
export async function signInLearnerWithGoogle(): Promise<User> {
  return signInWithGooglePopupResilient();
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function saveTeacherDeckToFirestore(
  classId: string,
  slidesOrTeacherUid: VocabSlide[] | string,
  maybeSlides?: VocabSlide[],
  title = 'Bộ từ vựng HSK 3.0 Trọng tâm'
): Promise<void> {
  const teacherUid =
    typeof slidesOrTeacherUid === 'string'
      ? slidesOrTeacherUid
      : auth.currentUser?.uid || 'teacher';
  const slides = Array.isArray(slidesOrTeacherUid)
    ? slidesOrTeacherUid
    : maybeSlides || [];
  const deckPath = `classes/${classId}/decks/main`;
  try {
    await setDoc(doc(db, 'classes', classId, 'decks', 'main'), {
      id: 'main',
      title: title.slice(0, 200),
      hskLevel: 'HSK 3',
      teacherUid,
      slides,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, deckPath);
  }
}

/**
 * Splits an assignment into:
 * 1. Sanitized public questions at `/classes/{classId}/assignments/{assignmentId}` (readable by class members)
 * 2. Confidential answer key at `/classes/{classId}/answerKeys/{assignmentId}` (readable ONLY by the class teacher & server)
 */
/** Remove every assignment (and its answer key) of a class. */
export async function deleteAllTeacherAssignmentsFromFirestore(classId: string): Promise<void> {
  const snap = await getDocs(collection(db, 'classes', classId, 'assignments'));
  await Promise.all(
    snap.docs.map(async (d) => {
      await deleteDoc(doc(db, 'classes', classId, 'answerKeys', d.id)).catch(() => {});
      await deleteDoc(d.ref);
    })
  );
}

export async function saveTeacherAssignmentToFirestore(
  classId: string,
  assignmentOrTeacherUid: UploadedAssignmentPackage | string,
  maybeAssignment?: UploadedAssignmentPackage
): Promise<void> {
  const teacherUid =
    typeof assignmentOrTeacherUid === 'string'
      ? assignmentOrTeacherUid
      : auth.currentUser?.uid || 'teacher';
  const assignment =
    typeof assignmentOrTeacherUid === 'string'
      ? maybeAssignment!
      : assignmentOrTeacherUid;
  if (!assignment) return;
  const assignmentId = assignment.id || 'default-assignment';
  const path = `classes/${classId}/assignments/${assignmentId}`;
  const nowIso = new Date().toISOString();

  const sanitizedAssignment = sanitizeAssignmentForPublic(assignment);
  const answerKey = extractAssignmentAnswerKey(assignment, teacherUid, 1);

  try {
    const assignRef = doc(db, 'classes', classId, 'assignments', assignmentId);
    const existingAssign = await getDoc(assignRef);
    const existingUploadedAt = existingAssign.exists()
      ? existingAssign.data()?.uploadedAt
      : undefined;
    const { uploadedAt: _ignoredUploadedAt, ...assignmentWithoutUploadedAt } =
      sanitizedAssignment;
    await setDoc(assignRef, {
      ...assignmentWithoutUploadedAt,
      ...(typeof existingUploadedAt === 'string'
        ? { uploadedAt: existingUploadedAt }
        : typeof _ignoredUploadedAt === 'string' && !existingAssign.exists()
          ? { uploadedAt: _ignoredUploadedAt }
          : {}),
      id: assignmentId,
      title: (assignment.sessionTitle || assignment.fileName || 'Bài tập HSK 3.0').slice(
        0,
        240
      ),
      teacherUid,
      updatedAt: nowIso,
    });

    await setDoc(doc(db, 'classes', classId, 'answerKeys', assignmentId), {
      ...answerKey,
      assignmentId,
      teacherUid,
      updatedAt: nowIso,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveTeacherStudentSlotToFirestore(
  classId: string,
  student: ClassStudentRecord
): Promise<void> {
  const cleanStudentCode =
    student.studentCode.trim().toUpperCase().slice(0, 40) ||
    generateRandomStudentCode('HV');
  const docId =
    student.id || `slot-${cleanStudentCode.toLowerCase().replace(/[^a-z0-9_-]/g, '')}`;
  const path = `classes/${classId}/students/${docId}`;
  const points = Number(student.totalPoints || 0);
  const studentRef = doc(db, 'classes', classId, 'students', docId);
  try {
    const existingSnap = await getDoc(studentRef);
    const existingJoinedAt = existingSnap.exists()
      ? existingSnap.data()?.joinedAt
      : undefined;
    const existingData = existingSnap.exists() ? existingSnap.data() : null;
    await setDoc(
      studentRef,
      {
        ...(existingData
          ? typeof existingData.studentUid === 'string'
            ? { studentUid: existingData.studentUid }
            : {}
          : {
              studentUid:
                student.id.startsWith('slot-') || student.id.startsWith('st-')
                  ? ''
                  : student.id,
            }),
        studentCode: cleanStudentCode,
        name: student.name.trim().slice(0, 120),
        hskLevel: (student.hskLevel || 'HSK 3').trim().slice(0, 40) || 'HSK 3',
        ...(typeof existingJoinedAt === 'string' && existingJoinedAt.trim()
          ? { joinedAt: existingJoinedAt }
          : !existingSnap.exists()
            ? { joinedAt: new Date().toISOString().slice(0, 10) }
            : {}),
        vocabScore: points > 0 ? (student.vocabScore || '').slice(0, 40) : '',
        writingScore: points > 0 ? (student.writingScore || '').slice(0, 40) : '',
        quizScore: points > 0 ? (student.quizScore || '').slice(0, 40) : '',
        totalPoints: Math.max(0, Math.min(100, points)),
        status: normalizeStudentStatus(points > 0 ? student.status : 'Chưa nộp', points),
        feedback: points > 0 ? (student.feedback || '').slice(0, 2000) : '',
        timeSeconds: points > 0 ? Math.max(0, Math.min(604800, Number(student.timeSeconds || 0))) : 0,
        streak: points > 0 ? Math.max(0, Math.min(3650, Number(student.streak || 0))) : 0,
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTeacherStudentSlotFromFirestore(
  classId: string,
  studentId: string,
  studentCode?: string
): Promise<void> {
  const path = `classes/${classId}/students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'classes', classId, 'students', studentId));
    if (studentCode) {
      const slotId = `slot-${studentCode.toLowerCase().replace(/[^a-z0-9_-]/g, '')}`;
      await deleteDoc(doc(db, 'classes', classId, 'students', slotId)).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface ServerSubmissionResponse {
  submissionId: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  attemptCount: number;
  maxAttempts: number;
  quizScore: string;
  vocabScore: string;
  writingScore: string;
  reviewWords: string[];
  status: 'Đã chấm tự động' | 'Cần kèm thêm';
  feedback: string;
  timeSeconds: number;
  streak: number;
}

/**
 * Notifies the server (`POST /api/assignments/start`) that the authenticated student
 * has begun working on `assignmentId` in `classId` so the server records an authoritative
 * `startedAtMs` timestamp for leaderboard ranking.
 */
export async function startStudentAssignmentOnServer(params: {
  classId: string;
  assignmentId: string;
}): Promise<{ ok: boolean; startedAtMs?: number }> {
  if (!params.classId || !params.assignmentId) {
    return { ok: false };
  }
  try {
    const response = await authenticatedFetchWithTokenRetry('/api/assignments/start', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        classId: params.classId,
        assignmentId: params.assignmentId,
      }),
    });
    if (!response.ok) {
      return { ok: false };
    }
    const payload = await response.json().catch(() => ({}));
    return {
      ok: true,
      startedAtMs: typeof payload?.startedAtMs === 'number' ? payload.startedAtMs : undefined,
    };
  } catch {
    return { ok: false };
  }
}

/**
 * Student submits an assignment through the server (`POST /api/submissions`).
 * The server verifies class membership, checks maxAttempts, grades against `answerKeys`,
 * computes server-authoritative elapsed `timeSeconds`, and writes `submissions/{assignmentId}_{uid}`,
 * `leaderboard/{uid}`, and `students/{uid}` inside a single atomic transaction.
 */
export async function submitStudentAssignmentToFirestore(params: {
  classId: string;
  studentUid: string;
  studentCode: string;
  studentName: string;
  hskLevel: string;
  assignmentId: string;
  score: number;
  answers: Record<string, unknown>;
  gradingToken?: string;
  timeSeconds?: number;
  streak?: number;
  learnedVocabCount?: number;
  totalVocabCount?: number;
  writingAccuracy?: number;
  quizCorrectCount?: number;
  quizTotalCount?: number;
  reviewWords?: string[];
}): Promise<ServerSubmissionResponse> {
  const response = await authenticatedFetchWithTokenRetry('/api/submissions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      classId: params.classId,
      assignmentId: params.assignmentId || 'default-assignment',
      answers: params.answers || {},
      ...(params.gradingToken ? { gradingToken: params.gradingToken } : {}),
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      String(payload?.error || 'Không thể nộp bài tập lên máy chủ lúc này.')
    );
  }

  return {
    submissionId: String(payload.submissionId || `${params.assignmentId}_${params.studentUid}`),
    score: Number(payload.score ?? params.score ?? 0),
    correctCount: Number(payload.correctCount ?? 0),
    totalQuestions: Number(payload.totalQuestions ?? 1),
    attemptCount: Number(payload.attemptCount ?? 1),
    maxAttempts: Number(payload.maxAttempts ?? 1),
    quizScore: String(payload.quizScore || ''),
    vocabScore: String(payload.vocabScore || ''),
    writingScore: String(payload.writingScore || ''),
    reviewWords: Array.isArray(payload.reviewWords) ? payload.reviewWords : [],
    status:
      payload.status === 'Cần kèm thêm' ? 'Cần kèm thêm' : 'Đã chấm tự động',
    feedback: String(payload.feedback || ''),
    timeSeconds: Number(payload.timeSeconds ?? 300),
    streak: Number(payload.streak ?? 1),
  };
}

/**
 * Teacher reviews/overrides a student's submission score and leaves a comment via
 * `POST /api/classes/:classId/submissions/:submissionId/review`.
 */
export async function reviewStudentSubmissionOnServer(params: {
  classId: string;
  submissionId: string;
  finalPoints: number;
  teacherComment: string;
}): Promise<{
  ok: true;
  submissionId: string;
  finalPoints: number;
  teacherComment: string;
  teacherReviewedAt: string;
}> {
  const response = await authenticatedFetchWithTokenRetry(
    `/api/classes/${encodeURIComponent(params.classId)}/submissions/${encodeURIComponent(
      params.submissionId
    )}/review`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        finalPoints: Math.max(0, Math.min(100, Math.round(params.finalPoints))),
        teacherComment: params.teacherComment.trim().slice(0, 1200),
      }),
    }
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      String(payload?.error || 'Không thể lưu kết quả duyệt bài lên máy chủ lúc này.')
    );
  }
  return {
    ok: true,
    submissionId: String(payload.submissionId || params.submissionId),
    finalPoints: Number(payload.finalPoints ?? params.finalPoints),
    teacherComment: String(payload.teacherComment ?? params.teacherComment),
    teacherReviewedAt: String(payload.teacherReviewedAt || new Date().toISOString()),
  };
}

/**
 * Sends up to 20 subjective/essay questions to `POST /api/ai/grade-assignment`
 * with an AbortController timeout. Never throws — returns `{ ok: false }` on failure
 * so assignment submission always continues safely.
 *
 * For an official class assignment the client sends only `questionId` and the
 * student's answer: the server reads the real prompt and sample sentence from
 * Firestore and returns a grading token bound to the class and assignment.
 * Without a real class (free practice/demo) the full items are sent for
 * feedback only and the server returns no token (`practice: true`), so the
 * result can never be recorded as an official assignment score.
 */
export async function gradeAssignmentSubjectiveViaAi(
  items: AiGradeAssignmentItemInput[],
  options?: { classId?: string; assignmentId?: string; timeoutMs?: number }
): Promise<
  | { ok: true; data: AiAssignmentGradingResult; gradingToken?: string; practice?: boolean }
  | { ok: false; error: string }
> {
  const capped = items.slice(0, MAX_AI_GRADE_QUESTIONS);
  if (capped.length === 0) {
    return {
      ok: true,
      data: { results: [], averageScore: 0, correctCount: 0, totalCount: 0 },
    };
  }

  const timeoutMs = options?.timeoutMs ?? AI_GRADE_ASSIGNMENT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const isOfficialClassAssignment = Boolean(
    options?.classId && !options.classId.startsWith('local-') && options?.assignmentId
  );
  const requestItems = isOfficialClassAssignment
    ? capped.map((item) => ({
        questionId: item.questionId,
        studentAnswer: item.studentAnswer,
      }))
    : capped;
  try {
    const response = await authenticatedFetchWithTokenRetry('/api/ai/grade-assignment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: requestItems,
        ...(options?.classId ? { classId: options.classId } : {}),
        ...(options?.assignmentId ? { assignmentId: options.assignmentId } : {}),
      }),
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload?.fallback === true || !Array.isArray(payload?.results)) {
      return {
        ok: false,
        error:
          typeof payload?.error === 'string' && payload.error.trim()
            ? payload.error.trim()
            : 'AI chưa chấm được',
      };
    }
    const gradingToken =
      typeof payload?.gradingToken === 'string' && payload.gradingToken.trim()
        ? payload.gradingToken.trim()
        : undefined;
    const sanitized = sanitizeAiGradeAssignmentResponse(payload, capped);
    return {
      ok: true,
      data: {
        ...sanitized,
        ...(gradingToken ? { gradingToken } : {}),
      },
      gradingToken,
      practice: payload?.practice === true,
    };
  } catch {
    return { ok: false, error: 'AI chưa chấm được' };
  } finally {
    clearTimeout(timer);
  }
}


/**
 * Saves a student's personal SRS flashcard progress and "đã thuộc" state to `/users/{studentUid}/srs/{wordId}`.
 */
export async function saveStudentSrsWordToFirestore(
  studentUid: string,
  wordId: string,
  hanziOrRecord:
    | string
    | (Partial<SrsWordRecord> & {
        hanzi?: string;
        pinyin?: string;
        meaning?: string;
        learned?: boolean;
      }),
  learnedArg?: boolean,
  srsRecordArg?: SrsWordRecord
): Promise<void> {
  if (!studentUid || !wordId) return;
  const cleanWordId = encodeFirestoreSrsWordId(wordId);
  if (!cleanWordId) return;
  const path = `users/${studentUid}/srs/${cleanWordId}`;
  const isObj = typeof hanziOrRecord === 'object' && hanziOrRecord !== null;
  const hanzi = isObj ? String(hanziOrRecord.hanzi || wordId) : String(hanziOrRecord || wordId);
  const learned = isObj ? Boolean(hanziOrRecord.learned) : Boolean(learnedArg);
  const rec: Record<string, unknown> = isObj
    ? (hanziOrRecord as Record<string, unknown>)
    : ((srsRecordArg as unknown as Record<string, unknown>) || {});

  const rating = typeof rec.rating === 'string' ? rec.rating : '';
  const defaultIntervalDays =
    rating === 'mastered' ? 4 : rating === 'good' ? 1 : learned ? 3 : 0;
  const defaultEaseFactor =
    rating === 'forgot' || rating === 'again'
      ? 1.3
      : rating === 'hard'
      ? 1.8
      : rating === 'mastered'
      ? 2.8
      : 2.5;

  try {
    await setDoc(
      doc(db, 'users', studentUid, 'srs', cleanWordId),
      {
        wordId: cleanWordId,
        hanzi: hanzi.slice(0, 40),
        learned,
        intervalDays: Number(rec.intervalDays ?? defaultIntervalDays),
        easeFactor: Number(rec.easeFactor ?? defaultEaseFactor),
        repetitions: Number(rec.repetitions ?? rec.reviewCount ?? (learned ? 1 : 0)),
        dueAt: Number(
          rec.nextReviewTimestamp ?? rec.nextReviewAt ?? rec.dueAt ?? Date.now()
        ),
        lastReviewedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToStudentSrs(
  studentUid: string,
  onUpdate: (
    srsMap: Record<
      string,
      {
        wordId: string;
        hanzi: string;
        learned: boolean;
        intervalDays: number;
        easeFactor: number;
        repetitions: number;
        dueAt: number;
      }
    >
  ) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users', studentUid, 'srs'),
    (snap) => {
      const map: Record<
        string,
        {
          wordId: string;
          hanzi: string;
          learned: boolean;
          intervalDays: number;
          easeFactor: number;
          repetitions: number;
          dueAt: number;
        }
      > = {};
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        map[docSnap.id] = {
          wordId: String(d.wordId || docSnap.id),
          hanzi: String(d.hanzi || ''),
          learned: Boolean(d.learned),
          intervalDays: Number(d.intervalDays || 0),
          easeFactor: Number(d.easeFactor || 2.5),
          repetitions: Number(d.repetitions || 0),
          dueAt: Number(d.dueAt ?? Date.now()),
        };
      });
      onUpdate(map);
    },
    (error) => {
      void error;
    }
  );
}

/**
 * Subscribes in real-time to a classroom's decks, assignments, leaderboard, and (for teachers) students & submissions.
 */
export function subscribeToClassroom(
  classIdOrParams:
    | string
    | {
        classId: string;
        isTeacher: boolean;
        currentUid: string;
        onDeckUpdate?: (slides: VocabSlide[]) => void;
        onAssignmentUpdate?: (assignment: UploadedAssignmentPackage) => void;
        onStudentsUpdate?: (students: ClassStudentRecord[]) => void;
        onLeaderboardUpdate?: (entries: FirestoreLeaderboardDoc[]) => void;
        onSubmissionsUpdate?: (submissions: FirestoreSubmissionDoc[]) => void;
      },
  roleArg?: 'teacher' | 'student',
  callbacksArg?: {
    onDeckSlides?: (slides: VocabSlide[]) => void;
    onAssignment?: (assignment: UploadedAssignmentPackage) => void;
    onStudentsRoster?: (students: ClassStudentRecord[]) => void;
    onLeaderboard?: (
      entries: Array<FirestoreLeaderboardDoc & { uid?: string }>
    ) => void;
    onSubmissions?: (submissions: FirestoreSubmissionDoc[]) => void;
  }
): Unsubscribe {
  const params =
    typeof classIdOrParams === 'string'
      ? {
          classId: classIdOrParams,
          isTeacher: roleArg === 'teacher',
          currentUid: auth.currentUser?.uid || '',
          onDeckUpdate: callbacksArg?.onDeckSlides,
          onAssignmentUpdate: callbacksArg?.onAssignment,
          onStudentsUpdate: callbacksArg?.onStudentsRoster,
          onSubmissionsUpdate: callbacksArg?.onSubmissions,
          onLeaderboardUpdate: callbacksArg?.onLeaderboard
            ? (entries: FirestoreLeaderboardDoc[]) =>
                callbacksArg.onLeaderboard!(
                  entries.map((e) => ({ ...e, uid: e.studentUid }))
                )
            : undefined,
        }
      : classIdOrParams;

  const unsubs: Unsubscribe[] = [];

  // 1. Decks listener
  unsubs.push(
    onSnapshot(
      collection(db, 'classes', params.classId, 'decks'),
      (snap) => {
        if (!snap.empty && params.onDeckUpdate) {
          const deckData = snap.docs[0].data();
          if (Array.isArray(deckData.slides) && deckData.slides.length > 0) {
            params.onDeckUpdate(deckData.slides as VocabSlide[]);
          }
        }
      },
      (err) => void err
    )
  );

  // 2. Assignments listener
  unsubs.push(
    onSnapshot(
      collection(db, 'classes', params.classId, 'assignments'),
      (snap) => {
        if (!params.onAssignmentUpdate) return;
        if (snap.empty) {
          // The teacher removed every assignment: students see an empty page.
          params.onAssignmentUpdate(EMPTY_ASSIGNMENT);
          return;
        }
        // Several assignments may exist; the most recently saved one is current.
        const latest = [...snap.docs].sort((a, b) =>
          String(b.data()?.updatedAt || '').localeCompare(String(a.data()?.updatedAt || ''))
        )[0];
        params.onAssignmentUpdate({
          ...(latest.data() as UploadedAssignmentPackage),
          id: latest.id,
        });
      },
      (err) => void err
    )
  );

  // 3. Leaderboard listener (sanitized public class summary)
  unsubs.push(
    onSnapshot(
      collection(db, 'classes', params.classId, 'leaderboard'),
      (snap) => {
        if (params.onLeaderboardUpdate) {
          const list: FirestoreLeaderboardDoc[] = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              studentUid: String(data.studentUid || d.id),
              studentCode: String(data.studentCode || ''),
              name: String(data.name || ''),
              hskLevel: String(data.hskLevel || 'HSK 3'),
              score: Number(data.score || 0),
              timeSeconds: Number(data.timeSeconds || 0),
              streak: Number(data.streak || 0),
              updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
            });
          });
          params.onLeaderboardUpdate(list);
        }
      },
      (err) => void err
    )
  );

  // 4. Students roster listener:
  // Teachers can list the full roster (`isClassTeacher`); students listen ONLY to their own document (`students/{uid}`).
  if (params.isTeacher) {
    unsubs.push(
      onSnapshot(
        collection(db, 'classes', params.classId, 'students'),
        (snap) => {
          if (params.onStudentsUpdate) {
            const byCode = new Map<string, ClassStudentRecord>();
            snap.forEach((d) => {
              const data = d.data();
              const code = String(data.studentCode || d.id).toUpperCase();
              const existing = byCode.get(code);
              if (!existing || (data.studentUid && d.id === data.studentUid)) {
                byCode.set(code, {
                  id: String(data.studentUid || d.id),
                  studentCode: code,
                  name: String(data.name || code),
                  hskLevel:
                    (data.hskLevel as ClassStudentRecord['hskLevel']) || 'HSK 3',
                  vocabScore: String(data.vocabScore ?? ''),
                  writingScore: String(data.writingScore ?? ''),
                  quizScore: String(data.quizScore ?? ''),
                  totalPoints: Number(data.totalPoints || 0),
                  status:
                    (data.status as ClassStudentRecord['status']) ||
                    'Chưa nộp',
                  feedback: String(data.feedback ?? ''),
                  timeSeconds: Number(data.timeSeconds || 0),
                  streak: Number(data.streak || 0),
                  lastSubmittedAt: data.lastSubmittedAt
                    ? String(data.lastSubmittedAt)
                    : undefined,
                });
              }
            });
            params.onStudentsUpdate(Array.from(byCode.values()));
          }
        },
        (err) => void err
      )
    );
  } else if (params.currentUid) {
    unsubs.push(
      onSnapshot(
        doc(db, 'classes', params.classId, 'students', params.currentUid),
        (docSnap) => {
          if (docSnap.exists() && params.onStudentsUpdate) {
            const data = docSnap.data();
            const code = String(data.studentCode || docSnap.id).toUpperCase();
            params.onStudentsUpdate([
              {
                id: docSnap.id,
                studentCode: code,
                name: String(data.name || code),
                hskLevel:
                  (data.hskLevel as ClassStudentRecord['hskLevel']) || 'HSK 3',
                vocabScore: String(data.vocabScore ?? ''),
                writingScore: String(data.writingScore ?? ''),
                quizScore: String(data.quizScore ?? ''),
                totalPoints: Number(data.totalPoints || 0),
                status:
                  (data.status as ClassStudentRecord['status']) || 'Chưa nộp',
                feedback: String(data.feedback ?? ''),
                timeSeconds: Number(data.timeSeconds || 0),
                streak: Number(data.streak || 0),
                lastSubmittedAt: data.lastSubmittedAt
                  ? String(data.lastSubmittedAt)
                  : undefined,
              },
            ]);
          }
        },
        (err) => void err
      )
    );
  }

  // 5. Submissions listener (Teacher reads all class submissions; Student reads only their own submissions)
  if (params.onSubmissionsUpdate && (params.isTeacher || params.currentUid)) {
    const subQuery = params.isTeacher
      ? collection(db, 'classes', params.classId, 'submissions')
      : query(
          collection(db, 'classes', params.classId, 'submissions'),
          where('studentUid', '==', params.currentUid)
        );

    unsubs.push(
      onSnapshot(
        subQuery,
        (snap) => {
          if (params.onSubmissionsUpdate) {
            const subs: FirestoreSubmissionDoc[] = [];
            snap.forEach((d) => {
              const data = d.data();
              subs.push({
                id: d.id,
                studentUid: String(data.studentUid || ''),
                studentCode: data.studentCode ? String(data.studentCode) : undefined,
                studentName: data.studentName ? String(data.studentName) : undefined,
                assignmentId: String(data.assignmentId || 'default-assignment'),
                score: Number(data.totalPoints ?? data.score ?? 0),
                answers: (data.answers as Record<string, unknown>) || {},
                aiGrading: sanitizeStoredAiGradingMetadata(data.aiGrading),
                submittedAt: String(data.submittedAt || ''),
                status: data.status ? String(data.status) : undefined,
                teacherComment: data.teacherComment ? String(data.teacherComment) : undefined,
                teacherReviewedAt: data.teacherReviewedAt ? String(data.teacherReviewedAt) : undefined,
              });
            });
            params.onSubmissionsUpdate(subs);
          }
        },
        (err) => void err
      )
    );
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

/**
 * Legacy JSON Data Migration Tool:
 * Parses a legacy JSON backup file and creates/updates the class, joinCode, student roster, vocabulary deck, and assignment in Firestore.
 */
export async function importLegacyBackupToFirestore(
  paramsOrBackupObj:
    | {
        rawJson: string;
        teacherUid: string;
        teacherName: string;
        targetClassId?: string;
      }
    | Record<string, unknown>,
  classNameOverride?: string
): Promise<{
  classId: string;
  joinCode: string;
  studentsCount: number;
  slidesCount: number;
  hasAssignment: boolean;
  importedStudents: number;
  importedSlides: number;
  classDoc: ClassroomMetadata;
}> {
  let parsed: Record<string, unknown>;
  let teacherUid = auth.currentUser?.uid || 'teacher';
  let teacherName = auth.currentUser?.displayName || 'Giáo viên HSK';
  let targetClassId: string | undefined;

  if (
    typeof paramsOrBackupObj === 'object' &&
    paramsOrBackupObj !== null &&
    typeof (paramsOrBackupObj as any).rawJson === 'string'
  ) {
    const p = paramsOrBackupObj as {
      rawJson: string;
      teacherUid: string;
      teacherName: string;
      targetClassId?: string;
    };
    teacherUid = p.teacherUid || teacherUid;
    teacherName = p.teacherName || teacherName;
    targetClassId = p.targetClassId;
    try {
      parsed = JSON.parse(p.rawJson);
    } catch {
      throw new Error('File JSON không đúng định dạng.');
    }
  } else {
    parsed = (paramsOrBackupObj as Record<string, unknown>) || {};
  }

  const nowIso = new Date().toISOString();
  const classId = targetClassId || `lop-migrated-${Date.now().toString(36)}`;
  const joinCode = generateRandomJoinCode('DD');
  const className = (
    classNameOverride || 'Lớp HSK 3.0 (Đã khôi phục từ JSON)'
  ).slice(0, 160);

  const slides: VocabSlide[] = Array.isArray(parsed.slides)
    ? (parsed.slides as VocabSlide[])
    : INITIAL_VOCAB_SLIDES;
  const students: ClassStudentRecord[] = Array.isArray(parsed.roster)
    ? (parsed.roster as ClassStudentRecord[])
    : Array.isArray(parsed.students)
    ? (parsed.students as ClassStudentRecord[])
    : [];
  const customAssignment = (parsed.assignment ||
    parsed.customAssignment) as UploadedAssignmentPackage | undefined;

  const batch = writeBatch(db);

  const classRef = doc(db, 'classes', classId);
  const existingClassSnap = await getDoc(classRef).catch(() => null);
  const existingClassData = existingClassSnap?.exists() ? existingClassSnap.data() : null;
  const effectiveJoinCode =
    typeof existingClassData?.joinCode === 'string' && existingClassData.joinCode.length >= 6
      ? existingClassData.joinCode
      : joinCode;

  const classDoc: ClassroomMetadata = {
    id: classId,
    teacherUid,
    teacherName: teacherName.slice(0, 120),
    name: className,
    hskLevel: 'HSK 3',
    joinCode: effectiveJoinCode,
    createdAt:
      typeof existingClassData?.createdAt === 'string' ? existingClassData.createdAt : nowIso,
    updatedAt: nowIso,
  };

  // 1. Ensure class document and joinCodes mapping exist
  batch.set(
    classRef,
    {
      teacherUid,
      teacherName: teacherName.slice(0, 120),
      name: className,
      hskLevel: 'HSK 3',
      joinCode: effectiveJoinCode,
      ...(existingClassData ? {} : { createdAt: nowIso }),
      updatedAt: nowIso,
    },
    { merge: true }
  );

  if (!existingClassData || effectiveJoinCode !== existingClassData.joinCode) {
    batch.set(doc(db, 'joinCodes', effectiveJoinCode), {
      classId,
      teacherUid,
      createdAt: nowIso,
    });
  }

  // 2. Write vocabulary slide deck
  batch.set(doc(db, 'classes', classId, 'decks', 'main'), {
    id: 'main',
    title: 'Bộ từ vựng HSK 3.0 (Khôi phục từ JSON)',
    hskLevel: 'HSK 3',
    teacherUid,
    slides,
    updatedAt: nowIso,
  });

  // 3. Write custom assignment (sanitized) + answerKey if present
  if (customAssignment && (customAssignment.sessionTitle || customAssignment.fileName)) {
    const assignId = customAssignment.id || 'default-assignment';
    const assignRef = doc(db, 'classes', classId, 'assignments', assignId);
    const existingAssignSnap = existingClassData
      ? await getDoc(assignRef).catch(() => null)
      : null;
    const existingUploadedAt = existingAssignSnap?.exists()
      ? existingAssignSnap.data()?.uploadedAt
      : undefined;
    const sanitized = sanitizeAssignmentForPublic(customAssignment);
    const { uploadedAt: rawUploadedAt, ...sanitizedWithoutUploadedAt } = sanitized;
    const answerKey = extractAssignmentAnswerKey(customAssignment, teacherUid, 1);

    batch.set(assignRef, {
      ...sanitizedWithoutUploadedAt,
      ...(typeof existingUploadedAt === 'string'
        ? { uploadedAt: existingUploadedAt }
        : typeof rawUploadedAt === 'string' && !existingAssignSnap?.exists()
          ? { uploadedAt: rawUploadedAt }
          : {}),
      id: assignId,
      title: (
        customAssignment.sessionTitle ||
        customAssignment.fileName ||
        'Bài tập HSK 3.0'
      ).slice(0, 240),
      teacherUid,
      updatedAt: nowIso,
    });

    batch.set(doc(db, 'classes', classId, 'answerKeys', assignId), {
      ...answerKey,
      assignmentId: assignId,
      teacherUid,
      updatedAt: nowIso,
    });
  }

  // 4. Write students with random codes if missing
  let studentsCount = 0;
  for (const st of students) {
    if (!st || !st.name) continue;
    const rawCode = String(st.studentCode || '').trim().toUpperCase();
    const cleanCode = (
      rawCode.length >= 6 ? rawCode : generateRandomStudentCode('HV')
    ).slice(0, 40);
    const slotId = `slot-${cleanCode.toLowerCase().replace(/[^a-z0-9_-]/g, '')}`;
    const slotRef = doc(db, 'classes', classId, 'students', slotId);
    const existingSlotSnap = existingClassData
      ? await getDoc(slotRef).catch(() => null)
      : null;
    const existingSlot = existingSlotSnap?.exists() ? existingSlotSnap.data() : null;
    const score = Math.max(
      0,
      Math.min(100, Number(st.totalPoints ?? (st as any).totalScore ?? 0))
    );

    batch.set(
      slotRef,
      {
        ...(existingSlot?.id !== undefined ? { id: existingSlot.id } : {}),
        ...(existingSlot
          ? typeof existingSlot.studentUid === 'string'
            ? { studentUid: existingSlot.studentUid }
            : {}
          : { studentUid: '' }),
        studentCode: cleanCode,
        name: String(st.name).trim().slice(0, 120),
        hskLevel: String(st.hskLevel || 'HSK 3').trim().slice(0, 40) || 'HSK 3',
        ...(typeof existingSlot?.joinedAt === 'string'
          ? { joinedAt: existingSlot.joinedAt }
          : !existingSlot
            ? { joinedAt: nowIso.slice(0, 10) }
            : {}),
        vocabScore: String(st.vocabScore ?? '').slice(0, 40),
        writingScore: String(st.writingScore ?? '').slice(0, 40),
        quizScore: String(st.quizScore ?? '').slice(0, 40),
        totalPoints: score,
        status: normalizeStudentStatus(st.status, score),
        feedback: String(st.feedback ?? '').slice(0, 2000),
        timeSeconds: Math.max(0, Math.min(604800, Number(st.timeSeconds || 0))),
        streak: Math.max(0, Math.min(3650, Number(st.streak || 0))),
      },
      { merge: Boolean(existingSlot) }
    );

    studentsCount++;
  }

  try {
    await batch.commit();
    return {
      classId,
      joinCode: effectiveJoinCode,
      studentsCount,
      slidesCount: slides.length,
      importedStudents: studentsCount,
      importedSlides: slides.length,
      classDoc,
      hasAssignment: Boolean(
        customAssignment?.sessionTitle || customAssignment?.fileName
      ),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `classes/${classId}`);
  }
}

export interface UserVideoLibraryDoc {
  videoId: string;
  studentUid?: string;
  title: string;
  titleVi?: string;
  channelName: string;
  thumbnail?: string;
  durationSec?: number;
  topic?: string;
  topicTag: string;
  hskLevel?: number;
  estimatedHskLevel: number;
  isShort: boolean;
  status: 'saved' | 'my-videos' | 'practicing' | 'completed';
  lastCueIndex: number;
  dictationScore?: number;
  dictationBestScore: number;
  shadowingBestScore: number;
  savedWordsCount?: number;
  updatedAt: string;
}

export async function upsertUserVideoLibraryFirestore(
  itemOrUid: UserVideoLibraryDoc | string,
  maybeItem?: Partial<UserVideoLibraryDoc>
): Promise<void> {
  const studentUid =
    typeof itemOrUid === 'string' ? itemOrUid : auth?.currentUser?.uid || '';
  const item = (typeof itemOrUid === 'string' ? maybeItem : itemOrUid) as
    | UserVideoLibraryDoc
    | undefined;
  if (!db || !studentUid || !item?.videoId) return;
  const path = `users/${studentUid}/videoLibrary/${item.videoId}`;
  const normalizedStatus =
    item.status === 'completed' || item.status === 'practicing'
      ? item.status
      : 'my-videos';
  try {
    await setDoc(
      doc(db, 'users', studentUid, 'videoLibrary', item.videoId),
      {
        videoId: String(item.videoId).slice(0, 24),
        studentUid: String(studentUid).slice(0, 128),
        title: String(item.title || '').slice(0, 200),
        titleVi: String(item.titleVi || item.title || '').slice(0, 200),
        channelName: String(item.channelName || '').slice(0, 120),
        topic: String(item.topicTag || item.topic || 'Education').slice(0, 40),
        hskLevel: Math.min(
          9,
          Math.max(1, Number(item.estimatedHskLevel ?? item.hskLevel) || 1)
        ),
        isShort: Boolean(item.isShort),
        status: normalizedStatus,
        lastCueIndex: Math.min(2000, Math.max(0, Number(item.lastCueIndex) || 0)),
        dictationScore: Math.min(
          100,
          Math.max(0, Number(item.dictationBestScore ?? item.dictationScore) || 0)
        ),
        shadowingBestScore: Math.min(
          100,
          Math.max(0, Number(item.shadowingBestScore) || 0)
        ),
        savedWordsCount: Math.min(500, Math.max(0, Number(item.savedWordsCount) || 0)),
        updatedAt: new Date().toISOString().slice(0, 40),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserVideoLibraryFirestore(
  explicitUid?: string
): Promise<UserVideoLibraryDoc[]> {
  const studentUid = explicitUid || auth?.currentUser?.uid || '';
  if (!db || !studentUid) return [];
  const path = `users/${studentUid}/videoLibrary`;
  try {
    const snap = await getDocs(collection(db, 'users', studentUid, 'videoLibrary'));
    return snap.docs.map((d) => {
      const raw = d.data() as Record<string, any>;
      return {
        videoId: String(raw.videoId || d.id),
        studentUid: String(raw.studentUid || studentUid),
        title: String(raw.title || ''),
        titleVi: String(raw.titleVi || raw.title || ''),
        channelName: String(raw.channelName || ''),
        thumbnail: `https://i.ytimg.com/vi/${raw.videoId || d.id}/hqdefault.jpg`,
        durationSec: Number(raw.durationSec || 45),
        topic: String(raw.topic || 'Education'),
        topicTag: String(raw.topicTag || raw.topic || 'Education'),
        hskLevel: Number(raw.hskLevel || 1),
        estimatedHskLevel: Number(raw.estimatedHskLevel || raw.hskLevel || 1),
        isShort: Boolean(raw.isShort),
        status:
          raw.status === 'my-videos'
            ? 'saved'
            : raw.status === 'completed' || raw.status === 'practicing'
            ? raw.status
            : 'saved',
        lastCueIndex: Number(raw.lastCueIndex || 0),
        dictationScore: Number(raw.dictationScore || 0),
        dictationBestScore: Number(raw.dictationBestScore ?? raw.dictationScore ?? 0),
        shadowingBestScore: Number(raw.shadowingBestScore || 0),
        savedWordsCount: Number(raw.savedWordsCount || 0),
        updatedAt: String(raw.updatedAt || new Date().toISOString()),
      } satisfies UserVideoLibraryDoc;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export interface UserDailyQuestDoc {
  dateKey: string;
  studentUid: string;
  streakDays: number;
  lastActiveDateKey: string;
  totalXp: number;
  xpEarnedToday: number;
  flashcardCount: number;
  writingCount: number;
  shadowingCount: number;
  completedQuestIds: string[];
  updatedAt: string;
}

export async function saveDailyQuestsToFirestore(
  questState: Omit<UserDailyQuestDoc, 'studentUid'>,
  explicitUid?: string
): Promise<void> {
  const studentUid = explicitUid || auth?.currentUser?.uid || '';
  if (!db || !studentUid || !questState?.dateKey) return;
  const dateKey = String(questState.dateKey).slice(0, 16);
  const path = `users/${studentUid}/dailyQuests/${dateKey}`;
  try {
    await setDoc(
      doc(db, 'users', studentUid, 'dailyQuests', dateKey),
      {
        dateKey,
        studentUid: String(studentUid).slice(0, 128),
        streakDays: Math.min(3650, Math.max(0, Number(questState.streakDays) || 0)),
        lastActiveDateKey: String(questState.lastActiveDateKey || dateKey).slice(0, 16),
        totalXp: Math.min(1000000, Math.max(0, Number(questState.totalXp) || 0)),
        xpEarnedToday: Math.min(50000, Math.max(0, Number(questState.xpEarnedToday) || 0)),
        flashcardCount: Math.min(5000, Math.max(0, Number(questState.flashcardCount) || 0)),
        writingCount: Math.min(5000, Math.max(0, Number(questState.writingCount) || 0)),
        shadowingCount: Math.min(5000, Math.max(0, Number(questState.shadowingCount) || 0)),
        completedQuestIds: Array.isArray(questState.completedQuestIds)
          ? questState.completedQuestIds.slice(0, 10).map((id) => String(id).slice(0, 32))
          : [],
        updatedAt: new Date().toISOString().slice(0, 40),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchDailyQuestsFromFirestore(
  dateKey: string,
  explicitUid?: string
): Promise<UserDailyQuestDoc | null> {
  const studentUid = explicitUid || auth?.currentUser?.uid || '';
  if (!db || !studentUid || !dateKey) return null;
  const cleanDateKey = String(dateKey).slice(0, 16);
  const path = `users/${studentUid}/dailyQuests/${cleanDateKey}`;
  try {
    const snap = await getDoc(doc(db, 'users', studentUid, 'dailyQuests', cleanDateKey));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, any>;
    return {
      dateKey: String(raw.dateKey || cleanDateKey),
      studentUid: String(raw.studentUid || studentUid),
      streakDays: Number(raw.streakDays || 0),
      lastActiveDateKey: String(raw.lastActiveDateKey || ''),
      totalXp: Number(raw.totalXp || 0),
      xpEarnedToday: Number(raw.xpEarnedToday || 0),
      flashcardCount: Number(raw.flashcardCount || 0),
      writingCount: Number(raw.writingCount || 0),
      shadowingCount: Number(raw.shadowingCount || 0),
      completedQuestIds: Array.isArray(raw.completedQuestIds)
        ? raw.completedQuestIds.map((x: unknown) => String(x))
        : [],
      updatedAt: String(raw.updatedAt || new Date().toISOString()),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

export { onAuthStateChanged, type User };



