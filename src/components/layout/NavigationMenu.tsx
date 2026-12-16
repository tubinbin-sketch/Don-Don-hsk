import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Lock, Pencil, RotateCcw, X } from 'lucide-react';
import type { NavItem, NavSection } from './AppShell';
import { SKILL_BY_SECTION_ID, skillOfNav } from '../brand/skillAccent';
import { MAX_SHORTCUTS, type Navigation } from './navigation';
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
}

export function NavigationDialog({ navigation, activeId, onClose, customize = false }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const content = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(customize);
  const [draft, setDraft] = useState(() => navigation.items.map(item => item.id));
  const full = draft.length >= MAX_SHORTCUTS;
  const sections = editing ? navigation.sections : navigation.remaining;
  const options = navigation.sections.flatMap(section => section.items);
  const picked = draft.flatMap(id => options.find(item => item.id === id) ?? []);

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  useLayoutEffect(() => {
    content.current?.scrollTo(0, 0);
    dialog.current?.querySelector<HTMLElement>('h2')?.focus();
  }, [editing]);

  React.useEffect(() => {
    const media = window.matchMedia('(min-width: 64rem)');
    media.addEventListener('change', onClose);
    return () => media.removeEventListener('change', onClose);
  }, [onClose]);

  function toggle(id: string) {
    setDraft(list => list.includes(id) ? list.filter(value => value !== id)
      : list.length < MAX_SHORTCUTS ? [...list, id] : list);
  }

  return (
    <dialog ref={dialog} className="nav-sheet" aria-labelledby={title}
      data-testid="app-tabbar-more-sheet"
      // Keep lesson, flashcard and test shortcuts from changing the page behind this dialog.
      onKeyDown={event => event.stopPropagation()}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="nav-sheet-inner">
        <header>
          <h2 id={title} tabIndex={-1}>{editing ? 'Chọn lối tắt' : 'Thêm công cụ'}</h2>
          {!editing && <button type="button" data-testid="tabbar-customize" className="nav-edit"
            onClick={() => setEditing(true)}><Pencil size={15} aria-hidden="true"/>Sửa lối tắt</button>}
          <button type="button" className="nav-sheet-close" aria-label={editing ? 'Hủy thay đổi' : 'Đóng danh sách'}
            onClick={onClose}><X size={20} aria-hidden="true"/></button>
        </header>
        {editing && (
          <div className="nav-pin-help">
            <p role="status">{draft.length}/{MAX_SHORTCUTS} lối tắt · {full ? 'Bỏ một mục để chọn mục khác.' : 'Chọn theo thứ tự bạn muốn.'}</p>
            <div className="nav-pin-preview" aria-label="Lối tắt đã chọn" role="group">
              {picked.map(item => <button key={item.id} type="button" aria-label={'Bỏ ghim ' + (item.shortLabel || item.label)}
                onClick={() => toggle(item.id)}>{item.shortLabel || item.label}<X size={13} aria-hidden="true"/></button>)}
            </div>
          </div>
        )}
        <div className="nav-sheet-content" ref={content}>
          {sections.map(section => (
            <section key={section.id} aria-label={section.label}>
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
                        <span>{item.label}</span>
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
            <button type="button" className="nav-reset" onClick={() => setDraft(navigation.defaults.map(item => item.id))}>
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
            onClick={() => { item.onSelect(); afterPick(); }}>
            <Icon aria-hidden="true" />
            <span>{item.label}</span>
            {item.locked && <Lock className="!w-3.5 !h-3.5" aria-label="Cần đăng nhập giáo viên" />}
            {!item.locked && <Badge value={item.badge}/>}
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

export function SidebarNavigation({ navigation, activeId, afterPick }: MenuProps & { afterPick: () => void }) {
  const [editing, setEditing] = useState(false);
  return (
    <nav className="nav-compact" aria-label="Mục chính">
      <div className="nav-zone">
        <h2>Lối tắt</h2>
        <button type="button" data-testid="nav-customize" aria-haspopup="dialog" aria-label="Sửa lối tắt"
          onClick={() => setEditing(true)}><Pencil size={14} aria-hidden="true"/>Sửa</button>
      </div>
      <SidebarLinks items={navigation.items} activeId={activeId} afterPick={afterPick}/>
      <div className="nav-zone"><h2>Công cụ</h2></div>
      {navigation.remaining.map(section => (
        <SidebarSection key={section.id} section={section} activeId={activeId} afterPick={afterPick}/>
      ))}
      {editing && <NavigationDialog navigation={navigation} activeId={activeId} customize onClose={() => setEditing(false)}/>}
    </nav>
  );
}
