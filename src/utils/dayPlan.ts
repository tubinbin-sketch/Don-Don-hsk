import type { Activity, ActivityTimes } from './studyTime';

// Allocate whole minutes by largest unmet share. Extra time spent in any
// activity counts toward the daily goal, including time from older versions.
export function dayPlan(goal: number, minutes: number, times: ActivityTimes, priority: Activity) {
  const order: Activity[] = ['words', 'listening', 'practice'];
  const rows = order.map(activity => {
    const weight = activity === priority ? .4 : .3;
    return { activity, remaining: 0, deficit: Math.max(0, goal * weight - times[activity] / 60) };
  });
  const remaining = Math.max(0, Math.min(60, Math.floor(goal - minutes)));
  for (let i = 0; i < remaining; i++) {
    const best = rows.reduce((a, b) => b.deficit > a.deficit ? b : a);
    best.remaining++;
    best.deficit--;
  }
  return rows.filter(r => r.remaining > 0)
    .sort((a,b) => Number(b.activity === priority) - Number(a.activity === priority));
}
