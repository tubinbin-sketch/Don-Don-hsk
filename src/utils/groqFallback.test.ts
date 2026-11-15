import assert from 'node:assert/strict';
import test from 'node:test';
import { groqModelChain, DEFAULT_GROQ_CHAT_MODELS, parseModelList } from '../../server/services/aiModelConfig';

test('chuỗi model Groq mặc định dùng được khi không đặt biến môi trường', () => {
  assert.deepEqual(groqModelChain('chat', {} as NodeJS.ProcessEnv), DEFAULT_GROQ_CHAT_MODELS);
});

test('biến môi trường thay được chuỗi model, kể cả tên có dấu gạch chéo', () => {
  const env = { GROQ_CHAT_MODELS: 'openai/gpt-oss-120b, llama-3.1-8b-instant' } as NodeJS.ProcessEnv;
  assert.deepEqual(groqModelChain('chat', env), ['openai/gpt-oss-120b', 'llama-3.1-8b-instant']);
});

test('model một-biến được thử trước danh sách', () => {
  const env = { GROQ_CHAT_MODEL: 'llama-3.1-8b-instant' } as NodeJS.ProcessEnv;
  assert.equal(groqModelChain('chat', env)[0], 'llama-3.1-8b-instant');
});

test('tên model có khoảng trắng hoặc đường dẫn lùi bị loại', () => {
  assert.deepEqual(parseModelList('bad model, ../etc/passwd, llama-3.1-8b-instant'), [
    'llama-3.1-8b-instant',
  ]);
});

test('chat và fast dùng hai chuỗi khác nhau', () => {
  const chat = groqModelChain('chat', {} as NodeJS.ProcessEnv);
  const fast = groqModelChain('fast', {} as NodeJS.ProcessEnv);
  assert.notDeepEqual(chat, fast);
  assert.equal(fast[0], 'llama-3.1-8b-instant');
});
