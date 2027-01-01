import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Volume2 } from 'lucide-react';
import { currentFirebaseUid } from '../../firebaseClient';
import { getAuthBearerHeaders } from '../../utils/chineseEngine';
import { getTutorFeedback, sentenceIssue, type Feedback } from '../../utils/tutorFeedback';
import { practiceKey } from '../../utils/readingContexts';
import { tutorKey } from '../../utils/tutorProgress';
import type { TutorWord } from '../../utils/tutorSession';
import { speakChinese } from '../../utils/speech';

export function Phrase({ text, meaning, pinyin }: { text: string; meaning: string; pinyin?: string }) {
  return <div className="tutor-phrase">
    <button type="button" onClick={() => speakChinese(text, undefined, pinyin)} aria-label={'Nghe ' + text}>
      <span className="font-hanzi" lang="zh-Hans">{text}</span><Volume2 size={18}/>
    </button>
    {pinyin && <p lang="zh-Latn">{pinyin}</p>}
    <p>{meaning}</p>
  </div>;
}

export function TutorWriting({ words, start, scope, focusFor, level, drafts }: {
  drafts?: Map<string, string>; words: TutorWord[]; start: TutorWord; scope: string; focusFor: (word: TutorWord) => { focus: string; repeated?: boolean }; level: number;
}) {
  const [word, select] = useState(start);
  const [sentence, write] = useState(() => drafts?.get(practiceKey(start.hanzi, start.pinyin)) ?? '');
  const input = useRef<HTMLTextAreaElement>(null);
  const [feedback, setFeedback] = useState<Feedback>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const { focus, repeated } = focusFor(word);
  const [personalize, setPersonalize] = useState(true);
  const signedIn = Boolean(currentFirebaseUid());
  const issue = sentenceIssue({ word: word.hanzi, sentence });
  useEffect(() => () => { pending.current?.abort(); }, []);

  async function ask() {
    if (issue || pending.current || !signedIn || scope !== tutorKey()) return;
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    const timeout = window.setTimeout(() => {
      controller.abort();
      pending.current = null;
      setBusy(false);
      setError('Chờ phản hồi quá lâu. Bạn có thể thử lại hoặc xem câu mẫu.');
    }, 30000);
    signal.addEventListener("abort", () => clearTimeout(timeout), { once: true });
    setBusy(true);
    setError('');
    setFeedback(undefined);
    try {
      const headers = await getAuthBearerHeaders();
      if (signal.aborted || scope !== tutorKey()) return;
      const result = await getTutorFeedback({ word: word.hanzi, sentence, level, reading: word.pinyin, focus, repeated: personalize && repeated ? true : undefined }, headers, signal);
      if (!signal.aborted && scope === tutorKey()) setFeedback(result);
    } catch (e) {
      if (!signal.aborted) setError(e instanceof TypeError ? 'Kiểm tra kết nối mạng rồi thử lại.'
        : e instanceof Error ? e.message : 'Chưa nhận được góp ý. Vui lòng thử lại.');
    } finally {
      clearTimeout(timeout);
      if (!signal.aborted) { setBusy(false); pending.current = null; }
    }
  }

  return <div className="tutor-writing">
    <h2>Đặt câu với một từ trong bài</h2>
    <div className="tutor-actions" role="group" aria-label="Chọn từ để đặt câu">
      {words.map(w => <button type="button" lang="zh-Hans" key={practiceKey(w.hanzi, w.pinyin)} disabled={busy}
        className="font-hanzi" aria-pressed={w === word}
        onClick={() => {
          if (w === word) return;
          select(w); write(drafts?.get(practiceKey(w.hanzi, w.pinyin)) ?? ''); setFeedback(undefined); setError('');
        }}>{w.hanzi}</button>)}
    </div>
    <Phrase text={word.hanzi} pinyin={word.pinyin} meaning={word.meaning}/>
    <label htmlFor="tutor-draft">Câu tiếng Trung của bạn</label>
    <textarea ref={input} id="tutor-draft" lang="zh-Hans" className="font-hanzi" rows={3} autoComplete="off"
      readOnly={busy} maxLength={220} value={sentence} onChange={e => {
        drafts?.set(practiceKey(word.hanzi, word.pinyin), e.target.value);
        write(e.target.value); setError(''); setFeedback(undefined);
      }}/>
    <p className="tutor-note" aria-live="polite">{sentence.trim() && (issue || 'Câu đã có từ cần luyện.')}</p>
    {repeated && <p className="tutor-note">Bạn đã nhầm từ này nhiều lần. {focus === 'listening' ?
      'Nghe lại trước khi đặt câu.' : focus === 'reading' ? 'Đọc chữ Hán rồi đối chiếu Pinyin.' : 'Thử dùng từ trong một cụm ngắn.'}</p>}
    {signedIn ? <>
      {repeated && <label><input type="checkbox" checked={personalize} onChange={e => setPersonalize(e.target.checked)}/>
        Cho AI biết lỗi này từng lặp lại để gợi ý bài luyện thêm</label>}
      <p className="tutor-note">Khi bấm gửi, AI nhận câu này, từ cần luyện, cách đọc nếu là chữ đa âm, cấp HSK và kỹ năng. Hãy bỏ thông tin cá nhân trước khi gửi.</p>
      <button type="button" className="tutor-next" disabled={busy || !!issue} onClick={ask}>
        <Sparkles size={18}/>{busy ? 'Đang xem câu…' : 'Gửi AI chữa câu'}
      </button>
    </> : <p className="tutor-note"><Link to="/dang-nhap">Đăng nhập</Link> bằng tài khoản giáo viên hoặc học viên đã vào lớp để nhận góp ý AI. Bạn vẫn có thể tự đối chiếu với câu mẫu.</p>}
    <div role="status">
      {error && <p>{error}</p>}
      {feedback && <div className="tutor-result">
        <h3>Gợi ý từ AI</h3>
        <p>{feedback.replyText}</p>
        <Phrase text={feedback.chinesePhrase} pinyin={feedback.pinyinPhrase} meaning={feedback.vietnamesePhrase}/>
        <button type="button" className="tutor-redraft" onClick={() => {
          input.current?.focus();
          input.current?.select();
        }}>Viết lại theo gợi ý</button>
      </div>}
    </div>
    {word.exampleHanzi && <details key={practiceKey(word.hanzi, word.pinyin)}>
      <summary>Xem câu mẫu trong bài</summary>
      <Phrase text={word.exampleHanzi} meaning={word.exampleMeaning}/>
    </details>}
  </div>;
}
