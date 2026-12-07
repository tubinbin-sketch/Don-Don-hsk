import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc, arrayUnion, collection, doc, getDoc, limit, onSnapshot, orderBy, query,
  serverTimestamp, setDoc, updateDoc,
} from 'firebase/firestore';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Flame, Send, Users, Video, Plus, LogIn, Copy } from 'lucide-react';
import { auth, db } from '../../firebase';

type Room = {
  name: string;
  ownerUid: string;
  members: string[];
  memberNames?: Record<string, string>;
  videoId?: string;
  streak?: { count: number; lastDate: string; checkins?: Record<string, string> };
};
type Msg = { id: string; uid: string; name: string; text: string };

const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
const yesterdayKey = () => dayKey(new Date(Date.now() - 86_400_000));

/** Lấy videoId từ link YouTube (watch, youtu.be, shorts, embed) hoặc chính id. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/);
  return m ? m[1] : null;
}

/** Chuỗi tăng 1 nếu hôm qua đã học, giữ nguyên nếu hôm nay đã tính, ngược lại về 1. */
export function nextStreak(prev: { count: number; lastDate: string } | undefined, today: string, yesterday: string) {
  if (!prev) return { count: 1, lastDate: today };
  if (prev.lastDate === today) return prev;
  return { count: prev.lastDate === yesterday ? prev.count + 1 : 1, lastDate: today };
}

const makeCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();

export default function StudyRoom() {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [roomId, setRoomId] = useState<string | null>(() => localStorage.getItem('studyRoomId'));
  const [room, setRoom] = useState<Room | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [codeInput, setCodeInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [videoInput, setVideoInput] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const chatEnd = useRef<HTMLDivElement | null>(null);

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Bạn học';

  useEffect(() => {
    if (!roomId || !user) return;
    localStorage.setItem('studyRoomId', roomId);
    const unsubRoom = onSnapshot(doc(db, 'studyRooms', roomId), (snap) => {
      if (!snap.exists()) { setError('Không tìm thấy phòng.'); setRoomId(null); localStorage.removeItem('studyRoomId'); return; }
      setRoom(snap.data() as Room);
    }, () => setError('Không có quyền vào phòng này.'));
    const q = query(collection(db, 'studyRooms', roomId, 'messages'), orderBy('createdAt', 'asc'), limit(200));
    const unsubMsg = onSnapshot(q, (snap) => setMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Msg, 'id'>) }))));
    return () => { unsubRoom(); unsubMsg(); };
  }, [roomId, user]);

  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length]);

  const createRoom = async () => {
    if (!user) return;
    const id = makeCode();
    await setDoc(doc(db, 'studyRooms', id), {
      name: nameInput.trim() || `Phòng của ${displayName}`,
      ownerUid: user.uid,
      members: [user.uid],
      memberNames: { [user.uid]: displayName },
      createdAt: serverTimestamp(),
    });
    setRoomId(id);
  };

  const joinRoom = async () => {
    if (!user) return;
    const id = codeInput.trim().toUpperCase();
    setError('');
    try {
      const ref = doc(db, 'studyRooms', id);
      if (!(await getDoc(ref)).exists()) { setError('Mã phòng không đúng.'); return; }
      await updateDoc(ref, { members: arrayUnion(user.uid), [`memberNames.${user.uid}`]: displayName });
      setRoomId(id);
    } catch { setError('Không vào được phòng.'); }
  };

  const send = async () => {
    if (!user || !roomId || !text.trim()) return;
    const t = text.trim().slice(0, 500);
    setText('');
    await addDoc(collection(db, 'studyRooms', roomId, 'messages'), { uid: user.uid, name: displayName, text: t, createdAt: serverTimestamp() });
  };

  const setVideo = async () => {
    const id = parseYouTubeId(videoInput);
    if (!id || !roomId) { setError('Link YouTube không hợp lệ.'); return; }
    setError('');
    setVideoInput('');
    await updateDoc(doc(db, 'studyRooms', roomId), { videoId: id });
  };

  const checkIn = async () => {
    if (!user || !roomId || !room) return;
    const today = dayKey();
    const s = nextStreak(room.streak, today, yesterdayKey());
    await updateDoc(doc(db, 'studyRooms', roomId), {
      'streak.count': s.count, 'streak.lastDate': s.lastDate, [`streak.checkins.${user.uid}`]: today,
    });
  };

  const leave = () => { setRoomId(null); setRoom(null); setMessages([]); localStorage.removeItem('studyRoomId'); };

  const checkedToday = useMemo(() => Object.entries(room?.streak?.checkins || {}).filter(([, d]) => d === dayKey()).map(([u]) => u), [room]);

  if (!user) {
    return <div className="mx-auto max-w-lg p-6 text-center text-ink-subtle">Hãy đăng nhập để học cùng bạn bè.</div>;
  }

  if (!roomId || !room) {
    return (
      <div className="mx-auto max-w-lg space-y-4 p-4" data-testid="studyroom-lobby">
        <h1 className="text-2xl font-bold">Phòng học cùng bạn bè</h1>
        <p className="text-sm text-ink-subtle">Cùng xem video, chat và giữ chuỗi học mỗi ngày.</p>
        <div className="space-y-2 rounded-3xl border border-border bg-surface p-4">
          <input value={nameInput} onChange={(e) => setNameInput(e.target.value)} placeholder="Tên phòng (tuỳ chọn)" className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2" />
          <button onClick={createRoom} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2.5 font-semibold text-white"><Plus className="h-4 w-4" />Tạo phòng mới</button>
        </div>
        <div className="flex gap-2 rounded-3xl border border-border bg-surface p-4">
          <input value={codeInput} onChange={(e) => setCodeInput(e.target.value)} placeholder="Nhập mã phòng" maxLength={6} className="min-w-0 flex-1 rounded-xl border border-border bg-surface-2 px-3 py-2 uppercase" />
          <button onClick={joinRoom} className="flex items-center gap-1 rounded-xl bg-surface-2 px-4 font-semibold"><LogIn className="h-4 w-4" />Vào</button>
        </div>
        {error && <p className="text-sm text-red-500">{error}</p>}
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-4 p-3 lg:grid-cols-[1fr_340px]" data-testid="studyroom">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold">{room.name}</h1>
          <button onClick={() => navigator.clipboard?.writeText(roomId)} className="flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1 text-xs font-mono"><Copy className="h-3 w-3" />{roomId}</button>
          <span className="flex items-center gap-1 text-xs text-ink-subtle"><Users className="h-3.5 w-3.5" />{room.members.length}</span>
          <button onClick={leave} className="ml-auto text-xs text-ink-subtle underline">Rời phòng</button>
        </div>
        <div className="aspect-video overflow-hidden rounded-3xl bg-black">
          {room.videoId ? (
            <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${room.videoId}`} title="Video học chung" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-white/70"><Video className="h-10 w-10" />Dán link YouTube để cả phòng cùng xem</div>
          )}
        </div>
        <div className="flex gap-2">
          <input value={videoInput} onChange={(e) => setVideoInput(e.target.value)} placeholder="Link video / phim YouTube" className="min-w-0 flex-1 rounded-xl border border-border bg-surface-2 px-3 py-2" />
          <button onClick={setVideo} className="rounded-xl bg-primary px-4 font-semibold text-white">Chiếu</button>
        </div>
        <div className="flex items-center gap-3 rounded-3xl border border-border bg-surface p-4" data-testid="studyroom-streak">
          <Flame className="h-9 w-9 text-orange-500" />
          <div className="flex-1">
            <div className="text-lg font-bold">Chuỗi {room.streak?.count || 0} ngày</div>
            <div className="text-xs text-ink-subtle">Hôm nay: {checkedToday.map((u) => room.memberNames?.[u] || 'bạn').join(', ') || 'chưa ai điểm danh'}</div>
          </div>
          <button onClick={checkIn} disabled={checkedToday.includes(user.uid)} className="rounded-xl bg-orange-500 px-4 py-2 font-semibold text-white disabled:opacity-50">
            {checkedToday.includes(user.uid) ? 'Đã học ✓' : 'Điểm danh'}
          </button>
        </div>
        {error && <p className="text-sm text-red-500">{error}</p>}
      </section>
      <aside className="flex h-[60vh] flex-col rounded-3xl border border-border bg-surface lg:h-[calc(100dvh-140px)]">
        <div className="border-b border-border px-4 py-3 font-semibold">Trò chuyện</div>
        <div className="flex-1 space-y-2 overflow-y-auto p-3">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.uid === user.uid ? 'justify-end' : ''}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${m.uid === user.uid ? 'bg-primary text-white' : 'bg-surface-2'}`}>
                {m.uid !== user.uid && <div className="text-[11px] font-semibold opacity-70">{m.name}</div>}
                {m.text}
              </div>
            </div>
          ))}
          <div ref={chatEnd} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="flex gap-2 border-t border-border p-2">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Nhắn tin…" className="min-w-0 flex-1 rounded-full bg-surface-2 px-4 py-2" />
          <button type="submit" aria-label="Gửi" className="rounded-full bg-primary p-2.5 text-white"><Send className="h-4 w-4" /></button>
        </form>
      </aside>
    </div>
  );
}
