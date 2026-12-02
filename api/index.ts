import type { IncomingMessage, ServerResponse } from 'node:http';
import { createFacegramApp } from '../server/app.js';

const app = createFacegramApp();

function restoreOriginalApiUrl(req: IncomingMessage): void {
  const rawUrl = req.url || '/api';
  const parsed = new URL(rawUrl, 'http://localhost');
  const vercelPath = parsed.searchParams.get('__vercel_path');

  if (vercelPath) {
    parsed.searchParams.delete('__vercel_path');
    const qs = parsed.searchParams.toString();
    req.url = qs ? `${vercelPath}?${qs}` : vercelPath;
    return;
  }

  const originalUri = req.headers['x-vercel-original-uri'];
  if (
    typeof originalUri === 'string' &&
    originalUri.startsWith('/api/') &&
    (parsed.pathname === '/api' || parsed.pathname === '/api/index')
  ) {
    req.url = originalUri;
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  restoreOriginalApiUrl(req);
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
