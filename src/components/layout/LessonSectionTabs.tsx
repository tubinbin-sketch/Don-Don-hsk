import React from 'react';
import { BookOpen, PenLine } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cx } from '../ui/cx';

export type LessonSection = 'hoc' | 'viet-chu';

const SECTIONS: { id: LessonSection; label: string; path: string; icon: LucideIcon }[] = [
  { id: 'hoc', label: 'Học từ', path: '/hoc', icon: BookOpen },
  { id: 'viet-chu', label: 'Viết chữ', path: '/viet-chu', icon: PenLine },
];

/**
 * Bài học và Viết chữ dùng chung một mục trên menu; hai trang này chuyển qua lại
 * bằng thanh này. Mỗi mục là một đường dẫn thật (mở tab mới, chia sẻ link được),
 * nên dùng nav + aria-current thay vì role="tab".
 */
export function LessonSectionTabs({
  active,
  onNavigate,
}: {
  active: LessonSection;
  onNavigate: (path: string) => void;
}) {
  return (
    <nav
      aria-label="Phần của Bài học"
      data-testid="lesson-section-tabs"
      className="mb-4 inline-flex items-center gap-1 rounded-xl bg-surface-2 p-1"
    >
      {SECTIONS.map(({ id, label, path, icon: Icon }) => {
        const isActive = id === active;
        return (
          <a
            key={id}
            href={path}
            data-testid={`lesson-section-${id}`}
            aria-current={isActive ? 'page' : undefined}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              if (!isActive) onNavigate(path);
            }}
            className={cx(
              'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold',
              'cursor-pointer transition-colors duration-(--ds-duration-fast) motion-reduce:transition-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
              isActive ? 'bg-surface text-ink shadow-(--ds-shadow-flat)' : 'text-ink-muted hover:text-ink'
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {label}
          </a>
        );
      })}
    </nav>
  );
}
