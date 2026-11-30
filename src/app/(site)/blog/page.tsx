import type { Metadata } from "next";
import Link from "next/link";
import { Arrow } from "@/components/arrow";
import { GuideLibrary, type LibraryItem } from "@/components/guide-library";
import { getBlogPosts, type BlogPost } from "@/lib/content";
import { stringCareSlugs } from "@/lib/site";

export const metadata: Metadata = {
  title: "The guitar blog: gear guides, string advice and how-tos",
  description:
    "Every guide on Guitar and String: buying guides for guitars, amps and capos, string advice and step-by-step how-tos, in English and Spanish.",
  alternates: { canonical: "/blog" },
};

function shortDate(d: Date | null, lang: "en" | "es") {
  if (!d) return null;
  return new Intl.DateTimeFormat(lang === "es" ? "es-ES" : "en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

function readTime(p: BlogPost) {
  return p.lang === "es" ? `${p.minutes} min de lectura` : `${p.minutes} min read`;
}

/** The subject a post is filed under, for the small label above its title. */
function subject(p: BlogPost) {
  if (stringCareSlugs.includes(p.slug)) return "String care";
  const a = p.topics.includes("acoustic");
  const e = p.topics.includes("electric");
  if (a && e) return "Acoustic & electric";
  return a ? "Acoustic" : e ? "Electric" : "Guide";
}

function Img({ src, className, eager }: { src: string | null; className?: string; eager?: boolean }) {
  if (!src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      loading={eager ? undefined : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      className={`h-full w-full object-cover ${className ?? ""}`}
    />
  );
}

export default async function BlogPage() {
  const all = await getBlogPosts();
  const en = all.filter((p) => p.lang === "en");
  const es = all.filter((p) => p.lang === "es");
  const howTos = stringCareSlugs.flatMap((s) => all.filter((p) => p.slug === s));
  const stories = en.filter((p) => !stringCareSlugs.includes(p.slug));

  const [feature, ...rest] = stories;
  const alsoNew = rest.slice(0, 3);
  const shownAbove = new Set([feature, ...alsoNew].filter(Boolean).map((p) => p.id));
  const buying = en.filter((p) => p.topics.includes("reviews") && !shownAbove.has(p.id));

  const count = (slug: string) => all.filter((p) => p.topics.includes(slug)).length;
  const topicNav = [
    { href: "/acoustic", label: "Acoustic", n: count("acoustic") },
    { href: "/electric", label: "Electric", n: count("electric") },
    { href: "/reviews", label: "Buying guides", n: count("reviews") },
    { href: "#string-care", label: "String care", n: howTos.length },
    { href: "/spanish", label: "Español", n: es.length, lang: "es" },
  ];

  const library: LibraryItem[] = all.map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    featuredImage: p.featuredImage,
    lang: p.lang,
    minutes: p.minutes,
    topics: p.topics,
    isHowTo: stringCareSlugs.includes(p.slug),
  }));

  return (
    <>
      {/* Masthead: a name for the blog, a promise, the numbers and a way into every topic. */}
      <section data-enter aria-labelledby="blog-h" className="wrap pt-10 md:pt-16">
        <div className="grid gap-8 border-b border-border pb-10 md:pb-14 lg:grid-cols-12 lg:items-end lg:gap-16">
          <div className="lg:col-span-8">
            <p className="enter-line kicker kicker--rule">The Guitar &amp; String blog</p>
            <h1
              id="blog-h"
              className="enter-line mt-5 font-serif text-[44px] font-semibold leading-[1.02] tracking-[-0.025em] sm:text-[64px] lg:text-[80px]"
            >
              Better tone starts <em className="font-medium text-accent">here.</em>
            </h1>
          </div>
          <div className="enter-line lg:col-span-4">
            <p className="text-lg leading-relaxed text-ink-soft">
              Honest buying guides for guitars, amps and capos, plain-spoken string advice, and how-tos you can follow
              with the guitar on your lap.
            </p>
            <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-border pt-5">
              <div>
                <dt className="text-[13px] font-medium text-muted">Guides</dt>
                <dd className="font-serif text-3xl font-semibold tracking-tight">{all.length}</dd>
              </div>
              <div>
                <dt className="text-[13px] font-medium text-muted">Buying guides</dt>
                <dd className="font-serif text-3xl font-semibold tracking-tight">{count("reviews")}</dd>
              </div>
              <div>
                <dt className="text-[13px] font-medium text-muted">Languages</dt>
                <dd className="font-serif text-3xl font-semibold tracking-tight">2</dd>
              </div>
            </dl>
          </div>
        </div>

        <nav aria-label="Blog topics" className="topic-nav -mx-[var(--gut)] px-[var(--gut)]">
          {topicNav.map((t) => (
            <Link key={t.href} href={t.href} lang={t.lang} className="topic-nav__link">
              {t.label}
              <span className="topic-nav__count">{t.n}</span>
            </Link>
          ))}
        </nav>
      </section>

      {/* Featured story and the next three, newspaper style. */}
      {feature ? (
        <section aria-label="Featured guides" className="wrap mt-10 grid gap-12 md:mt-14 lg:grid-cols-12 lg:gap-12">
          <article className="story lg:col-span-8" lang={feature.lang}>
            <div className="m-zoom relative aspect-[16/10] rounded-[var(--r-lg)] bg-white">
              <Img src={feature.featuredImage} eager />
              <span className="badge absolute left-4 top-4">Featured guide</span>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="kicker">{subject(feature)}</span>
              <span className="text-[13px] font-medium text-muted">
                {readTime(feature)}
                {feature.publishedAt ? ` · ${shortDate(feature.publishedAt, feature.lang)}` : null}
              </span>
            </div>
            <h2 className="story__title mt-3 font-serif text-[32px] font-semibold leading-[1.08] tracking-[-0.02em] sm:text-[44px]">
              <Link href={`/${feature.slug}`} className="card__link">
                {feature.title}
              </Link>
            </h2>
            <p className="measure mt-4 text-lg leading-relaxed text-ink-soft">{feature.excerpt}</p>
            <p className="mt-5 inline-flex items-center gap-2 text-base font-semibold text-accent">
              Read the guide <Arrow />
            </p>
          </article>

          {alsoNew.length > 0 ? (
            <aside aria-labelledby="new-h" className="lg:col-span-4">
              <h2 id="new-h" className="kicker kicker--rule">
                Also new
              </h2>
              <ol className="mt-4">
                {alsoNew.map((p, i) => (
                  <li key={p.id} lang={p.lang} className="border-b border-border last:border-0">
                    <article className="story grid grid-cols-[1fr_96px] gap-5 py-6">
                      <div>
                        <span aria-hidden="true" className="font-serif text-[15px] font-semibold text-accent">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <h3 className="story__title mt-1 font-serif text-xl font-semibold leading-snug tracking-tight">
                          <Link href={`/${p.slug}`} className="card__link">
                            {p.title}
                          </Link>
                        </h3>
                        <p className="mt-2 text-[13px] font-medium text-muted">
                          {subject(p)} · {readTime(p)}
                        </p>
                      </div>
                      <div className="m-zoom aspect-square rounded-[var(--r-md)] bg-white">
                        <Img src={p.featuredImage} />
                      </div>
                    </article>
                  </li>
                ))}
              </ol>
              <Link href="#library" className="btn btn--secondary mt-4 w-full">
                Browse all {all.length} guides
              </Link>
            </aside>
          ) : null}
        </section>
      ) : null}

      {/* String care as a short course: four steps, in reading order. */}
      {howTos.length > 0 ? (
        <section id="string-care" aria-labelledby="care-h" className="band mt-24 py-20 md:mt-32 md:py-28">
          <div className="wrap">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <p className="kicker kicker--rule kicker--on-band">Start here</p>
                <h2 id="care-h" className="mt-4 font-serif text-[36px] font-semibold leading-[1.05] tracking-[-0.02em] md:text-[52px]">
                  String care, step by step
                </h2>
              </div>
              <p className="text-lg leading-relaxed text-on-band-soft lg:col-span-5">
                Fresh strings are the cheapest upgrade any guitar can get. Read these in order and you will fit, size
                and choose strings like a tech.
              </p>
            </div>
            <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {howTos.map((p, i) => (
                <li key={p.id} className="step story">
                  <div className="m-zoom aspect-[4/3] rounded-[var(--r-md)] bg-white">
                    <Img src={p.featuredImage} />
                  </div>
                  <p className="mt-5 text-[13px] font-semibold uppercase tracking-[0.12em] text-accent-on-band">
                    Step {String(i + 1).padStart(2, "0")}
                  </p>
                  <h3 className="story__title mt-2 font-serif text-[21px] font-semibold leading-snug tracking-tight">
                    <Link href={`/${p.slug}`} className="card__link">
                      {p.title}
                    </Link>
                  </h3>
                  <p className="mt-2 line-clamp-2 text-[15px] leading-relaxed text-on-band-soft">{p.excerpt}</p>
                  <p className="mt-auto pt-4 text-[13px] font-medium text-on-band-soft">{readTime(p)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : null}

      {/* Buying guides as a swipeable shelf of tall photo cards. */}
      {buying.length > 0 ? (
        <section aria-labelledby="buying-h" className="wrap mt-24 md:mt-32">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="kicker kicker--rule">What to buy</p>
              <h2 id="buying-h" className="mt-4 font-serif text-[36px] font-semibold leading-[1.05] tracking-[-0.02em] md:text-[52px]">
                Buying guides
              </h2>
            </div>
            <Link href="/reviews" className="link text-base">
              See every buying guide
            </Link>
          </div>
          <ul className="rail -mx-[var(--gut)] mt-10 px-[var(--gut)]">
            {buying.map((p) => (
              <li key={p.id} lang={p.lang}>
                <article className="poster story">
                  <div className="m-zoom absolute inset-0">
                    <Img src={p.featuredImage} />
                  </div>
                  <div className="poster__body">
                    <span className="badge badge--glass">{subject(p)}</span>
                    <h3 className="story__title mt-3 font-serif text-2xl font-semibold leading-tight tracking-tight">
                      <Link href={`/${p.slug}`} className="card__link">
                        {p.title}
                      </Link>
                    </h3>
                    <p className="mt-2 text-[13px] font-medium opacity-85">{readTime(p)}</p>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Spanish readers get a clear door, not a buried tag. */}
      {es.length > 0 ? (
        <section lang="es" aria-labelledby="es-h" className="wrap mt-24 md:mt-32">
          <div className="grid items-center gap-8 rounded-[var(--r-lg)] bg-surface p-8 md:grid-cols-12 md:p-12">
            <div className="md:col-span-7">
              <h2 id="es-h" className="font-serif text-[30px] font-semibold leading-tight tracking-tight md:text-[40px]">
                ¿Prefieres leer en español?
              </h2>
              <p className="mt-3 text-lg leading-relaxed text-ink-soft">
                {es.length} guías de guitarras, cuerdas, capos y amplificadores, escritas para lectores hispanohablantes.
              </p>
              <Link href="/spanish" className="btn btn--primary mt-6">
                Ver las guías en español
                <Arrow />
              </Link>
            </div>
            <div className="flex justify-center md:col-span-5 md:justify-end" aria-hidden="true">
              {es.slice(0, 3).map((p, i) => (
                <div
                  key={p.id}
                  className="stack-thumb"
                  style={{ transform: `rotate(${(i - 1) * 6}deg) translateY(${i === 1 ? -8 : 0}px)`, zIndex: i === 1 ? 2 : 1 }}
                >
                  <Img src={p.featuredImage} />
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* The whole library, filterable. */}
      <section id="library" aria-labelledby="library-h" className="wrap mt-24 scroll-mt-[calc(var(--nav)+24px)] md:mt-32">
        <p className="kicker kicker--rule">The library</p>
        <h2 id="library-h" className="mt-4 font-serif text-[36px] font-semibold leading-[1.05] tracking-[-0.02em] md:text-[52px]">
          Every guide
        </h2>
        <div className="mt-8">
          <GuideLibrary posts={library} />
        </div>
      </section>
    </>
  );
}
