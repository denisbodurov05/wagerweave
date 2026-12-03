import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

export function Loading({ children = 'Loading…' }: { children?: ReactNode }) {
  return (
    <div className="feedback" role="status">
      <span className="spinner" aria-hidden="true" />
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="feedback empty">{children}</div>;
}

export function Failure({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="feedback error" role="alert">
      <CircleAlert size={17} aria-hidden="true" />
      <span>{message}</span>
      {retry && (
        <button type="button" className="button secondary" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}
