import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  askDonDonAssistant,
  parseQuickSlideInput,
  registerFirebaseTokenGetter,
} from './chineseEngine';

const prompt = 'Phân biệt 以前 và 以后 bằng hai câu ví dụ về giờ học, kèm pinyin và nghĩa tiếng Việt.';
const slide = parseQuickSlideInput('水', 1);
const ask = () => askDonDonAssistant('chat', prompt, slide);

test('Direct dictionary lookups still work offline, while open questions need a session', async (t) => {
  registerFirebaseTokenGetter(async () => null);
  const network = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected request'); });
  const dictionary = await askDonDonAssistant('chat', '交通', slide);
  assert.equal(dictionary.wordCard?.hanzi, '交通');
  assert.equal(dictionary.fallbackNotice, undefined);
  const guest = await ask();
  assert.match(guest.fallbackNotice || '', /đăng nhập/i);
  assert.equal(guest.fallbackAction, 'login');
  assert.equal(guest.replyText, '');
  assert.equal(guest.wordCard, undefined);
  assert.equal(network.mock.callCount(), 0);
});

test('Membership errors explain how to join and do not show the current slide or offer retries', async (t) => {
  registerFirebaseTokenGetter(async () => 'test-token');
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ code: 'AI_MEMBERSHIP_REQUIRED', error: 'internal detail' }, { status: 403 })
  );
  for (const mode of ['chat', 'conversation'] as const) {
    const reply = await askDonDonAssistant(mode, prompt, slide);
    assert.equal(reply.usedOfflineFallback, true);
    assert.match(reply.fallbackNotice || '', /mã lớp/i);
    assert.doesNotMatch(reply.fallbackNotice || '', /phản hồi chậm|internal detail/i);
    assert.equal(reply.fallbackAction, 'join');
    assert.equal(reply.replyText, '');
    assert.equal(reply.wordCard, undefined);
    assert.equal(reply.slidePayload, undefined);
    assert.equal(reply.examples, undefined);
  }
});

test('Assistant distinguishes authentication, authorization, quotas and transient failures', async (t) => {
  registerFirebaseTokenGetter(async () => 'test-token');
  const cases = [
    [401, 'auth/id-token-expired', /đăng nhập lại/i, 'login'],
    [401, 'APP_CHECK_FAILED', /xác minh/i, undefined],
    [403, '', /quyền/i, undefined],
    [429, 'AI_DAILY_LIMIT', /hôm nay/i, undefined],
    [429, 'AI_MINUTE_LIMIT', /phút/i, undefined],
    [503, '', /tạm thời/i, 'retry'],
    [504, '', /thời gian/i, 'retry'],
    [200, '', /phản hồi/i, 'retry'],
  ] as const;
  let response: Response;
  const network = t.mock.method(globalThis, 'fetch', async () => response);
  for (const [status, code, message, action] of cases) {
    response = Response.json({ code, error: 'internal detail' }, { status });
    const reply = await ask();
    assert.match(reply.fallbackNotice || '', message);
    assert.equal(reply.fallbackAction, action);
    assert.equal(reply.wordCard, undefined);
  }
  assert.equal(network.mock.callCount(), cases.length);
});

test('An AI answer has no unrelated local card and cannot be replayed for the next session', async (t) => {
  registerFirebaseTokenGetter(async () => 'test-token');
  const replyText = '上课以前，我看书。下课以后，我回家。';
  const network = t.mock.method(globalThis, 'fetch', async () => Response.json({ replyText }));
  const answer = await ask();
  assert.equal(answer.replyText, replyText);
  assert.equal(answer.usedOfflineFallback, false);
  assert.equal(answer.wordCard, undefined);
  assert.equal(answer.slidePayload, undefined);
  assert.equal(answer.chinesePhrase, '');
  assert.equal(answer.examples, undefined);
  registerFirebaseTokenGetter(async () => null);
  assert.equal((await ask()).fallbackAction, 'login');
  assert.equal(network.mock.callCount(), 1);
});
