import { useState } from 'react';
import type { NavSection } from './AppShell';

export const MAX_SHORTCUTS = 4;
type Role = 'student' | 'teacher';

function readShortcuts(role: Role): unknown {
  try {
    const value = localStorage.getItem('tabBarIds:' + role) ?? localStorage.getItem('tabBarIds');
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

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

export function useNavigation(sections: NavSection[], role: Role) {
  const [saved, setSaved] = useState(() => ({
    student: readShortcuts('student'),
    teacher: readShortcuts('teacher'),
  }));
  const [temporary, setTemporary] = useState(false);
  function save(ids: string[]) {
    setSaved(previous => ({ ...previous, [role]: ids }));
    try {
      localStorage.setItem('tabBarIds:' + role, JSON.stringify(ids));
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
  }
  return { ...organizeNavigation(sections, saved[role]), save, temporary, role };
}

export type Navigation = ReturnType<typeof useNavigation>;
