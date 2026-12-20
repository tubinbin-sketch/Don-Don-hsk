import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { sameShortcuts, MAX_SHORTCUTS, type ShortcutRole } from '../../utils/shortcutModel';
import { createShortcutSession } from '../../utils/shortcutSync';
import type { NavItem, NavSection } from './AppShell';

export { MAX_SHORTCUTS };

// The first group contains the defaults. Older versions shared one unsanitized
// list between roles. Only keep destinations available in the current menu.
export function organizeNavigation(sections: NavSection[], saved: unknown) {
  const defaults = sections[0].items.slice(0, MAX_SHORTCUTS);
  const candidates = sections.flatMap(section => section.items);
  const available = new Map(candidates.map(item => [item.id, item]));
  const pins = Array.isArray(saved) ? [...new Set(saved)]
    .flatMap(id => available.get(id) ?? []).slice(0, MAX_SHORTCUTS) : [];
  const items = pins.length ? pins : defaults;
  const remaining = sections.map(section => ({
    ...section,
    items: section.items.filter(item => !items.includes(item)),
  })).filter(section => section.items.length);
  return { items, remaining, sections, defaults };
}

export function useNavigation(sections: NavSection[], role: ShortcutRole, uid: string | null) {
  const session = useMemo(() => createShortcutSession(uid, role), [uid, role]);
  const view = useSyncExternalStore(session.subscribe, session.read, session.read);
  useEffect(session.connect, [session]);
  return {
    ...organizeNavigation(sections, view.data.ids), role, uid, sync: view,
    temporary: view.temporary, save: session.save, refresh: session.refresh, discardAlternate: session.discardAlternate,
  };
}

export type Navigation = ReturnType<typeof useNavigation>;

export type StudentMenu = 'study' | 'personal';

// Keep persisted shortcut IDs independent of the presentation, including old
// shortcut sets and the teacher workspace. A customized list retains More.
export function studentMenus(nav: Pick<Navigation, 'role' | 'items' | 'defaults' | 'remaining'>) {
  const ids = (items: NavItem[]) => items.map(item => item.id);
  if (nav.role !== 'student' || !sameShortcuts(ids(nav.items), ids(nav.defaults))) return null;
  const lesson = nav.items.find(item => item.id === 'lesson');
  if (!lesson) return null;
  const personal: NavSection[] = [];
  const study: NavSection[] = [];
  for (const section of nav.remaining) {
    if (section.id === 'account') personal.unshift(section);
    else if (section.id === 'classroom-group') personal.push(section);
    else if (section.id === 'skill-exam') study.unshift({
      ...section, label: 'Bài học và ôn tập', items: [lesson, ...section.items],
    });
    else study.push(section);
  }
  if (!study.some(group => group.items.includes(lesson)) || !personal.length) return null;
  return { study, personal };
}
