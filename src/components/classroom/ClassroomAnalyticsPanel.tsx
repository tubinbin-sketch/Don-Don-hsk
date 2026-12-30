import React from 'react';
import {
  Mic,
  Printer,
  Star,
} from 'lucide-react';

import { averagePercent } from '../../utils/classSkillReport';

function practiceRows(key: string): Record<string, unknown>[] {
  try {
    const items = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(items) ? items.filter(item => !!item && typeof item === 'object').slice(0, 50) : [];
  } catch { return []; }
}

const label = (value: unknown) => typeof value === 'string' ? value.slice(0, 500) : '';
export function loadDevicePractice() {
  const readingHistory = practiceRows('hanu_student_reading_eval_history_v2').map((item, index) => ({
    id: 'r' + index, hanzi: label(item.hanzi), targetSentence: label(item.targetSentence),
    score: item.score, feedback: label(item.feedback), transcript: label(item.transcript),
  }));
  const handwritingHistory = practiceRows('hanu_student_handwriting_history_v2').map((item, index) => ({
    id: 'w' + index, char: label(item.char), hanziWord: label(item.hanziWord),
    accuracy: item.accuracy, feedback: label(item.feedback), isReversedDirection: item.isReversedDirection === true,
    stars: typeof item.stars === 'number' && [1,2,3].includes(item.stars) ? item.stars : 0,
  }));
  return { readingHistory, handwritingHistory };
}

interface ClassroomAnalyticsPanelProps extends ReturnType<typeof loadDevicePractice> {
  onOpenWorksheetModal: () => void;
}

export const ClassroomAnalyticsPanel: React.FC<ClassroomAnalyticsPanelProps> = ({
  readingHistory,
  handwritingHistory,
  onOpenWorksheetModal,
}) => {
  return (
    <section
      data-testid="classroom-reading-writing-analytics"
      aria-labelledby="analytics-heading"
      className="space-y-5 pb-12"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
        <div>
          <h3 id="analytics-heading" className="text-sm font-semibold text-ink flex items-center gap-1.5">
            <Mic className="w-4 h-4 text-gold" />
            <span>Lịch sử nghe đọc và viết trên máy này</span>
          </h3>
          <p className="text-xs text-ink-muted mt-0.5 max-w-[65ch]">
            Chỉ gồm các lượt lưu trên trình duyệt này. Điểm đọc thể hiện mức khớp với câu mẫu qua nhận dạng giọng nói.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="analytics-open-worksheet-btn"
            onClick={onOpenWorksheetModal}
            className="inline-flex items-center gap-1.5 min-h-10 px-3.5 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>In Phiếu Luyện Viết A4 (PDF)</span>
          </button>
        </div>
      </div>

      {/* 4 Summary Metric Strip — single surface with hairline dividers */}
      <dl className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border rounded-2xl bg-surface border border-border">
        <div className="p-4">
          <dt className="text-xs text-ink-muted font-medium">Lượt luyện đọc đã ghi nhận</dt>
          <dd className="text-xl font-bold text-ink mt-1 tabular-nums">
            {readingHistory.length} lượt
          </dd>
          <dd className="text-xs text-success font-semibold mt-0.5">
            Web Speech API zh-CN
          </dd>
        </div>
        <div className="p-4">
          <dt className="text-xs text-ink-muted font-medium">Độ khớp câu đọc trung bình</dt>
          <dd className="text-xl font-bold text-gold mt-1 tabular-nums">
            {averagePercent(readingHistory.map(row => row.score))}
          </dd>
          <dd className="text-xs text-success font-semibold mt-0.5">
            Tham khảo khi luyện đọc
          </dd>
        </div>
        <div className="p-4">
          <dt className="text-xs text-ink-muted font-medium">Lượt luyện viết</dt>
          <dd className="text-xl font-bold text-ink mt-1 tabular-nums">
            {handwritingHistory.length} lượt
          </dd>
          <dd className="text-xs text-ink-muted font-semibold mt-0.5">
            Đối chiếu HanziWriter
          </dd>
        </div>
        <div className="p-4">
          <dt className="text-xs text-ink-muted font-medium">Điểm viết trung bình</dt>
          <dd className="text-xl font-bold text-accent mt-1 tabular-nums">
            {averagePercent(handwritingHistory.map(row => row.accuracy))}
          </dd>
          <dd className="text-xs text-success font-semibold mt-0.5">
            Bút thuận &amp; tọa độ nét
          </dd>
        </div>
      </dl>

      {/* 2 Detailed Breakdown Panels — flat rows inside single surface */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left Column: Recent Reading Drills */}
        <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-border">
            <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-accent" />
              <span>Lịch sử phát âm câu ví dụ gần đây</span>
            </h4>
            <span className="text-xs text-ink-muted tabular-nums">
              {readingHistory.length} bản ghi
            </span>
          </div>
          <div className="divide-y divide-border max-h-[320px] overflow-y-auto pr-1">
            {readingHistory.length === 0 ? (
              <p className="py-4 text-xs text-ink-muted leading-relaxed">
                Chưa có kết quả đọc câu ví dụ trên máy này.
              </p>
            ) : (
              readingHistory.slice(0, 10).map((r) => (
                <div
                  key={r.id}
                  className="py-2.5 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span lang="zh-CN" className="font-hanzi font-semibold text-sm text-ink">
                      {r.hanzi} · &ldquo;{r.targetSentence}&rdquo;
                    </span>
                    <span className="text-primary font-bold text-xs tabular-nums">
                      {averagePercent([r.score])}
                    </span>
                  </div>
                  <div className="text-ink-muted text-xs">
                    Nhận diện: <span lang="zh-CN" className="font-mono text-ink">{r.transcript}</span>
                  </div>
                  <div className="text-xs text-success font-medium">
                    {r.feedback}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Column: Recent Handwriting Drills */}
        <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-border">
            <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 text-gold" />
              <span>Lịch sử viết tay Ô Mễ Tự Cách gần đây</span>
            </h4>
            <span className="text-xs text-ink-muted tabular-nums">
              {handwritingHistory.length} bản ghi
            </span>
          </div>
          <div className="divide-y divide-border max-h-[320px] overflow-y-auto pr-1">
            {handwritingHistory.length === 0 ? (
              <p className="py-4 text-xs text-ink-muted leading-relaxed">
                Chưa có kết quả viết tay trên máy này.
              </p>
            ) : (
              handwritingHistory.slice(0, 10).map((h) => (
                <div
                  key={h.id}
                  className="py-2.5 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span lang="zh-CN" className="font-hanzi font-semibold text-sm text-ink">
                      Chữ: {h.char} ({h.hanziWord})
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-ink font-bold text-xs tabular-nums">
                        {averagePercent([h.accuracy])}
                      </span>
                      <span className="inline-flex text-gold" aria-label={`${h.stars} sao`}>
                        {Array.from({ length: h.stars }, (_, k) => (
                          <Star key={k} className="w-3 h-3 fill-current" aria-hidden="true" />
                        ))}
                      </span>
                    </div>
                  </div>
                  {h.isReversedDirection && (
                    <div className="text-xs text-warning font-semibold">
                      Học sinh kéo ngược hướng bút thuận
                    </div>
                  )}
                  <div className="text-xs text-ink-muted">
                    {h.feedback}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
