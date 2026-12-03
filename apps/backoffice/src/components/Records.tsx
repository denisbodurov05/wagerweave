import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="page-heading">
      <h1>{title}</h1>
      {children}
    </div>
  );
}

export function Table({ headings, children }: { headings: string[]; children: ReactNode }) {
  return (
    <div className="table-frame" tabIndex={0} role="region" aria-label={headings.join(', ')}>
      <table>
        <thead>
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Status({ value }: { value: string }) {
  return (
    <span className="status" data-status={value}>
      {value}
    </span>
  );
}

export function Pagination({
  page,
  previous,
  next,
}: {
  page: number;
  previous: () => void;
  next?: () => void;
}) {
  if (page === 1 && !next) return null;
  return (
    <div className="pagination" role="group" aria-label="Pagination">
      <button type="button" className="button secondary" disabled={page === 1} onClick={previous}>
        <ChevronLeft size={16} aria-hidden="true" />
        Previous
      </button>
      <span>Page {page}</span>
      <button type="button" className="button secondary" disabled={!next} onClick={next}>
        Next
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
