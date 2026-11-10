// Vercel serverless entry: runs the same Express API as server.ts does on
// Cloud Run. Catch-all file routing means /api/hanzi/enrich, /api/binbin/chat,
// /api/classroom/... all reach this function with their real path.
// The web app itself is served as static files from dist/ (see vercel.json).
import { app, registerFinalErrorHandler, resolveVercelRequestPath } from '../dist-server/server.js';

// Unknown API paths answer with JSON (not Express's HTML page) so the client
// falls back cleanly to its offline dictionary and local class data.
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});
registerFinalErrorHandler(app);

export default function handler(req, res) {
  req.url = resolveVercelRequestPath(req.url);
  return app(req, res);
}
