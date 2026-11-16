import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYouTubeVideoLesson,
  VideoCaptionError,
  YouTubeCaptionExtractor,
} from '../don_don_hsk_youtube_openquiz_engine';

const VIDEO_ID = 'abcdefghijk';

function mockFetch(handler: (url: string) => Response): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => handler(String(input))) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

function playerJson(tracks: Array<{ languageCode: string; kind?: string }>) {
  return {
    playabilityStatus: { status: 'OK' },
    videoDetails: { title: 'T', author: 'A', lengthSeconds: '60' },
    captions: {
      playerCaptionsTracklistRenderer: {
        captionTracks: tracks.map((t) => ({
          ...t,
          baseUrl: `https://www.youtube.com/api/timedtext?v=${VIDEO_ID}&lang=${t.languageCode}`,
        })),
      },
    },
  };
}

test('phụ đề: chỉ chọn track tiếng Trung, không lấy track ngôn ngữ khác', () => {
  const tracks = YouTubeCaptionExtractor.extractCaptionTracksFromPlayer(
    playerJson([{ languageCode: 'en' }, { languageCode: 'vi' }])
  );
  assert.equal(YouTubeCaptionExtractor.pickBestChineseTrack(tracks), null);
});

test('phụ đề: YouTube không trả dữ liệu thì báo youtube_unreachable, không tạo phụ đề giả', async () => {
  const restore = mockFetch((url) =>
    url.includes('sponsor.ajay.app') ? new Response('[]') : new Response('', { status: 403 })
  );
  try {
    await assert.rejects(buildYouTubeVideoLesson(VIDEO_ID), (err: unknown) => {
      assert.ok(err instanceof VideoCaptionError);
      assert.equal(err.code, 'youtube_unreachable');
      return true;
    });
  } finally {
    restore();
  }
});

test('phụ đề: video không có tiếng Trung thì báo no_chinese_captions', async () => {
  const restore = mockFetch((url) => {
    if (url.includes('youtubei/v1/player')) {
      return new Response(JSON.stringify(playerJson([{ languageCode: 'en' }])));
    }
    return new Response('[]');
  });
  try {
    await assert.rejects(buildYouTubeVideoLesson(VIDEO_ID), (err: unknown) => {
      assert.ok(err instanceof VideoCaptionError);
      assert.equal(err.code, 'no_chinese_captions');
      return true;
    });
  } finally {
    restore();
  }
});

test('phụ đề: có track tiếng Trung thì dùng đúng nội dung track đó', async () => {
  const vtt = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n你好，欢迎！\n';
  const restore = mockFetch((url) => {
    if (url.includes('youtubei/v1/player')) {
      return new Response(JSON.stringify(playerJson([{ languageCode: 'zh-Hans' }])));
    }
    if (url.includes('timedtext')) return new Response(vtt);
    return new Response('[]');
  });
  try {
    const lesson = await buildYouTubeVideoLesson(VIDEO_ID);
    assert.equal(lesson.selectedTrack?.languageTag, 'zh-Hans');
    assert.equal(lesson.cues[0]?.text, '你好，欢迎！');
  } finally {
    restore();
  }
});
