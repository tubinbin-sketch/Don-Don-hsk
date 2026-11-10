// Vercel serverless entry: runs the same Express API as server.ts on Cloud Run.
// vercel.json rewrites /api/* and /healthz here; the web app itself is served
// as static files from dist/. The bundle in dist-server/ is produced by
// `npm run build` (vite build && build:server) before this function is packaged.
import { app, registerFinalErrorHandler } from '../dist-server/server.js';

// Unknown API paths answer with JSON (not Express's HTML page) so the client
// falls back cleanly, then the shared last-resort error handler.
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});
registerFinalErrorHandler(app);

export default app;
