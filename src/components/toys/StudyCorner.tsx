import React, { useState } from 'react';
import { Armchair, Smile } from 'lucide-react';
import type { SharedDesk, RoomSignal } from '../../utils/liveRoom';
import { Toy } from './Toy';

const avatars = ['Gấu trúc', 'Mèo vàng', 'Thỏ trắng'];
const decorations = ['Chậu cây', 'Đèn bàn', 'Chồng sách'];

function choice(key: string) {
  try {
    const saved = Number(localStorage.getItem(key));
    return [1, 2].includes(saved) ? saved : 0;
  } catch { return 0; }
}

export function StudyCorner({ owner, desks = [], onShare }: {
  owner?: string; desks?: SharedDesk[]; onShare?: (signal: RoomSignal) => Promise<void>;
}) {
  const [guest, setGuest] = useState('');
  const [status, setStatus] = useState<'sending' | 'failed'>();
  const viewed = desks.find(d => d.uid === guest);
  const shared = desks.find(d => d.uid === owner);
  const key = 'dondon.desk.' + (owner || 'guest');
  const [avatar, setAvatar] = useState(() => choice(key + '.avatar'));
  const [decor, setDecor] = useState(() => choice(key + '.decor'));
  const current = viewed ?? { avatar, decor };
  const synced = shared?.avatar === avatar && shared.decor === decor;

  async function publish() {
    if (!onShare) return;
    setStatus('sending');
    try { await onShare({ kind: 'desk', avatar, decor }); setStatus(undefined); }
    catch { setStatus('failed'); }
  }

  function cycle(slot: 'avatar' | 'decor') {
    const isAvatar = slot === 'avatar';
    const next = ((isAvatar ? avatar : decor) + 1) % 3;
    if (isAvatar) setAvatar(next);
    else setDecor(next);
    try { localStorage.setItem(key + '.' + slot, String(next)); } catch { /* session only */ }
  }
  return <section className="study-corner" aria-label="Góc học 3D">
    <Toy file="classroom" avatar={current.avatar} decor={current.decor} interactive
      label={avatars[current.avatar] + ' ngồi học cùng gấu nâu, trên bàn có ' + decorations[current.decor].toLowerCase()} />
    <div className="corner-tools" aria-live="polite">
      {desks.some(d => d.uid !== owner) && <select className="desk-picker" value={viewed?.uid ?? ''} aria-label="Xem góc học" onChange={e => setGuest(e.target.value)}>
        <option value="">Góc của tôi</option>
        {desks.filter(d => d.uid !== owner).map(d => <option key={d.uid} value={d.uid}>{d.name}</option>)}
      </select>}
      {!viewed && <>
      <button type="button" title="Đổi nhân vật của bạn" onClick={() => cycle('avatar')}>
        <Smile size={17} aria-hidden="true" />{avatars[avatar]}
      </button>
      <button type="button" title="Đổi đồ trang trí trên bàn" onClick={() => cycle('decor')}>
        <Armchair size={17} aria-hidden="true" />{decorations[decor]}
      </button>
      {onShare && <button type="button" disabled={synced || status === 'sending'} onClick={publish}>
        {status === 'sending' ? 'Đang gửi…' : synced ? 'Đã chia sẻ' : 'Chia sẻ góc học'}
      </button>}
      {status === 'failed' && <small role="alert">Chưa chia sẻ được. Hãy thử lại.</small>}
      <small>Chạm để đổi nhân vật và đồ trên bàn ở máy này.</small>
      </>}
    </div>
  </section>;
}
