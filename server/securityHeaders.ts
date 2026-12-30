/**
 * Content-Security-Policy cho Don Don HSK.
 *
 * Mỗi nguồn dưới đây ứng với một thứ ứng dụng thật sự dùng; thêm tính năng gọi
 * ra ngoài thì phải thêm nguồn ở đây (và chạy lại test để public/_headers và
 * vercel.json khớp theo).
 */
const DIRECTIVES: Array<[string, string[]]> = [
  ['default-src', ["'self'"]],
  // Mã của ứng dụng + Google Sign-In (apis.google.com) + reCAPTCHA Enterprise cho App Check.
  [
    'script-src',
    [
      "'self'",
      "'wasm-unsafe-eval'", // Local Chinese OCR in the worker. JS eval remains blocked.
      'https://apis.google.com',
      'https://www.gstatic.com',
      'https://www.google.com',
      'https://www.recaptcha.net',
    ],
  ],
  // React đặt style nội tuyến (thanh tiến độ, hiệu ứng), nên cần 'unsafe-inline' cho style.
  ['style-src', ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com']],
  ['font-src', ["'self'", 'data:', 'https://fonts.gstatic.com']],
  // Ảnh minh họa Wikipedia, ảnh bìa video YouTube, ảnh đại diện Google, SVG tự vẽ (data:), ảnh bài nộp (blob:).
  [
    'img-src',
    [
      "'self'",
      'data:',
      'blob:',
      'https://upload.wikimedia.org',
      'https://*.googleusercontent.com',
      'https://www.gstatic.com',
      'https://i.ytimg.com',
    ],
  ],
  // Bản ghi âm của người học phát lại từ blob:.
  ['media-src', ["'self'", 'blob:', 'data:']],
  // Firebase (Auth, Firestore, App Check), dữ liệu nét chữ jsDelivr, API ảnh Wikipedia.
  [
    'connect-src',
    [
      "'self'",
      'https://*.googleapis.com',
      'https://*.firebaseio.com',
      'wss://*.firebaseio.com',
      'https://www.google.com',
      'https://www.recaptcha.net',
      'https://cdn.jsdelivr.net',
      'https://zh.wikipedia.org',
      'https://commons.wikimedia.org',
      'https://*.sentry.io',
    ],
  ],
  // Cửa sổ đăng nhập Google của Firebase, khung reCAPTCHA, trình phát YouTube
  // và file đề PDF người dùng tự tải lên (blob:).
  [
    'frame-src',
    [
      "'self'",
      'blob:',
      'https://*.firebaseapp.com',
      'https://accounts.google.com',
      'https://www.google.com',
      'https://www.recaptcha.net',
      'https://www.youtube-nocookie.com',
      'https://www.youtube.com',
    ],
  ],
  // Service worker (PWA) và Web Worker tra từ.
  ['worker-src', ["'self'", 'blob:']],
  ['manifest-src', ["'self'"]],
  ['object-src', ["'none'"]],
  ['base-uri', ["'self'"]],
  ['form-action', ["'self'"]],
  ['frame-ancestors', ["'self'"]],
];

export const CONTENT_SECURITY_POLICY = DIRECTIVES.map(
  ([name, sources]) => `${name} ${sources.join(' ')}`
).join('; ');
