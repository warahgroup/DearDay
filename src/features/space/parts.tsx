import type { ReactNode } from 'react';

/** One titled block inside a settings section. */
export const Block = ({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) => (
  <section className="mb-12 max-w-[820px]">
    <h3 className="rubric">{title}</h3>
    {hint && <p className="aside mt-1">{hint}</p>}
    <div className="mt-4">{children}</div>
  </section>
);
