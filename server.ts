import 'dotenv/config';
import { registerLearningRoutes } from './server/routes/learningRoutes';
import crypto from 'node:crypto';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { ROOT_DIR, sanitizeForLog } from './server/services/storeAndGradingService';
import {
  apiRateLimiter,
  logProductionAppCheckReadinessWarning,
} from './server/middleware/authAndRateLimitMiddleware';
import { registerClassroomRoutes } from './server/routes/classroomRoutes';
import {
  registerAiRoutes,
  registerHanziStaticAndHealthRoutes,
} from './server/routes/hanziAndAiRoutes';
import { registerYouTubeOpenQuizRoutes } from './server/routes/youtubeRoutes';
import {
  HSK_ANALYZE_PATH,
  HSK_UPLOAD_CHUNK_PATH,
  hskAnalyzeBodyParser,
  hskChunkBodyParser,
  registerHskExamRoutes,
} from './server/routes/hskExamRoutes';
import { registerTeacherPlatformRoutes } from './server/routes/teacherPlatformRoutes';
import {
  SHARED_EXAM_FILE_UPLOAD_PATH,
  registerSharedExamRoutes,
  sharedExamFileBodyParser,
} from './server/routes/sharedExamRoutes';
import { registerAdminRoutes } from './server/routes/adminRoutes';
import {
  PAYMENT_WEBHOOK_PATH,
  paymentWebhookRawBodyParser,
  registerSaasRoutes,
} from './server/routes/saasRoutes';

export * from './server/services/storeAndGradingService';
export * from './server/services/geminiAiService';
export * from './server/services/aiGatewayService';
export * from './server/services/adminAndAuditService';
export * from './server/services/saasBillingService';
export * from './server/middleware/authAndRateLimitMiddleware';
export * from './server/routes/hanziAndAiRoutes';
export * from './server/routes/youtubeRoutes';
export * from './server/routes/teacherPlatformRoutes';
export * from './server/routes/adminRoutes';
export * from './server/routes/saasRoutes';
export * from './server/vercelRequestPath';

import { CONTENT_SECURITY_POLICY } from './server/securityHeaders';
const __filename = fileURLToPath(import.meta.url);

export const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((req, res, next) => {
  const incomingId = typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : '';
  const requestId = /^[a-zA-Z0-9_-]{8,64}$/.test(incomingId) ? incomingId : crypto.randomUUID();
  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), geolocation=(), payment=(), usb=(), microphone=(self)'
  );
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    // Chỉ bật ở production: máy chủ dev của Vite cần script nội tuyến và WebSocket cho HMR.
    res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  }
  next();
});
// File đề HSK gửi lên để AI đọc lớn hơn 1 MB: đọc riêng trước bộ đọc chung.
app.use(HSK_ANALYZE_PATH, hskAnalyzeBodyParser);
app.use(HSK_UPLOAD_CHUNK_PATH, hskChunkBodyParser);
// Webhook thanh toán phải giữ nguyên raw Buffer để kiểm tra HMAC trước khi JSON.parse.
app.use(PAYMENT_WEBHOOK_PATH, paymentWebhookRawBodyParser);
// File đề HSK chung và file nghe gửi dạng nhị phân (tối đa 30 MB).
app.use(SHARED_EXAM_FILE_UPLOAD_PATH, sharedExamFileBodyParser);
app.use(express.json({ limit: '1mb' }));

// 1. Health check & self-hosted Hanzi stroke order static/API routes
registerHanziStaticAndHealthRoutes(app);

// 2. General /api rate-limiting middleware
app.use('/api', apiRateLimiter);

// 3. Classroom, teacher bootstrap, slot claim, and server-side grading routes
registerClassroomRoutes(app);
registerLearningRoutes(app);

// 4. Gemini AI vocabulary enrichment, suggestions, and BinBin pedagogical assistant routes
registerAiRoutes(app);

// 5. YouTube OpenQuiz video discovery, caption lesson builder, and AI speaking evaluation routes
registerYouTubeOpenQuizRoutes(app);

// 6. Đề cá nhân: AI đọc file đề HSK, tách đề và đọc đáp án
registerHskExamRoutes(app);

// 7. Teacher Platform workspace summary, archive, review/override grading, class notifications
registerTeacherPlatformRoutes(app);

// 7b. Đề HSK chung: giáo viên hoặc admin tải lên, file lưu riêng tư trên Vercel Blob
registerSharedExamRoutes(app);

// 8. Super Admin & Platform Management (server-verified RBAC + immutable audit logs)
registerAdminRoutes(app);

// 9. SaaS Plans, Subscriptions, HMAC Payment Webhook, and Real SaaS Metrics
registerSaasRoutes(app);

/**
 * Last-resort error handler: malformed JSON or an unexpected throw returns a
 * short JSON error instead of an HTML stack trace. Registered after every
 * route, both by startServer() and by the Vercel function (api/[...path].js).
 */
export function registerFinalErrorHandler(target: express.Express): void {
  target.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const status =
      (err as { type?: string })?.type === 'entity.parse.failed'
        ? 400
        : (err as { type?: string })?.type === 'entity.too.large'
        ? 413
        : 500;
    const requestId = (req as Request & { requestId?: string }).requestId || 'unknown';
    if (status === 500) {
      console.error(
        `[server] unhandled error [reqId=${requestId}] on ${req.method} ${req.path}:`,
        sanitizeForLog(err)
      );
    }
    res.status(status).json({
      error:
        status === 400
          ? 'Dữ liệu gửi lên không hợp lệ.'
          : status === 413
          ? 'Dữ liệu gửi lên quá lớn.'
          : 'Máy chủ gặp lỗi, vui lòng thử lại.',
      requestId,
    });
  });
}

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    logProductionAppCheckReadinessWarning();
  }
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(ROOT_DIR, 'dist');
    // Hashed build files never change, so browsers may keep them for a year.
    // index.html must always be revalidated so a new deploy is picked up.
    const HASHED_ASSET = /-[A-Za-z0-9_-]{8,}\.(?:js|mjs|css|woff2?)$/;
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders(res, filePath) {
          if (HASHED_ASSET.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found' });
        return;
      }
      // A missing build file (e.g. an old chunk after a redeploy) must 404,
      // not fall back to index.html, so the client can detect it and reload.
      if (req.path.startsWith('/assets/') || /\.[a-z0-9]{2,5}$/i.test(req.path)) {
        res.status(404).end();
        return;
      }
      res.set('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  registerFinalErrorHandler(app);

  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Don Don HSK server listening on http://0.0.0.0:${port}`);
  });

  // Cloud Run sends SIGTERM before stopping an instance: finish in-flight
  // requests instead of cutting them off.
  const shutdown = (signal: string) => {
    console.log(`[server] ${signal} received, closing`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 8000).unref();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => {
  console.error('[server] unhandled promise rejection', sanitizeForLog(reason));
});

if (
  process.argv[1] &&
  (path.resolve(process.argv[1]) === __filename ||
    path.basename(process.argv[1]) === 'server.ts' ||
    path.basename(process.argv[1]) === 'server.js')
) {
  startServer();
}
