import React, { useEffect, useState } from 'react';
import { ChevronDown, Lightbulb, PenTool } from 'lucide-react';
import { characterOrigins } from '../../data/wordUsage';
import type { HanziCharacterEntry } from '../../types/vocabulary';
import { fetchHanziWriterCharacter } from '../../utils/chineseEngine';
import { describeIdsStructure } from '../../utils/hanziDecompClient';
import { MiZiGeBackdrop } from '../ui/MiZiGe';
import './characterBreakdown.css';

type CharacterInfo = Omit<HanziCharacterEntry, 'sixWritings'> & { sixWritings?: string };
const strokeGroups: Record<string, string> = {
  '1': 'ngang hoặc hất', '2': 'sổ', '3': 'phẩy', '4': 'chấm hoặc mác', '5': 'gập',
};

/** Only mount while expanded. Use the very same outlines as writing practice. */
function StrokeSteps({ char, strokeOrderCode }: Pick<CharacterInfo, 'char' | 'strokeOrderCode'>) {
  const [strokes, setStrokes] = useState<string[] | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const show = (paths: string[]) => { if (active) setStrokes(paths); };
    fetchHanziWriterCharacter(char).then(data => show(data.hanziWriterStrokes ?? []), () => show([]));
    return () => { active = false; };
  }, [char, attempt]);

  if (!strokes) return <p role="status">Đang tải mẫu nét…</p>;
  if (!strokes.length) {
    return (
      <div role="status">
        <p>Chưa tải được mẫu viết cho chữ {char}.</p>
        {strokeOrderCode && (
          <p>Thứ tự các nhóm nét · {Array.from(strokeOrderCode, code => strokeGroups[code]).join(' → ')}</p>
        )}
        <button type="button" className="min-h-11 font-semibold text-primary-text underline"
          onClick={() => { setStrokes(null); setAttempt(n => n + 1); }}>Thử lại</button>
      </div>
    );
  }

  return (
    <ol className="dict-stroke-steps" aria-label={`Thứ tự ${strokes.length} nét của chữ ${char}`}>
      {strokes.map((path, index) => {
        const group = strokes.length === strokeOrderCode.length && strokeGroups[strokeOrderCode[index]];
        return (
          <li key={index}>
            <svg viewBox="0 0 1024 1024" role="img" aria-label={`Nét ${index + 1}${group ? ' · ' + group : ''}`}>
              <g transform="translate(0 900) scale(1 -1)">
                {index > 0 && <path d={strokes.slice(0, index).join(' ')} fill="currentColor" />}
                <path d={path} fill="var(--token-primary-text)" />
              </g>
            </svg>
            <span aria-hidden="true">{index + 1}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function CharacterBreakdown({ info, reading, onWrite }: {
  info: CharacterInfo;
  reading?: string;
  onWrite?: () => void;
}) {
  const [showSteps, setShowSteps] = useState(false);
  const { char, traditionalChar, radical, strokeCount, components, historicalForms, classicalCitations } = info;
  const pinyin = reading || info.pinyin.join(' / ');
  const structure = describeIdsStructure(info.decomposition).replace(/\s*\([⿰-⿻]\)$/u, '');
  const showStructure = Boolean(info.decomposition && !info.decomposition.includes('？'));
  const parts = Array.from(info.decomposition).slice(1);
  const simpleParts = /^[⿰-⿻]/u.test(info.decomposition) && parts.every(part => /\p{Script=Han}/u.test(part));
  const origin = characterOrigins[char];

  return (
    <section data-testid={`dict-char-card-${char}`} className="dict-character" aria-label={`Chữ ${char}`}>
      <header>
        <div lang="zh-Hans" className="dict-char-glyph font-hanzi">
          <MiZiGeBackdrop />
          <span className="relative">{char}</span>
        </div>
        <div className="min-w-0">
          <h3>
            {pinyin ? <span lang="zh-Latn-pinyin">{pinyin}</span> : <span lang="zh-Hans">{char}</span>}
            {strokeCount > 0 && <small data-testid={`dict-char-strokes-${char}`}>{strokeCount} nét</small>}
          </h3>
          {traditionalChar && traditionalChar !== char && <p>Phồn thể <b lang="zh-Hant">{traditionalChar}</b></p>}
          {info.sinoVietnamese.length > 0 && <p>Hán Việt · {info.sinoVietnamese.join(' / ')}</p>}
        </div>
        {onWrite && (
          <button type="button" className="dict-char-write" onClick={onWrite} aria-label={`Viết chữ ${char}`}>
            <PenTool size={16} aria-hidden="true" /> Viết
          </button>
        )}
      </header>

      <dl>
        {radical.char && radical.char !== '—' && (
          <div><dt>Bộ thủ</dt><dd><b lang="zh-Hans">{radical.char}</b> {radical.name}
            {radical.meaning && <span> · {radical.meaning}</span>}</dd></div>
        )}
        {showStructure && <div><dt>Cấu trúc</dt><dd>{structure}
          {simpleParts && parts.length >= 2 &&
            <b className="dict-char-structure" lang="zh-Hans">{parts.join(' + ')}</b>}
        </dd></div>}
        {info.sixWritings && <div><dt>Lục thư</dt><dd className="first-letter:uppercase">{info.sixWritings}</dd></div>}
      </dl>

      <details onToggle={event => setShowSteps(event.currentTarget.open)} data-testid={`dict-order-${char}`}>
        <summary>Thứ tự nét <ChevronDown size={16} aria-hidden="true" /></summary>
        {showSteps && <StrokeSteps char={char} strokeOrderCode={info.strokeOrderCode} />}
      </details>

      {components.length > 0 && (
        <ul className="dict-char-parts" aria-label="Các thành phần">
          {components.map((part, index) => (
            <li key={index}>
              <b lang="zh-Hans">{part.char}</b>
              <div>
                <strong>{part.sinoViet && `${part.sinoViet} · `}
                  {part.role === 'semantic' ? 'Gợi nghĩa' : part.role === 'phonetic' ? 'Gợi âm' : 'Gợi nghĩa và âm'}
                </strong>
                {part.meaning && <p>{part.meaning}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}

      {info.defaultMnemonic && (
        <p className="dict-char-hint"><Lightbulb size={17} aria-hidden="true" />
          <span><strong>Mẹo nhớ</strong> · {info.defaultMnemonic}</span>
        </p>
      )}

      {(origin || historicalForms?.length || classicalCitations?.length) ? (
        <details data-testid={`dict-paleography-${char}`}>
          <summary>Nguồn gốc và dạng chữ <ChevronDown size={16} aria-hidden="true" /></summary>
          {origin && <p>{origin}</p>}
          {historicalForms?.map(form => (
            <p key={form.era}><strong>{form.era}</strong> · <b lang="zh">{form.glyphLabel || traditionalChar}</b><br />{form.note}</p>
          ))}
          {classicalCitations?.map(text => <p key={text} lang="zh" className="font-hanzi text-base">{text}</p>)}
        </details>
      ) : null}
    </section>
  );
}
