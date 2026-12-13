import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, RotateCw } from 'lucide-react';
import type { createStage, Pose, ToyFile } from './stage';

type Stage = Awaited<ReturnType<typeof createStage>>;
interface Props extends Pose {
  file: ToyFile;
  label: string;
  interactive?: boolean;
}

export function Toy({ file, label, interactive, ...pose }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Stage>(undefined);
  const [status, setStatus] = useState<'poster' | 'ready' | 'failed'>('poster');
  const angle = useRef(0);
  const drag = useRef<number | null>(null);
  const latest = useRef(pose);
  const { item, avatar, decor, souvenir, open, wave } = pose;
  useEffect(() => {
    latest.current = { item, avatar, decor, souvenir, open, wave };
    scene.current?.pose(latest.current);
  }, [item, avatar, decor, souvenir, open, wave]);
  useEffect(() => { angle.current = 0; scene.current?.rotate(0); }, [item]);

  useEffect(() => {
    const el = canvas.current!;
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
        const context = el.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
        if (!context) { fail(); return; }
        const { createStage } = await import('./stage');
        if (signal.aborted) return;
        const stage = await createStage(el, context, file, signal, () => setStatus('ready'));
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
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saver || !window.WebGL2RenderingContext) fail();
    else {
      observer.observe(el);
      el.addEventListener('webglcontextlost', fail, { signal });
      document.addEventListener('visibilitychange', visibility, { signal });
    }
    if (file === 'welcome') {
      window.addEventListener('pointermove', e => {
        if (!inView || e.pointerType !== 'mouse') return;
        const rect = el.getBoundingClientRect();
        const clamp = (v: number) => Math.min(1, Math.max(-1, v));
        scene.current?.look(clamp((e.clientX - rect.left) / rect.width * 2 - 1), clamp((e.clientY - rect.top) / rect.height * 2 - 1));
      }, { passive: true, signal });
    }
    return () => { observer.disconnect(); abort.abort(); scene.current = undefined; };
  }, [file]);

  const rotate = (by: number) => {
    angle.current += by;
    scene.current?.rotate(angle.current);
  };
  const poster = file === 'classroom' && (avatar || decor) ? 'desk' + avatar + decor
    : item || (file === 'chest' && open ? 'opened' : file);
  return (
    <div className={'toy toy-' + file} data-state={status} data-model={poster}>
      {status !== 'ready' && <img src={'/models/' + poster + '.webp'} loading={file === 'welcome' ? 'eager' : 'lazy'} alt="" aria-hidden="true" />}
      <canvas ref={canvas} role="img" aria-label={label} data-rotate={!!interactive}
        onPointerDown={e => {
          if (!interactive || !e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = e.clientX;
        }}
        onPointerMove={e => {
          if (!interactive || drag.current === null || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          rotate((e.clientX - drag.current) * 6 / e.currentTarget.clientWidth);
          drag.current = e.clientX;
        }}
        onLostPointerCapture={() => { drag.current = null; }} />
      {interactive && status === 'ready' && <div className="toy-turn">
        <button type="button" aria-label="Xoay trái" onClick={() => rotate(-Math.PI / 4)}><RotateCcw size={18}/></button>
        <button type="button" aria-label="Xoay phải" onClick={() => rotate(Math.PI / 4)}><RotateCw size={18}/></button>
      </div>}
      {interactive && status === 'failed' && <small>Đang xem ảnh tĩnh</small>}
    </div>
  );
}
