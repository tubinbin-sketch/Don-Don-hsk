import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, MapPinned, Volume2 } from 'lucide-react';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import type { HskLevelNumber } from '../HskMasteryHeatmap';
import { CityMission } from './CityMission';
import { missions } from '../../data/cityMissions';
import { usePassport } from './DonDonCloset';
import { cities } from './collection';
import { ModelDialog } from './ModelDialog';
import { Toy } from './Toy';

export function CityTour({ level, study }: { level: HskLevelNumber; study: (level: HskLevelNumber) => void }) {
  const [index, setIndex] = useState<number | null>(null);
  const [mission, setMission] = useState(false);
  const { stamps } = usePassport();
  const city = cities[index ?? level - 1];
  function select(i: number | null) {
    if (index !== null) cancelChineseSpeech();
    setMission(false);
    setIndex(i == null ? null : (i + cities.length) % cities.length);
  }
  return <>
    <button type="button" className="toy-link" data-testid="tour-open" aria-haspopup="dialog" onClick={() => select(level - 1)}>
      <MapPinned size={18} aria-hidden="true"/> Khám phá {city.name} 3D
    </button>
    {index !== null && <ModelDialog title={'Trạm ' + (index + 1) + ' · ' + city.name} close={() => select(null)}>
      {mission ? <CityMission index={index} done={() => setMission(false)} /> : <>
      <Toy file="cities" item={city.model} label={city.stop + ' ở ' + city.name} interactive />
      <div className="model-caption" aria-live="polite">
        <div>
          <strong lang="zh-Hans" className="font-hanzi">{city.hanzi}</strong>
          <button className="study-icon" type="button" aria-label={'Nghe ' + city.hanzi} onClick={() => speakChinese(city.hanzi)}>
            <Volume2 size={20} />
          </button>
        </div>
        <p lang="zh-Latn">{city.pinyin}</p>
        <button type="button" className="model-example" onClick={() => speakChinese(city.word)}>
          <span lang="zh-Hans" className="font-hanzi">{city.word} <Volume2 size={16}/></span>
          {city.reading} · {city.stop}
        </button>
      </div>
      <button type="button" className="study-btn mission-start" onClick={() => {
        cancelChineseSpeech(); setMission(true);
      }}>{stamps.includes(index) ? '✓ Luyện lại' : 'Nhập vai 3D'} · {missions[index].name}</button>
      <footer>
        <button type="button" className="study-icon" aria-label="Trạm trước" onClick={() => select(index - 1)}><ChevronLeft size={19}/></button>
        <button type="button" className="study-btn primary" onClick={() => {
          study((index + 1) as HskLevelNumber);
          select(null);
        }}>Xem từ HSK {index + 1}</button>
        <button type="button" className="study-icon" aria-label="Trạm sau" onClick={() => select(index + 1)}><ChevronRight size={19}/></button>
      </footer></>}
    </ModelDialog>}
  </>;
}
