import React, { useState } from 'react';
import { speakChinese } from '../../utils/speech';
import { Toy } from './Toy';

const greetings = ['你好！', '欢迎！', '加油！'];
export function WelcomeSheep() {
  const [wave, setWave] = useState(0);
  const text = greetings[Math.max(wave - 1, 0) % greetings.length];
  return (
    <button type="button" className="don-welcome" aria-label="Chạm để nghe cừu DonDon chào bằng tiếng Trung"
      onClick={() => {
        speakChinese(greetings[wave % greetings.length]);
        setWave(wave + 1);
      }}>
      <Toy file="welcome" wave={wave} label="Cừu DonDon quàng khăn đỏ bên tàu điện"/>
      <span key={wave} lang="zh-Hans" className="font-hanzi" aria-live="polite">{text}</span>
    </button>
  );
}
