import React, { useState } from 'react';
import { Armchair, Smile } from 'lucide-react';
import type { SharedDesk, RoomSignal } from '../../utils/liveRoom';
import { useJourney, writeJourney } from '../../utils/journeyStore';
import { cities } from './collection';
import { SceneLesson } from './SceneLesson';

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
  const { stamps, souvenir } = useJourney();
  const current = viewed ?? { avatar, decor, souvenir };
  const memento = cities[current.souvenir ?? -1];
  const [saveError, setSaveError] = useState(false);
  const place = (city: number) => setSaveError(!writeJourney({ souvenir: city, decoratedAt: Date.now() }));
  const synced = shared?.avatar === avatar && shared.decor === decor && (shared.souvenir ?? -1) === souvenir;

  async function publish() {
    if (!onShare) return;
    setStatus('sending');
    try { await onShare({ kind: 'desk', avatar, decor, souvenir }); setStatus(undefined); }
    catch { setStatus('failed'); }
  }

  function cycle(slot: 'avatar' | 'decor') {
    const isAvatar = slot === 'avatar';
    const next = ((isAvatar ? avatar : decor) + 1) % 3;
    if (isAvatar) setAvatar(next);
    else { if (souvenir >= 0) place(-1); else setDecor(next); }
    try { localStorage.setItem(key + '.' + slot, String(next)); } catch { /* session only */ }
  }
  return <section className="study-corner" aria-label="Góc học 3D">
    <SceneLesson file="classroom" avatar={current.avatar} decor={current.decor} souvenir={current.souvenir}
      label={avatars[current.avatar] + ' ngồi học cùng gấu nâu, trên bàn có ' + (memento?.stop || decorations[current.decor].toLowerCase())} />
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
      {stamps.length > 0 && <select className="desk-picker" aria-label="Kỷ vật trên bàn" value={souvenir}
        onChange={e => place(Number(e.target.value))}>
        <option value={-1}>Chọn kỷ vật</option>
        {stamps.map(i => <option key={i} value={i}>{cities[i].stop} · {cities[i].name}</option>)}
      </select>}
      {saveError && <small role="alert">Chưa lưu được thay đổi trên thiết bị này.</small>}
      {onShare && <button type="button" disabled={synced || status === 'sending'} onClick={publish}>
        {status === 'sending' ? 'Đang gửi…' : synced ? 'Đã chia sẻ' : 'Chia sẻ góc học'}
      </button>}
      {status === 'failed' && <small role="alert">Chưa chia sẻ được. Hãy thử lại.</small>}
      <small>{stamps.length ? 'Chọn kỷ vật thành phố để thay đồ trên bàn.' : 'Hoàn thành nhiệm vụ thành phố để mở kỷ vật trên bàn.'}</small>
      </>}
    </div>
  </section>;
}
