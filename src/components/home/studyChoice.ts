import { cities } from '../toys/collection';

export function studyChoice(minutes: string | null, level: number, due: number, finished: boolean) {
  const city = cities[level - 1] ?? cities[0];
  const destination = '/shadowing?city=' + city.model;
  if (minutes === '5') return {
    label: 'Ôn nhanh', path: '/?muc=gia-su&phut=5',
    description: due ? 'Có ' + due + ' từ đến hạn. Ôn một lượt với gia sư, ưu tiên từ hay nhầm.'
      : 'Ôn một lượt với gia sư theo cấp HSK và những từ bạn từng nhầm.',
  };
  if (minutes === '30') return finished ? {
    label: 'Nhập vai 3D', path: destination,
    description: 'Bạn đã xong 5 bước. Tiếp tục hội thoại ở ' + city.name + '.',
  } : {
    label: 'Học và nhập vai', path: '/?muc=buoi-hoc&phut=30',
    description: '15 phút học theo 5 bước, rồi 15 phút luyện hội thoại 3D ở ' + city.name + '.',
  };
  return null;
}
