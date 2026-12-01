import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAnthropicMessagesFromContents,
  callHybridAiModel,
  getAnthropicClient,
  setAnthropicCallOverrideForTesting,
  setGeminiCallOverrideForTesting,
} from '../../server';
import {
  invalidateAiProviderPauseCacheForTest,
  resetAiGatewayStateForTest,
} from '../../server/services/aiGatewayService';
import {
  createInMemoryServerStoreAdapter,
  setServerStoreAdapterForTest,
} from '../../server/services/storeAndGradingService';

describe('Gemini & Anthropic Claude (@anthropic-ai/sdk) Fallback and Parallel Execution', () => {
  const originalProviderMode = process.env.AI_PROVIDER_MODE;
  const originalAnthropicKey = process.env.ANTHROPIC_API_KEY;

  beforeEach(() => {
    // Keep the gateway off real Firestore: without credentials its gRPC client
    // rejects in the background and fails whichever test is running.
    setServerStoreAdapterForTest(createInMemoryServerStoreAdapter());
    invalidateAiProviderPauseCacheForTest();
    resetAiGatewayStateForTest();
    delete process.env.AI_PROVIDER_MODE;
    delete process.env.ANTHROPIC_API_KEY;
    setGeminiCallOverrideForTesting(null);
    setAnthropicCallOverrideForTesting(null);
  });

  afterEach(() => {
    if (originalProviderMode === undefined) {
      delete process.env.AI_PROVIDER_MODE;
    } else {
      process.env.AI_PROVIDER_MODE = originalProviderMode;
    }
    if (originalAnthropicKey === undefined) {
      delete process.env.ANTHROPIC_API_KEY;
    } else {
      process.env.ANTHROPIC_API_KEY = originalAnthropicKey;
    }
    setGeminiCallOverrideForTesting(null);
    setAnthropicCallOverrideForTesting(null);
    setServerStoreAdapterForTest(null);
  });

  it('converts Gemini contents (string and multi-turn chat history) into valid Anthropic messages', () => {
    const fromString = buildAnthropicMessagesFromContents('Xin chào 墩墩');
    assert.deepEqual(fromString, [{ role: 'user', content: 'Xin chào 墩墩' }]);

    const fromTurns = buildAnthropicMessagesFromContents([
      { role: 'model', parts: [{ text: 'Leading assistant turn should be skipped' }] },
      { role: 'user', parts: [{ text: 'Turn 1 user' }] },
      { role: 'user', parts: [{ text: 'Turn 1b user merged' }] },
      { role: 'model', parts: [{ text: 'Turn 2 assistant' }] },
      { role: 'user', parts: [{ text: 'Turn 3 final question' }] },
    ]);

    assert.deepEqual(fromTurns, [
      { role: 'user', content: 'Turn 1 user\n\nTurn 1b user merged' },
      { role: 'assistant', content: 'Turn 2 assistant' },
      { role: 'user', content: 'Turn 3 final question' },
    ]);
  });

  it('initializes Anthropic SDK client only when ANTHROPIC_API_KEY is set', () => {
    assert.equal(getAnthropicClient(), null);
    process.env.ANTHROPIC_API_KEY = 'sk-ant-api03-test-key-1234567890abcdef';
    const client = getAnthropicClient();
    assert.notEqual(client, null);
  });

  it('automatically falls back from Gemini to Claude in default fallback mode when Gemini fails', async () => {
    setGeminiCallOverrideForTesting(async () => {
      throw new Error('503 Service Unavailable: Gemini model overloaded');
    });
    setAnthropicCallOverrideForTesting(async () => ({
      response: { text: JSON.stringify({ pinyin: 'wēn nuǎn', meaning: 'ấm áp' }) },
      model: 'claude-3-5-haiku-latest',
    }));

    const result = await callHybridAiModel('fast', {
      contents: 'Phân tích từ 温暖',
    });

    assert.equal(result.provider, 'anthropic');
    assert.equal(result.model, 'claude-3-5-haiku-latest');
    assert.equal(JSON.parse(result.response.text || '{}').pinyin, 'wēn nuǎn');
  });

  it('prioritizes Claude and falls back to Gemini in anthropic-first mode', async () => {
    process.env.AI_PROVIDER_MODE = 'anthropic-first';

    setAnthropicCallOverrideForTesting(async () => {
      throw new Error('Anthropic rate limit exceeded');
    });
    setGeminiCallOverrideForTesting(async () => ({
      response: { text: JSON.stringify({ replyText: 'Phản hồi dự phòng từ Gemini' }) },
      model: 'gemini-3.8-flash',
    }));

    const result = await callHybridAiModel('chat', {
      contents: 'Giải thích ngữ pháp 把',
    });

    assert.equal(result.provider, 'gemini');
    assert.equal(result.model, 'gemini-3.8-flash');
    assert.equal(
      JSON.parse(result.response.text || '{}').replyText,
      'Phản hồi dự phòng từ Gemini'
    );
  });

  it('races Gemini and Claude concurrently in parallel mode and returns the fastest valid response', async () => {
    process.env.AI_PROVIDER_MODE = 'parallel';

    setGeminiCallOverrideForTesting(async () => {
      await new Promise((r) => setTimeout(r, 80));
      return {
        response: { text: JSON.stringify({ replyText: 'Gemini slower response' }) },
        model: 'gemini-3.8-flash',
      };
    });
    setAnthropicCallOverrideForTesting(async () => {
      await new Promise((r) => setTimeout(r, 10));
      return {
        response: { text: JSON.stringify({ replyText: 'Claude faster parallel response' }) },
        model: 'claude-sonnet-4-20250514',
      };
    });

    const result = await callHybridAiModel('chat', {
      contents: 'So sánh 温暖 và 暖和',
    });

    assert.equal(result.provider, 'anthropic');
    assert.equal(result.model, 'claude-sonnet-4-20250514');
    assert.equal(
      JSON.parse(result.response.text || '{}').replyText,
      'Claude faster parallel response'
    );
  });

  it('uses Gemini silently in every mode when ANTHROPIC_API_KEY is empty or a placeholder', async () => {
    const warnings: unknown[] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(args);
    };
    try {
      setGeminiCallOverrideForTesting(async () => ({
        response: { text: JSON.stringify({ replyText: 'Gemini mặc định' }) },
        model: 'gemini-3.8-flash',
      }));
      for (const key of [undefined, '', 'MY_ANTHROPIC_API_KEY', 'your-anthropic-key']) {
        if (key === undefined) delete process.env.ANTHROPIC_API_KEY;
        else process.env.ANTHROPIC_API_KEY = key;
        assert.equal(getAnthropicClient(), null, `key=${String(key)}`);
        for (const mode of ['fallback', 'anthropic-first', 'parallel']) {
          process.env.AI_PROVIDER_MODE = mode;
          const result = await callHybridAiModel('chat', { contents: 'Xin chào' });
          assert.equal(result.provider, 'gemini', `mode=${mode}`);
        }
      }
      assert.deepEqual(warnings, []);
    } finally {
      console.warn = originalWarn;
    }
  });
});
