import React, { useEffect, useMemo, useState } from 'react';
import { Grid3X3, Loader2 } from 'lucide-react';
import {
  getCharsForRadical,
  getHanziDecompClient,
  type RadicalIndexItem,
} from '../../utils/hanziDecompClient';

export function RadicalLookupPanel({
  onSelectWord,
}: {
  onSelectWord: (hanzi: string) => void;
}) {
  const [radicals, setRadicals] = useState<RadicalIndexItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [radStrokeFilter, setRadStrokeFilter] = useState<number | null>(null);
  const [selectedRadical, setSelectedRadical] = useState<RadicalIndexItem | null>(null);
  const [charStrokeFilter, setCharStrokeFilter] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    getHanziDecompClient()
      .getRadicals()
      .then((list) => {
        if (!active) return;
        setRadicals(list);
        if (list.length > 0) {
          const defaultRad = list.find((r) => r.r === '氵') || list[0];
          setSelectedRadical(defaultRad);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const strokeTabs = useMemo(() => {
    const set = new Set<number>();
    for (const r of radicals) {
      if (r.rs > 0 && r.rs <= 12) set.add(r.rs);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [radicals]);

  const visibleRadicals = useMemo(() => {
    if (!radStrokeFilter) return radicals;
    return radicals.filter((r) => r.rs === radStrokeFilter);
  }, [radicals, radStrokeFilter]);

  const charGroups = useMemo(
    () => (selectedRadical ? getCharsForRadical(selectedRadical, charStrokeFilter) : []),
    [selectedRadical, charStrokeFilter]
  );

  const availableCharStrokes = useMemo(() => {
    if (!selectedRadical) return [];
    return Object.keys(selectedRadical.g)
      .map(Number)
      .filter((n) => n > 0)
      .sort((a, b) => a - b);
  }, [selectedRadical]);

  return (
    <section
      data-testid="radical-lookup-panel"
      aria-label="Tra chữ Hán theo Bộ thủ và Số nét"
      className="space-y-4"
    >
      <div className="rounded-3xl bg-surface border border-border p-4 sm:p-5 space-y-3 shadow-(--ds-shadow-card)">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Grid3X3 className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="text-sm sm:text-base font-bold text-ink">
              Tra chữ Hán theo Bộ thủ &amp; Số nét
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-primary-soft text-primary text-xs font-semibold">
              {radicals.length > 0 ? `${radicals.length} bộ thủ · 9.574 chữ` : 'Đang nạp…'}
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            Nguồn mở Make Me a Hanzi (LGPL-3.0, từ Unicode Unihan &amp; CJKlib).
          </p>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-8 justify-center text-sm text-ink-muted">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            <span>Đang tải bảng bộ thủ (26 KB gzip)…</span>
          </div>
        ) : (
          <>
            {/* Lọc số nét của bộ thủ */}
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Số nét bộ thủ">
              <span className="text-xs font-semibold text-ink-muted mr-1">Số nét bộ thủ:</span>
              <button
                type="button"
                onClick={() => setRadStrokeFilter(null)}
                className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  radStrokeFilter === null
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-2 text-ink-muted hover:text-ink border border-border'
                }`}
              >
                Tất cả
              </button>
              {strokeTabs.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRadStrokeFilter(radStrokeFilter === n ? null : n)}
                  className={`h-7 min-w-8 px-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    radStrokeFilter === n
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-2 text-ink-muted hover:text-ink border border-border'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            {/* Lưới bộ thủ */}
            <div
              className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto p-2 rounded-2xl bg-surface-2/60 border border-border"
              data-testid="radical-grid"
            >
              {visibleRadicals.map((item) => {
                const active = selectedRadical?.r === item.r;
                return (
                  <button
                    key={item.r}
                    type="button"
                    data-testid={`radical-btn-${item.r}`}
                    onClick={() => {
                      setSelectedRadical(item);
                      setCharStrokeFilter(null);
                    }}
                    title={`Bộ ${item.r} (${item.rs} nét · ${item.n} chữ)`}
                    className={`h-9 min-w-10 px-2 rounded-xl font-hanzi text-lg font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1 ${
                      active
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'bg-surface text-ink hover:border-primary border border-border'
                    }`}
                  >
                    <span>{item.r}</span>
                    <span className={`text-[10px] font-sans ${active ? 'text-on-primary/80' : 'text-ink-subtle'}`}>
                      {item.n}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Chữ Hán thuộc bộ thủ đã chọn */}
      {selectedRadical && (
        <div className="rounded-3xl bg-surface border border-border p-4 sm:p-5 space-y-3 shadow-(--ds-shadow-card)">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-ink">
              Bộ thủ{' '}
              <span lang="zh-CN" className="font-hanzi text-xl text-primary mx-1">
                {selectedRadical.r}
              </span>
              <span className="text-xs font-normal text-ink-muted">
                ({selectedRadical.n} chữ Hán — chạm vào chữ để tra nghĩa ngay)
              </span>
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc tổng số nét chữ">
            <span className="text-xs font-semibold text-ink-muted mr-1">Tổng số nét:</span>
            <button
              type="button"
              onClick={() => setCharStrokeFilter(null)}
              className={`h-7 px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                charStrokeFilter === null
                  ? 'bg-ink text-surface'
                  : 'bg-surface-2 text-ink-muted hover:text-ink'
              }`}
            >
              Mọi nét
            </button>
            {availableCharStrokes.map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setCharStrokeFilter(charStrokeFilter === sc ? null : sc)}
                className={`h-7 min-w-7 px-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  charStrokeFilter === sc
                    ? 'bg-ink text-surface'
                    : 'bg-surface-2 text-ink-muted hover:text-ink'
                }`}
              >
                {sc}
              </button>
            ))}
          </div>

          <div className="space-y-3" data-testid="radical-chars-list">
            {charGroups.map((group) => (
              <div key={group.strokeCount} className="space-y-1.5">
                <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  {group.strokeCount} nét ({group.chars.length} chữ)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {group.chars.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      data-testid={`radical-char-${ch}`}
                      onClick={() => onSelectWord(ch)}
                      lang="zh-CN"
                      className="w-10 h-10 rounded-xl bg-surface-2 hover:bg-primary hover:text-on-primary border border-border font-hanzi text-xl font-medium text-ink grid place-items-center transition cursor-pointer"
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
