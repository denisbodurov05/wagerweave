import { ChevronLeft, ChevronRight } from 'lucide-react';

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
