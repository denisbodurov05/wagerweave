import type { ReactNode } from 'react';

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
