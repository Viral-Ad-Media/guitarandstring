import type { ReactNode } from "react";

/**
 * The column an article body sits in, with an optional side rail.
 *
 * Without a rail the body stays one centred reading column (the current look). Pass `rail`
 * (for example a table of contents) and wide screens get a sticky rail beside the text,
 * while phones show it above the body. Inline blocks inside the body, such as affiliate
 * product boxes, keep the full width of the reading column either way.
 */
export function ArticleLayout({ rail, children }: { rail?: ReactNode; children: ReactNode }) {
  if (!rail) return <div className="mx-auto max-w-3xl">{children}</div>;
  return (
    <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-16">
      <aside className="lg:sticky lg:top-[calc(var(--nav)+32px)] lg:max-h-[calc(100svh-var(--nav)-64px)] lg:self-start lg:overflow-y-auto">
        {rail}
      </aside>
      <div className="min-w-0 max-w-3xl">{children}</div>
    </div>
  );
}
