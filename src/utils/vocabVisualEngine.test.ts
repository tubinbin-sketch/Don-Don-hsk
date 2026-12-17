import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildContextualImagePrompt,
  buildSafeContextualSvgDataUrl,
  inferSemanticArchetype,
  resolveSemanticVisualProfile,
} from './vocabVisualEngine';
import { INITIAL_VOCAB_SLIDES } from '../data/chineseData';
import { PICTURE_WORDS, PICTURE_TOPICS, pictureByWord } from '../data/pictureWords';

test('Auto Semantic Vocabulary Visual Engine maps family and people words to family_home and friends_community', () => {
  const jiaTing = resolveSemanticVisualProfile('家庭', 'gia đình, mái ấm', 'jiā tíng');
  assert.equal(jiaTing.archetype, 'family_home');
  assert.ok(jiaTing.photoUrls.length >= 1);
  assert.ok(jiaTing.sceneCaptionVi.includes('Gia đình'));
  assert.ok(
    jiaTing.photoUrls.every(
      (u) => u.startsWith('/illustrations/')
    )
  );

  const fuMu = resolveSemanticVisualProfile('父母', 'cha mẹ', 'fù mǔ');
  assert.equal(fuMu.archetype, 'family_home');

  const zanMen = resolveSemanticVisualProfile('咱们', 'chúng ta', 'zán men');
  assert.equal(zanMen.archetype, 'friends_community');
});

test('Auto Semantic Vocabulary Visual Engine maps appliances, tech, food, transport, and medical words accurately', () => {
  assert.equal(inferSemanticArchetype('空调', 'điều hòa'), 'appliance_ac');
  assert.equal(inferSemanticArchetype('洗衣机', 'máy giặt'), 'appliance_washer');
  assert.equal(inferSemanticArchetype('电脑', 'máy tính'), 'tech_device');
  assert.equal(inferSemanticArchetype('手机', 'điện thoại'), 'tech_device');
  assert.equal(inferSemanticArchetype('咖啡', 'cà phê'), 'food_coffee_tea');
  assert.equal(inferSemanticArchetype('茶', 'trà'), 'food_coffee_tea');
  assert.equal(inferSemanticArchetype('苹果', 'quả táo'), 'food_cuisine_fruit');
  assert.equal(inferSemanticArchetype('水果', 'hoa quả'), 'food_cuisine_fruit');
  assert.equal(inferSemanticArchetype('交通', 'giao thông'), 'transport_city');
  assert.equal(inferSemanticArchetype('医院', 'bệnh viện'), 'medical_hospital');
});

test('Auto Semantic Vocabulary Visual Engine maps animals, nature, school, and action/state words accurately', () => {
  assert.equal(inferSemanticArchetype('狗', 'chú chó'), 'animal_dog_cat');
  assert.equal(inferSemanticArchetype('猫', 'con mèo'), 'animal_dog_cat');
  assert.equal(inferSemanticArchetype('熊猫', 'gấu trúc'), 'animal_panda_bamboo');
  assert.equal(inferSemanticArchetype('龙', 'rồng'), 'mythic_dragon');
  assert.equal(inferSemanticArchetype('花园', 'vườn hoa'), 'nature_garden');
  assert.equal(inferSemanticArchetype('初中', 'trung học cơ sở'), 'school_study');
  assert.equal(inferSemanticArchetype('努力', 'nỗ lực'), 'work_effort');
  assert.equal(inferSemanticArchetype('温暖', 'ấm áp'), 'state_warm_sun');
  assert.equal(inferSemanticArchetype('愿意', 'sẵn lòng'), 'state_willing_heart');
  assert.equal(inferSemanticArchetype('换', 'đổi tiền'), 'action_exchange');
  assert.equal(inferSemanticArchetype('刻', '15 phút'), 'time_quarter_clock');
});

test('resolveSemanticVisualProfile prioritizes custom image URL when provided', () => {
  const customUrl = '/illustrations/custom_test.svg';
  const profile = resolveSemanticVisualProfile('家庭', 'gia đình', 'jiā tíng', customUrl);
  assert.equal(profile.photoUrls[0], customUrl);
  assert.ok(profile.photoUrls.length >= 2);
});

test('All INITIAL_VOCAB_SLIDES and semantic visual profiles use local /illustrations/*.webp files and zero external Unsplash URLs', () => {
  for (const slide of INITIAL_VOCAB_SLIDES) {
    const profile = resolveSemanticVisualProfile(slide.hanzi, slide.meaning, slide.pinyin);
    for (const url of profile.photoUrls) {
      assert.equal(url.includes('images.unsplash.com'), false);
      if (url.startsWith('/illustrations/')) {
        const diskPath = path.resolve(process.cwd(), 'public', url.slice(1));
        assert.equal(fs.existsSync(diskPath), true, `Missing local illustration: ${diskPath}`);
      }
    }
  }
});

test('buildContextualImagePrompt and buildSafeContextualSvgDataUrl generate school-safe SVG data URIs with zero pollinations dependency', () => {
  const prompt = buildContextualImagePrompt(
    '明天',
    'ngày mai',
    '明天我们一起去北京看长城吧！'
  );
  assert.ok(prompt.toLowerCase().includes('great wall') || prompt.toLowerCase().includes('calendar'));
  const url = buildSafeContextualSvgDataUrl(
    '明天',
    'ngày mai',
    '明天我们一起去北京看长城吧！'
  );
  assert.ok(url.startsWith('data:image/svg+xml;charset=utf-8,'));
  assert.equal(url.includes('pollinations'), false);
});

function decodeSvgDataUrl(url: string): string {
  return decodeURIComponent(url.replace('data:image/svg+xml;charset=utf-8,', ''));
}

test('hình minh họa dự phòng là SVG hợp lệ, kể cả khi chữ có & < >', () => {
  // Nhãn chủ đề "Cảm xúc & Thời tiết" có dấu & chưa thoát nên SVG hỏng,
  // trình duyệt không vẽ được gì và thẻ từ chỉ còn ô trống.
  const svg = decodeSvgDataUrl(buildSafeContextualSvgDataUrl('温暖', 'ấm áp', '', ''));
  assert.ok(svg.startsWith('<svg'));
  assert.ok(!/&(?!(amp|lt|gt|quot|apos|#\d+);)/.test(svg), 'còn dấu & chưa thoát');

  const tricky = decodeSvgDataUrl(buildSafeContextualSvgDataUrl('测试', 'a & b <c> "d"', '', ''));
  assert.ok(tricky.includes('&amp;'));
  assert.ok(!tricky.includes('<c>'));
});

test('data URL của hình dự phòng không chứa ký tự làm hỏng thuộc tính src', () => {
  const url = buildSafeContextualSvgDataUrl('温暖', 'ấm áp', '', '');
  assert.ok(!url.includes('#'), 'dấu # sẽ bị coi là fragment');
  assert.ok(!/\s/.test(url));
});

test('Mỗi thẻ có một tranh cục bộ riêng, câu ví dụ chứa từ và trùng tranh trong bài học', () => {
  assert.equal(pictureByWord.size, 110);
  assert.equal(PICTURE_TOPICS.length, 11);
  assert.ok(PICTURE_TOPICS.every((t) => t.cards.length === 10));
  assert.equal(new Set(PICTURE_WORDS.map((card) => card.image)).size, PICTURE_WORDS.length);
  for (const { word, image, example, alt } of PICTURE_WORDS) {
    assert.ok(example.hanzi.includes(word), word);
    assert.ok(alt && example.pinyin && example.meaning);
    assert.match(image, /^\/(?:(?:illustrations|brand)\/(?:words\/)?|models\/)[\w-]+\.webp$/);
    assert.ok(fs.existsSync(path.join('public', image)), image);
    const slide = INITIAL_VOCAB_SLIDES.find((item) => item.hanzi === word);
    if (slide) assert.equal(slide.imageUrl, image);
    assert.equal(resolveSemanticVisualProfile(word).photoUrls[0], image);
  }
});

test('Bài cũ nhận đúng tranh mới và vẫn ưu tiên ảnh riêng của người học', () => {
  for (const [hanzi, legacy, image] of [
    ['咖啡', 'food_coffee_tea.webp', 'coffee.webp'],
    ['旅行', 'transport_city.webp', 'travel.webp'],
    ['温暖', 'state_warm_sun.svg', 'warm-sun.webp'],
    ['融会贯通', 'school_study_2.svg', 'learning-connections.webp'],
  ]) {
    const bundled = resolveSemanticVisualProfile(hanzi, '', '', '/illustrations/' + legacy);
    assert.equal(bundled.photoUrls[0], '/illustrations/' + image);
    const personal = resolveSemanticVisualProfile(hanzi, '', '', 'https://example.com/photo.jpg');
    assert.deepEqual(personal.photoUrls.slice(0, 2), ['https://example.com/photo.jpg', bundled.photoUrls[0]]);
  }
  assert.ok(!resolveSemanticVisualProfile('咖啡').photoUrls.includes(pictureByWord.get('茶')!.image));
});
