import { useEffect, useState } from 'react';
import { outfits, passportEvent, readPassport, updatePassport } from '../../utils/passport';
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

export function DonDonCloset({ close }: {close: () => void}) {
  const p = usePassport();
  const [selected, setSelected] = useState(p.outfit);
  const [error, setError] = useState(false);
  const item = outfits[selected];
  const price = p.owned.includes(selected) ? 0 : item.price;
  return <ModelDialog title={'Tủ đồ DonDon · ' + p.coins + ' xu'} close={close}>
    <Toy file="wardrobe" item={item.model} label={'Cừu DonDon · ' + item.name} interactive/>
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
      <small>Nhận 10 xu cho câu đúng đầu tiên mỗi ngày trong bài luyện 5 bước. Mỗi dấu thành phố mới cũng tặng 10 xu. Tủ đồ được lưu trên máy này.</small>
    </div>
  </ModelDialog>;
}
