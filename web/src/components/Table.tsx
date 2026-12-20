// Data table in a labelled, keyboard-scrollable region (narrow screens scroll sideways).
// Use real <th scope="col"> / <th scope="row"> inside; the caption is the region's name.
import type { ReactNode } from 'react';

export function Table({ label, children }: { label: string; children: ReactNode }) {
  return (
    // tabIndex: keyboard users must be able to scroll the region (WCAG 2.1.1).
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="table-wrap" role="region" aria-label={label} tabIndex={0}>
      <table>{children}</table>
    </div>
  );
}
