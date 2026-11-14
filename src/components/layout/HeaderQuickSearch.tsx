import React, { useState } from 'react';
import { Search } from 'lucide-react';

/**
 * Ô tra từ nhanh trên thanh trên cùng: đang ở trang nào cũng tra được, kết quả
 * mở ở trang Tra từ. Trên điện thoại thu lại thành một nút kính lúp.
 */
export function HeaderQuickSearch({
  onSearch,
  hidden = false,
}: {
  onSearch: (query: string) => void;
  /** Ẩn khi đang ở chính trang Tra từ (ở đó đã có ô tìm lớn). */
  hidden?: boolean;
}) {
  const [value, setValue] = useState('');
  if (hidden) return null;

  return (
    <>
      <form
        role="search"
        className="hidden md:block relative min-w-0 flex-1 max-w-[34rem]"
        onSubmit={(event) => {
          event.preventDefault();
          const query = value.trim();
          onSearch(query);
          setValue('');
        }}
      >
        <Search
          className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-ink-subtle"
          aria-hidden="true"
        />
        <input
          type="search"
          data-testid="header-quick-search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="Tra từ nhanh"
          placeholder="Tìm từ vựng, pinyin hoặc nghĩa…"
          className="w-full min-h-12 rounded-full border border-border bg-surface pl-11 pr-20 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-ink-subtle"
        >
          Ctrl + K
        </kbd>
      </form>
      <button
        type="button"
        data-testid="header-quick-search-btn"
        onClick={() => onSearch('')}
        aria-label="Mở trang Tra từ"
        className="md:hidden grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-ink hover:bg-surface-2 cursor-pointer"
      >
        <Search className="h-4.5 w-4.5" aria-hidden="true" />
      </button>
    </>
  );
}
