/* Simple line icons standing in for WordPress dashicons. */
type P = { className?: string };
const s = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const Icon = {
  wp: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5.5 8.5h3M15.5 8.5h3M7 8.5l3.2 9 2-5.5M13.2 8.5l3.3 9 2.2-6.5" {...s} strokeWidth={1.6} />
    </svg>
  ),
  dashboard: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M4 15a8 8 0 1 1 16 0" {...s} /><path d="M12 15l4-5" {...s} /><circle cx="12" cy="15" r="1.4" fill="currentColor" /></svg>
  ),
  posts: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M14.5 3.5l6 6-3 1-3.5 3.5.5 4-2 1-8-8 1-2 4 .5 3.5-3.5z" {...s} /><path d="M8.5 15.5L4 20" {...s} /></svg>
  ),
  media: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1.5" {...s} /><circle cx="9" cy="10" r="1.6" {...s} /><path d="M21 16l-5-5-8 8" {...s} /></svg>
  ),
  pages: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M7 3h7l5 5v13H7z" {...s} /><path d="M14 3v5h5M10 13h6M10 17h6" {...s} /></svg>
  ),
  appearance: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M14 4l6 6-8.5 8.5a3 3 0 0 1-4.2 0l-1.8-1.8a3 3 0 0 1 0-4.2z" {...s} /><path d="M4 20h6" {...s} /></svg>
  ),
  users: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><circle cx="12" cy="8" r="4" {...s} /><path d="M4 21a8 8 0 0 1 16 0" {...s} /></svg>
  ),
  tools: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3.5 17.3a1.8 1.8 0 0 0 2.5 2.5l5.8-5.8a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.3-.5-.5-2.3z" {...s} /></svg>
  ),
  settings: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" {...s} /><circle cx="16" cy="7" r="2" {...s} /><circle cx="10" cy="17" r="2" {...s} /></svg>
  ),
  seo: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" {...s} /></svg>
  ),
  collapse: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><circle cx="12" cy="12" r="9" {...s} /><path d="M13.5 8l-4 4 4 4" {...s} /></svg>
  ),
  menu: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" {...s} /></svg>
  ),
  home: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" {...s} /></svg>
  ),
  plus: ({ className }: P) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M12 5v14M5 12h14" {...s} /></svg>
  ),
};
