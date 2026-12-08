import React from 'react';
import { Breadcrumbs, type BreadcrumbItem } from './Breadcrumbs';
import { cx } from './cx';
import type { SkillKey } from '../brand/skillAccent';

export interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  /** Chữ Hán đi kèm tiêu đề; bỏ trống thì tự đoán theo từ khóa tiêu đề. */
  hanzi?: string;
  /** Màu kỹ năng cho chữ Hán, giống RoomHeader của các phòng học. */
  skill?: SkillKey;
}

/**
 * Tiêu đề chuẩn hóa cho từng phân hệ DonDon HSK:
 * gồm breadcrumb, tiêu đề rõ ràng, mô tả mục đích và vùng hành động chính.
 */
const TITLE_HANZI: Array<[RegExp, string]> = [
  [/từ điển|tra từ/i, '词典'], [/flashcard|thẻ/i, '卡片'], [/shadowing|nói/i, '跟读'],
  [/chính tả|nghe/i, '听写'], [/đọc/i, '阅读'], [/ngữ pháp|văn học/i, '语法'],
  [/đề thi|luyện đề|hsk/i, '考试'], [/bài tập/i, '作业'], [/xếp hạng/i, '排行'],
  [/lớp/i, '班级'], [/soạn|bài giảng/i, '备课'], [/hồ sơ|mục tiêu/i, '我的'],
  [/viết/i, '写字'], [/cài đặt/i, '设置'], [/quản trị/i, '管理'], [/bài học/i, '课程'],
];

export function PageHeader({
  title,
  description,
  breadcrumbs,
  meta,
  actions,
  className,
  hanzi,
  skill,
}: PageHeaderProps) {
  const autoHanzi = hanzi ?? (typeof title === 'string' ? TITLE_HANZI.find(([re]) => re.test(title))?.[1] : undefined);
  return (
    <header data-skill={skill} className={cx('study-page-heading mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0 space-y-1.5">
        {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
        {autoHanzi && (
          <p lang="zh-CN" className={cx('cn-eyebrow', skill && 'skill-text')} aria-hidden="true">{autoHanzi}</p>
        )}
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-ink leading-tight">
          {title}
        </h1>
        {description && (
          <p className="max-w-2xl text-sm sm:text-[15px] leading-relaxed text-ink-muted">
            {description}
          </p>
        )}
        {meta && <div className="pt-0.5 text-xs font-medium text-ink-subtle">{meta}</div>}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
          {actions}
        </div>
      )}
    </header>
  );
}
