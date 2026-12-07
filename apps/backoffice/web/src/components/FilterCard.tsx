import type { FormEventHandler, ReactNode } from 'react';

export type FilterSubmit = { label: string; onSubmit: FormEventHandler<HTMLFormElement> };

export function FilterCard({ children, submit }: { children: ReactNode; submit?: FilterSubmit }) {
  const fields = <div className="filter-fields">{children}</div>;
  return (
    <section className="filter-card" aria-label="Filters">
      {submit ? (
        <form className="filter-form" onSubmit={submit.onSubmit}>
          {fields}
          <div className="filter-actions">
            <button type="submit" className="button secondary">
              {submit.label}
            </button>
          </div>
        </form>
      ) : (
        fields
      )}
    </section>
  );
}
