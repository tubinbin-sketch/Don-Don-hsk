// /healthz is rewritten here (vercel.json) so the health check works at the
// same path as on Cloud Run.
import { app } from '../dist-server/server.js';

export default function handler(req, res) {
  req.url = '/healthz';
  return app(req, res);
}
