import { useEffect, useState } from 'react';
import { Swords, Volume2 } from 'lucide-react';
import type { Duel, RoomSignal } from '../../utils/liveRoom';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';

export function LiveChallenge({ duel, uid, send }: {
  duel?: Duel; uid: string; send: (signal: RoomSignal) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [review, setReview] = useState<number>();
  const me = duel?.players.find(p => p.uid === uid);
  const waiting = duel?.players.length === 1;
  const round = me?.answers.length ?? 0;
  const question = duel?.questions[round];
  const previous = review === round - 1 ? duel?.questions[review] : undefined;
  const [first, second] = duel?.players ?? [];
  useEffect(() => () => cancelChineseSpeech(), [duel?.id]);

  async function post(signal: RoomSignal) {
    if (busy) return;
    setBusy(true); setError(false);
    try { await send(signal); }
    catch { setError(true); setReview(undefined); }
    finally { setBusy(false); }
  }

  return <section className="study-panel room-block room-duel" aria-label="Đấu trực tiếp">
    <h2><Swords aria-hidden="true"/> Đấu trực tiếp</h2>
    {(!duel || duel.complete) && <>
      {!duel && <p>Mời một bạn trong phòng cùng trả lời 6 câu trên hai thiết bị. Mỗi câu đúng được 1 điểm.</p>}
      {duel && <strong role="status">{first.score === second.score ? 'Hai bạn hòa nhau!' :
        (first.score > second.score ? first : second).name + ' thắng!'}</strong>}
      <button type="button" className="study-btn primary" disabled={busy} onClick={() => post({ kind: 'invite' })}>
        {duel ? 'Mời đấu ván mới' : 'Thách đấu trực tiếp'}
      </button>
    </>}
    {duel && waiting && <>
      <p role="status">{me ? 'Đang chờ bạn cùng phòng nhận lời…' : first.name + ' mời bạn đấu 6 từ.'} Lời mời và trận đấu có hiệu lực 10 phút.</p>
      {!me && <button type="button" className="study-btn primary" disabled={busy} onClick={() => post({ kind: 'join', game: duel.id })}>Nhận lời</button>}
    </>}
    {duel && !waiting && <>
      <div className="duel-scores" aria-live="polite">
        {duel.players.map(player => <div key={player.uid}>
          <strong>{player.name}{player.uid === uid ? ' (bạn)' : ''}</strong>
          <span>{player.score} điểm · {player.answers.length}/6 câu</span>
        </div>)}
      </div>
      {me && !duel.complete && (previous ? <>
        <p role="status">{previous.choices[me.answers[round - 1]] === previous.word.meaning ? 'Đúng rồi!' : 'Chưa đúng.'}{' '}
          <span lang="zh-Hans" className="font-hanzi">{previous.word.hanzi}</span> · {previous.word.pinyin} · {previous.word.meaning}</p>
        <button type="button" className="study-btn primary" disabled={busy} onClick={() => setReview(undefined)}>{question ? 'Câu tiếp theo' : 'Xem điểm'}</button>
      </> : question ? <>
        <div className="room-word">
          <strong lang="zh-Hans" className="font-hanzi">{question.word.hanzi}</strong>
          <button className="study-icon" type="button" aria-label="Nghe từ" onClick={() => speakChinese(question.word.hanzi)}><Volume2 size={19}/></button>
        </div>
        <p>Câu {round + 1}/6 · Chọn nghĩa tiếng Việt</p>
        <div className="room-answers">
          {question.choices.map((value, choice) => <button type="button" key={value} disabled={busy} onClick={() => {
            setReview(round);
            void post({ kind: 'answer', game: duel.id, round, choice });
          }}>{value}</button>)}
        </div>
      </> : <p role="status">Bạn đã trả lời đủ 6 câu. Chờ bạn cùng chơi hoàn thành nhé.</p>)}
      {me && duel.complete && me.score < duel.questions.length && <div className="room-recap">
        <strong>Ôn lại từ trả lời sai</strong>
        {duel.questions.map(({ word, choices }, i) => choices[me.answers[i]] !== word.meaning &&
          <button key={word.hanzi} type="button" onClick={() => speakChinese(word.hanzi)}>
            <span className="font-hanzi" lang="zh-Hans">{word.hanzi}</span>
            <span>{word.pinyin} · {word.meaning}</span><Volume2 size={16}/>
          </button>)}
      </div>}
    </>}
    {me && duel && !duel.complete && <button className="study-btn" disabled={busy} onClick={() => post({ kind: 'end', game: duel.id })}>
      {waiting ? 'Hủy lời mời' : 'Dừng trận'}
    </button>}
    {busy && <small role="status">Đang gửi…</small>}
    {error && <p role="alert">Chưa gửi được. Kiểm tra kết nối và thử lại nhé.</p>}
  </section>;
}
