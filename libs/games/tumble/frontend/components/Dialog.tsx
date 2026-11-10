import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Dialog({
  title,
  children,
  close,
  className = '',
  art,
  dismissOnSurface = false,
  modal = true,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  className?: string;
  art?: string;
  dismissOnSurface?: boolean;
  modal?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (modal) dialog?.showModal();
    else dialog?.show();
    dialog?.querySelector<HTMLElement>('[data-dialog-autofocus]')?.focus({ preventScroll: true });
    return () => dialog?.close();
  }, [modal]);
  return (
    <dialog
      ref={ref}
      className={`ww-dialog ${className}`}
      aria-label={title}
      style={
        art
          ? { backgroundImage: `url(${art})`, backgroundColor: 'transparent', border: 0 }
          : undefined
      }
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (dismissOnSurface) {
          close();
          return;
        }
        if (event.target === event.currentTarget) {
          const b = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < b.left ||
            event.clientX > b.right ||
            event.clientY < b.top ||
            event.clientY > b.bottom
          )
            close();
        }
      }}
    >
      <button
        className="ww-dialog-close"
        type="button"
        onClick={close}
        aria-label="Close"
        title="Close"
      >
        <X />
      </button>
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}
