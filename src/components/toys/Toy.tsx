import React, { useEffect, useRef, useState } from 'react';
import { LocateFixed, RotateCcw, RotateCw } from 'lucide-react';
import type { createStage, Pose, ToyFile } from './stage';
import type { SceneWord } from './sceneWords';
import type { Place } from '../home/dialogueScenes';
import { modelBudget } from './modelBudget';

type Stage = Awaited<ReturnType<typeof createStage>>;
interface Props extends Pose {
  file: ToyFile;
  setting?: Place;
  label: string;
  interactive?: boolean;
  onPick?: (word: SceneWord) => void;
  onReady?: (active: boolean) => void;
}

export function Toy({ file, setting, label, interactive, onPick, onReady, ...pose }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Stage>(undefined);
  const [status, setStatus] = useState<'poster' | 'ready' | 'failed'>('poster');
  const [loadRequested, setLoadRequested] = useState(false);
  const [manual, setManual] = useState(false);
  const angle = useRef(0);
  const drag = useRef<{x: number; y: number; angle: number; moved: boolean} | null>(null);
  const latest = useRef(pose);
  const { item, avatar, decor, souvenir, open, wave, reaction, focusWord } = pose;
  useEffect(() => { onReady?.(status === 'ready'); }, [status, onReady]);
  useEffect(() => {
    latest.current = { item, avatar, decor, souvenir, open, wave, reaction, focusWord };
    scene.current?.pose(latest.current);
  }, [item, avatar, decor, souvenir, open, wave, reaction, focusWord]);
  useEffect(() => { angle.current = 0; scene.current?.rotate(0); }, [item, file, setting]);

  useEffect(() => {
    const el = canvas.current!;
    setStatus('poster');
    if (!window.WebGL2RenderingContext || !window.IntersectionObserver) {
      setStatus('failed');
      return;
    }
    const budget = modelBudget(navigator, window.innerWidth);
    const hold = budget.manual && !loadRequested;
    setManual(hold);
    if (hold) return;
    const abort = new AbortController();
    const { signal } = abort;
    let pending = false, inView = false;
    const fail = () => {
      if (!signal.aborted) {
        scene.current = undefined;
        setStatus('failed');
        abort.abort();
      }
    };
    const load = async () => {
      if (signal.aborted || pending) return;
      pending = true;
      try {
        const context = el.getContext('webgl2', { alpha: true, antialias: !budget.lite, powerPreference: 'low-power' });
        if (!context) { fail(); return; }
        const { createStage } = await import('./stage');
        if (signal.aborted) return;
        const stage = await createStage(el, context, file, signal, () => setStatus('ready'), setting);
        if (!stage || signal.aborted) return;
        scene.current = stage;
        stage.pose(latest.current);
        stage.show(inView && !document.hidden);
      } catch { fail(); }
    };
    const visibility = () => {
      if (inView && !document.hidden) void load();
      scene.current?.show(inView && !document.hidden);
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      visibility();
    });
    observer.observe(el);
    el.addEventListener('webglcontextlost', fail, { signal });
    document.addEventListener('visibilitychange', visibility, { signal });
    if (file === 'welcome') {
      el.addEventListener('pointerleave', () => scene.current?.look(0, 0), { signal });
      el.addEventListener('pointermove', e => {
        if (!inView || e.buttons || e.pointerType !== 'mouse') return;
        const rect = el.getBoundingClientRect();
        const clamp = (v: number) => Math.min(1, Math.max(-1, v));
        scene.current?.look(clamp((e.clientX - rect.left) / rect.width * 2 - 1), clamp((e.clientY - rect.top) / rect.height * 2 - 1));
      }, { passive: true, signal });
    }
    return () => { observer.disconnect(); abort.abort(); scene.current = undefined; };
  }, [file, setting, loadRequested]);

  const rotateTo = (next: number) => {
    // The two back walls obscure the classroom at extreme angles.
    angle.current = setting ? Math.max(-.85, Math.min(.85, next)) : file === 'classroom' ? Math.max(-1.14, Math.min(.98, next)) : next;
    scene.current?.rotate(angle.current);
  };
  const canRotate = interactive && status === 'ready';
  const poster = file === 'classroom' && (avatar || decor) ? 'desk' + avatar + decor
    : item || (file === 'chest' && open ? 'opened' : file);
  return (
    <div className={'toy toy-' + file} data-state={status} data-model={poster} data-reaction={reaction}>
      {status !== 'ready' && <img src={'/models/' + poster + '.webp'} loading={file === 'welcome' ? 'eager' : 'lazy'} alt="" aria-hidden="true" />}
      <canvas ref={canvas} role="img" aria-label={label} data-rotate={!!canRotate}
        tabIndex={canRotate ? 0 : undefined}
        aria-keyshortcuts={canRotate ? 'ArrowLeft ArrowRight Home' : undefined}
        onKeyDown={e => {
          if (!canRotate || e.altKey || e.ctrlKey || e.metaKey) return;
          if (e.key === 'Home') rotateTo(0);
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
            rotateTo(angle.current + (e.key === 'ArrowRight' ? 1 : -1) * Math.PI / 8);
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
        onPointerDown={e => {
          if (!canRotate || !e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, angle: angle.current, moved: false };
        }}
        onPointerMove={e => {
          const start = drag.current;
          if (!start || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const dx = e.clientX - start.x;
          if (!start.moved && Math.hypot(dx, e.clientY - start.y) < 7) return;
          start.moved = true;
          rotateTo(start.angle + dx * 6 / e.currentTarget.clientWidth);
        }}
        onPointerUp={e => {
          const start = drag.current;
          if (!start || !e.isPrimary) return;
          drag.current = null;
          if (!onPick || start.moved || Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 7) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const word = scene.current?.pick((e.clientX - rect.left) / rect.width * 2 - 1, 1 - (e.clientY - rect.top) / rect.height * 2);
          if (word) onPick(word);
        }}
        onPointerCancel={() => { drag.current = null; }}
        onLostPointerCapture={() => { drag.current = null; }} />
      {canRotate && <div className="toy-turn">
        <button type="button" aria-label="Xoay trái" onClick={() => rotateTo(angle.current - Math.PI / 4)}><RotateCcw size={18}/></button>
        <button type="button" className="toy-reset" aria-label="Về góc ban đầu" title="Về góc ban đầu" onClick={() => rotateTo(0)}><LocateFixed size={18}/></button>
        <button type="button" aria-label="Xoay phải" onClick={() => rotateTo(angle.current + Math.PI / 4)}><RotateCw size={18}/></button>
      </div>}
      {interactive && manual && status === 'poster' && <button type="button" className="toy-load"
        onClick={() => setLoadRequested(true)}>Tải mô hình 3D</button>}
      {interactive && status === 'failed' && <small>Đang xem ảnh tĩnh</small>}
    </div>
  );
}
