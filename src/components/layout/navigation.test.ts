import assert from 'node:assert/strict';
import test from 'node:test';
import { BookOpen } from 'lucide-react';
import type { NavSection } from './AppShell';
import { organizeNavigation, studentMenus } from './navigation';

function group(id: string, ...ids: string[]): NavSection {
  return {
    id, label: id, icon: BookOpen,
    items: ids.map(value => ({ id: value, label: value, icon: BookOpen, onSelect() {} })),
  };
}

const groups = [
  group('learn', 'home', 'lesson', 'drills', 'dictionary'),
  group('exam', 'practice', 'flashcard'),
  group('class', 'studyroom', 'homework'),
];
const selected = (data: unknown) => organizeNavigation(groups, data).items.map(item => item.id);

test('Không mất điều hướng khi bộ nhớ rỗng, sai định dạng hoặc chỉ chứa mục riêng của giáo viên', () => {
  for (const bad of [undefined, 'home', true, {}, null, [], ['admin', 'builder', 'teacher-exams']]) {
    assert.deepEqual(selected(bad), ['home', 'lesson', 'drills', 'dictionary']);
  }
});

test('Lối tắt cũ giữ thứ tự, loại mục lặp, không hợp lệ và chỉ lấy tối đa bốn mục', () => {
  assert.deepEqual(selected(['practice', 'home', 'practice', null, 'unknown', 'lesson', 'drills', 'dictionary']),
    ['practice', 'home', 'lesson', 'drills']);
  assert.deepEqual(selected(['studyroom']), ['studyroom']);
});

test('Mỗi công cụ nằm đúng một nơi kể cả khi ghim hết một nhóm', () => {
  const { remaining, items } = organizeNavigation(groups, ['practice', 'flashcard', 'home']);
  assert.deepEqual(remaining.map(section => section.id), ['learn', 'class']);
  const all = [...items, ...remaining.flatMap(section => section.items)].map(item => item.id);
  assert.deepEqual(all.sort(), groups.flatMap(section => section.items.map(item => item.id)).sort());
});

test('Hai nhóm trong menu mặc định đủ mọi công cụ, giữ lối tắt cũ và menu giáo viên', () => {
  const sections = [
    group('learn', 'home', 'lesson', 'dictionary', 'practice'),
    group('skill-exam', 'flashcard', 'drills'),
    group('skill-read', 'reading'), group('skill-listen-speak', 'tones', 'shadowing'),
    group('classroom-group', 'homework'), group('account', 'profile', 'settings'),
  ];
  const menuFor = (ids: string[], role: 'student' | 'teacher' = 'student') =>
    studentMenus({ ...organizeNavigation(sections, ids), role });
  const menu = menuFor([]);
  assert.ok(menu);
  const all = [...menu.personal, ...menu.study].flatMap(s => s.items.map(x => x.id));
  assert.deepEqual(all.sort(), ['drills','flashcard','homework','lesson','profile','reading','settings','shadowing','tones']);
  assert.equal(menu.personal[0].id, 'account');
  assert.equal(menuFor(['home','lesson','drills','dictionary']), null);
  assert.equal(menuFor([], 'teacher'), null);
  assert.deepEqual(menuFor(['home', 'lesson', 'dictionary', 'practice']), menu);
});
