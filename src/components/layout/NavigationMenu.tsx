import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { normalizeFoldedSearchText } from '../../utils/hskStudyHelpers';
import { Search, Images, PenTool, PlayCircle, ArrowLeft, ArrowRight, Check, ChevronDown, Lock, Pencil, PinOff, RotateCcw, User, X } from 'lucide-react';
import type { NavItem, NavSection } from './AppShell';
import { SKILL_BY_SECTION_ID, skillOfNav } from '../brand/skillAccent';
import { MAX_SHORTCUTS, studentMenus, type StudentMenu, type Navigation } from './navigation';
import { sameShortcuts } from '../../utils/shortcutModel';
import { getLoadedFirebase } from '../../firebaseClient';
import { dailyHanzi, IdiomAudioButton } from '../home/DailyHanziCard';
import './navigation.css';

export function renderBadge(badge: NavItem['badge']) {
  return typeof badge === 'number' ? (badge > 99 ? '99+' : badge > 0 ? badge : null) : badge || null;
}

export function badgeCount(items: NavItem[]) {
  return items.reduce((sum, item) => sum + (typeof item.badge === 'number' ? item.badge : 0), 0);
}

function Badge({ value }: { value: NavItem['badge'] }) {
  const label = renderBadge(value);
  return label ? <span className="nav-quantity">{label}</span> : null;
}

interface MenuProps {
  navigation: Navigation;
  activeId: string;
}

interface DialogProps extends MenuProps {
  onClose: () => void;
  customize?: boolean;
  reviewDraft?: boolean;
  group?: { label: string; sections: NavSection[] };
}

const toolHints: Record<string, string> = {
  flashcard: 'Ôn từ theo lịch SRS', lesson: 'Từ vựng, ví dụ', tones: 'Phân biệt bốn thanh',
  shadowing: 'Shadowing, hội thoại', dictation: 'Nghe và gõ chữ', hskk: 'Thi nói',
  drills: 'Trò chơi, trắc nghiệm', reading: 'Bài đọc HSK', literature: 'Mẫu câu, thơ',
  profile: 'Tài khoản, tiến độ', settings: 'Giao diện, giọng đọc, ngoại tuyến',
  studyroom: 'Phòng học nhóm', homework: 'Xem và nộp bài', leaderboard: 'Điểm của lớp',
  dictionary: 'Tra từ, dịch câu', practice: 'Đề thi thử', pictures: 'Học qua tranh', handwriting: 'Tập viết chữ Hán',
};

function useQuickTools(): NavSection {
  const navigate = useNavigate();
  return { id: 'quick', label: 'Bắt đầu nhanh', icon: PlayCircle, items: [
    { id: 'today', label: 'Buổi học', icon: PlayCircle, onSelect: () => navigate('/?muc=buoi-hoc') },
    { id: 'handwriting', label: 'Viết chữ', icon: PenTool, onSelect: () => navigate('/viet-chu') },
    { id: 'pictures', label: 'Thư viện tranh', icon: Images, onSelect: () => navigate('/?tranh=thu-vien') },
  ] };
}

export function NavigationDialog({ navigation, activeId, onClose, customize = false, reviewDraft = false, group }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const content = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(customize);
  const current = navigation.items.map(item => item.id);
  const base = useRef(current);
  const [draft, setDraft] = useState(() => reviewDraft && navigation.sync.alternate ? navigation.sync.alternate : current);
  const [selectedId, setSelectedId] = useState(draft[0]);
  const updated = !sameShortcuts(base.current, current);
  const { status, alternate, temporary } = navigation.sync;
  const anonymous = Boolean(navigation.uid && getLoadedFirebase()?.auth.currentUser?.isAnonymous);
  const syncLabel = {
    device: temporary ? 'Chưa thể lưu trên máy này' : 'Chỉ lưu trên máy này',
    loading: 'Đang tải lối tắt…',
    saving: 'Đang đồng bộ…',
    saved: anonymous ? 'Đã lưu theo mã người học' : 'Đã đồng bộ với tài khoản',
    waiting: 'Chưa đồng bộ',
    conflict: 'Đang dùng bản mới trên tài khoản',
  }[status];
  const focusAfterMove = useRef<HTMLButtonElement | null>(null);
  const full = draft.length >= MAX_SHORTCUTS;
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const keywords = normalizeFoldedSearchText(query).trim().split(/\s+/).filter(Boolean);
  const quick = useQuickTools();
  const browsing = group?.sections ?? navigation.remaining;
  const showQuick = navigation.role === 'student' && (!group || group.sections.some(s => s.id === 'skill-exam'));
  const sections = editing ? navigation.sections : keywords.length
    ? (navigation.role === 'student' ? [quick, ...navigation.sections] : navigation.sections)
      .map(section => ({ ...section, items: section.items.filter(item => {
        const text = normalizeFoldedSearchText([section.label, item.label, item.shortLabel, toolHints[item.id]].join(' '));
        return keywords.every(word => text.includes(word));
      }) })).filter(s => s.items.length)
    : showQuick ? [quick, ...browsing] : browsing;
  const resultCount = sections.reduce((n, s) => n + s.items.length, 0);
  useLayoutEffect(() => { content.current?.scrollTo(0, 0); }, [query]);
  const options = navigation.sections.flatMap(section => section.items);
  const picked = draft.flatMap(id => options.find(item => item.id === id) ?? []);
  const selectedPin = picked.find(item => item.id === selectedId) ?? picked[0];
  const position = picked.indexOf(selectedPin);

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  useLayoutEffect(() => {
    content.current?.scrollTo(0, 0);
    dialog.current?.querySelector<HTMLElement>('h2')?.focus();
  }, [editing]);

  useLayoutEffect(() => {
    // Moving a focused DOM node can drop keyboard focus in some browsers.
    focusAfterMove.current?.focus();
    focusAfterMove.current = null;
  }, [draft]);

  React.useEffect(() => {
    const media = window.matchMedia('(min-width: 64rem)');
    media.addEventListener('change', onClose);
    return () => media.removeEventListener('change', onClose);
  }, [onClose]);

  // Follow a late sign-in response until the learner has started editing.
  // Never discard a draft when another device changes the saved order.
  useLayoutEffect(() => {
    if (updated && (!editing || sameShortcuts(base.current, draft))) {
      base.current = current;
      setDraft(current);
      setSelectedId(current[0]);
    }
  }, [updated, editing, current, draft]);

  function toggle(id: string) {
    if (draft.includes(id)) {
      const next = draft.filter(value => value !== id);
      if (id === selectedPin?.id) setSelectedId(next[position] ?? next.at(-1));
      setDraft(next);
    } else if (!full) {
      setSelectedId(id);
      setDraft([...draft, id]);
    }
  }

  function move(index: number, offset: -1 | 1, button?: HTMLButtonElement) {
    const target = index + offset;
    if (target < 0 || target >= draft.length) return;
    const next = [...draft];
    [next[index], next[target]] = [next[target], next[index]];
    focusAfterMove.current = button ?? null;
    setSelectedId(draft[index]);
    setDraft(next);
  }

  function replaceDraft(items: NavItem[]) {
    base.current = current;
    setDraft(items.map(item => item.id));
    setSelectedId(items[0]?.id);
  }

  return (
    <dialog ref={dialog} className="nav-sheet" aria-labelledby={title}
      data-testid="app-tabbar-more-sheet"
      // Keep lesson, flashcard and test shortcuts from changing the page behind this dialog.
      onKeyDown={event => event.stopPropagation()}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="nav-sheet-inner" data-tools={!editing && showQuick ? 'study' : undefined}>
        <header>
          {editing && !customize && (
            <button type="button" className="nav-sheet-back" aria-label="Quay lại công cụ và bỏ thay đổi"
              onClick={() => { replaceDraft(navigation.items); setEditing(false); }}>
              <ArrowLeft size={19} aria-hidden="true"/>
            </button>
          )}
          <div className="nav-sheet-title">
            <h2 id={title} tabIndex={-1}>{editing ? 'Chọn lối tắt' : group?.label ?? 'Thêm công cụ'}</h2>
            {editing && <span role="status" data-testid="nav-sync-status">{syncLabel}</span>}
          </div>
          {editing && navigation.uid && status !== 'loading' && status !== 'saving' && (
            <button type="button" className="nav-sheet-refresh" data-testid="nav-sync-refresh"
              aria-label="Đồng bộ lại lối tắt" title="Đồng bộ lại lối tắt" onClick={() => void navigation.refresh()}>
              <RotateCcw size={17} aria-hidden="true"/>
            </button>
          )}
          {!editing && <button type="button" data-testid="tabbar-customize" className="nav-edit"
            onClick={() => { replaceDraft(navigation.items); setEditing(true); }}><Pencil size={15} aria-hidden="true"/>Sửa lối tắt</button>}
          <button type="button" className="nav-sheet-close" aria-label={editing ? 'Hủy thay đổi' : 'Đóng danh sách'}
            onClick={onClose}><X size={20} aria-hidden="true"/></button>
        </header>
        {editing && (
          <div className="nav-pin-help">
            {updated ? (
              <div className="nav-recovery">Máy khác vừa đổi lối tắt.
                <button type="button" onClick={() => replaceDraft(navigation.items)}>Xem bản mới</button>
              </div>
            ) : alternate && sameShortcuts(current, draft) ? (
              <div className="nav-recovery">Máy này có bản chưa lưu.
                <button type="button" onClick={() => { setDraft(alternate); setSelectedId(alternate[0]); }}>Xem lại</button>
              </div>
            ) : null}
            <p role="status" aria-atomic="true">
              {draft.length}/{MAX_SHORTCUTS} · {full ? 'Bỏ ghim để thêm mục khác.' : 'Chọn thêm lối tắt bên dưới.'}
              <span className="sr-only">{picked.map(item => item.shortLabel || item.label).join(', ')}</span>
            </p>
            {selectedPin && (
              <>
                <div className="nav-pin-preview" aria-label="Chọn lối tắt để sắp xếp" role="group">
                  {picked.map((item, index) => {
                    const Icon = item.icon;
                    return (
                      <button key={item.id} type="button" data-testid={'nav-order-' + item.id}
                        aria-pressed={item === selectedPin} aria-keyshortcuts="ArrowLeft ArrowRight"
                        aria-label={`${item.shortLabel || item.label}, vị trí ${index + 1} trên ${picked.length}`}
                        onClick={() => setSelectedId(item.id)}
                        onKeyDown={event => {
                          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                          event.preventDefault();
                          move(index, event.key === 'ArrowLeft' ? -1 : 1, event.currentTarget);
                        }}>
                        <Icon size={18} aria-hidden="true"/>
                        {item.shortLabel || item.label}
                      </button>
                    );
                  })}
                </div>
                <div className="nav-pin-actions" role="group" aria-label={selectedPin.label}>
                  <button type="button" data-testid="nav-move-left" aria-disabled={position === 0}
                    onClick={() => move(position, -1)}><ArrowLeft size={16} aria-hidden="true"/>Sang trái</button>
                  <button type="button" data-testid="nav-move-right" aria-disabled={position === picked.length - 1}
                    onClick={() => move(position, 1)}>Sang phải<ArrowRight size={16} aria-hidden="true"/></button>
                  <button type="button" data-testid="nav-unpin" onClick={() => toggle(selectedPin.id)}>
                    <PinOff size={15} aria-hidden="true"/>Bỏ ghim
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        {!editing && <div className="tool-search">
          <Search size={19} aria-hidden="true"/>
          <input ref={search} type="search" aria-label="Tìm trong tất cả công cụ" placeholder="Tìm công cụ, bài học…" maxLength={70}
            value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Escape' && query) { e.preventDefault(); setQuery(''); }
              if (e.key === 'ArrowDown' || (e.key === 'Enter' && keywords.length && resultCount === 1)) {
                e.preventDefault();
                const first = content.current?.querySelector<HTMLButtonElement>('li button');
                if (e.key === 'Enter') first?.click(); else first?.focus();
              }
            }}/>
          {query && <button type="button" aria-label="Xóa tìm kiếm" onClick={() => { setQuery(''); search.current?.focus(); }}><X size={17} aria-hidden="true"/></button>}
        </div>}
        <div className="nav-sheet-content" ref={content}>
          {!editing && !!keywords.length && <p role="status" className="tool-count">
            {resultCount ? resultCount + ' công cụ phù hợp' : 'Không tìm thấy công cụ. Thử “nghe” hoặc “đọc”.'}
          </p>}
          {sections.map(section => (
            <section key={section.id} aria-label={section.label} className={section === quick ? 'tool-quick' : undefined}>
              <h3>{section.label}</h3>
              <ul>
                {section.items.map(item => {
                  const selected = draft.includes(item.id);
                  const Icon = item.icon;
                  return (
                    <li key={item.id}>
                      <button type="button" data-skill={skillOfNav(item.id)}
                        data-testid={editing ? 'pin-' + item.id : item.testId && item.testId + '-tab'}
                        aria-pressed={editing ? selected : undefined}
                        aria-current={!editing && activeId === item.id ? 'page' : undefined}
                        aria-disabled={editing && full && !selected ? true : undefined}
                        onClick={() => {
                          if (editing) return toggle(item.id);
                          dialog.current?.close();
                          onClose();
                          item.onSelect();
                        }}>
                        <Icon size={18} aria-hidden="true"/>
                        <span>{item.label}{!editing && section !== quick && toolHints[item.id] &&
                          <small className="tool-hint" aria-hidden="true">{toolHints[item.id]}</small>}</span>
                        {editing ? (selected && <Check size={16} aria-hidden="true"/>) : <Badge value={item.badge}/>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        {editing && (
          <footer>
            <button type="button" className="nav-reset" onClick={() => replaceDraft(navigation.defaults)}>
              <RotateCcw size={15} aria-hidden="true" />Mặc định
            </button>
            <button type="button" className="nav-save" data-testid="nav-save" disabled={!draft.length}
              onClick={() => { navigation.save(draft); onClose(); }}>Lưu lối tắt</button>
          </footer>
        )}
      </div>
    </dialog>
  );
}

export function useStudentMenu(navigation: Navigation, activeId: string) {
  const [opened, setOpened] = useState<StudentMenu | null>(null);
  const groups = studentMenus(navigation);
  const labels = { study: 'Học tập', personal: 'Cá nhân' };
  if (!groups) return null;
  let current = activeId;
  function trigger(id: StudentMenu, icon: NavItem['icon']): NavItem {
    const links = groups![id].flatMap(s => s.items);
    if (links.some(link => link.id === activeId)) current = id;
    return {
      id, icon, label: labels[id], testId: 'menu-' + id, badge: badgeCount(links),
      onSelect: () => setOpened(id), menuExpanded: opened === id,
    };
  }
  const items = navigation.items.map(item => item.id === 'lesson' ? trigger('study', item.icon) : item);
  items.push(trigger('personal', User));
  return {
    items, activeId: current,
    dialog: opened && <NavigationDialog navigation={navigation} activeId={activeId}
      group={{ label: labels[opened], sections: groups[opened] }} onClose={() => setOpened(null)} />,
  };
}

function SidebarLinks({ items, activeId, afterPick }: {
  items: NavItem[]; activeId: string; afterPick: () => void;
}) {
  return (
    <ul>
      {items.map(item => {
        const Icon = item.icon;
        return <li key={item.id}>
          <button type="button" data-testid={item.testId} aria-current={item.id === activeId ? 'page' : undefined}
            data-skill={skillOfNav(item.id)} className="app-nav-link"
            aria-haspopup={item.menuExpanded != null ? 'dialog' : undefined} aria-expanded={item.menuExpanded}
            onClick={() => { item.onSelect(); if (item.menuExpanded == null) afterPick(); }}>
            <Icon aria-hidden="true" />
            <span>{item.label}</span>
            {item.locked && <Lock className="!w-3.5 !h-3.5" aria-label="Cần đăng nhập giáo viên" />}
            {!item.locked && <Badge value={item.badge}/>}
            {item.menuExpanded != null && <ChevronDown className="!size-4" aria-hidden="true"/>}
          </button>
        </li>;
      })}
    </ul>
  );
}

function SidebarSection({ section, activeId, afterPick }: {
  section: NavSection; activeId: string; afterPick: () => void;
}) {
  const containsActive = section.items.some(item => item.id === activeId);
  const [expanded, setExpanded] = useState(containsActive);
  const id = useId();
  const Icon = section.icon;
  React.useEffect(() => {
    if (containsActive) setExpanded(true);
  }, [containsActive, activeId]);
  return (
    <div className="nav-fold">
      <button type="button" className="app-nav-link" data-skill={SKILL_BY_SECTION_ID[section.id]}
        data-testid={'nav-group-' + section.id} data-current={containsActive && !expanded}
        aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(value => !value)}>
        <Icon aria-hidden="true"/>
        <span>{section.label}</span>
        {!expanded && <Badge value={badgeCount(section.items)} />}
        <ChevronDown aria-hidden="true"/>
      </button>
      <div id={id} hidden={!expanded}>
        <SidebarLinks items={section.items} activeId={activeId} afterPick={afterPick}/>
      </div>
    </div>
  );
}

function DailyIdiom() {
  const { idiom, idiomPinyin, idiomMeaning } = dailyHanzi();
  return (
    <section className="sidebar-idiom" aria-label="Thành ngữ hôm nay">
      <p>Thành ngữ hôm nay</p>
      <IdiomAudioButton idiom={idiom} />
      <p lang="zh-Latn-pinyin">{idiomPinyin}</p>
      <p>{idiomMeaning}</p>
    </section>
  );
}

export function SidebarNavigation({ navigation, activeId, afterPick }: MenuProps & { afterPick: () => void }) {
  const [editing, setEditing] = useState(false);
  const menu = useStudentMenu(navigation, activeId);
  const quick = useQuickTools();
  return (
    <div className="sidebar-body">
      <nav className="nav-compact" aria-label="Mục chính">
        <div className="nav-zone">
          <h2>Lối tắt</h2>
          <button type="button" data-testid="nav-customize" aria-haspopup="dialog" aria-label="Sửa lối tắt"
            onClick={() => setEditing(true)}><Pencil size={14} aria-hidden="true"/>Sửa</button>
        </div>
        <SidebarLinks items={menu?.items ?? navigation.items} activeId={menu?.activeId ?? activeId} afterPick={afterPick}/>
        {menu?.dialog}
        {navigation.role === 'student' && <div className="sidebar-quick">
          <div className="nav-zone"><h2>{quick.label}</h2></div>
          <SidebarLinks items={quick.items} activeId={activeId} afterPick={afterPick}/>
        </div>}
        {!menu && <div className="nav-zone"><h2>Công cụ</h2></div>}
        {!menu && navigation.remaining.map(section => (
          <SidebarSection key={section.id} section={section} activeId={activeId} afterPick={afterPick}/>
        ))}
        {editing && <NavigationDialog navigation={navigation} activeId={activeId} customize onClose={() => setEditing(false)}/>}
      </nav>
      {menu && <DailyIdiom />}
    </div>
  );
}
