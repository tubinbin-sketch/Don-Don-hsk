import React, { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export function ModelDialog({ title, children, close }: {
  title: string;
  children: React.ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return createPortal(
    <dialog ref={ref} className="model-dialog" aria-label={title} onCancel={close}
      onKeyDown={e => e.stopPropagation()}
      onTouchStart={e => e.stopPropagation()}
      onPointerMove={e => e.stopPropagation()}
      onClick={e => {
        e.stopPropagation();
        if (e.target === ref.current) close();
      }}>
      <div>
        <header>
          <h2>{title}</h2>
          <button type="button" className="study-icon" aria-label="Đóng" onClick={close}><X size={19}/></button>
        </header>
        {children}
      </div>
    </dialog>, document.body);
}
