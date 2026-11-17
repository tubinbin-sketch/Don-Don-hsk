import React from 'react';
import type { HskVersion, PersonalLevel } from '../../utils/personalExam';

/** Màu bìa từng cấp. Chữ trắng trên các màu này đạt tương phản AA (≥ 4.5:1). 0: chưa rõ cấp. */
export const BOOK_COLORS: Record<PersonalLevel, string> = {
  0: '#4A5568',
  1: '#C8456B',
  2: '#B85E1E',
  3: '#1F7F60',
  4: '#22679E',
  5: '#4B4BC4',
  6: '#7E3354',
  7: '#2C6170',
  8: '#6B4A2E',
  9: '#27324F',
};
export const LEVEL_HANZI = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/**
 * Bìa sách HSK. Sách có sẵn ghi 汉语水平考试; sách Đề cá nhân dán nhãn trắng ghi tên bộ đề.
 */
export function BookCover({
  level,
  version = '',
  note,
  ribbon = false,
  label,
  className = '',
}: {
  level: PersonalLevel;
  /** Dạng đề in cạnh chữ HSK: "2.0" hoặc "3.0". */
  version?: HskVersion;
  note?: string;
  /** Dải ruy băng đánh dấu sách đã có đề. */
  ribbon?: boolean;
  /** Tên bộ đề cá nhân, in trên nhãn dán. */
  label?: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: BOOK_COLORS[level] }}
      className={`relative flex aspect-[3/4] flex-col justify-between overflow-hidden rounded-l-md rounded-r-xl p-3 pl-5 text-left text-white shadow-(--ds-shadow-raised) ${className}`}
    >
      {/* gáy sách */}
      <span className="absolute inset-y-0 left-0 w-2.5 bg-black/20" />
      <span className="absolute inset-y-0 left-2.5 w-px bg-white/25" />
      {ribbon && (
        <span className="absolute -top-0.5 right-4 h-9 w-3 bg-white/85 [clip-path:polygon(0_0,100%_0,100%_100%,50%_78%,0_100%)]" />
      )}

      <span>
        <span className="block text-[11px] font-semibold tracking-wide opacity-85">
          HSK{version && <span className="ml-1 rounded bg-white/20 px-1">{version}</span>}
        </span>
        <span className="block text-3xl font-extrabold leading-none">{level || '?'}</span>
      </span>

      {/* chữ số Hán trong ô điền chữ 田字格 */}
      <span className="relative mx-auto grid aspect-square w-[52%] place-items-center rounded-sm border-2 border-white/70">
        <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-white/45" />
        <span className="absolute inset-y-0 left-1/2 border-l border-dashed border-white/45" />
        <span lang="zh-CN" className="relative font-hanzi text-4xl leading-none">
          {level ? LEVEL_HANZI[level] : '题'}
        </span>
      </span>

      {label ? (
        <span className="rounded-md bg-white px-2 py-1 text-[#1F1F2A] shadow-sm">
          <span className="block truncate text-xs font-semibold">{label}</span>
          {note && <span className="block text-[11px] text-[#4A4A5A]">{note}</span>}
        </span>
      ) : (
        <span>
          <span lang="zh-CN" className="block font-hanzi text-xs opacity-90">汉语水平考试</span>
          {note && <span className="mt-0.5 block text-xs font-semibold">{note}</span>}
        </span>
      )}
    </span>
  );
}

/** Một ngăn trên kệ: cuốn sách bấm được và đoạn mặt kệ bên dưới. */
export function ShelfSlot({
  onClick,
  ariaLabel,
  testId,
  children,
}: {
  onClick: () => void;
  ariaLabel: string;
  testId?: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex flex-col">
      <button
        type="button"
        data-testid={testId}
        onClick={onClick}
        aria-label={ariaLabel}
        className="group flex flex-1 items-end justify-center px-3 pt-4 cursor-pointer focus-visible:outline-none"
      >
        {children}
      </button>
      {/* Mặt kệ: các đoạn nối liền nhau thành một tấm gỗ mỗi hàng */}
      <span aria-hidden="true" className="block h-3 bg-border-strong shadow-[0_6px_10px_-6px_rgb(0_0_0/0.35)]" />
    </li>
  );
}

/** Lớp chung cho cuốn sách trên kệ: nhấc lên khi rê chuột, viền khi dùng bàn phím. */
export const SHELF_BOOK_CLASS =
  'w-full max-w-[160px] transition-transform duration-200 motion-safe:group-hover:-translate-y-2.5 motion-safe:group-hover:-rotate-2 group-focus-visible:ring-4 group-focus-visible:ring-focus';
