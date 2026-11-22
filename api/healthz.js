// /healthz is rewritten here (vercel.json) so the health check works at the
// same path as on Cloud Run.
import { app } from '../dist-server/server.js';

export default function handler(req, res) {
  const rawUrl = typeof req.url === 'string' ? req.url : '';
  const qIndex = rawUrl.indexOf('?');
  const querySuffix = qIndex >= 0 ? rawUrl.slice(qIndex) : '';
  req.url = `/api/healthz${querySuffix}`;
  return app(req, res);
}
