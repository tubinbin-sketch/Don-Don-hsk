import { useEffect, useState } from 'react';
import { ChevronDown, Headphones } from 'lucide-react';
import {
  getLessonVoice, getPreferredChineseVoiceName, LESSON_VOICES, lessonRecording,
  listChineseVoices, setLessonVoice, setPreferredChineseVoice, speakChinese, subscribeVoicesChanged,
} from '../../utils/speech';

export function LessonVoicePicker({ word }: { word: string }) {
  const [deviceVoices, setDeviceVoices] = useState(listChineseVoices);
  const [selection, setSelection] = useState(() => getPreferredChineseVoiceName() || getLessonVoice());
  useEffect(() => {
    const refresh = () => setDeviceVoices(listChineseVoices());
    const unsubscribe = subscribeVoicesChanged(refresh);
    refresh();
    return unsubscribe;
  }, []);
  const bundled = Boolean(lessonRecording(word));
  const activeDevice = deviceVoices.find((voice) => voice.name === selection);
  const active = activeDevice?.name || (bundled ? getLessonVoice() : '');
  return (
    <label className="lesson-voice">
      <Headphones size={16} aria-hidden="true" />
      <select aria-label="Giọng đọc tiếng Trung" value={active} data-testid="lesson-voice"
        onChange={(event) => {
          const value = event.target.value;
          const pack = LESSON_VOICES.find(({ id }) => id === value);
          if (pack) setLessonVoice(pack.id);
          else setPreferredChineseVoice(value || null);
          setSelection(value);
          speakChinese(word);
        }}>
        {bundled ? LESSON_VOICES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)
          : <option value="">Giọng thiết bị</option>}
        {deviceVoices.length > 0 && (
          <optgroup label="Giọng trên thiết bị">
            {deviceVoices.map(({ name, lang }) => <option key={name + lang} value={name}>{name} · {lang}</option>)}
          </optgroup>
        )}
      </select>
      <ChevronDown size={14} aria-hidden="true" />
    </label>
  );
}
