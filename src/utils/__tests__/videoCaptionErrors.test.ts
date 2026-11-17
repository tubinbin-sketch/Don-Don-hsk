import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCuesFromCustomTranscript,
  buildSocialVideoLessonFallback,
  buildYouTubeVideoLesson,
  distributeCueTimestamps,
  enrichSubtitleCuesLocally,
  generateSentencePinyinWithPinyinPro,
  parseVideoUrl,
  VideoCaptionError,
  YouTubeCaptionExtractor,
} from '../don_don_hsk_youtube_openquiz_engine';
import { tokenizeShadowSentenceWithHsk } from '../shadowingAdvancedEngine';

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
    videoDetails: {
      title: '今天我们在上海喝咖啡，学习最实用的日常汉语口语。',
      author: 'Mandarin Vlog',
      lengthSeconds: '60',
      shortDescription: '每天十分钟练习中文听力和发音，你的口语会越来越流利。',
    },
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

test('parseVideoUrl: nhận diện chuẩn mọi định dạng YouTube, Shorts (?si=...) và ID 11 ký tự', () => {
  const watch = parseVideoUrl('https://www.youtube.com/watch?v=9bZkp7q19f0&si=xyz123');
  assert.equal(watch?.platform, 'youtube');
  assert.equal(watch?.videoId, '9bZkp7q19f0');
  assert.equal(watch?.isShort, false);

  const shortLink = parseVideoUrl(
    'Xem video này nhé https://youtube.com/shorts/dQw4w9WgXcQ?si=AbCdEfGh123!'
  );
  assert.equal(shortLink?.platform, 'youtube');
  assert.equal(shortLink?.videoId, 'dQw4w9WgXcQ');
  assert.equal(shortLink?.isShort, true);

  const youtuBe = parseVideoUrl('https://youtu.be/3JZ_D3ELwOQ?si=share99');
  assert.equal(youtuBe?.platform, 'youtube');
  assert.equal(youtuBe?.videoId, '3JZ_D3ELwOQ');
});

test('parseVideoUrl: bóc tách link Douyin (抖音) và Xiaohongshu (小红书) lẫn trong văn bản chia sẻ điện thoại', () => {
  const douyinShare =
    '7.43 复制打开抖音，看看【今天在越南河内喝鸡蛋咖啡太幸福了！一起学中文吧】 https://v.douyin.com/iYAbCdEf/ 复制此链接，打开Dou音搜索，直接观看视频！';
  const parsedDy = parseVideoUrl(douyinShare);
  assert.ok(parsedDy);
  assert.equal(parsedDy.platform, 'douyin');
  assert.equal(parsedDy.videoId, 'dy_iYAbCdEf');
  assert.equal(parsedDy.normalizedUrl, 'https://v.douyin.com/iYAbCdEf/');
  assert.ok(parsedDy.extractedCaptionText?.includes('今天在越南河内喝鸡蛋咖啡太幸福了'));

  const douyinWeb = parseVideoUrl('https://www.douyin.com/video/7391827364551234567');
  assert.equal(douyinWeb?.platform, 'douyin');
  assert.equal(douyinWeb?.videoId, 'dy_7391827364551234567');

  const xhsShare =
    '小红书分享：一个人去上海旅行要花多少钱？学会这几句汉语就够了！ http://xhslink.com/a/987654xyz，复制本条信息打开【小红书】App查看精彩内容！';
  const parsedXhs = parseVideoUrl(xhsShare);
  assert.ok(parsedXhs);
  assert.equal(parsedXhs.platform, 'xiaohongshu');
  assert.equal(parsedXhs.videoId, 'xhs_987654xyz');
  assert.ok(parsedXhs.extractedCaptionText?.includes('一个人去上海旅行要花多少钱'));

  const xhsExplore = parseVideoUrl(
    'https://www.xiaohongshu.com/explore/66a1b2c3000000001e012345?xsec_token=abc'
  );
  assert.equal(xhsExplore?.platform, 'xiaohongshu');
  assert.equal(xhsExplore?.videoId, 'xhs_66a1b2c3000000001e012345');
});

test('phụ đề: chỉ chọn track tiếng Trung, không lấy track ngôn ngữ khác', () => {
  const tracks = YouTubeCaptionExtractor.extractCaptionTracksFromPlayer(
    playerJson([{ languageCode: 'en' }, { languageCode: 'vi' }])
  );
  assert.equal(YouTubeCaptionExtractor.pickBestChineseTrack(tracks), null);
});

test('phụ đề: chế độ strictCaptions=true báo lỗi rõ ràng khi YouTube chặn hoặc thiếu CC tiếng Trung', async () => {
  const restoreUnreachable = mockFetch((url) =>
    url.includes('sponsor.ajay.app') ? new Response('[]') : new Response('', { status: 403 })
  );
  try {
    await assert.rejects(
      buildYouTubeVideoLesson(VIDEO_ID, { strictCaptions: true }),
      (err: unknown) => {
        assert.ok(err instanceof VideoCaptionError);
        assert.equal(err.code, 'youtube_unreachable');
        return true;
      }
    );
  } finally {
    restoreUnreachable();
  }

  const restoreNoZh = mockFetch((url) => {
    if (url.includes('youtubei/v1/player')) {
      return new Response(JSON.stringify(playerJson([{ languageCode: 'en' }])));
    }
    return new Response('[]');
  });
  try {
    await assert.rejects(
      buildYouTubeVideoLesson(VIDEO_ID, { strictCaptions: true }),
      (err: unknown) => {
        assert.ok(err instanceof VideoCaptionError);
        assert.equal(err.code, 'no_chinese_captions');
        return true;
      }
    );
  } finally {
    restoreNoZh();
  }
});

test('distributeCueTimestamps: chia mốc thời gian (startMs/endMs và startTime/endTime) khớp với tổng thời lượng video', () => {
  const timed = distributeCueTimestamps(
    [
      { text: '今天我们去成都吃火锅。' },
      { text: '这里的麻辣火锅非常有名，味道特别香。' },
      { text: '你喜欢吃辣的还是不辣的？' },
    ],
    45
  );
  assert.equal(timed.length, 3);
  assert.equal(timed[0]?.startMs, 0);
  assert.equal(timed[0]?.startTime, 0);
  assert.equal(timed[2]?.endMs, 45000);
  assert.equal(timed[2]?.endTime, 45);
  assert.ok(timed[0]!.endMs === timed[1]!.startMs);
  assert.ok(timed[1]!.endMs === timed[2]!.startMs);
});

test('phụ đề: Bước 1 — lấy CC gốc của YouTube (kể cả tiếng Việt vi / asr khi không có zh) và dịch chuẩn từng câu sang tiếng Trung ("Có ai hẹn hò cùng em chưa?" -> "有人和你约会了吗？")', async () => {
  const vttVi = [
    'WEBVTT',
    '',
    '00:00:02.000 --> 00:00:06.500',
    'Có ai hẹn hò cùng em chưa?',
    '',
    '00:00:06.500 --> 00:00:11.000',
    'Anh nhớ em rất nhiều trong đêm mưa.',
  ].join('\n');

  const restore = mockFetch((url) => {
    if (url.includes('youtubei/v1/player')) {
      return new Response(
        JSON.stringify({
          playabilityStatus: { status: 'OK' },
          videoDetails: {
            title: 'CÓ AI HẸN HÒ CÙNG EM CHƯA - QUÂN A.P (Official MV)',
            author: 'Quân A.P Official',
            lengthSeconds: '240',
            shortDescription: 'Official Music Video by Quân A.P',
          },
          captions: {
            playerCaptionsTracklistRenderer: {
              captionTracks: [
                {
                  languageCode: 'vi',
                  kind: 'asr',
                  baseUrl: `https://www.youtube.com/api/timedtext?v=${VIDEO_ID}&lang=vi&kind=asr`,
                },
              ],
            },
          },
        })
      );
    }
    if (url.includes('timedtext')) {
      return new Response(vttVi);
    }
    return new Response('[]');
  });

  try {
    const lesson = await buildYouTubeVideoLesson(VIDEO_ID);
    assert.equal(lesson.videoId, VIDEO_ID);
    assert.equal(lesson.selectedTrack?.languageTag, 'vi');
    assert.equal(lesson.requiresSourceTrackTranslation, true);
    assert.equal(lesson.cues.length, 2);
    assert.equal(lesson.cues[0]?.startMs, 2000);
    assert.equal(lesson.cues[0]?.endMs, 6500);
    assert.equal(lesson.cues[0]?.text, '有人和你约会了吗？');
    assert.equal(lesson.cues[0]?.translationVi, 'Có ai hẹn hò cùng em chưa?');
    assert.ok(
      lesson.cues[0]?.pinyin?.toLowerCase().includes('yuē huì'),
      `Phải có Pinyin yuē huì cho 约会, nhận được: ${lesson.cues[0]?.pinyin}`
    );
    // Tuyệt đối không chứa bất kỳ câu mẫu tự bịa nào
    for (const cue of lesson.cues) {
      assert.equal(
        /前奏轻轻响起|音乐没有国界|注意歌词里的连读|大家好，欢迎来到今天的中文视频|今天我们一起来了解/.test(
          cue.text
        ),
        false,
        `Cấm tuyệt đối câu mẫu tự bịa: ${cue.text}`
      );
    }
  } finally {
    restore();
  }
});

test('phụ đề: Bước 2 & 3 — cấm tuyệt đối câu mẫu tự bịa; tách đúng câu thật từ metadata hoặc trả về requiresManualTranscript=true khi video không có lời thoại công khai', async () => {
  // Trường hợp 1: Video có câu tiếng Trung thật trong tiêu đề & mô tả
  const restoreWithChineseMeta = mockFetch((url) => {
    if (url.includes('youtubei/v1/player')) {
      return new Response(JSON.stringify(playerJson([])));
    }
    return new Response('[]');
  });
  try {
    const lesson = await buildYouTubeVideoLesson(VIDEO_ID);
    assert.equal(lesson.videoId, VIDEO_ID);
    assert.ok(lesson.cues.length >= 2);
    assert.equal(lesson.cues[0]?.startMs, 0);
    assert.equal(lesson.cues[lesson.cues.length - 1]?.endMs, 60000);
    for (const cue of lesson.cues) {
      assert.equal(
        /前奏轻轻响起|音乐没有国界|注意歌词里的连读|大家好，欢迎来到今天的中文视频|今天我们一起来了解/.test(
          cue.text
        ),
        false,
        `Không được chứa câu mẫu tự bịa: ${cue.text}`
      );
      assert.ok(cue.pinyin && cue.pinyin.trim().length > 0, `Thiếu Pinyin cho câu: ${cue.text}`);
      assert.ok(
        cue.translationVi && cue.translationVi.trim().length > 0,
        `Thiếu nghĩa tiếng Việt cho câu: ${cue.text}`
      );
    }
  } finally {
    restoreWithChineseMeta();
  }

  // Trường hợp 2: Video hoàn toàn không có CC và không có lời thoại trong metadata -> trả về cues=[] và requiresManualTranscript=true, tuyệt đối không bịa lời giả
  const restoreEmptyMeta = mockFetch((url) => {
    if (url.includes('youtubei/v1/player')) {
      return new Response(
        JSON.stringify({
          playabilityStatus: { status: 'OK' },
          videoDetails: {
            title: 'IMG_20261116_0001',
            author: 'User123',
            lengthSeconds: '45',
            shortDescription: '',
          },
        })
      );
    }
    return new Response('[]');
  });
  try {
    const emptyLesson = await buildYouTubeVideoLesson(VIDEO_ID);
    assert.equal(emptyLesson.cues.length, 0);
    assert.equal(emptyLesson.requiresManualTranscript, true);
  } finally {
    restoreEmptyMeta();
  }
});

test('phụ đề: tạo bài học hoàn chỉnh từ văn bản chia sẻ Douyin / Xiaohongshu và lời bài hát LRC / tiếng Việt tùy chỉnh', async () => {
  const douyinInput =
    '4.12 复制打开抖音，看看【今天去北京故宫看雪，风景真的太美了！大家冬天喜欢去哪里旅行？】 https://v.douyin.com/iYTest88/';
  const lesson = await buildYouTubeVideoLesson(douyinInput);
  assert.equal(lesson.platform, 'douyin');
  assert.equal(lesson.videoId, 'dy_iYTest88');
  assert.ok(lesson.cues.length >= 2);
  assert.ok(lesson.cues[0]?.text.includes('今天去北京故宫看雪'));

  const customCues = buildCuesFromCustomTranscript(
    '你好，我叫明明。\n我每天都在学习汉语，因为我想去中国留学。',
    { durationSec: 30 }
  );
  assert.ok(customCues.length >= 2);
  assert.equal(customCues[0]?.text, '你好，我叫明明。');
  assert.equal(customCues[customCues.length - 1]?.endMs, 30000);

  // Kiểm tra dán lời bài hát tiếng Việt hoặc LRC
  const lrcViCues = buildCuesFromCustomTranscript(
    '[00:05.00] Có ai hẹn hò cùng em chưa?\n[00:10.00] Anh vẫn đợi em dưới mưa.',
    { durationSec: 20 }
  );
  assert.equal(lrcViCues.length, 2);
  assert.equal(lrcViCues[0]?.startMs, 5000);
  assert.equal(lrcViCues[0]?.text, '有人和你约会了吗？');
  assert.equal(lrcViCues[0]?.translationVi, 'Có ai hẹn hò cùng em chưa?');

  const xhsLesson = buildSocialVideoLessonFallback({
    platform: 'xiaohongshu',
    videoId: 'xhs_demo1',
    sourceUrl: 'https://www.xiaohongshu.com/explore/demo1',
    title: '上海周末探店：最好喝的手冲咖啡',
    description: '这家咖啡店在静安寺附近，环境非常安静。周末我常常来这里看书学中文。',
    durationSec: 40,
  });
  assert.equal(xhsLesson.platform, 'xiaohongshu');
  assert.ok(xhsLesson.cues.length >= 3);
  assert.equal(xhsLesson.cues[xhsLesson.cues.length - 1]?.endMs, 40000);
});

test('phụ đề: có track tiếng Trung thì dùng đúng nội dung track đó và tự động điền Pinyin + nghĩa tiếng Việt', async () => {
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
    assert.ok(lesson.cues[0]?.pinyin?.toLowerCase().includes('nǐ'));
    assert.ok(lesson.cues[0]?.pinyin?.toLowerCase().includes('huān'));
    assert.ok(lesson.cues[0]?.translationVi && lesson.cues[0].translationVi.length > 0);
  } finally {
    restore();
  }
});

test('pinyin-pro: tự động sinh Pinyin đầy đủ 100% theo đúng ngữ cảnh từ ghép (音乐 -> yīn yuè, 快乐 -> kuài lè, 银行 -> yín háng)', () => {
  const sentence = '这段视频的主题是《华语音乐》，音乐让我觉得很快乐，我去银行工作。';
  const { fullPinyin, syllableArray } = generateSentencePinyinWithPinyinPro(sentence);

  const hanziCount = Array.from(sentence).filter((c) => /[\u3400-\u9fff]/.test(c)).length;
  assert.equal(syllableArray.length, hanziCount);
  assert.ok(fullPinyin.includes('yīn yuè'), `Phải sinh yīn yuè cho 音乐 nhưng nhận được: ${fullPinyin}`);
  assert.ok(fullPinyin.includes('kuài lè'), `Phải sinh kuài lè cho 快乐 nhưng nhận được: ${fullPinyin}`);
  assert.ok(fullPinyin.includes('yín háng'), `Phải sinh yín háng cho 银行 nhưng nhận được: ${fullPinyin}`);
  assert.ok(fullPinyin.includes('jué de'), `Phải sinh jué de cho 觉得 nhưng nhận được: ${fullPinyin}`);

  // Kiểm tra tokenizeShadowSentenceWithHsk: 100% từ chữ Hán đều có Pinyin đầy đủ, không bỏ sót chữ nào
  const { words } = tokenizeShadowSentenceWithHsk(sentence, '');
  const hanziWords = words.filter((w) => !w.isPunctuation);
  assert.ok(hanziWords.length > 0);
  for (const w of hanziWords) {
    assert.ok(w.pinyin && w.pinyin.trim().length > 0, `Từ "${w.hanzi}" bị thiếu Pinyin`);
    for (const ch of w.chars) {
      assert.ok(ch.pinyin && ch.pinyin.trim().length > 0, `Chữ "${ch.char}" bị thiếu Pinyin`);
    }
    if (w.hanzi === '音乐') {
      assert.equal(w.pinyin.replace(/\s+/g, ' ').toLowerCase(), 'yīn yuè');
    }
  }

  // Kiểm tra enrichSubtitleCuesLocally khi cue truyền vào bị thiếu Pinyin hoặc bị sai Pinyin rời rạc 1 chữ ("lè")
  const enriched = enrichSubtitleCuesLocally([
    {
      id: 'cue-0',
      index: 0,
      startMs: 0,
      endMs: 6000,
      text: '通过观察华语音乐与歌词故事的表达方式，我们可以理解这段内容的核心意思。',
      pinyin: 'lè',
      translationVi: '',
    },
  ]);
  assert.equal(enriched.length, 1);
  assert.ok(
    enriched[0]!.pinyin!.includes('yīn yuè'),
    `enrichSubtitleCuesLocally phải sửa Pinyin rời rạc "lè" thành cả câu đầy đủ có "yīn yuè", nhận được: ${enriched[0]?.pinyin}`
  );
  assert.ok(
    enriched[0]!.pinyin!.split(/\s+/).length >= 20,
    `Cột phụ đề bên phải phải có đầy đủ Pinyin cho toàn câu, nhận được: ${enriched[0]?.pinyin}`
  );
  assert.ok(
    enriched[0]!.translationVi &&
      enriched[0]!.translationVi.length > 5 &&
      !enriched[0]!.translationVi.includes('Từ vựng tiếng Trung trong ngữ cảnh câu'),
    `Phải tự động điền nghĩa tiếng Việt đầy đủ, nhận được: ${enriched[0]?.translationVi}`
  );
});


