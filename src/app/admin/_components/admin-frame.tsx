"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { can, ROLE_LABELS, type Role } from "@/lib/roles";
import { Icon } from "./icons";

type Item = { href: string; label: string; match?: RegExp };
type Section = { key: string; label: string; icon: keyof typeof Icon; href: string; items?: Item[]; match: RegExp; badge?: React.ReactNode; show: boolean };

function initials(name: string) {
  return name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "?";
}

/** Full-screen screens (the block editor) render without the admin menu, like WordPress. */
export function isFullscreen(path: string) {
  return /^\/admin\/(posts|pages)\/(new|\d+)\/?$/.test(path);
}

export function AdminFrame({
  user,
  role,
  siteName,
  belowThreshold,
  children,
}: {
  user: { name: string; email: string };
  role: Role;
  siteName: string;
  belowThreshold: number;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [folded, setFolded] = useState(false);
  // The mobile menu stays open only on the page where it was opened.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const mobileOpen = openOn === path;
  const setMobileOpen = (fn: (o: boolean) => boolean) => setOpenOn(fn(mobileOpen) ? path : null);

  useEffect(() => {
    try {
      // localStorage only exists in the browser, so the saved state is applied after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem("wp-admin-folded") === "1") setFolded(true);
    } catch {}
  }, []);

  if (isFullscreen(path)) return <div className="wp-admin">{children}</div>;

  const sections: Section[] = [
    { key: "dashboard", label: "Dashboard", icon: "dashboard", href: "/admin", match: /^\/admin\/?$/, items: [{ href: "/admin", label: "Home", match: /^\/admin\/?$/ }], show: true },
    {
      key: "posts", label: "Posts", icon: "posts", href: "/admin/posts", match: /^\/admin\/(posts|categories|tags)/, show: can(role, "edit_posts"),
      items: [
        { href: "/admin/posts", label: "All Posts", match: /^\/admin\/posts\/?(\d+\/revisions)?$/ },
        { href: "/admin/posts/new", label: "Add New Post" },
        ...(can(role, "manage_categories") ? [{ href: "/admin/categories", label: "Categories", match: /^\/admin\/categories/ }, { href: "/admin/tags", label: "Tags", match: /^\/admin\/tags/ }] : []),
      ],
    },
    {
      key: "media", label: "Media", icon: "media", href: "/admin/media", match: /^\/admin\/media/, show: can(role, "upload_files"),
      items: [{ href: "/admin/media", label: "Library", match: /^\/admin\/media\/?$/ }, { href: "/admin/media/new", label: "Add New Media File" }],
    },
    {
      key: "pages", label: "Pages", icon: "pages", href: "/admin/pages", match: /^\/admin\/pages/, show: can(role, "edit_pages"),
      items: [{ href: "/admin/pages", label: "All Pages", match: /^\/admin\/pages\/?$/ }, { href: "/admin/pages/new", label: "Add New Page" }],
    },
    {
      key: "appearance", label: "Appearance", icon: "appearance", href: "/admin/menus", match: /^\/admin\/(menus|widgets)/, show: can(role, "edit_theme_options"),
      items: [{ href: "/admin/menus", label: "Menus" }, { href: "/admin/widgets", label: "Widgets" }],
    },
    {
      key: "users", label: can(role, "list_users") ? "Users" : "Profile", icon: "users", href: can(role, "list_users") ? "/admin/users" : "/admin/profile", match: /^\/admin\/(users|profile)/, show: true,
      items: can(role, "list_users")
        ? [{ href: "/admin/users", label: "All Users", match: /^\/admin\/users\/?(\w+)?$/ }, { href: "/admin/users/new", label: "Add New User" }, { href: "/admin/profile", label: "Profile" }]
        : [{ href: "/admin/profile", label: "Profile" }],
    },
    {
      key: "tools", label: "Tools", icon: "tools", href: "/admin/tools/import", match: /^\/admin\/tools/, show: can(role, "manage_options"),
      items: [{ href: "/admin/tools/import", label: "Import" }, { href: "/admin/tools/export", label: "Export" }],
    },
    {
      key: "settings", label: "Settings", icon: "settings", href: "/admin/settings", match: /^\/admin\/settings\/?$/, show: can(role, "manage_options"),
      items: [{ href: "/admin/settings", label: "General" }],
    },
    {
      key: "seo", label: "Rank Math SEO", icon: "seo", href: "/admin/seo", match: /^\/admin\/(seo|redirects|settings\/seo)/, show: can(role, "edit_others_posts"),
      badge: belowThreshold > 0 ? <span className="rm-badge" style={{ background: "#d63638", color: "#fff", borderRadius: 9, padding: "0 6px", fontSize: 11, lineHeight: "18px" }}>{belowThreshold}</span> : null,
      items: [
        { href: "/admin/seo", label: "SEO Analyzer" },
        ...(can(role, "manage_redirects") ? [{ href: "/admin/redirects", label: "Redirections", match: /^\/admin\/redirects/ }] : []),
        ...(can(role, "manage_options") ? [{ href: "/admin/settings/seo", label: "Settings" }] : []),
      ],
    },
  ];

  const toggleFold = () => {
    const next = !folded;
    setFolded(next);
    try {
      localStorage.setItem("wp-admin-folded", next ? "1" : "0");
    } catch {}
  };

  return (
    <div className={`wp-admin${folded ? " folded" : ""}${mobileOpen ? " mobile-open" : ""}`}>
      <div id="wpadminbar" role="navigation" aria-label="Toolbar">
        <div className="ab-group">
          <button className="ab-item menu-toggle" aria-label="Menu" aria-expanded={mobileOpen} onClick={() => setMobileOpen((o) => !o)}>
            <Icon.menu className="ab-icon" />
          </button>
          <Link className="ab-item" href="/admin" aria-label="Dashboard"><Icon.wp className="ab-icon" /></Link>
          <Link className="ab-item" href="/" target="_blank"><Icon.home className="ab-icon" /><span className="ab-label">{siteName}</span></Link>
          {can(role, "edit_posts") ? (
            <Link className="ab-item" href="/admin/posts/new"><Icon.plus className="ab-icon" /><span className="ab-label">New</span></Link>
          ) : null}
        </div>
        <div className="ab-group">
          <div className="menupop">
            <Link className="ab-item" href="/admin/profile">
              <span className="ab-label">Howdy, {user.name}</span> <span className="avatar">{initials(user.name)}</span>
            </Link>
            <div className="ab-sub">
              <div style={{ display: "flex", padding: "6px 0" }}>
                <span className="avatar avatar-lg" style={{ display: "grid" }}>{initials(user.name)}</span>
                <div style={{ lineHeight: "22px" }}>
                  <div style={{ fontWeight: 600 }}>{user.name}</div>
                  <div style={{ opacity: 0.7, fontSize: 12 }}>{ROLE_LABELS[role]}</div>
                  <Link className="ab-item" style={{ padding: 0, height: 22 }} href="/admin/profile">Edit Profile</Link>
                  <button
                    className="ab-item"
                    style={{ padding: 0, height: 22 }}
                    onClick={async () => {
                      await authClient.signOut();
                      router.push("/login?loggedout=true");
                    }}
                  >
                    Log Out
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="adminmenuback" />
      <div id="adminmenuwrap">
        <ul id="adminmenu" role="navigation" aria-label="Main menu">
          {sections.filter((s) => s.show).map((s) => {
            const IconC = Icon[s.icon];
            const current = s.match.test(path);
            return (
              <li key={s.key} className={current ? "current" : undefined}>
                <Link href={s.href} aria-current={current ? "page" : undefined}>
                  <IconC className="wp-menu-image" />
                  <span className="wp-menu-name">{s.label}</span>
                  {s.badge}
                </Link>
                {s.items ? (
                  <ul className="wp-submenu" data-label={s.label}>
                    {s.items.map((it) => {
                      const on = it.match ? it.match.test(path) : path === it.href;
                      return (
                        <li key={it.href}>
                          <Link href={it.href} className={on ? "current" : undefined}>{it.label}</Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div id="collapse-menu">
          <button onClick={toggleFold} aria-expanded={!folded}>
            <Icon.collapse className="wp-menu-image" />
            <span className="label">Collapse Menu</span>
          </button>
        </div>
      </div>

      <div id="wpcontent">
        <div id="wpbody-content">{children}</div>
      </div>
      <div id="wpfooter">
        <span>Thank you for creating with {siteName}.</span>
        <span>Admin</span>
      </div>
    </div>
  );
}
