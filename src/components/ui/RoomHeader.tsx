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
}

/** Dải tiêu đề phòng học: chip màu kỹ năng + tên + chữ Hán + mô tả; hiện dần khi cuộn tới (cần useReveal). */
export function RoomHeader({ skill, icon: Icon, title, hanzi, description, testId }: RoomHeaderProps) {
  return (
    <header data-skill={skill} data-testid={testId} className="reveal flex items-center gap-3">
      <span className="skill-chip h-10 w-10 shrink-0" aria-hidden="true">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-ink">
          {title}
          {hanzi && (
            <>
              {' '}
              <span lang="zh-CN" className="skill-text font-hanzi text-sm font-medium">{hanzi}</span>
            </>
          )}
        </h2>
        {description && <p className="text-xs text-ink-muted">{description}</p>}
      </div>
    </header>
  );
}
