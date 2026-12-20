import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missions, matchReply } from '../../data/cityMissions';
import { recordingFor, offlineRecordings } from '../../utils/recordingCatalog';
import { stops, dialogueAt, mixParts, responseHint } from './cityDialogue';

test('Tất cả 18 lượt nhập vai và sáu lượt luyện nghe ghép được thành câu đúng', () => {
  assert.equal(stops.length, missions.length);
  for (const [index, mission] of missions.entries()) {
    assert.equal(mission.turns.length, stops[index].lines.length);
    for (let turn = 0; turn <= mission.turns.length; turn++) {
      const line = dialogueAt(index, turn, turn === mission.turns.length);
      const order = mixParts(line.parts);
      assert.ok(line.promptReading && line.tip && line.parts.length > 1);
      assert.equal(matchReply(line, line.parts.join('')), true, line.sample);
      assert.ok(order.some((part, n) => part !== n));
      assert.deepEqual(order.sort((a,b) => a-b), line.parts.map((_, n) => n));
      assert.ok(!matchReply(line, '没关系'));
    }
    const lesson = dialogueAt(index, 0, true);
    for (const text of [lesson.prompt, lesson.sample]) {
      const url = recordingFor(text, 'yunxi');
      assert.ok(url && offlineRecordings.includes(url), text);
    }
  }
});

test('Gợi ý đúng chỗ cho câu phủ định, lượng từ, từ hỏi và vị trí cụm từ', () => {
  assert.match(responseHint(dialogueAt(0, 0, false), '我要一面', false), /碗/);
  assert.match(responseHint(dialogueAt(0, 1, false), '请放辣椒', false), /不要/);
  assert.match(responseHint(dialogueAt(2, 1, false), '多少钱吗？', false), /bỏ 吗/);
  assert.match(responseHint(dialogueAt(4, 2, false), '请买票在这里', true), /trước hành động/);
  assert.match(responseHint(dialogueAt(3, 0, false), '我越南来自', true), /Tiếp theo là 来自/);
});
