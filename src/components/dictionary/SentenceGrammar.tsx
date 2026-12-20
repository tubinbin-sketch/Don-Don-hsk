import { Volume2 } from 'lucide-react';
import { sentenceNotes } from '../../utils/sentenceNotes';
import { speakChinese } from '../../utils/speech';

/** The same local hints remain available when a full AI translation is unavailable. */
export function SentenceGrammar({ chinese }: { chinese: string }) {
  const notes = sentenceNotes(chinese);
  if (!notes.length) return null;
  return (
    <section className="space-y-2 border-l-2 border-primary pl-3 text-sm [overflow-wrap:anywhere]" aria-label="Gợi ý ngữ pháp">
      <h3 className="font-semibold">Gợi ý ngữ pháp</h3>
      {notes.map(note => <div key={note.pattern}>
        <p className="font-semibold text-primary-text">{note.pattern}</p>
        <p className="mt-1 leading-relaxed text-ink-muted">{note.explanationVi}</p>
        {note.examples?.length && <details>
          <summary className="w-fit cursor-pointer py-3 font-semibold text-primary-text">
            {note.examples.length > 1 ? 'Đối chiếu câu mẫu' : 'Nghe câu mẫu'}
          </summary>
          <div className="grid gap-2 sm:grid-cols-2">
            {note.examples.slice(0, 2).map(example => <button type="button" key={example.zh}
              aria-label={'Nghe câu ' + example.zh} onClick={() => speakChinese(example.zh)}
              className="min-w-0 cursor-pointer rounded-xl bg-surface-2 p-3 text-left hover:bg-primary-soft">
              <span className="flex items-start justify-between gap-2">
                <span lang="zh-CN" className="font-hanzi text-lg text-ink">{example.zh}</span>
                <Volume2 size={17} className="mt-1 shrink-0 text-primary-text" aria-hidden="true" />
              </span>
              <span className="block text-sm text-primary-text" lang="zh-Latn">{example.pinyin}</span>
              <span className="mt-1 block leading-relaxed text-ink-muted">{example.vi}</span>
            </button>)}
          </div>
        </details>}
      </div>)}
    </section>
  );
}
