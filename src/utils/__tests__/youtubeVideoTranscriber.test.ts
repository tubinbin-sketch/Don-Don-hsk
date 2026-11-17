import test from 'node:test';
import assert from 'node:assert/strict';
import { setGeminiCallOverrideForTesting } from '../../../server/services/geminiAiService';
import {
  MAX_TRANSCRIBE_DURATION_SEC,
  sanitizeTranscription,
  transcribeYouTubeVideoWithGemini,
} from '../../../server/services/youtubeVideoTranscriber';

const VIDEO_ID = 'abcdefghijk';

test('chép video: gửi link YouTube cho Gemini và giữ mốc thời gian thật', async () => {
  let sentParams: Record<string, any> | null = null;
  setGeminiCallOverrideForTesting(async (_task, params) => {
    sentParams = params;
    return {
      model: 'mock',
      response: {
        text: JSON.stringify({
          spokenLanguage: 'en',
          cues: [
            { startTime: 1.2, endTime: 3.5, text: '你好，朋友们。', sourceText: 'Hello, friends.', translationVi: 'Xin chào các bạn.' },
            { startTime: '00:04', endTime: '00:06.5', text: '今天我们去北京。', sourceText: 'Today we go to Beijing.', translationVi: 'Hôm nay chúng ta đi Bắc Kinh.' },
          ],
        }),
      },
    };
  });
  try {
    const result = await transcribeYouTubeVideoWithGemini({ videoId: VIDEO_ID, durationSec: 30 });
    const parts = sentParams!.contents[0].parts;
    assert.equal(parts[0].fileData.fileUri, `https://www.youtube.com/watch?v=${VIDEO_ID}`);
    assert.equal(result?.spokenLanguage, 'en');
    assert.equal(result?.cues.length, 2);
    assert.deepEqual(
      result?.cues.map((c) => [c.startTime, c.endTime]),
      [[1.2, 3.5], [4, 6.5]]
    );
    assert.equal(result?.cues[1].sourceText, 'Today we go to Beijing.');
  } finally {
    setGeminiCallOverrideForTesting(null);
  }
});

test('chép video: video quá dài thì không gọi Gemini', async () => {
  let called = false;
  setGeminiCallOverrideForTesting(async () => {
    called = true;
    return { model: 'mock', response: { text: '{}' } };
  });
  try {
    const result = await transcribeYouTubeVideoWithGemini({
      videoId: VIDEO_ID,
      durationSec: MAX_TRANSCRIBE_DURATION_SEC + 1,
    });
    assert.equal(result, null);
    assert.equal(called, false);
  } finally {
    setGeminiCallOverrideForTesting(null);
  }
});

test('chép video: Gemini lỗi hoặc video không có lời thì trả null, không tạo câu giả', async () => {
  setGeminiCallOverrideForTesting(async () => {
    throw new Error('video unavailable');
  });
  try {
    assert.equal(await transcribeYouTubeVideoWithGemini({ videoId: VIDEO_ID }), null);
  } finally {
    setGeminiCallOverrideForTesting(null);
  }
  assert.equal(sanitizeTranscription({ spokenLanguage: 'zh', cues: [] }), null);
});

test('chép video: bỏ câu không có chữ Hán và câu có mốc thời gian lùi', () => {
  const result = sanitizeTranscription({
    cues: [
      { startTime: 0, endTime: 2, text: '我们开始吧。' },
      { startTime: 2, endTime: 3, text: 'Only English' },
      { startTime: 3, endTime: 4, text: '第二句。' },
      { startTime: 1, endTime: 2, text: '时间倒退。' },
      { startTime: 5, endTime: 4, text: '结束时间错了。' },
    ],
  });
  assert.deepEqual(
    result?.cues.map((c) => [c.text, c.startTime, c.endTime]),
    [
      ['我们开始吧。', 0, 2],
      ['第二句。', 3, 4],
      ['结束时间错了。', 5, 7],
    ]
  );
});

test('chép video: còn quá ít thời gian của yêu cầu thì không gọi Gemini', async () => {
  let called = false;
  setGeminiCallOverrideForTesting(async () => {
    called = true;
    return { model: 'mock', response: { text: '{}' } };
  });
  try {
    assert.equal(await transcribeYouTubeVideoWithGemini({ videoId: VIDEO_ID, timeoutMs: 5_000 }), null);
    assert.equal(called, false);
  } finally {
    setGeminiCallOverrideForTesting(null);
  }
});
