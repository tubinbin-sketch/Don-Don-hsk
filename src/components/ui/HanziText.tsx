import { cx } from './cx';

type HanziSize = 'display' | 'title' | 'body';

export interface HanziTextProps {
  hanzi: string;
  pinyin?: string;
  meaning?: string;
  size?: HanziSize;
  align?: 'start' | 'center';
  className?: string;
}

/**
 * Khối chuẩn hiển thị Chữ Hán → Pinyin → Nghĩa tiếng Việt.
 * Chữ Hán luôn gắn lang="zh-CN" để trình duyệt chọn đúng glyph giản thể.
 */
export function HanziText({ hanzi, pinyin, meaning, size = 'title', align = 'start', className }: HanziTextProps) {
  return (
    <div className={cx('flex flex-col gap-1', align === 'center' ? 'items-center text-center' : 'items-start', className)}>
      <span lang="zh-CN" className={cx('text-ink', `hanzi-${size}`)}>
        {hanzi}
      </span>
      {pinyin ? <span className={cx('pinyin', size === 'body' ? 'text-sm' : 'text-base sm:text-lg')}>{pinyin}</span> : null}
      {meaning ? <span className="text-sm sm:text-base text-ink-muted leading-relaxed">{meaning}</span> : null}
    </div>
  );
}
