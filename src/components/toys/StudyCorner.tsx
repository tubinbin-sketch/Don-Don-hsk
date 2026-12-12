import React, { useState } from 'react';
import { Armchair, Smile } from 'lucide-react';
import { Toy } from './Toy';

const avatars = ['Gấu trúc', 'Mèo vàng', 'Thỏ trắng'];
const decorations = ['Chậu cây', 'Đèn bàn', 'Chồng sách'];

function choice(key: string) {
  try {
    const saved = Number(localStorage.getItem(key));
    return [1, 2].includes(saved) ? saved : 0;
  } catch { return 0; }
}

export function StudyCorner({ owner }: { owner?: string }) {
  const key = 'dondon.desk.' + (owner || 'guest');
  const [avatar, setAvatar] = useState(() => choice(key + '.avatar'));
  const [decor, setDecor] = useState(() => choice(key + '.decor'));
  function cycle(slot: 'avatar' | 'decor') {
    const isAvatar = slot === 'avatar';
    const next = ((isAvatar ? avatar : decor) + 1) % 3;
    if (isAvatar) setAvatar(next);
    else setDecor(next);
    try { localStorage.setItem(key + '.' + slot, String(next)); } catch { /* session only */ }
  }
  return <section className="study-corner" aria-label="Góc học 3D">
    <Toy file="classroom" avatar={avatar} decor={decor} interactive
      label={avatars[avatar] + ' ngồi học cùng gấu nâu, trên bàn có ' + decorations[decor].toLowerCase()} />
    <div className="corner-tools" aria-live="polite">
      <button type="button" title="Đổi nhân vật của bạn" onClick={() => cycle('avatar')}>
        <Smile size={17} aria-hidden="true" />{avatars[avatar]}
      </button>
      <button type="button" title="Đổi đồ trang trí trên bàn" onClick={() => cycle('decor')}>
        <Armchair size={17} aria-hidden="true" />{decorations[decor]}
      </button>
      <small>Chạm để đổi nhân vật và đồ trên bàn ở máy này.</small>
    </div>
  </section>;
}
