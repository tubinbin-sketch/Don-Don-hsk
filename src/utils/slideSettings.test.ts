import assert from 'node:assert/strict';
import test from 'node:test';

test('Tốc độ nét và giọng đọc được khôi phục, nhận thay đổi từ thẻ khác và chịu được lỗi bộ nhớ', async t => {
  const stroke = 'hanu_stroke_speed_ms_v1';
  const rate = 'hanu_voice_speed_v1';
  const values = new Map([[stroke, '380'], [rate, '1.25']]);
  const win = new EventTarget();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  for (const [name, value] of Object.entries({ window: win, localStorage: storage })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const settings = await import('./speech');
  const speeds = () => [settings.getPreferredStrokeSpeedMs(), settings.getPreferredSpeechRate()];
  const changed = (key: string | null, storageArea: object = storage) =>
    win.dispatchEvent(Object.assign(new Event('storage'), { key, storageArea }));
  const notify = t.mock.fn();
  const unsubscribe = settings.subscribeSlideSettings(notify);
  t.after(unsubscribe);

  assert.deepEqual(speeds(), [380, 1.25]);
  settings.setPreferredStrokeSpeedMs(1000);
  assert.equal(values.get(stroke), '1000');
  settings.setPreferredStrokeSpeedMs(NaN);
  settings.setPreferredSpeechRate(Infinity);
  changed('unrelated');
  changed(stroke, {});
  assert.equal(notify.mock.callCount(), 1);

  values.set(stroke, '420');
  changed(stroke);
  assert.deepEqual(speeds(), [420, 1.25]);
  values.set(stroke, 'garbage');
  values.set(rate, '0');
  values.set('hanu_lesson_voice_v1', 'yunxi');
  changed(stroke);
  changed(rate);
  changed('hanu_lesson_voice_v1');
  assert.deepEqual(speeds(), [660, 1]);
  assert.equal(settings.getLessonVoice(), 'yunxi');
  values.clear();
  changed(null);
  assert.equal(settings.getLessonVoice(), 'xiaoxiao');

  storage.setItem = () => { throw new Error('quota'); };
  settings.setPreferredStrokeSpeedMs(380);
  assert.deepEqual(speeds(), [380, 1]);
});
