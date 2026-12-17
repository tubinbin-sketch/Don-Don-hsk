import { useEffect, useState, useSyncExternalStore } from 'react';
import { ChevronDown, Headphones } from 'lucide-react';
import {
  getLessonVoice, getPreferredChineseVoiceName, LESSON_VOICES, lessonRecording,
  listChineseVoices, setLessonVoice, setPreferredChineseVoice, speakChinese,
  subscribeSlideSettings, subscribeVoicesChanged,
} from '../../utils/speech';
import './voice-picker.css';

interface VoicePickerProps {
  word: string;
  onPreview?: () => void;
  showHelp?: boolean;
}

export function LessonVoicePicker({ word, onPreview, showHelp = false }: VoicePickerProps) {
  const [deviceVoices, setDeviceVoices] = useState(listChineseVoices);
  const preferred = useSyncExternalStore(subscribeSlideSettings, getPreferredChineseVoiceName);
  const pack = useSyncExternalStore(subscribeSlideSettings, getLessonVoice);
  useEffect(() => {
    const refresh = () => setDeviceVoices(listChineseVoices());
    const unsubscribe = subscribeVoicesChanged(refresh);
    refresh();
    return unsubscribe;
  }, []);

  // Scene words and everyday dialogues have a single track shared by both packs.
  const sample = lessonRecording(word, 'xiaoxiao');
  const twoVoices = sample && sample !== lessonRecording(word, 'yunxi');
  const activeDevice = deviceVoices.find((voice) => voice.name === preferred);
  const active = activeDevice ? `device:${activeDevice.name}` : twoVoices ? pack : '';
  const fixed = !twoVoices && !deviceVoices.length;
  const defaultLabel = sample ? 'Mẫu chung' : fixed ? 'Thiếu giọng Trung' : 'Tự động';

  return (
    <>
      <label className="lesson-voice">
        <Headphones size={16} aria-hidden="true" />
        <select aria-label="Giọng đọc tiếng Trung" value={active} data-testid="lesson-voice"
          disabled={fixed}
          onChange={(event) => {
            const value = event.target.value;
            const selected = LESSON_VOICES.find(({ id }) => id === value);
            if (selected) setLessonVoice(selected.id);
            else setPreferredChineseVoice(value.slice('device:'.length) || null);
            if (onPreview) onPreview();
            else speakChinese(word);
          }}>
          {twoVoices ? (
            <optgroup label="Giọng có sẵn trong bài">
              {LESSON_VOICES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </optgroup>
          ) : <option value="">{defaultLabel}</option>}
          {deviceVoices.length > 0 && (
            <optgroup label="Giọng trên thiết bị">
              {deviceVoices.map(({ name, lang }) => <option key={name + lang} value={`device:${name}`}>{name} · {lang}</option>)}
            </optgroup>
          )}
        </select>
        {!fixed && <ChevronDown size={14} aria-hidden="true" />}
      </label>
      {showHelp && (
        <p className="col-span-full text-xs leading-relaxed text-ink-muted" role="status">
          {preferred && !activeDevice ? (
            <>
              Không tìm thấy giọng đã chọn trên máy. Đang dùng bản đọc có sẵn.{' '}
              <button type="button" className="font-semibold text-primary-text underline" onClick={() => setPreferredChineseVoice(null)}>
                Bỏ ưu tiên cũ
              </button>
            </>
          ) : activeDevice ? 'Ưu tiên giọng trên thiết bị này, kể cả khi bài có bản đọc sẵn.'
            : deviceVoices.length ? 'Một số bài dùng chung một giọng mẫu. Câu chưa có bản đọc sẽ dùng giọng trên máy.'
            : 'Để nghe cả những câu chưa có bản đọc, hãy cài giọng Phổ thông (zh-CN) trên máy.'}
        </p>
      )}
    </>
  );
}
