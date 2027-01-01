import { useEffect, useState } from 'react';
import { outfits, passportEvent, readPassport, updatePassport } from '../../utils/passport';
import { studyDay } from '../../utils/roomQuiz';
import { writeJourney } from '../../utils/journeyStore';
import { SyncNote } from '../home/PersonalPlan';
import { ModelDialog } from './ModelDialog';
import { Toy } from './Toy';

export function usePassport() {
  const [passport, set] = useState(readPassport);
  useEffect(() => {
    const sync = () => set(readPassport());
    window.addEventListener(passportEvent, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(passportEvent, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return passport;
}

const pets = [
  { name: 'Thỏ trắng', model: 'rabbit', days: 0 },
  { name: 'Mèo vàng', model: 'cat', days: 3 },
  { name: 'Gấu trúc', model: 'panda', days: 7 },
];

export function DonDonCloset({ close }: {close: () => void}) {
  const p = usePassport();
  const [selected, setSelected] = useState(p.outfit);
  const [error, setError] = useState(false);
  const [pet, setPet] = useState<number | null>(null);
  const today = studyDay();
  const fed = p.petDays.includes(today);
  const ready = p.days.includes(today);
  const item = outfits[selected];
  const price = p.owned.includes(selected) ? 0 : item.price;
  return <ModelDialog title={'Tủ đồ Don Don · ' + p.coins + ' xu'} close={close}>
    <div className="tone-chips closet-mode">
      <button type="button" aria-pressed={pet === null} onClick={() => { setPet(null); setError(false); }}>Trang phục</button>
      <button type="button" aria-pressed={pet !== null} onClick={() => { setPet(0); setError(false); }}>Thú cưng</button>
    </div>
    {pet !== null ? <>
      <Toy file="animals" item={pets[pet].model} label={pets[pet].name} interactive/>
      <div className="tone-chips">
        {pets.map((friend, i) => <button type="button" key={friend.model} aria-pressed={pet === i}
          disabled={p.petDays.length < friend.days} onClick={() => setPet(i)}>
          {friend.name}{p.petDays.length < friend.days && ' · ' + friend.days + ' ngày'}
        </button>)}
      </div>
      <div className="don-reward">
        <button type="button" className="study-btn primary" disabled={fed || !ready}
          onClick={() => setError(!writeJourney({ petDays: [today] }))}>
          {fed ? 'Đã cho ăn hôm nay' : 'Cho thú cưng ăn'}
        </button>
        <p role="status">{error ? 'Chưa lưu được trên thiết bị này.' : 'Đã chăm sóc ' + p.petDays.length + ' ngày.'}</p>
        <small>{!ready && 'Trả lời đúng một câu trong bài luyện 5 bước để nhận thức ăn. '}Mỗi ngày cho ăn một lần. Mèo và gấu trúc sẽ đến sau 3 và 7 ngày chăm sóc.</small>
        <SyncNote/>
      </div>
    </> : <>
    <Toy file="wardrobe" item={item.model} label={'Cừu Don Don · ' + item.name} interactive/>
    <div className="tone-chips">
      {outfits.map((o, i) => <button type="button" key={o.model} aria-pressed={selected === i} onClick={() => setSelected(i)}>
        {o.name}
      </button>)}
    </div>
    <div className="don-reward">
      <button type="button" className="study-btn primary" disabled={selected === p.outfit || p.coins < price}
        onClick={() => setError(!updatePassport({ kind: 'dress', index: selected }))}>
        {selected === p.outfit ? 'Đang mặc' : price > 0 ? 'Đổi ' + price + ' xu và mặc' : 'Mặc ngay'}
      </button>
      <p role="status">{error ? 'Không lưu được trên thiết bị này.' : p.coins < price ? 'Cần thêm ' + (price - p.coins) + ' xu.' : 'Đã sưu tập ' + p.stamps.length + '/6 dấu thành phố.'}</p>
      <small>Nhận 10 xu cho câu đúng đầu tiên mỗi ngày trong bài luyện 5 bước. Mỗi dấu thành phố mới cũng tặng 10 xu.</small>
      <SyncNote/>
    </div>
    </>}
  </ModelDialog>;
}
