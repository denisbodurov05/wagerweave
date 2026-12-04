'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

export function Modal({
  title,
  description,
  children,
  wide = false,
  dismissible = true,
  onDismiss,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  dismissible?: boolean;
  onDismiss: () => void;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const trigger = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-modal-focus]')?.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      className={wide ? 'console-modal wide' : 'console-modal'}
      ref={ref}
      aria-labelledby={id}
      aria-describedby={description ? `${id}-description` : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onDismiss();
      }}
    >
      <header className="modal-heading">
        <h2 id={id}>{title}</h2>
        <button
          type="button"
          className="icon-button row-action"
          aria-label="Close dialog"
          disabled={!dismissible}
          onClick={onDismiss}
        >
          <X size={17} aria-hidden="true" />
        </button>
      </header>
      {description && (
        <p id={`${id}-description`} className="form-note">
          {description}
        </p>
      )}
      {children}
    </dialog>
  );
}

export function ConfirmAction({
  title,
  description,
  action,
  onConfirm,
  onDismiss,
}: {
  title: string;
  description: ReactNode;
  action: string;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  return (
    <Modal title={title} description={description} onDismiss={onDismiss}>
      <div className="modal-actions">
        <button data-modal-focus type="button" className="button secondary" onClick={onDismiss}>
          Cancel
        </button>
        <button type="button" className="button danger" onClick={onConfirm}>
          {action}
        </button>
      </div>
    </Modal>
  );
}
