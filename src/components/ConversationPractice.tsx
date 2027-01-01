import { useEffect, useRef, useState } from 'react';
import { MessagesSquare, Mic, Send, Volume2 } from 'lucide-react';
import { askDonDonAssistant, type BinBinHistoryTurn, type BinBinReply } from '../utils/chineseEngine';
import { currentFirebaseUid } from '../firebaseClient';
import { useJourney } from '../utils/journeyStore';
import { loadUserLearningProfile } from '../utils/learningRecommendationEngine';
import { cancelChineseSpeech, describeSpeechFailure, isSpeechRecognitionSupported, speakChinese, startChineseSpeechRecognition } from '../utils/speech';
import { ModelDialog } from './toys/ModelDialog';

const topics = [
  ['Làm quen', '你平时喜欢做什么？', 'Nǐ píngshí xǐhuan zuò shénme?', 'Bạn thường thích làm gì?'],
  ['Ở quán ăn', '您想吃点儿什么？', 'Nín xiǎng chī diǎnr shénme?', 'Anh chị muốn ăn gì ạ?'],
  ['Du lịch', '你想去哪儿旅游？', 'Nǐ xiǎng qù nǎr lǚyóu?', 'Bạn muốn đi du lịch ở đâu?'],
  ['Công việc', '请介绍一下你的工作。', 'Qǐng jièshào yíxià nǐ de gōngzuò.', 'Hãy giới thiệu công việc của bạn.'],
];

export function ConversationPractice({ stop }: { stop?: () => void }) {
  const [open, set] = useState(false);
  return <>
    <button type="button" className="talk-trigger" onClick={() => { stop?.(); set(true); }} aria-haspopup="dialog">
      <MessagesSquare size={17}/> Hội thoại cùng Don Don AI
    </button>
    {open && <ModelDialog title="Hội thoại cùng Don Don AI" close={() => set(false)}><Conversation/></ModelDialog>}
  </>;
}

export function Conversation({ situation, level: requestedLevel, onReply }: {
  situation?: readonly [name: string, question: string, pinyin: string, meaning: string];
  level?: number;
  onReply?: () => void;
} = {}) {
  const { plan } = useJourney();
  const level = requestedLevel || plan?.level || loadUserLearningProfile().targetHskLevel;
  const [topic, select] = useState(0);
  const [text, draft] = useState('');
  const [pending, wait] = useState(false);
  const [listening, listen] = useState(false);
  const [error, warn] = useState('');
  const [turns, setTurns] = useState<{ input: string; reply: BinBinReply }[]>([]);
  const stop = useRef<() => void>(undefined);
  const current = turns.at(-1)?.reply;
  const [name, first, reading, translation] = situation ?? topics[topic];
  const question = current?.chinesePhrase || first;
  useEffect(() => () => { stop.current?.(); cancelChineseSpeech(); }, []);
  const busy = pending || listening;
  function record() {
    if (listening) { stop.current?.(); listen(false); return; }
    if (!isSpeechRecognitionSupported()) { warn('Thiết bị chưa hỗ trợ nhận giọng nói. Bạn có thể gõ câu trả lời.'); return; }
    cancelChineseSpeech();
    listen(true); warn('');
    stop.current = startChineseSpeechRecognition(res => {
      listen(false);
      if (res.transcript) draft(res.transcript.slice(0, 350));
    }, reason => { listen(false); warn(describeSpeechFailure(reason || 'no-speech')); });
  }
  async function send() {
    if (!text.trim() || busy) return;
    if (!currentFirebaseUid()) { warn('Đăng nhập để nhận phản hồi AI. Bạn vẫn có thể nghe câu mẫu và tập trả lời.'); return; }
    warn(''); wait(true);
    const history: BinBinHistoryTurn[] = [];
    for (const row of turns.slice(-3)) {
      history.push({ role: 'user', text: row.input }, { role: 'model', text: row.reply.chinesePhrase });
    }
    try {
      const owner = currentFirebaseUid();
      const reply = await askDonDonAssistant('conversation', 'HSK ' + level + ' · ' + name + '\n' + question + '\n' + text.trim(), null, null, history);
      if (owner !== currentFirebaseUid()) return;
      if (reply.usedOfflineFallback) { warn(reply.fallbackNotice || reply.replyText); return; }
      setTurns([...turns, { input: text.trim(), reply }]); draft(''); onReply?.();
    } catch { warn('Chưa gửi được. Câu bạn vừa nhập vẫn được giữ lại.'); }
    finally { wait(false); }
  }
  return <div className="tutor-talk">
    {!situation && <label>HSK {level} · Chủ đề <select aria-label="Chủ đề hội thoại" value={topic} disabled={busy}
      onChange={e => { cancelChineseSpeech(); select(Number(e.target.value)); setTurns([]); draft(''); warn(''); }}>
      {topics.map(([title], i) => <option key={title} value={i}>{title}</option>)}
    </select></label>}
    {turns.length > 0 && <details><summary>Xem lại {turns.length} lượt nói</summary>
      {turns.map(({ input, reply }, i) => <div key={i}><p lang="zh-Hans">{i ? turns[i - 1].reply.chinesePhrase : first}</p>
        <strong lang="zh-Hans">{input}</strong><p>{reply.replyText}</p></div>)}</details>}
    {current && <p className="talk-feedback" role="status">{current.replyText}</p>}
    <button type="button" className="model-example" disabled={busy} onClick={() => speakChinese(question)}>
      <span lang="zh-Hans" className="font-hanzi">{question} <Volume2 size={17}/></span>
      {current?.pinyinPhrase || reading}
    </button>
    <details key={turns.length}><summary>Xem nghĩa</summary>{current?.vietnamesePhrase || translation}</details>
    <form onSubmit={e => { e.preventDefault(); void send(); }}>
      <textarea aria-label="Trả lời Don Don" value={text} maxLength={350} rows={2} disabled={busy} placeholder="Gõ hoặc đọc câu trả lời…" onChange={e => draft(e.target.value)}/>
      <div className="guided-sound">
        <button type="button" className="study-btn" onClick={record} disabled={pending}><Mic size={16}/>{listening ? 'Dừng thu' : 'Nói'}</button>
        <button className="study-btn primary" disabled={!text.trim() || busy}><Send size={16}/>{pending ? 'Đang chờ…' : 'Gửi câu'}</button>
      </div>
    </form>
    {error && <p role="alert">{error}</p>}
    <small>Khi bạn bấm gửi, AI nhận câu trả lời, chủ đề, cấp HSK và tối đa 3 lượt trước. Đừng nhập thông tin cá nhân. Phản hồi có thể có sai sót.</small>
  </div>;
}
