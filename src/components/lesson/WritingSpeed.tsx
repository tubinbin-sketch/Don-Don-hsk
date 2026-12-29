import React, { useEffect, useState } from 'react';
import { Sliders } from 'lucide-react';
import {
  getPreferredSpeechRate,
  getPreferredStrokeSpeedMs,
  setPreferredStrokeSpeedMs,
  subscribeSlideSettings,
} from '../../utils/speech';
import './writing.css';

export function useWritingSpeed() {
  const [strokeSpeedMs, setStrokeSpeedMs] = useState(getPreferredStrokeSpeedMs);
  const [speechRate, setSpeechRate] = useState(getPreferredSpeechRate);
  useEffect(() => subscribeSlideSettings(() => {
    setStrokeSpeedMs(getPreferredStrokeSpeedMs());
    setSpeechRate(getPreferredSpeechRate());
  }), []);
  return { strokeSpeedMs, speechRate };
}

export function WritingSpeed({ value }: { value: number }) {
  return (
    <label className="writing-speed">
      <Sliders size={15} aria-hidden="true" /> Tốc độ nét
      <select value={value} onChange={event => setPreferredStrokeSpeedMs(Number(event.target.value))}>
        <option value={1000}>Chậm</option>
        <option value={660}>Vừa</option>
        <option value={380}>Nhanh</option>
        {![380, 660, 1000].includes(value) && <option value={value}>{value} ms</option>}
      </select>
    </label>
  );
}
