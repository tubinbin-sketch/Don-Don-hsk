import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveVercelRequestPath } from '../../server/vercelRequestPath';

test('keeps a real API path untouched', () => {
  assert.equal(resolveVercelRequestPath('/api/hanzi/enrich'), '/api/hanzi/enrich');
  assert.equal(
    resolveVercelRequestPath('/api/classroom/slot?code=ABC12'),
    '/api/classroom/slot?code=ABC12'
  );
  assert.equal(resolveVercelRequestPath('/healthz'), '/healthz');
});

test('drops the catch-all routing parameter but keeps the real path', () => {
  assert.equal(
    resolveVercelRequestPath('/api/hanzi/char/%E6%9A%96?path=hanzi&path=char&path=%E6%9A%96'),
    '/api/hanzi/char/%E6%9A%96'
  );
});

test('rebuilds the path when the function only sees its own route', () => {
  assert.equal(
    resolveVercelRequestPath('/api/index?path=hanzi&path=enrich'),
    '/api/hanzi/enrich'
  );
  assert.equal(
    resolveVercelRequestPath('/api/[...path]?path=binbin&path=chat'),
    '/api/binbin/chat'
  );
  assert.equal(
    resolveVercelRequestPath('/api/index?path=classroom&path=slot&code=ABC12'),
    '/api/classroom/slot?code=ABC12'
  );
});

test('falls back to the given path when there is nothing to rebuild from', () => {
  assert.equal(resolveVercelRequestPath('/api/index'), '/api/index');
  assert.equal(resolveVercelRequestPath(undefined), '/');
});
