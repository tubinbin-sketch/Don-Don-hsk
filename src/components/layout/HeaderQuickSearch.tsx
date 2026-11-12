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
        className="hidden md:block relative shrink min-w-0 w-56 xl:w-72"
        onSubmit={(event) => {
          event.preventDefault();
          const query = value.trim();
          onSearch(query);
          setValue('');
        }}
      >
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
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
          placeholder="Tra từ: 你好, ni hao, xin chào"
          className="w-full min-h-10 rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
      </form>
      <button
        type="button"
        data-testid="header-quick-search-btn"
        onClick={() => onSearch('')}
        aria-label="Mở trang Tra từ"
        className="md:hidden grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-surface text-ink hover:bg-surface-2 cursor-pointer"
      >
        <Search className="h-4.5 w-4.5" aria-hidden="true" />
      </button>
    </>
  );
}
