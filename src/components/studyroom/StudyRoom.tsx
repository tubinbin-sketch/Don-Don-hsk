import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  addDoc, collection, doc, limit, onSnapshot, orderBy, query,
  Timestamp, serverTimestamp, setDoc, updateDoc,
} from 'firebase/firestore';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Flame, Send, Users, Video, Plus, ArrowRight, Copy, Trophy, Swords, ExternalLink, LogOut } from 'lucide-react';
import { auth, db, authenticatedFetchWithTokenRetry } from '../../firebase';
import { parseVideoUrl, platformNames } from '../../utils/videoLinks';
import { leaderboard, studyDay, type RoomResult } from '../../utils/roomQuiz';
import { StudyCorner } from '../toys/StudyCorner';
import { liveRoom, type RoomSignal } from '../../utils/liveRoom';
import { LiveChallenge } from './LiveChallenge';
import RoomQuiz from './RoomQuiz';

type Room = {
  name: string;
  members: string[];
  memberNames?: Record<string, string>;
  videoId?: string;
  arena?: { events: Parameters<typeof liveRoom>[0]; scores: RoomResult[] };
  streak?: { count: number; lastDate: string; checkins?: Record<string, string> };
};
type Msg = RoomResult & { id: string; text: string; time: number; signal?: RoomSignal };

export function parseYouTubeId(input: string): string | null {
  const link = parseVideoUrl(input);
  return link?.platform === 'youtube' ? link.videoId : null;
}

export function nextStreak(prev: { count: number; lastDate: string } | undefined, today: string, yesterday: string) {
  if (!prev) return { count: 1, lastDate: today };
  if (prev.lastDate === today) return prev;
  return { count: prev.lastDate === yesterday ? prev.count + 1 : 1, lastDate: today };
}

const validCode = (code: string) => /^[A-Z0-9]{6}$/.test(code);
const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), v => (v % 36).toString(36)).join('').toUpperCase();

export default function StudyRoom({ onOpenLogin }: { onOpenLogin: () => void }) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [params, setParams] = useSearchParams();
  const invite = params.get('ma')?.toUpperCase() || '';
  const [code, setCode] = useState(invite);
  const [name, setName] = useState('');
  const [localGame, setLocalGame] = useState(false);
  const [active, setActive] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const key = 'studyRoomId:' + user?.uid;

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => {
    let previous: string | null = null;
    try { if (user) previous = localStorage.getItem(key); } catch { /* private browsing */ }
    setActive(!invite && previous && validCode(previous) ? previous : '');
    setCode(invite);
  }, [invite, key, user]);

  const enter = async (join: boolean) => {
    if (!user) return onOpenLogin();
    const id = join ? code.trim().toUpperCase() : makeCode();
    if (!validCode(id)) return setError('Mã phòng gồm 6 chữ cái hoặc số.');
    setError(''); setBusy(true);
    const ref = doc(db, 'studyRooms', id);
    const displayName = (user.displayName || 'Bạn học').slice(0, 80);
    try {
      if (join) {
        const response = await authenticatedFetchWithTokenRetry('/api/learning/rooms/' + id + '/join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ displayName }),
        });
        if (response.status === 404) return setError('Chưa tìm thấy phòng. Bạn kiểm tra lại mã nhé.');
        if (response.status === 409) return setError('Phòng đã đầy (tối đa 50 thành viên).');
        if (response.status === 429) return setError('Bạn thử quá nhanh. Vui lòng đợi một lát rồi thử lại.');
        if (!response.ok) return setError('Chưa thể vào phòng. Hãy kiểm tra kết nối và thử lại.');
      } else {
        await setDoc(ref, {
          name: (name.trim() || 'Phòng của ' + displayName).slice(0, 80), ownerUid: user.uid,
          members: [user.uid], memberNames: { [user.uid]: displayName }, createdAt: serverTimestamp(),
        });
      }
      try { localStorage.setItem(key, id); } catch { /* session only */ }
      if (invite) setParams({}, { replace: true });
      setActive(id);
    } catch { setError('Chưa thể vào phòng. Hãy kiểm tra kết nối và thử lại.'); }
    finally { setBusy(false); }
  };

  if (user && active) return <LiveRoom key={user.uid + active} user={user} id={active} leave={() => {
    try { localStorage.removeItem(key); } catch { /* session only */ }
    setActive(''); setError('');
  }} />;

  return (
    <div className="study-shell room-lobby">
      <section className="room-invite study-panel">
        <div>
          <span className="study-eyebrow"><Users size={17}/> Phòng học cùng bạn</span>
          <h1>Hẹn nhau học <br/>tiếng Trung</h1>
          <p>Mỗi ngày đấu 6 từ, chia sẻ video yêu thích và rủ nhau đọc theo từng câu.</p>
        </div>
        <StudyCorner key={user?.uid} owner={user?.uid} />
      </section>
      <div className="room-lanes">
        <section className="study-panel room-block">
          <h2><Users/> Học từ xa</h2>
          <p>{user ? 'Gửi mã phòng cho bạn bè sau khi tạo.' : 'Đăng nhập để tạo phòng riêng hoặc vào phòng của bạn.'}</p>
          <form onSubmit={e => { e.preventDefault(); void enter(true); }}>
            <input aria-label="Mã phòng" value={code} maxLength={6} autoCapitalize="characters" autoComplete="off" placeholder="Mã phòng" onChange={e => setCode(e.target.value.toUpperCase())}/>
            <button className="study-btn primary" disabled={busy}>Vào phòng <ArrowRight size={16}/></button>
          </form>
          <form onSubmit={e => { e.preventDefault(); void enter(false); }}>
            {user && <input value={name} maxLength={80} aria-label="Tên phòng" placeholder="Đặt tên phòng" onChange={e => setName(e.target.value)}/>}
            <button className="study-btn grow" disabled={busy}><Plus size={17}/>{user ? 'Tạo phòng' : 'Đăng nhập để tạo phòng'}</button>
          </form>
          {error && <p role="alert">{error}</p>}
        </section>
        {localGame ? <RoomQuiz seed={studyDay()} onClose={() => setLocalGame(false)} /> :
          <section className="study-panel room-block room-offline">
            <h2><Swords/> Đấu nhanh 6 từ</h2>
            <p>Hai người, một điện thoại. Chọn đúng nghĩa rồi chuyền máy cho đội bạn.</p>
            <div className="room-teams"><span>Đội Cam</span> vs <span>Đội Lá</span></div>
            <button className="study-btn" onClick={() => setLocalGame(true)}>Chơi ngay trên máy này <ArrowRight size={17}/></button>
          </section>}
      </div>
    </div>
  );
}

function LiveRoom({ user, id, leave }: { user: User; id: string; leave: () => void }) {
  const [room, setRoom] = useState<Room>();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [videoInput, setVideoInput] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now);
  const today = studyDay(now);
  const [connected, setConnected] = useState(navigator.onLine);
  const { desks } = useMemo(() => liveRoom(messages.filter(m => m.signal?.kind === 'desk'), room?.members ?? [], now), [messages, room, now]);
  const { duel } = useMemo(() => {
    const events = room?.arena?.events;
    return liveRoom(Array.isArray(events) ? events.slice(-14).filter(e => e && typeof e.name === 'string' && typeof e.id === 'string') : [], room?.members ?? [], now);
  }, [room, now]);
  const chatMessages = messages.filter(m => !m.signal);
  const chat = useRef<HTMLDivElement>(null);
  const reference = () => doc(db, 'studyRooms', id);
  useEffect(() => {
    const online = () => setConnected(navigator.onLine);
    window.addEventListener('online', online);
    window.addEventListener('offline', online);
    const clock = setInterval(() => setNow(Date.now()), 15000);
    const unsubRoom = onSnapshot(doc(db, 'studyRooms', id), snap => {
      setNow(Date.now());
      if (snap.exists() && snap.data().members?.includes(user.uid)) setRoom(snap.data() as Room);
      else { setRoom(undefined); setError('Phòng không còn khả dụng.'); }
    }, () => setError('Chưa kết nối được với phòng.'));
    const q = query(collection(db, 'studyRooms', id, 'messages'), orderBy('createdAt', 'desc'), limit(200));
    const unsubMessages = onSnapshot(q, snap => {
      setNow(Date.now());
      setMessages(snap.docs.reverse().map(d => {
        const data = d.data({ serverTimestamps: 'estimate' });
        return { ...data, id: d.id, time: data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : 0 } as Msg;
      }));
    }, () => setError('Không đọc được tin nhắn của phòng.'));
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', online);
      unsubRoom(); unsubMessages(); clearInterval(clock); };
  }, [id, user.uid]);

  useEffect(() => {
    if (chat.current) chat.current.scrollTop = chat.current.scrollHeight;
  }, [chatMessages.at(-1)?.id, !!room]);

  const send = (message: string, signal?: RoomSignal) => addDoc(collection(reference(), 'messages'), {
    uid: user.uid, name: (room?.memberNames?.[user.uid] || user.displayName || 'Bạn học').slice(0, 80),
    text: message, ...(signal ? { signal } : {}), createdAt: serverTimestamp(),
  });

  const share = async (signal: RoomSignal | { kind: 'daily'; choices: number[]; day: string }) => {
    if (!connected) throw new Error('Offline');
    if (signal.kind === 'desk') { await send('Chia sẻ góc học', signal); return; }
    const response = await authenticatedFetchWithTokenRetry('/api/learning/rooms/' + id + '/play', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(signal),
    });
    if (response.status !== 204) throw new Error('Turn unavailable');
  };

  const setVideo = async () => {
    const link = parseVideoUrl(videoInput);
    if (!link) return setError('Dán đường dẫn bài đăng từ Douyin, Xiaohongshu hoặc YouTube.');
    setError('');
    try {
      await updateDoc(reference(), { videoId: link.platform === 'youtube' ? link.videoId : link.normalizedUrl });
      setVideoInput('');
    } catch { setError('Chưa chia sẻ được video.'); }
  };

  const checkIn = async () => {
    setError('');
    try {
      const response = await authenticatedFetchWithTokenRetry('/api/learning/rooms/' + id + '/checkin', {
        method: 'POST',
      });
      if (!response.ok) setError('Chưa điểm danh được. Hãy kiểm tra kết nối.');
    } catch { setError('Chưa điểm danh được. Hãy kiểm tra kết nối.'); }
  };

  const source = typeof room?.videoId === 'string' ? parseVideoUrl(room.videoId) : null;
  const checked = room?.members.filter(uid => room.streak?.checkins?.[uid] === today) || [];
  const results = room?.arena?.scores;
  const scores = leaderboard(Array.isArray(results) ? results.filter(r => r && typeof r.name === 'string' && room?.members.includes(r.uid)) : [], today);
  return <div className="study-shell room-live">
    <header className="room-heading">
      <div><span className="study-eyebrow">Mã phòng · {id}</span><h1>{room?.name || 'Phòng học'}</h1></div>
      <button className="study-btn" onClick={async () => {
        try { await navigator.clipboard.writeText(location.origin + '/phong-hoc?ma=' + id); setCopied(true); }
        catch { setError('Gửi mã ' + id + ' cho bạn để vào phòng.'); }
      }}><Copy size={17}/>{copied ? 'Đã sao chép' : 'Mời bạn'}</button>
      <button className="study-icon" onClick={leave} aria-label="Về sảnh" title="Về sảnh"><LogOut size={18}/></button>
    </header>
    {error && <p role="alert">{error}</p>}
    {!connected && <p role="status">Đang ngoại tuyến. Phòng sẽ kết nối lại khi có mạng. Bạn có thể ôn Flashcard trên máy.</p>}
    {room && <>
      <details className="room-corner study-panel">
        <summary>Góc học 3D · {desks.length} góc đã chia sẻ</summary>
        <StudyCorner owner={user.uid} desks={desks} onShare={share}/>
      </details>
      <div className="room-roll study-panel">
        <Flame className="text-primary"/>
        <div className="grow"><strong>{room.streak && [today, studyDay(Date.now() - 86400000)].includes(room.streak.lastDate) ? room.streak.count : 0} ngày liên tiếp</strong>
          <p>{checked.length}/{room.members.length} đã điểm danh · {room.members.map(uid => room.memberNames?.[uid] || 'Bạn học').join(', ')}</p>
        </div>
        <button className="study-btn primary" disabled={checked.includes(user.uid)} onClick={checkIn}>{checked.includes(user.uid) ? 'Đã điểm danh' : 'Điểm danh'}</button>
      </div>
      <div className="room-lanes">
        <div className="space-y-4">
          <LiveChallenge key={duel?.id} duel={duel} uid={user.uid} send={share}/>
          {playing ? <RoomQuiz key={today} seed={today + id} onClose={() => setPlaying(false)}
            onFinish={choices => share({ kind: 'daily', day: today, choices })}/> :
            <section className="study-panel room-block">
              <h2><Trophy/> Đấu nhanh 6 từ</h2>
              <p>Cùng một đề mỗi ngày. Mỗi người giữ điểm cao nhất.</p>
              <small>Máy chủ chấm từng đáp án và giữ điểm cao nhất hôm nay.</small>
              {scores.map(({ uid, name, score }, i) => <div key={uid} className="flex justify-between"><strong>{i + 1}. {name}</strong><span>{score}/6</span></div>)}
              <button className="study-btn primary" onClick={() => setPlaying(true)}><Swords size={17}/> Bắt đầu đấu</button>
            </section>}
          <section className="study-panel room-block">
            <h2><Video/> Video của phòng</h2>
            {source?.platform === 'youtube' && <iframe title="Video của phòng" className="aspect-video w-full rounded-xl" src={'https://www.youtube-nocookie.com/embed/' + source.videoId} allowFullScreen/>}
            {source && <div className="flex flex-wrap gap-2">
              <a href={source.normalizedUrl} target="_blank" rel="noopener noreferrer" className="study-btn"><ExternalLink size={16}/> {platformNames[source.platform]}</a>
              <Link className="study-btn primary" to={'/shadowing?che-do=video&video=' + encodeURIComponent(source.normalizedUrl)}>Luyện đọc theo</Link>
            </div>}
            <p>Chia sẻ liên kết công khai từ Douyin, Xiaohongshu hoặc YouTube với cả phòng.</p>
            <form onSubmit={e => { e.preventDefault(); void setVideo(); }}>
              <input aria-label="Liên kết video" placeholder="Dán liên kết" maxLength={2000} value={videoInput} onChange={e => setVideoInput(e.target.value)}/>
              <button className="study-btn">Chia sẻ</button>
            </form>
          </section>
        </div>
        <section className="study-panel room-block room-chat">
          <h2>Trò chuyện</h2>
          <div role="log" ref={chat} aria-label="Tin nhắn trong phòng">
            {!chatMessages.length && <p>Gửi lời chào đầu tiên bằng tiếng Trung nhé!</p>}
            {chatMessages.map(m => <div key={m.id} className={m.uid === user.uid ? 'mine' : ''}><small>{m.name}</small><span>{m.text}</span></div>)}
          </div>
          <form onSubmit={async e => {
            e.preventDefault();
            const message = text.trim();
            if (!message) return;
            setText(''); setError('');
            try { await send(message); }
            catch { setError('Tin nhắn chưa gửi được.'); setText(draft => draft || message); }
          }}>
            <input aria-label="Tin nhắn" maxLength={500} value={text} placeholder="Nhắn cho nhóm…" onChange={e => setText(e.target.value)}/>
            <button aria-label="Gửi" className="study-btn primary" disabled={!text.trim()}><Send size={16}/></button>
          </form>
        </section>
      </div>
    </>}
  </div>;
}
