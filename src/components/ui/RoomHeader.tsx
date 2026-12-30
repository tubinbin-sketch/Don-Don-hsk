import React from 'react';
import type { LucideIcon } from 'lucide-react';
import type { SkillKey } from '../brand/skillAccent';

interface RoomHeaderProps {
  skill: SkillKey;
  icon: LucideIcon;
  title: React.ReactNode;
  hanzi?: string;
  description?: React.ReactNode;
  testId?: string;
  /** id cho thẻ tiêu đề, dùng với aria-labelledby của khối cha. */
  headingId?: string;
  as?: 'h1' | 'h2';
  /** Nhãn nhỏ cạnh tiêu đề (số mục, số học viên…). */
  badge?: React.ReactNode;
  /** Nút/bộ lọc bên phải; xuống dòng dưới tiêu đề trên màn hẹp. */
  actions?: React.ReactNode;
  className?: string;
}

/** Dải tiêu đề phòng học: chip màu kỹ năng + tên + chữ Hán + mô tả; hiện dần khi cuộn tới (cần useReveal). */
export function RoomHeader({
  skill,
  icon: Icon,
  title,
  hanzi,
  description,
  testId,
  headingId,
  as: Heading = 'h1',
  badge,
  actions,
  className = '',
}: RoomHeaderProps) {
  return (
    <header
      data-skill={skill}
      data-testid={testId}
      className={`study-room-heading flex flex-wrap items-center justify-between gap-3 ${className}`}
    >
      <div className="flex min-w-0 flex-[1_1_21rem] items-start gap-3 sm:items-center">
        <span className="skill-chip h-10 w-10 shrink-0" aria-hidden="true">
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Heading id={headingId} className="font-dondon text-2xl sm:text-3xl font-extrabold tracking-tight text-ink leading-tight">
              {title}
              {hanzi && (
                <>
                  {' '}
                  <span lang="zh-CN" className="skill-text font-hanzi text-sm font-medium">{hanzi}</span>
                </>
              )}
            </Heading>
            {badge && (
              <span className="skill-chip rounded-full px-2.5 py-0.5 text-xs font-semibold">{badge}</span>
            )}
          </div>
          {description && <p className="mt-1 max-w-prose text-sm leading-relaxed text-ink-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
