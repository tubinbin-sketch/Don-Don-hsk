import React, { useState } from 'react';
import { ChevronRight, Lock } from 'lucide-react';
import type { Achievement, AchievementId } from '../../utils/achievements';
import { ModelDialog } from './ModelDialog';
import { Toy } from './Toy';
import { medals } from './collection';

export function TrophyCase({ achievements }: { achievements: Achievement[] }) {
  const [visible, setVisible] = useState(false);
  const [opened, setOpened] = useState(false);
  const [selection, setSelection] = useState<AchievementId>();
  const unlocked = achievements.filter(a => a.unlocked);
  const picked = unlocked.find(a => a.id === selection);
  function close() { setVisible(false); setOpened(false); setSelection(undefined); }
  return <>
    <button type="button" className="trophy-banner" aria-haspopup="dialog" onClick={() => setVisible(true)}>
      <img src="/models/chest.webp" alt="" loading="lazy" width={74} height={68}/>
      <span><strong>Rương huy chương</strong>
        <small>{unlocked.length ? 'Xem bộ sưu tập 3D' : 'Đạt huy hiệu đầu tiên để mở rương'}</small>
      </span>
      <ChevronRight size={19} aria-hidden="true"/>
    </button>
    {visible && <ModelDialog title="Rương huy chương" close={close}>
      {picked ? <Toy key="medal" file="medals" item={medals[picked.id]} label={picked.title} interactive />
        : <Toy key="chest" file="chest" label={opened ? 'Rương mở' : 'Rương đóng'} open={opened} />}
      <div className="model-caption" aria-live="polite">
        {picked ? <><h3>{picked.title}</h3><p>{picked.requirement}</p></>
          : !unlocked.length ? <><h3>Rương đang khóa</h3><p>Học thuộc một từ để nhận huy chương đầu tiên.</p></>
          : opened ? <h3>Chọn huy chương để xem 3D</h3>
          : <button type="button" className="study-btn primary" onClick={() => setOpened(true)}>Mở rương</button>}
      </div>
      {opened && <div className="trophy-grid">
        {achievements.map(a => <button type="button" key={a.id} disabled={!a.unlocked}
          aria-label={a.title + (a.unlocked ? '' : ' chưa mở')} aria-pressed={picked?.id === a.id}
          title={a.title} onClick={() => setSelection(a.id)}>
          {a.unlocked ? <img src={'/models/' + medals[a.id] + '.webp'} width={62} height={62} alt="" loading="lazy" /> : <Lock size={16}/>}
        </button>)}
      </div>}
    </ModelDialog>}
  </>;
}
