import { useId, type ReactNode, type Ref } from 'react';
import { X } from 'lucide-react';

export function PlinkoDialog({
  dialogRef,
  title,
  children,
  onClose,
  className,
}: {
  dialogRef: Ref<HTMLDialogElement>;
  title: string;
  children: ReactNode;
  onClose?: () => void;
  className?: string;
}) {
  const titleId = useId();
  return (
    <dialog
      ref={dialogRef}
      className={className ? `plinko-dialog ${className}` : 'plinko-dialog'}
      aria-labelledby={titleId}
      onClose={onClose}
    >
      <div className="plinko-dialog-heading">
        <h2 id={titleId}>{title}</h2>
        <form method="dialog">
          <button type="submit" aria-label="Close" title="Close">
            <X aria-hidden="true" />
          </button>
        </form>
      </div>
      <div className="plinko-dialog-body">{children}</div>
    </dialog>
  );
}
