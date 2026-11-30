import Link from "next/link";
import { cacheLife } from "next/cache";
import { SiteHeader } from "@/components/site-header";
import "../content-blocks.css";
import { getMenus } from "@/lib/menus";
import { site } from "@/lib/site";

async function CurrentYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}

/** Header menu from Appearance → Menus. Cached; saving the menu refreshes it. */
async function Header() {
  const { header } = await getMenus();
  return <SiteHeader nav={header.length ? header : undefined} />;
}

/** Footer columns and the About text widget from Appearance → Menus / Widgets. */
async function FooterWidgets() {
  const { footer, widgets } = await getMenus();
  return (
    <>
      <div className="md:col-span-5">
        <p className="font-serif text-2xl font-semibold tracking-tight">
          Guitar <span className="text-accent">&amp;</span> String
        </p>
        {widgets.footerAbout ? <p className="mt-3 max-w-sm text-base leading-relaxed text-ink-soft">{widgets.footerAbout}</p> : null}
      </div>
      {footer.map((col) => (
        <div key={col.title} className="md:col-span-2 md:last:col-span-3">
          <h2 className="text-[13px] font-medium text-muted">{col.title}</h2>
          <ul className="mt-3 flex flex-col">
            {col.links.map((l) => (
              <li key={l.href + l.label}>
                <Link href={l.href} className="nav-link text-[15px]">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main id="top" className="flex-1">
        {children}
      </main>
      <footer className="mt-24 border-t border-border bg-surface">
        <div className="wrap grid gap-12 py-16 md:grid-cols-12">
          <FooterWidgets />
        </div>
        <div className="wrap flex flex-col gap-1 border-t border-border py-6 text-[13px] text-muted sm:flex-row sm:justify-between">
          <p>
            © <CurrentYear /> {site.name}
          </p>
          <p>Guides in English and Spanish</p>
        </div>
      </footer>
    </div>
  );
}
