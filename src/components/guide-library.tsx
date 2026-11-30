"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

/** The fields the library needs. Kept plain so the server can pass it across. */
export type LibraryItem = {
  id: number;
  slug: string;
  title: string;
  featuredImage: string | null;
  lang: "en" | "es";
  minutes: number;
  topics: string[];
  isHowTo: boolean;
};

type Filter = { key: string; label: string; lang?: "es"; test: (p: LibraryItem) => boolean };

const filters: Filter[] = [
  { key: "all", label: "All guides", test: () => true },
  { key: "acoustic", label: "Acoustic", test: (p) => p.topics.includes("acoustic") },
  { key: "electric", label: "Electric", test: (p) => p.topics.includes("electric") },
  { key: "reviews", label: "Buying guides", test: (p) => p.topics.includes("reviews") },
  { key: "howto", label: "How-tos", test: (p) => p.isHowTo },
  { key: "spanish", label: "Español", lang: "es", test: (p) => p.lang === "es" },
];

/** Every guide, filterable by topic without leaving the page. */
export function GuideLibrary({ posts }: { posts: LibraryItem[] }) {
  const [active, setActive] = useState("all");
  const counts = useMemo(
    () => Object.fromEntries(filters.map((f) => [f.key, posts.filter(f.test).length])),
    [posts],
  );
  const current = filters.find((f) => f.key === active) ?? filters[0];
  const shown = posts.filter(current.test);

  return (
    <div>
      <div role="group" aria-label="Filter guides by topic" className="chip-row -mx-[var(--gut)] px-[var(--gut)]">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            lang={f.lang}
            aria-pressed={active === f.key}
            onClick={() => setActive(f.key)}
            className="chip"
          >
            {f.label}
            <span className="chip__count">{counts[f.key]}</span>
          </button>
        ))}
      </div>

      <p className="sr-only" aria-live="polite">
        {shown.length} guides shown
      </p>

      <ul className="mt-8 grid gap-x-10 md:grid-cols-2">
        {shown.map((p) => (
          <li key={p.id} lang={p.lang} className="border-t border-border">
            <Link href={`/${p.slug}`} className="group grid grid-cols-[104px_1fr] items-start gap-5 py-6 sm:grid-cols-[148px_1fr]">
              <span className="m-zoom block aspect-square overflow-hidden rounded-[var(--r-md)] bg-white sm:aspect-[4/3]">
                {p.featuredImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.featuredImage} alt="" loading="lazy" className="h-full w-full object-cover group-hover:scale-[1.04]" />
                ) : null}
              </span>
              <span className="flex flex-col gap-1.5">
                <span className="kicker">{topicLabel(p)}</span>
                <span className="font-serif text-[19px] font-semibold leading-snug tracking-tight group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4 sm:text-[21px]">
                  {p.title}
                </span>
                <span className="text-[13px] font-medium text-muted">
                  {p.lang === "es" ? `${p.minutes} min de lectura` : `${p.minutes} min read`}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function topicLabel(p: LibraryItem) {
  if (p.isHowTo) return p.lang === "es" ? "Cómo hacerlo" : "How-to";
  if (p.lang === "es") return "Guía de compra";
  if (p.topics.includes("reviews")) return "Buying guide";
  return "Guide";
}
