import assert from 'node:assert/strict';
import test from 'node:test';
import { BookOpen } from 'lucide-react';
import type { NavSection } from './AppShell';
import { organizeNavigation } from './navigation';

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
