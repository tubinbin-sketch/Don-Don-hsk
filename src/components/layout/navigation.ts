import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { MAX_SHORTCUTS, type ShortcutRole } from '../../utils/shortcutModel';
import { createShortcutSession } from '../../utils/shortcutSync';
import type { NavSection } from './AppShell';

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
