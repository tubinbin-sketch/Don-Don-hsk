import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Eye, EyeOff, Volume2 } from 'lucide-react';
import {
  PUBLIC_DOMAIN_LITERATURE,
  STRUCTURED_GRAMMAR_LIBRARY,
  type LiteratureWorkEntry,
  type StructuredGrammarEntry,
} from '../../utils/hskContentEngine';
import { speakChinese } from '../../utils/speech';
import { Badge, Button, Card, CardHeader, PageHeader, Tabs } from '../ui';
import { StudentLayout } from '../layout/Layouts';

export interface LiteratureAndGrammarBrowserProps {
  onLookupWord?: (hanzi: string) => void;
}

/**
 * Thư viện Ngữ pháp cấu trúc & Văn học Trung Hoa (Prompt 05):
 * - Bật/tắt Pinyin và bản dịch tiếng Việt
 * - Nghe phát âm từng câu, tra từ trực tiếp trong bài
 * - Ghi chú văn hóa và câu hỏi đọc hiểu tương tác
 * - 100% tác phẩm văn học sử dụng nguồn Public Domain
 */
export function LiteratureAndGrammarBrowser({
  onLookupWord,
}: LiteratureAndGrammarBrowserProps) {
  const [tab, setTab] = useState<'literature' | 'grammar'>('literature');
  const [selectedLitId, setSelectedLitId] = useState<string>(PUBLIC_DOMAIN_LITERATURE[0].id);
  const [selectedGrammarId, setSelectedGrammarId] = useState<string>(STRUCTURED_GRAMMAR_LIBRARY[0].id);
  const [showPinyin, setShowPinyin] = useState(true);
  const [showTranslation, setShowTranslation] = useState(true);
  const [litAnswerIdx, setLitAnswerIdx] = useState<number | null>(null);
  const [gramAnswerIdx, setGramAnswerIdx] = useState<number | null>(null);

  const activeLit: LiteratureWorkEntry =
    PUBLIC_DOMAIN_LITERATURE.find((w) => w.id === selectedLitId) || PUBLIC_DOMAIN_LITERATURE[0];
  const activeGrammar: StructuredGrammarEntry =
    STRUCTURED_GRAMMAR_LIBRARY.find((g) => g.id === selectedGrammarId) || STRUCTURED_GRAMMAR_LIBRARY[0];

  return (
    <StudentLayout
      breadcrumbs={[
        { label: 'Tổng quan', to: '/' },
        { label: 'Thư viện Ngữ pháp & Văn học HSK' },
      ]}
    >
      <PageHeader
        title="Thư viện Ngữ pháp &amp; Văn học Trung Hoa"
        description="Luyện đọc tác phẩm thơ Đường – thành ngữ phạm vi công cộng (Public Domain) kèm chú giải văn hóa và học cấu trúc ngữ pháp HSK có bài tập đối chiếu lỗi thường gặp."
      />

      <Tabs
        label="Chuyển mục Văn học và Ngữ pháp"
        items={[
          { id: 'literature', label: 'Văn học & Thành ngữ (成语)', icon: BookOpen, count: PUBLIC_DOMAIN_LITERATURE.length },
          { id: 'grammar', label: 'Ngữ pháp HSK chuẩn hóa', icon: CheckCircle2, count: STRUCTURED_GRAMMAR_LIBRARY.length },
        ]}
        activeId={tab}
        onChange={(id) => setTab(id as 'literature' | 'grammar')}
      />

      {tab === 'literature' ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-4">
            {PUBLIC_DOMAIN_LITERATURE.map((work) => {
              const active = work.id === activeLit.id;
              return (
                <button
                  key={work.id}
                  type="button"
                  onClick={() => {
                    setSelectedLitId(work.id);
                    setLitAnswerIdx(null);
                  }}
                  className={`w-full rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-primary bg-primary-soft/50'
                      : 'border-border bg-surface hover:bg-surface-2/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span lang="zh-CN" className="text-lg font-bold font-serif text-ink">
                      {work.titleHanzi}
                    </span>
                    <Badge tone="neutral">HSK {work.hskLevel}</Badge>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-ink">{work.titleVi}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {work.author} · {work.era}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="space-y-5 lg:col-span-8">
            <Card>
              <CardHeader
                title={
                  <span>
                    <span lang="zh-CN" className="font-serif text-xl">{activeLit.titleHanzi}</span>{' '}
                    <span className="text-sm font-normal text-ink-muted">({activeLit.titlePinyin})</span>
                  </span>
                }
                description={`${activeLit.titleVi} · ${activeLit.author} (${activeLit.era}) · Nguồn: ${activeLit.license}`}
                action={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={showPinyin ? EyeOff : Eye}
                      onClick={() => setShowPinyin((v) => !v)}
                    >
                      Pinyin
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={showTranslation ? EyeOff : Eye}
                      onClick={() => setShowTranslation((v) => !v)}
                    >
                      Dịch nghĩa
                    </Button>
                  </div>
                }
              />

              <div className="mt-5 space-y-3">
                {activeLit.lines.map((line, i) => (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-border bg-canvas/60 p-4"
                  >
                    <div className="space-y-1">
                      <p lang="zh-CN" className="text-xl font-serif font-semibold text-ink">
                        {line.hanzi}
                      </p>
                      {showPinyin && <p className="text-sm text-primary-text">{line.pinyin}</p>}
                      {showTranslation && <p className="text-sm text-ink-muted">{line.vi}</p>}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Volume2}
                      onClick={() => speakChinese(line.hanzi)}
                      aria-label={`Nghe câu ${i + 1}`}
                    >
                      Nghe
                    </Button>
                  </div>
                ))}
              </div>

              {/* Từ khóa tra cứu trực tiếp */}
              <div className="mt-5 border-t border-border pt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-subtle">
                  Từ vựng trọng tâm (bấm để tra chi tiết)
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {activeLit.keyVocabulary.map((vocab) => (
                    <button
                      key={vocab.hanzi}
                      type="button"
                      onClick={() => onLookupWord?.(vocab.hanzi)}
                      className="rounded-xl border border-border bg-surface-2/60 px-3 py-1.5 text-xs hover:bg-primary-soft cursor-pointer transition-colors"
                    >
                      <span lang="zh-CN" className="font-bold text-ink">{vocab.hanzi}</span>{' '}
                      <span className="text-ink-muted">({vocab.pinyin}) — {vocab.meaningVi}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Ghi chú văn hóa */}
              <div className="mt-5 rounded-2xl bg-primary-soft/40 p-4 text-sm leading-relaxed text-ink">
                <p className="text-xs font-bold uppercase tracking-wider text-primary-text">Ghi chú văn hóa</p>
                <p className="mt-1 text-ink-muted">{activeLit.culturalNoteVi}</p>
              </div>

              {/* Câu hỏi kiểm tra đọc hiểu */}
              <div className="mt-5 border-t border-border pt-4 space-y-3">
                <p className="text-sm font-bold text-ink">
                  Kiểm tra nhanh: {activeLit.comprehensionQuestion.questionVi}
                </p>
                <div className="space-y-2">
                  {activeLit.comprehensionQuestion.options.map((opt, idx) => {
                    const selected = litAnswerIdx === idx;
                    const isCorrect = idx === activeLit.comprehensionQuestion.correctIndex;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setLitAnswerIdx(idx)}
                        className={`w-full rounded-xl border px-4 py-2.5 text-left text-sm cursor-pointer transition-colors ${
                          litAnswerIdx === null
                            ? 'border-border bg-canvas hover:bg-surface-2'
                            : isCorrect
                            ? 'border-success bg-success-soft/60 text-ink font-semibold'
                            : selected
                            ? 'border-danger bg-accent-soft/60 text-ink'
                            : 'border-border bg-canvas opacity-70'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {litAnswerIdx !== null && (
                  <p className="text-xs text-ink-muted">
                    <strong className="text-ink">Giải thích:</strong> {activeLit.comprehensionQuestion.explanationVi}
                  </p>
                )}
              </div>
            </Card>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-4">
            {STRUCTURED_GRAMMAR_LIBRARY.map((entry) => {
              const active = entry.id === activeGrammar.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    setSelectedGrammarId(entry.id);
                    setGramAnswerIdx(null);
                  }}
                  className={`w-full rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-primary bg-primary-soft/50'
                      : 'border-border bg-surface hover:bg-surface-2/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-primary-text">{entry.hsk30Band}</span>
                    <Badge tone="neutral">HSK {entry.hskLevel}</Badge>
                  </div>
                  <p lang="zh-CN" className="mt-1.5 text-base font-bold text-ink">{entry.pattern}</p>
                  <p className="mt-0.5 text-xs text-ink-muted line-clamp-2">{entry.meaningVi}</p>
                </button>
              );
            })}
          </div>

          <div className="space-y-5 lg:col-span-8">
            <Card>
              <CardHeader
                title={<span lang="zh-CN">{activeGrammar.pattern}</span>}
                description={`${activeGrammar.pinyin} · ${activeGrammar.meaningVi}`}
              />
              <p className="mt-4 text-sm leading-relaxed text-ink-muted">{activeGrammar.usage}</p>

              <div className="mt-4 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-subtle">Ví dụ chuẩn</p>
                {activeGrammar.examples.map((ex, i) => (
                  <div key={i} className="flex items-start justify-between gap-3 rounded-xl border border-border bg-canvas/60 p-3.5">
                    <div>
                      <p lang="zh-CN" className="text-base font-bold text-ink">{ex.hanzi}</p>
                      <p className="text-xs text-primary-text mt-0.5">{ex.pinyin}</p>
                      <p className="text-xs text-ink-muted mt-0.5">{ex.vi}</p>
                    </div>
                    <Button size="sm" variant="ghost" icon={Volume2} onClick={() => speakChinese(ex.hanzi)}>
                      Nghe
                    </Button>
                  </div>
                ))}
              </div>

              {activeGrammar.comparison && (
                <div className="mt-4 rounded-xl border border-border bg-surface-2/40 p-3.5 text-xs leading-relaxed">
                  <p className="font-bold text-ink">
                    Phân biệt với: {activeGrammar.comparison.confusableWith}
                  </p>
                  <p className="mt-1 text-ink-muted">{activeGrammar.comparison.differenceVi}</p>
                </div>
              )}

              {activeGrammar.commonMistakes.length > 0 && (
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-subtle">Lỗi thường gặp</p>
                  {activeGrammar.commonMistakes.map((m, idx) => (
                    <div key={idx} className="rounded-xl border border-border bg-canvas p-3 text-xs space-y-1">
                      <p className="text-danger">Sai: <span lang="zh-CN">{m.wrong}</span></p>
                      <p className="text-success font-semibold">Đúng: <span lang="zh-CN">{m.right}</span></p>
                      <p className="text-ink-muted">{m.explanationVi}</p>
                    </div>
                  ))}
                </div>
              )}

              {activeGrammar.exercises[0] && (
                <div className="mt-5 border-t border-border pt-4 space-y-2.5">
                  <p className="text-sm font-bold text-ink">{activeGrammar.exercises[0].prompt}</p>
                  {activeGrammar.exercises[0].options.map((opt, idx) => {
                    const selected = gramAnswerIdx === idx;
                    const isCorrect = idx === activeGrammar.exercises[0].correctIndex;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setGramAnswerIdx(idx)}
                        className={`w-full rounded-xl border px-4 py-2.5 text-left text-sm cursor-pointer transition-colors ${
                          gramAnswerIdx === null
                            ? 'border-border bg-canvas hover:bg-surface-2'
                            : isCorrect
                            ? 'border-success bg-success-soft/60 text-ink font-semibold'
                            : selected
                            ? 'border-danger bg-accent-soft/60 text-ink'
                            : 'border-border bg-canvas opacity-70'
                        }`}
                      >
                        <span lang="zh-CN">{opt}</span>
                      </button>
                    );
                  })}
                  {gramAnswerIdx !== null && (
                    <p className="text-xs text-ink-muted">
                      <strong className="text-ink">Giải thích:</strong> {activeGrammar.exercises[0].explanationVi}
                    </p>
                  )}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </StudentLayout>
  );
}
