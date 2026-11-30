"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { analyze, scoreBand, slugify } from "@/lib/seo/analyzer";
import type { Category } from "@/db/schema";
import { savePost, trashPostAndExit, type PostInput } from "../_actions/posts";
import { MediaModal, type MediaItem } from "../_components/media-modal";
import { Icon } from "../_components/icons";
import {
  BLOCK_LIBRARY, affiliateHtml, embedSrc, newBlock, parseHtml, serializeBlocks, uid,
  type AffiliateData, type Align, type Block, type BlockType,
} from "./blocks";
import { RichText, caretAtStart, placeCaretAtEnd, placeCaretAtStart, splitAtCaret } from "./rich-text";
import { SeoPanel } from "./seo-panel";
import "./editor.css";

export type EditorPost = {
  id: number | null;
  type: "post" | "page";
  title: string;
  slug: string;
  status: "draft" | "pending" | "published" | "trash";
  lang: "en" | "es";
  excerpt: string;
  contentHtml: string;
  featuredImage: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  focusKeyword: string | null;
  updatedAt: string | null;
  publishedAt: string | null;
  authorName: string | null;
};

type Doc = {
  title: string;
  blocks: Block[];
  slug: string;
  lang: "en" | "es";
  excerpt: string;
  featuredImage: string;
  seoTitle: string;
  seoDescription: string;
  focusKeyword: string;
  categoryIds: number[];
  tags: string[];
};

type Panel = "post" | "block" | "seo" | "prepublish" | "published" | null;

const TEXT_TYPES = new Set<BlockType>(["paragraph", "heading", "quote"]);

export function BlockEditor({
  post, categories, selectedCategoryIds, tags, allTags, library: initialLibrary, minScore, enforce, canPublish, siteUrl, otherKeywords, revisions,
}: {
  post: EditorPost;
  categories: Category[];
  selectedCategoryIds: number[];
  tags: string[];
  allTags: string[];
  library: MediaItem[];
  minScore: number;
  enforce: boolean;
  canPublish: boolean;
  siteUrl: string;
  otherKeywords: string[];
  revisions: number;
}) {
  const router = useRouter();
  const [doc, setDoc] = useState<Doc | null>(null);
  const [id, setId] = useState(post.id);
  const [status, setStatus] = useState(post.status === "trash" ? "draft" : post.status);
  const [selected, setSelected] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>("post");
  const [inserterOpen, setInserterOpen] = useState(false);
  const [codeMode, setCodeMode] = useState(false);
  const [code, setCode] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [saving, setSaving] = useState<null | "draft" | "publish">(null);
  const [notice, setNotice] = useState<{ type: "success" | "error" | "warning"; text: string; items?: string[] } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [library, setLibrary] = useState(initialLibrary);
  const [media, setMedia] = useState<null | { mode: "featured" | "image" | "gallery" | "affiliate"; blockId?: string }>(null);
  const [autosave, setAutosave] = useState<{ savedAt: number; doc: Doc } | null>(null);
  const [slash, setSlash] = useState<{ blockId: string; q: string } | null>(null);
  const refs = useRef(new Map<string, HTMLElement>());
  const history = useRef<{ stack: Doc[]; index: number; timer?: ReturnType<typeof setTimeout> }>({ stack: [], index: -1 });
  // Mirrors history.current for rendering the undo/redo buttons.
  const [hist, setHist] = useState({ index: 0, length: 1 });
  const syncHist = useCallback(() => {
    const h = history.current;
    setHist({ index: h.index, length: h.stack.length });
  }, []);
  const autosaveKey = `wp-autosave-${post.type}-${id ?? "new"}`;

  // ---------- load ----------
  useEffect(() => {
    const blocks = parseHtml(post.contentHtml);
    const initial: Doc = {
      title: post.title === "Untitled draft" ? "" : post.title,
      blocks: blocks.length ? blocks : [newBlock("paragraph")],
      slug: post.slug.startsWith("draft-") ? "" : post.slug,
      lang: post.lang,
      excerpt: post.excerpt,
      featuredImage: post.featuredImage ?? "",
      seoTitle: post.seoTitle ?? "",
      seoDescription: post.seoDescription ?? "",
      focusKeyword: post.focusKeyword ?? "",
      categoryIds: selectedCategoryIds,
      tags,
    };
    // Parsing needs the browser's DOMParser, so the document is built after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDoc(initial);
    history.current = { stack: [initial], index: 0 };
    try {
      const raw = localStorage.getItem(autosaveKey);
      if (raw) {
        const saved = JSON.parse(raw) as { savedAt: number; doc: Doc };
        const serverTime = post.updatedAt ? Date.parse(post.updatedAt) : 0;
        if (saved.savedAt > serverTime && serializeBlocks(saved.doc.blocks) !== serializeBlocks(initial.blocks)) setAutosave(saved);
        else localStorage.removeItem(autosaveKey);
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- change + history ----------
  const update = useCallback((fn: (d: Doc) => Doc, opts: { coalesce?: boolean } = {}) => {
    setDoc((d) => {
      if (!d) return d;
      const next = fn(d);
      const h = history.current;
      clearTimeout(h.timer);
      const push = () => {
        h.stack = h.stack.slice(0, h.index + 1).concat(next).slice(-100);
        h.index = h.stack.length - 1;
        queueMicrotask(syncHist);
      };
      if (opts.coalesce) h.timer = setTimeout(push, 500);
      else push();
      return next;
    });
    setDirty(true);
  }, [syncHist]);

  const undo = () => {
    const h = history.current;
    if (h.index <= 0) return;
    h.index--;
    syncHist();
    setDoc(h.stack[h.index]);
    setDirty(true);
  };
  const redo = () => {
    const h = history.current;
    if (h.index >= h.stack.length - 1) return;
    h.index++;
    syncHist();
    setDoc(h.stack[h.index]);
    setDirty(true);
  };

  const setBlock = useCallback(
    (bid: string, patch: Partial<Block> | ((b: Block) => Block), coalesce = true) =>
      update((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === bid ? (typeof patch === "function" ? patch(b) : ({ ...b, ...patch } as Block)) : b)) }), { coalesce }),
    [update],
  );

  const insertAfter = (afterId: string | null, block: Block) => {
    update((d) => {
      const i = afterId ? d.blocks.findIndex((b) => b.id === afterId) : d.blocks.length - 1;
      const blocks = [...d.blocks];
      // Replace an empty paragraph instead of adding after it, like Gutenberg.
      const cur = blocks[i];
      if (cur && cur.type === "paragraph" && !cur.html.trim() && block.type !== "paragraph") blocks.splice(i, 1, block);
      else blocks.splice(i + 1, 0, block);
      return { ...d, blocks };
    });
    setSelected(block.id);
    if (["image", "gallery"].includes(block.type)) setMedia({ mode: block.type as "image" | "gallery", blockId: block.id });
    setTimeout(() => {
      const el = refs.current.get(block.id);
      if (el) placeCaretAtStart(el);
    }, 0);
  };

  const removeBlock = (bid: string, focusPrev = true) => {
    if (!doc) return;
    const i = doc.blocks.findIndex((b) => b.id === bid);
    const prev = doc.blocks[i - 1];
    update((d) => {
      const blocks = d.blocks.filter((b) => b.id !== bid);
      return { ...d, blocks: blocks.length ? blocks : [newBlock("paragraph")] };
    });
    if (prev && focusPrev) {
      setSelected(prev.id);
      setTimeout(() => {
        const el = refs.current.get(prev.id);
        if (el) placeCaretAtEnd(el);
      }, 0);
    }
  };

  const moveBlock = (bid: string, dir: -1 | 1) =>
    update((d) => {
      const i = d.blocks.findIndex((b) => b.id === bid);
      const j = i + dir;
      if (j < 0 || j >= d.blocks.length) return d;
      const blocks = [...d.blocks];
      [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
      return { ...d, blocks };
    });

  const duplicate = (bid: string) =>
    update((d) => {
      const i = d.blocks.findIndex((b) => b.id === bid);
      const copy = { ...structuredClone(d.blocks[i]), id: uid() };
      const blocks = [...d.blocks];
      blocks.splice(i + 1, 0, copy);
      return { ...d, blocks };
    });

  const transform = (bid: string, to: "paragraph" | "heading2" | "heading3" | "heading4" | "quote" | "list") =>
    setBlock(
      bid,
      (b) => {
        const html = "html" in b && TEXT_TYPES.has(b.type) ? b.html : b.type === "list" ? b.html.replace(/<\/li><li>/g, "<br>").replace(/<\/?li>/g, "") : "";
        if (to === "paragraph") return { id: b.id, type: "paragraph", html, align: "" };
        if (to === "quote") return { id: b.id, type: "quote", html };
        if (to === "list") return { id: b.id, type: "list", ordered: false, html: html.split(/<br\s*\/?>/).map((l) => `<li>${l}</li>`).join("") };
        return { id: b.id, type: "heading", html, level: Number(to.slice(-1)) as 2 | 3 | 4, align: "" };
      },
      false,
    );

  // ---------- derived ----------
  const html = useMemo(() => (doc ? serializeBlocks(doc.blocks, doc.lang) : ""), [doc]);
  const deferredHtml = useDeferredValue(html);
  const seo = useMemo(
    () =>
      analyze({
        title: doc?.title ?? "",
        seoTitle: doc?.seoTitle,
        seoDescription: doc?.seoDescription,
        excerpt: doc?.excerpt,
        slug: doc?.slug || slugify(doc?.title ?? ""),
        contentHtml: deferredHtml,
        focusKeyword: doc?.focusKeyword,
        siteUrl,
        lang: doc?.lang,
        otherKeywords,
      }),
    [doc?.title, doc?.seoTitle, doc?.seoDescription, doc?.excerpt, doc?.slug, doc?.focusKeyword, doc?.lang, deferredHtml, siteUrl, otherKeywords],
  );
  const hasToc = !!doc?.blocks.some((b) => b.type === "toc");
  const isPost = post.type === "post";
  const blocked = isPost && enforce && seo.score < minScore;
  const published = status === "published";

  // ---------- autosave (local backup every 10 s while there are unsaved changes) ----------
  useEffect(() => {
    if (!dirty || !doc) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(autosaveKey, JSON.stringify({ savedAt: Date.now(), doc }));
      } catch {}
    }, 10000);
    return () => clearTimeout(t);
  }, [doc, dirty, autosaveKey]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ---------- save ----------
  const save = async (target: "draft" | "pending" | "published") => {
    if (!doc) return;
    const blocks = codeMode ? parseHtml(code) : doc.blocks;
    setSaving(target === "draft" ? "draft" : "publish");
    setNotice(null);
    const input: PostInput = {
      id,
      type: post.type,
      title: doc.title,
      slug: doc.slug || slugify(doc.title),
      status: target,
      lang: doc.lang,
      excerpt: doc.excerpt,
      contentHtml: serializeBlocks(blocks, doc.lang),
      featuredImage: doc.featuredImage || null,
      seoTitle: doc.seoTitle,
      seoDescription: doc.seoDescription,
      focusKeyword: doc.focusKeyword,
      categoryIds: doc.categoryIds,
      tags: doc.tags,
    };
    try {
      const r = await savePost(input);
      if (!r.ok) {
        setNotice({ type: "error", text: r.error, items: r.failing });
        if (r.failing) setPanel("seo");
        return;
      }
      setStatus(r.status);
      setDirty(false);
      try {
        localStorage.removeItem(autosaveKey);
        localStorage.removeItem(`wp-autosave-${post.type}-new`);
      } catch {}
      setDoc((d) => (d ? { ...d, slug: r.slug } : d));
      const verb = r.status === "published" ? (published ? "updated" : "published") : r.status === "pending" ? "submitted for review" : "saved as a draft";
      setNotice({ type: "success", text: `${post.type === "page" ? "Page" : "Post"} ${verb}. SEO score: ${r.score}/100.` });
      if (r.status === "published" && !published) setPanel("published");
      if (id == null) {
        setId(r.id);
        router.replace(`/admin/${post.type}s/${r.id}`);
      } else router.refresh();
    } catch (e) {
      setNotice({ type: "error", text: e instanceof Error ? e.message : "Saving failed. Check your connection and try again." });
    } finally {
      setSaving(null);
    }
  };

  // Ctrl/Cmd+S saves, Ctrl/Cmd+Z undoes, like the block editor.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveRef.current(published ? "published" : status === "pending" ? "pending" : "draft");
      }
      const inField = (e.target as HTMLElement).closest("input, textarea, [contenteditable]");
      if (mod && e.key.toLowerCase() === "z" && !inField) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!doc) return <div className="block-editor loading">Loading the editor…</div>;

  const selectedBlock = doc.blocks.find((b) => b.id === selected) ?? null;

  const toggleToc = (on: boolean) => {
    if (on && !hasToc) {
      const i = doc.blocks.findIndex((b) => b.type === "paragraph" && b.html.trim());
      const block = newBlock("toc");
      update((d) => {
        const blocks = [...d.blocks];
        blocks.splice(i + 1, 0, block);
        return { ...d, blocks };
      });
    } else if (!on) update((d) => ({ ...d, blocks: d.blocks.filter((b) => b.type !== "toc") }));
  };

  // ---------- keyboard inside text blocks ----------
  const onTextKey = (b: Block) => (e: React.KeyboardEvent<HTMLElement>) => {
    const el = e.currentTarget;
    if (slash && slash.blockId === b.id && (e.key === "Enter" || e.key === "Escape")) {
      e.preventDefault();
      if (e.key === "Enter") {
        const match = filterLibrary(slash.q)[0];
        if (match) {
          setSlash(null);
          replaceWith(b.id, newBlock(match.type));
        }
      } else setSlash(null);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && (b.type === "paragraph" || b.type === "heading")) {
      e.preventDefault();
      const parts = splitAtCaret(el);
      if (!parts) return;
      setBlock(b.id, { html: parts[0] } as Partial<Block>, false);
      const nb: Block = { ...(newBlock("paragraph") as Extract<Block, { type: "paragraph" }>), html: parts[1] };
      insertAfter(b.id, nb);
    } else if (e.key === "Backspace" && caretAtStart(el)) {
      const i = doc.blocks.findIndex((x) => x.id === b.id);
      const prev = doc.blocks[i - 1];
      if (!("html" in b) || !b.html.replace(/<br>/g, "").trim()) {
        e.preventDefault();
        removeBlock(b.id);
      } else if (prev && (prev.type === "paragraph" || prev.type === "heading")) {
        e.preventDefault();
        const prevEl = refs.current.get(prev.id);
        const merged = prev.html + (b as { html: string }).html;
        update((d) => ({ ...d, blocks: d.blocks.filter((x) => x.id !== b.id).map((x) => (x.id === prev.id ? ({ ...x, html: merged } as Block) : x)) }));
        setSelected(prev.id);
        if (prevEl) setTimeout(() => placeCaretAtEnd(prevEl), 0);
      }
    } else if (e.key === "ArrowUp" && caretAtStart(el)) {
      const i = doc.blocks.findIndex((x) => x.id === b.id);
      const prevEl = doc.blocks[i - 1] && refs.current.get(doc.blocks[i - 1].id);
      if (prevEl) {
        e.preventDefault();
        placeCaretAtEnd(prevEl);
      }
    }
  };

  const replaceWith = (bid: string, block: Block) => {
    update((d) => ({ ...d, blocks: d.blocks.map((x) => (x.id === bid ? block : x)) }));
    setSelected(block.id);
    if (block.type === "image" || block.type === "gallery") setMedia({ mode: block.type, blockId: block.id });
    setTimeout(() => {
      const el = refs.current.get(block.id);
      if (el) placeCaretAtStart(el);
    }, 0);
  };

  const onParagraphChange = (b: Block) => (h: string) => {
    setBlock(b.id, { html: h } as Partial<Block>);
    if (b.type === "paragraph") {
      const t = h.replace(/<[^>]+>/g, "");
      setSlash(t.startsWith("/") && !t.includes(" ") ? { blockId: b.id, q: t.slice(1) } : null);
    }
  };

  const format = (cmd: "bold" | "italic" | "link" | "unlink" | "strikeThrough") => {
    if (cmd === "link") {
      const url = prompt("Paste or type a URL (https://… or /a-page-on-this-site)");
      if (!url) return;
      const nofollow = /^https?:/.test(url) && confirm("Mark this external link as nofollow / sponsored?\n\nOK = nofollow (affiliate or untrusted). Cancel = normal DoFollow link.");
      const sel = window.getSelection();
      const text = sel?.toString() || url;
      const safe = url.replace(/"/g, "%22");
      document.execCommand("insertHTML", false, `<a href="${safe}"${nofollow ? ' rel="nofollow sponsored"' : ""}>${text.replace(/</g, "&lt;")}</a>`);
    } else document.execCommand(cmd);
  };

  // ---------- render a block ----------
  const renderBlock = (b: Block) => {
    const reg = (el: HTMLElement | null) => {
      if (el) refs.current.set(b.id, el);
      else refs.current.delete(b.id);
    };
    const focus = () => {
      setSelected(b.id);
      if (panel === "post") setPanel("block");
    };
    switch (b.type) {
      case "paragraph":
        return (
          <RichText tag="p" html={b.html} className={b.align ? `has-text-align-${b.align}` : ""} placeholder="Type / to choose a block" onChange={onParagraphChange(b)} onKeyDown={onTextKey(b)} onFocus={focus} elRef={reg} />
        );
      case "heading":
        return (
          <RichText tag={`h${b.level}`} html={b.html} className={b.align ? `has-text-align-${b.align}` : ""} placeholder="Heading" onChange={(h) => setBlock(b.id, { html: h })} onKeyDown={onTextKey(b)} onFocus={focus} elRef={reg} />
        );
      case "quote":
        return (
          <blockquote>
            <RichText tag="p" html={b.html} placeholder="Add quote" onChange={(h) => setBlock(b.id, { html: h })} onKeyDown={onTextKey(b)} onFocus={focus} elRef={reg} />
          </blockquote>
        );
      case "list":
        return (
          <RichText tag={b.ordered ? "ol" : "ul"} html={b.html || "<li></li>"} placeholder="List" multiline onChange={(h) => setBlock(b.id, { html: h })} onKeyDown={(e) => {
            if (e.key === "Backspace" && !e.currentTarget.textContent?.trim() && e.currentTarget.querySelectorAll("li").length <= 1) {
              e.preventDefault();
              removeBlock(b.id);
            }
          }} onFocus={focus} elRef={reg} />
        );
      case "image":
        return b.src ? (
          <figure className={`image${b.align ? ` align${b.align}` : ""}`} onClick={focus}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.src} alt={b.alt} />
            <RichText tag="figcaption" html={b.caption} placeholder="Add caption" onChange={(h) => setBlock(b.id, { caption: h })} onFocus={focus} elRef={reg} />
          </figure>
        ) : (
          <Placeholder icon="🖼" label="Image" help="Upload an image file, pick one from your media library, or add one with a URL." onFocus={focus}>
            <button type="button" className="button button-primary" onClick={() => setMedia({ mode: "image", blockId: b.id })}>Media Library</button>
            <UrlInput placeholder="Paste or type an image URL" onSubmit={(u) => setBlock(b.id, { src: u }, false)} />
          </Placeholder>
        );
      case "gallery":
        return b.images.length ? (
          <div className={`gallery gallery-columns-${b.columns}`} onClick={focus}>
            {b.images.map((img, i) => (
              <figure key={`${img.src}-${i}`} className="gallery-item">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.src} alt={img.alt} />
                <button type="button" className="gallery-remove" aria-label="Remove image" onClick={() => setBlock(b.id, { images: b.images.filter((_, j) => j !== i) }, false)}>×</button>
              </figure>
            ))}
            <button type="button" className="gallery-add" onClick={() => setMedia({ mode: "gallery", blockId: b.id })}>+ Add</button>
          </div>
        ) : (
          <Placeholder icon="▤" label="Gallery" help="Drag images, upload new ones or select files from your library." onFocus={focus}>
            <button type="button" className="button button-primary" onClick={() => setMedia({ mode: "gallery", blockId: b.id })}>Media Library</button>
          </Placeholder>
        );
      case "columns":
        return (
          <div className={`columns columns-${b.cols.length}`} onClick={focus}>
            {b.cols.map((c, i) => (
              <RichText key={i} tag="div" className="column" multiline html={c} placeholder="Type in this column" onChange={(h) => setBlock(b.id, (x) => ({ ...x, cols: (x as typeof b).cols.map((cc, j) => (j === i ? h || "<p></p>" : cc)) }) as Block)} onFocus={focus} />
            ))}
          </div>
        );
      case "buttons":
        return (
          <div className={`buttons${b.align ? ` buttons-${b.align}` : ""}`} onClick={focus}>
            {b.items.map((it, i) => (
              <span key={i} className={`btn btn-${it.style}${it.pill ? " btn-pill" : ""}`} style={it.color ? ({ "--btn-color": it.color } as React.CSSProperties) : undefined}>
                <RichText tag="span" html={it.text} placeholder="Add text…" onChange={(h) => setBlock(b.id, (x) => ({ ...x, items: (x as typeof b).items.map((ii, j) => (j === i ? { ...ii, text: h.replace(/<[^>]+>/g, "") } : ii)) }) as Block)} onFocus={focus} />
              </span>
            ))}
            <button type="button" className="buttons-add" aria-label="Add button" onClick={() => setBlock(b.id, { items: [...b.items, { text: "Button", url: "", style: "fill", pill: false, color: "", sponsored: false }] }, false)}>+</button>
          </div>
        );
      case "embed": {
        const src = embedSrc(b.url);
        return src ? (
          <figure className="embed" onClick={focus}>
            <div className="embed-wrapper">
              <iframe src={src} title="Embedded video" style={{ pointerEvents: selected === b.id ? "auto" : "none" }} />
            </div>
          </figure>
        ) : (
          <Placeholder icon="▶" label="YouTube / Vimeo embed" help="Paste a link to the video you want to show on your site." onFocus={focus}>
            <UrlInput placeholder="https://www.youtube.com/watch?v=…" defaultValue={b.url} onSubmit={(u) => setBlock(b.id, { url: u }, false)} button="Embed" />
            {b.url && !src ? <p style={{ color: "var(--wp-red)", width: "100%" }}>Only YouTube and Vimeo links can be embedded.</p> : null}
          </Placeholder>
        );
      }
      case "affiliate":
        return (
          <div className="affiliate-edit" onClick={focus}>
            <div dangerouslySetInnerHTML={{ __html: affiliateHtml(b.data) }} />
            {!b.data.title || !b.data.url ? (
              <p className="block-hint">Fill in the product name, link and image in the block settings on the right.</p>
            ) : null}
          </div>
        );
      case "toc":
        return (
          <div onClick={focus} className="toc-edit">
            <div dangerouslySetInnerHTML={{ __html: (serializeBlocks([b, ...doc.blocks.filter((x) => x.type === "heading")], doc.lang).match(/<nav[\s\S]*?<\/nav>/) ?? [""])[0] }} />
            <p className="block-hint">Table of Contents: lists every H2 automatically.</p>
          </div>
        );
      case "separator":
        return <hr onClick={focus} />;
      case "table":
        return (
          <div className="table-edit" onClick={focus}>
            <RichText tag="div" html={b.html} multiline onChange={(h) => setBlock(b.id, { html: h })} onFocus={focus} />
          </div>
        );
      case "html":
        return (
          <div className="html-edit" onClick={focus}>
            <textarea value={b.html} rows={Math.min(16, Math.max(4, b.html.split("\n").length + 1))} placeholder="Write HTML…" onChange={(e) => setBlock(b.id, { html: e.target.value })} onFocus={focus} aria-label="Custom HTML" />
          </div>
        );
    }
  };

  // ---------- layout ----------
  const scoreClass = scoreBand(seo.score);

  return (
    <div className={`block-editor${panel ? " has-sidebar" : ""}${inserterOpen ? " has-inserter" : ""}`}>
      <header className="edit-post-header">
        <div className="edit-post-header__left">
          <Link href={`/admin/${post.type}s`} className="edit-post-fullscreen-mode-close" aria-label={`View ${post.type}s`}>
            <Icon.wp />
          </Link>
          <button type="button" className={`editor-icon-btn inserter-toggle${inserterOpen ? " is-pressed" : ""}`} aria-label="Toggle block inserter" aria-pressed={inserterOpen} onClick={() => setInserterOpen(!inserterOpen)}>
            <Icon.plus />
          </button>
          <button type="button" className="editor-icon-btn" aria-label="Undo" onClick={undo} disabled={hist.index <= 0}>↶</button>
          <button type="button" className="editor-icon-btn" aria-label="Redo" onClick={redo} disabled={hist.index >= hist.length - 1}>↷</button>
        </div>
        <div className="edit-post-header__center">
          <span className="doc-title">{doc.title || "No title"}</span>
          <span className="doc-type">· {post.type === "page" ? "Page" : "Post"}</span>
        </div>
        <div className="edit-post-header__settings">
          {!published ? (
            <button type="button" className="editor-link-btn" disabled={!!saving} onClick={() => save(status === "pending" ? "pending" : "draft")}>
              {saving === "draft" ? "Saving…" : dirty || id == null ? "Save draft" : "Saved"}
            </button>
          ) : null}
          {id != null ? (
            <a className="editor-link-btn" href={published ? `/${doc.slug}` : `/admin/preview/${id}`} target="_blank" rel="noreferrer">
              {published ? "View" : "Preview"}
            </a>
          ) : null}
          {published ? (
            <button type="button" className="button button-primary" disabled={!!saving} onClick={() => save("published")}>
              {saving === "publish" ? "Updating…" : "Update"}
            </button>
          ) : (
            <button type="button" className="button button-primary" disabled={!!saving} onClick={() => setPanel("prepublish")}>
              {canPublish ? "Publish" : "Submit for Review"}
            </button>
          )}
          <button type="button" className={`rm-toolbar-score ${scoreClass}${panel === "seo" ? " is-pressed" : ""}`} onClick={() => setPanel(panel === "seo" ? null : "seo")} aria-label="Rank Math SEO">
            <Icon.seo />
            {seo.score} / 100
          </button>
          <button type="button" className={`editor-icon-btn${panel === "post" || panel === "block" ? " is-pressed" : ""}`} aria-label="Settings" onClick={() => setPanel(panel === "post" || panel === "block" ? null : "post")}>
            <Icon.settings />
          </button>
          <div className="editor-more">
            <button type="button" className="editor-icon-btn" aria-label="Options" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>⋮</button>
            {menuOpen ? (
              <div className="editor-more-menu" onMouseLeave={() => setMenuOpen(false)}>
                <button type="button" onClick={() => { setMenuOpen(false); if (codeMode) { update((d) => ({ ...d, blocks: parseHtml(code) })); setCodeMode(false); } else { setCode(html); setCodeMode(true); } }}>
                  {codeMode ? "Visual editor" : "Code editor"}
                </button>
                {id != null ? <Link href={`/admin/posts/${id}/revisions`}>Revisions ({revisions})</Link> : null}
                <Link href={`/admin/${post.type}s`}>Back to all {post.type}s</Link>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {inserterOpen ? (
        <aside className="block-inserter" aria-label="Block library">
          <Inserter onPick={(t) => { insertAfter(selected, newBlock(t)); setInserterOpen(false); }} />
        </aside>
      ) : null}

      <main className="editor-canvas" onClick={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
        {notice ? (
          <div className={`editor-notice ${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>
            <p>{notice.text}</p>
            {notice.items?.length ? <ul>{notice.items.map((i) => <li key={i}>{i}</li>)}</ul> : null}
            <button type="button" aria-label="Dismiss" onClick={() => setNotice(null)}>×</button>
          </div>
        ) : null}
        {autosave ? (
          <div className="editor-notice warning">
            <p>There is an autosave of this {post.type} that is more recent than the version below.</p>
            <button type="button" className="button" onClick={() => { update(() => autosave.doc); setAutosave(null); }}>Restore the autosave</button>{" "}
            <button type="button" className="button-link" onClick={() => { try { localStorage.removeItem(autosaveKey); } catch {} setAutosave(null); }}>Dismiss</button>
          </div>
        ) : null}

        <div className="editor-styles-wrapper">
          <textarea
            className="editor-post-title"
            rows={1}
            placeholder="Add title"
            value={doc.title}
            aria-label="Add title"
            onChange={(e) => {
              e.currentTarget.style.height = "auto";
              e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
              const t = e.target.value.replace(/\n/g, " ");
              update((d) => ({ ...d, title: t }), { coalesce: true });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const first = doc.blocks[0];
                const el = first && refs.current.get(first.id);
                if (el) placeCaretAtStart(el);
              }
            }}
          />
          {codeMode ? (
            <div className="code-editor">
              <p className="block-hint">Editing HTML. Switch back with ⋮ → Visual editor.</p>
              <textarea value={code} onChange={(e) => { setCode(e.target.value); setDirty(true); }} rows={30} aria-label="HTML content" />
            </div>
          ) : (
            <div className="block-list">
              {doc.blocks.map((b, i) => (
                <div key={b.id} className={`block-wrap type-${b.type}${selected === b.id ? " is-selected" : ""}`} data-block={b.id} onMouseDown={() => setSelected(b.id)}>
                  {selected === b.id ? (
                    <BlockToolbar
                      block={b}
                      first={i === 0}
                      last={i === doc.blocks.length - 1}
                      onMove={(d) => moveBlock(b.id, d)}
                      onTransform={(t) => transform(b.id, t)}
                      onAlign={(a) => setBlock(b.id, { align: a } as Partial<Block>, false)}
                      onFormat={format}
                      onDuplicate={() => duplicate(b.id)}
                      onRemove={() => removeBlock(b.id, false)}
                      onInsertAfter={() => insertAfter(b.id, newBlock("paragraph"))}
                    />
                  ) : null}
                  {renderBlock(b)}
                  {slash?.blockId === b.id ? (
                    <div className="slash-menu" role="listbox">
                      {filterLibrary(slash.q).slice(0, 8).map((it) => (
                        <button key={it.type} type="button" role="option" aria-selected={false} onMouseDown={(e) => { e.preventDefault(); setSlash(null); replaceWith(b.id, newBlock(it.type)); }}>
                          <span className="ico">{it.icon}</span>{it.label}
                        </button>
                      ))}
                      {filterLibrary(slash.q).length === 0 ? <span className="none">No blocks found.</span> : null}
                    </div>
                  ) : null}
                </div>
              ))}
              <button type="button" className="block-appender" onClick={() => insertAfter(doc.blocks[doc.blocks.length - 1]?.id ?? null, newBlock("paragraph"))}>
                <span>+</span> Add block
              </button>
            </div>
          )}
        </div>
      </main>

      {panel ? (
        <aside className="editor-sidebar" aria-label="Editor settings">
          {panel === "seo" ? (
            <>
              <SidebarHeader title="Rank Math SEO" onClose={() => setPanel(null)} />
              <SeoPanel
                result={seo}
                values={{ title: doc.title, seoTitle: doc.seoTitle, seoDescription: doc.seoDescription, excerpt: doc.excerpt, slug: doc.slug || slugify(doc.title), focusKeyword: doc.focusKeyword }}
                onChange={(p) => update((d) => ({ ...d, ...p }), { coalesce: true })}
                siteUrl={siteUrl}
                minScore={minScore}
                enforce={enforce}
                isPost={isPost}
              />
            </>
          ) : panel === "prepublish" ? (
            <div className="prepublish">
              <SidebarHeader title={canPublish ? "Are you ready to publish?" : "Ready to submit?"} onClose={() => setPanel("post")} />
              <div className="prepublish-body">
                <p>Double-check your settings before {canPublish ? "publishing" : "submitting"}.</p>
                <div className={`prepublish-check ${blocked ? "bad" : "good"}`}>
                  <span className={`rank-math-score ${scoreClass}`}>{seo.score} / 100</span>
                  <div>
                    <strong>Rank Math SEO</strong>
                    <p>{isPost && enforce ? (blocked ? `Posts need ${minScore}+ to be published. Improve the items below first.` : "SEO approved. Ready to go live.") : `Aim for ${minScore}+.`}</p>
                  </div>
                </div>
                {blocked ? (
                  <ul className="rm-tests">
                    {seo.tests.filter((t) => t.status !== "ok").map((t) => (
                      <li key={t.id} className={t.status}><span className="rm-icon">{t.status === "warn" ? "!" : "✕"}</span>{t.message}</li>
                    ))}
                  </ul>
                ) : null}
                <dl className="prepublish-summary">
                  <dt>Visibility</dt><dd>Public</dd>
                  <dt>Publish</dt><dd>Immediately</dd>
                  <dt>URL</dt><dd>/{doc.slug || slugify(doc.title) || "…"}</dd>
                  {isPost ? (<><dt>Categories</dt><dd>{categories.filter((c) => doc.categoryIds.includes(c.id)).map((c) => c.name).join(", ") || "Uncategorized"}</dd></>) : null}
                </dl>
                <div className="prepublish-actions">
                  <button type="button" className="button button-primary button-large" disabled={!!saving || (blocked && canPublish)} onClick={() => save(canPublish ? "published" : "pending")}>
                    {saving ? "Saving…" : canPublish ? "Publish" : "Submit for Review"}
                  </button>
                  <button type="button" className="button" onClick={() => setPanel(blocked ? "seo" : "post")}>{blocked ? "Fix SEO issues" : "Cancel"}</button>
                </div>
              </div>
            </div>
          ) : panel === "published" ? (
            <div className="prepublish">
              <SidebarHeader title="Published" onClose={() => setPanel("post")} />
              <div className="prepublish-body">
                <p><strong>{doc.title}</strong> is now live.</p>
                <p><a className="button" href={`/${doc.slug}`} target="_blank" rel="noreferrer">View {post.type === "page" ? "Page" : "Post"}</a></p>
                <p><Link className="button-link" href={`/admin/${post.type}s/new`}>Add a new {post.type}</Link></p>
              </div>
            </div>
          ) : (
            <>
              <div className="sidebar-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={panel === "post"} className={panel === "post" ? "active" : ""} onClick={() => setPanel("post")}>{post.type === "page" ? "Page" : "Post"}</button>
                <button type="button" role="tab" aria-selected={panel === "block"} className={panel === "block" ? "active" : ""} onClick={() => setPanel("block")}>Block</button>
                <button type="button" className="sidebar-close" aria-label="Close settings" onClick={() => setPanel(null)}>×</button>
              </div>
              {panel === "post" ? (
                <PostSettings
                  doc={doc}
                  update={update}
                  post={post}
                  status={status}
                  categories={categories}
                  allTags={allTags}
                  hasToc={hasToc}
                  toggleToc={toggleToc}
                  openFeatured={() => setMedia({ mode: "featured" })}
                  revisions={revisions}
                  id={id}
                  seoScore={seo.score}
                  openSeo={() => setPanel("seo")}
                />
              ) : (
                <BlockSettings
                  block={selectedBlock}
                  onChange={(patch) => selectedBlock && setBlock(selectedBlock.id, patch, true)}
                  openMedia={(mode) => selectedBlock && setMedia({ mode, blockId: selectedBlock.id })}
                />
              )}
            </>
          )}
        </aside>
      ) : null}

      <MediaModal
        open={!!media}
        multiple={media?.mode === "gallery"}
        title={media?.mode === "featured" ? "Featured image" : media?.mode === "gallery" ? "Create gallery" : "Select or Upload Media"}
        button={media?.mode === "featured" ? "Set featured image" : media?.mode === "gallery" ? "Insert gallery" : "Select"}
        library={library}
        setLibrary={setLibrary}
        onClose={() => setMedia(null)}
        onSelect={(items) => {
          const m = media;
          setMedia(null);
          if (!m || !items.length) return;
          const first = items[0];
          if (m.mode === "featured") update((d) => ({ ...d, featuredImage: first.url }));
          else if (m.blockId && m.mode === "image") setBlock(m.blockId, { src: first.url, alt: first.alt, caption: first.caption } as Partial<Block>, false);
          else if (m.blockId && m.mode === "gallery")
            setBlock(m.blockId, (b) => ({ ...b, images: [...(b as Extract<Block, { type: "gallery" }>).images, ...items.map((i) => ({ src: i.url, alt: i.alt, caption: "" }))] }) as Block, false);
          else if (m.blockId && m.mode === "affiliate")
            setBlock(m.blockId, (b) => ({ ...b, data: { ...(b as Extract<Block, { type: "affiliate" }>).data, image: first.url, imageAlt: first.alt } }) as Block, false);
        }}
      />
    </div>
  );
}

// ---------- pieces ----------

function filterLibrary(q: string) {
  const s = q.toLowerCase();
  return BLOCK_LIBRARY.filter((b) => !s || b.label.toLowerCase().includes(s) || b.keywords.includes(s));
}

function SidebarHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="sidebar-header">
      <h2>{title}</h2>
      <button type="button" className="sidebar-close" aria-label="Close" onClick={onClose}>×</button>
    </div>
  );
}

function Placeholder({ icon, label, help, children, onFocus }: { icon: string; label: string; help: string; children: React.ReactNode; onFocus: () => void }) {
  return (
    <div className="block-placeholder" onClick={onFocus}>
      <div className="block-placeholder__label"><span aria-hidden="true">{icon}</span> {label}</div>
      <p>{help}</p>
      <div className="block-placeholder__actions">{children}</div>
    </div>
  );
}

function UrlInput({ placeholder, onSubmit, defaultValue = "", button = "Insert" }: { placeholder: string; onSubmit: (u: string) => void; defaultValue?: string; button?: string }) {
  const [v, setV] = useState(defaultValue);
  return (
    <span className="url-input">
      <input type="url" value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (v.trim()) onSubmit(v.trim()); } }} aria-label={placeholder} />
      <button type="button" className="button" onClick={() => v.trim() && onSubmit(v.trim())}>{button}</button>
    </span>
  );
}

function Inserter({ onPick }: { onPick: (t: BlockType) => void }) {
  const [q, setQ] = useState("");
  const items = filterLibrary(q);
  const groups = [
    { key: "text", label: "Text" },
    { key: "media", label: "Media" },
    { key: "design", label: "Design" },
    { key: "widgets", label: "Widgets" },
  ] as const;
  return (
    <div className="inserter">
      <input type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus aria-label="Search for blocks" />
      {groups.map((g) => {
        const list = items.filter((i) => i.category === g.key);
        if (!list.length) return null;
        return (
          <div key={g.key} className="inserter-group">
            <h3>{g.label}</h3>
            <div className="inserter-grid">
              {list.map((it) => (
                <button key={it.type} type="button" onClick={() => onPick(it.type)}>
                  <span className="ico" aria-hidden="true">{it.icon}</span>
                  {it.label}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function BlockToolbar({
  block, first, last, onMove, onTransform, onAlign, onFormat, onDuplicate, onRemove, onInsertAfter,
}: {
  block: Block;
  first: boolean;
  last: boolean;
  onMove: (d: -1 | 1) => void;
  onTransform: (t: "paragraph" | "heading2" | "heading3" | "heading4" | "quote" | "list") => void;
  onAlign: (a: Align) => void;
  onFormat: (c: "bold" | "italic" | "link" | "unlink" | "strikeThrough") => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onInsertAfter: () => void;
}) {
  const [more, setMore] = useState(false);
  const meta = BLOCK_LIBRARY.find((b) => b.type === block.type)!;
  const text = TEXT_TYPES.has(block.type) || block.type === "list";
  const current = block.type === "heading" ? `heading${block.level}` : block.type;
  return (
    <div className="block-toolbar" onMouseDown={(e) => { if ((e.target as HTMLElement).tagName !== "SELECT") e.preventDefault(); }}>
      {text ? (
        <select value={current} onChange={(e) => onTransform(e.target.value as "paragraph")} aria-label="Transform to">
          <option value="paragraph">¶ Paragraph</option>
          <option value="heading2">H2 Heading</option>
          <option value="heading3">H3 Heading</option>
          <option value="heading4">H4 Heading</option>
          <option value="quote">❝ Quote</option>
          <option value="list">☰ List</option>
        </select>
      ) : (
        <span className="block-toolbar__type"><span aria-hidden="true">{meta.icon}</span> {meta.label}</span>
      )}
      <span className="block-toolbar__group">
        <button type="button" aria-label="Move up" disabled={first} onClick={() => onMove(-1)}>▲</button>
        <button type="button" aria-label="Move down" disabled={last} onClick={() => onMove(1)}>▼</button>
      </span>
      {block.type === "paragraph" || block.type === "heading" || block.type === "image" ? (
        <span className="block-toolbar__group">
          <button type="button" aria-label="Align left" aria-pressed={!("align" in block) || !block.align} onClick={() => onAlign("")}>⯇</button>
          <button type="button" aria-label="Align center" aria-pressed={"align" in block && block.align === "center"} onClick={() => onAlign("center")}>≡</button>
          {block.type !== "image" ? <button type="button" aria-label="Align right" aria-pressed={"align" in block && block.align === "right"} onClick={() => onAlign("right")}>⯈</button> : null}
        </span>
      ) : null}
      {text || block.type === "columns" || block.type === "table" ? (
        <span className="block-toolbar__group">
          <button type="button" aria-label="Bold" onClick={() => onFormat("bold")}><b>B</b></button>
          <button type="button" aria-label="Italic" onClick={() => onFormat("italic")}><i>I</i></button>
          <button type="button" aria-label="Link" onClick={() => onFormat("link")}>🔗</button>
          <button type="button" aria-label="Strikethrough" onClick={() => onFormat("strikeThrough")}><s>S</s></button>
        </span>
      ) : null}
      <span className="block-toolbar__group block-toolbar__more">
        <button type="button" aria-label="Options" aria-expanded={more} onClick={() => setMore(!more)}>⋮</button>
        {more ? (
          <span className="block-toolbar__menu" onMouseLeave={() => setMore(false)}>
            <button type="button" onClick={() => { setMore(false); onInsertAfter(); }}>Add after</button>
            <button type="button" onClick={() => { setMore(false); onDuplicate(); }}>Duplicate</button>
            <button type="button" className="danger" onClick={() => { setMore(false); onRemove(); }}>Delete</button>
          </span>
        ) : null}
      </span>
    </div>
  );
}

function PanelBody({ title, children, initialOpen = true }: { title: string; children: React.ReactNode; initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <div className={`panel-body${open ? " is-opened" : ""}`}>
      <h2><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{title}<span aria-hidden="true">{open ? "▴" : "▾"}</span></button></h2>
      {open ? <div className="panel-body__content">{children}</div> : null}
    </div>
  );
}

function PostSettings({
  doc, update, post, status, categories, allTags, hasToc, toggleToc, openFeatured, revisions, id, seoScore, openSeo,
}: {
  doc: Doc;
  update: (fn: (d: Doc) => Doc, o?: { coalesce?: boolean }) => void;
  post: EditorPost;
  status: string;
  categories: Category[];
  allTags: string[];
  hasToc: boolean;
  toggleToc: (on: boolean) => void;
  openFeatured: () => void;
  revisions: number;
  id: number | null;
  seoScore: number;
  openSeo: () => void;
}) {
  const [tagDraft, setTagDraft] = useState("");
  const addTag = (t: string) => {
    const v = t.trim();
    if (v && !doc.tags.some((x) => x.toLowerCase() === v.toLowerCase())) update((d) => ({ ...d, tags: [...d.tags, v] }));
    setTagDraft("");
  };
  const isPost = post.type === "post";
  return (
    <div className="sidebar-panels">
      <PanelBody title="Summary">
        <div className="summary-row"><span>Status</span><strong>{status === "published" ? "Published" : status === "pending" ? "Pending review" : "Draft"}</strong></div>
        <div className="summary-row"><span>Publish</span><strong>{post.publishedAt ? new Date(post.publishedAt).toLocaleString() : "Immediately"}</strong></div>
        <div className="summary-row"><span>Visibility</span><strong>Public</strong></div>
        <div className="summary-row"><span>Author</span><strong>{post.authorName ?? "You"}</strong></div>
        <div className="summary-row"><span>SEO</span><button type="button" className={`rank-math-score ${scoreBand(seoScore)}`} onClick={openSeo}>{seoScore} / 100</button></div>
        <label className="field">
          URL slug
          <input type="text" value={doc.slug} placeholder={slugify(doc.title)} onChange={(e) => update((d) => ({ ...d, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-") }), { coalesce: true })} />
        </label>
        <label className="field">
          Language
          <select value={doc.lang} onChange={(e) => update((d) => ({ ...d, lang: e.target.value === "es" ? "es" : "en" }))}>
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
        </label>
        {id != null ? <p><Link href={`/admin/posts/${id}/revisions`}>{revisions} Revision{revisions === 1 ? "" : "s"}</Link></p> : null}
        {id != null ? (
          <form action={trashPostAndExit.bind(null, id, post.type)}>
            <button className="button-link-delete" onClick={(e) => { if (!confirm(`Move this ${post.type} to the Trash?`)) e.preventDefault(); }}>Move to trash</button>
          </form>
        ) : null}
      </PanelBody>

      <PanelBody title="Table of Contents">
        <label className="toggle">
          <input type="checkbox" checked={hasToc} onChange={(e) => toggleToc(e.target.checked)} />
          <span className="toggle-track" aria-hidden="true" />
          Show a table of contents
        </label>
        <p className="description">Adds a list of the H2 sections after the first paragraph. Rank Math gives points for it.</p>
      </PanelBody>

      {isPost ? (
        <PanelBody title="Categories">
          <div className="category-list">
            {categories.map((c) => (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={doc.categoryIds.includes(c.id)}
                  onChange={(e) => update((d) => ({ ...d, categoryIds: e.target.checked ? [...d.categoryIds, c.id] : d.categoryIds.filter((x) => x !== c.id) }))}
                />
                {c.name}
              </label>
            ))}
          </div>
          <p><Link href="/admin/categories" target="_blank">Add New Category</Link></p>
        </PanelBody>
      ) : null}

      {isPost ? (
        <PanelBody title="Tags">
          <div className="rm-keywords">
            {doc.tags.map((t) => (
              <span key={t} className="rm-tag">
                {t}
                <button type="button" aria-label={`Remove ${t}`} onClick={() => update((d) => ({ ...d, tags: d.tags.filter((x) => x !== t) }))}>×</button>
              </span>
            ))}
            <input
              type="text"
              list="all-tags"
              value={tagDraft}
              placeholder="Add new tag"
              onChange={(e) => (e.target.value.endsWith(",") ? addTag(e.target.value.slice(0, -1)) : setTagDraft(e.target.value))}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(tagDraft); } }}
              onBlur={() => tagDraft && addTag(tagDraft)}
              aria-label="Add new tag"
            />
            <datalist id="all-tags">{allTags.map((t) => <option key={t} value={t} />)}</datalist>
          </div>
          <p className="description">Separate with commas or the Enter key.</p>
        </PanelBody>
      ) : null}

      <PanelBody title="Featured image">
        {doc.featuredImage ? (
          <>
            <button type="button" className="featured-preview" onClick={openFeatured} aria-label="Replace featured image">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={doc.featuredImage} alt="" />
            </button>
            <p>
              <button type="button" className="button" onClick={openFeatured}>Replace</button>{" "}
              <button type="button" className="button-link-delete" onClick={() => update((d) => ({ ...d, featuredImage: "" }))}>Remove</button>
            </p>
          </>
        ) : (
          <button type="button" className="featured-empty" onClick={openFeatured}>Set featured image</button>
        )}
      </PanelBody>

      <PanelBody title="Excerpt">
        <textarea rows={4} className="full" value={doc.excerpt} onChange={(e) => update((d) => ({ ...d, excerpt: e.target.value }), { coalesce: true })} aria-label="Write an excerpt" />
        <p className="description">Shown on the blog and category pages, and used as the meta description when none is set.</p>
      </PanelBody>
    </div>
  );
}

function BlockSettings({
  block, onChange, openMedia,
}: {
  block: Block | null;
  onChange: (patch: Partial<Block> | ((b: Block) => Block)) => void;
  openMedia: (mode: "image" | "gallery" | "affiliate") => void;
}) {
  if (!block) return <p className="sidebar-empty">No block selected.</p>;
  const meta = BLOCK_LIBRARY.find((b) => b.type === block.type)!;
  const head = (
    <div className="block-card">
      <span className="ico" aria-hidden="true">{meta.icon}</span>
      <div><strong>{meta.label}</strong></div>
    </div>
  );
  switch (block.type) {
    case "heading":
      return (
        <div className="sidebar-panels">
          {head}
          <PanelBody title="Settings">
            <label className="field">Level
              <select value={block.level} onChange={(e) => onChange({ level: Number(e.target.value) as 2 | 3 | 4 })}>
                <option value={2}>H2</option><option value={3}>H3</option><option value={4}>H4</option>
              </select>
            </label>
          </PanelBody>
        </div>
      );
    case "list":
      return (
        <div className="sidebar-panels">
          {head}
          <PanelBody title="Settings">
            <label className="field">List style
              <select value={block.ordered ? "ol" : "ul"} onChange={(e) => onChange({ ordered: e.target.value === "ol" })}>
                <option value="ul">Bulleted</option><option value="ol">Numbered</option>
              </select>
            </label>
          </PanelBody>
        </div>
      );
    case "image":
      return (
        <div className="sidebar-panels">
          {head}
          <PanelBody title="Settings">
            <label className="field">Alternative text<textarea rows={3} value={block.alt} onChange={(e) => onChange({ alt: e.target.value })} /></label>
            <p className="description">Describe the purpose of the image. Use the focus keyword in at least one image for Rank Math.</p>
            <label className="field">Link to (optional)<input type="text" value={block.href} placeholder="https://… or /a-page" onChange={(e) => onChange({ href: e.target.value })} /></label>
            <p><button type="button" className="button" onClick={() => openMedia("image")}>Replace image</button></p>
          </PanelBody>
        </div>
      );
    case "gallery":
      return (
        <div className="sidebar-panels">
          {head}
          <PanelBody title="Settings">
            <label className="field">Columns
              <select value={block.columns} onChange={(e) => onChange({ columns: Number(e.target.value) as 2 | 3 | 4 })}>
                <option value={2}>2</option><option value={3}>3</option><option value={4}>4</option>
              </select>
            </label>
            {block.images.map((img, i) => (
              <label key={i} className="field">Alt text, image {i + 1}
                <input type="text" value={img.alt} onChange={(e) => onChange((b) => ({ ...b, images: (b as typeof block).images.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)) }) as Block)} />
              </label>
            ))}
            <p><button type="button" className="button" onClick={() => openMedia("gallery")}>Add images</button></p>
          </PanelBody>
        </div>
      );
    case "columns":
      return (
        <div className="sidebar-panels">
          {head}
          <PanelBody title="Settings">
            <label className="field">Columns
              <select value={block.cols.length} onChange={(e) => {
                const n = Number(e.target.value);
                onChange((b) => {
                  const cols = [...(b as typeof block).cols];
                  while (cols.length < n) cols.push("<p></p>");
                  if (cols.length > n) cols.splice(n - 1, cols.length - n + 1, cols.slice(n - 1).join(""));
                  return { ...b, cols } as Block;
                });
              }}>
                <option value={2}>2 columns</option><option value={3}>3 columns</option>
              </select>
            </label>
          </PanelBody>
        </div>
      );
    case "buttons":
      return (
        <div className="sidebar-panels">
          {head}
          <PanelBody title="Layout">
            <label className="field">Justification
              <select value={block.align} onChange={(e) => onChange({ align: e.target.value as Align })}>
                <option value="">Left</option><option value="center">Center</option><option value="right">Right</option>
              </select>
            </label>
          </PanelBody>
          {block.items.map((it, i) => {
            const set = (p: Partial<typeof it>) => onChange((b) => ({ ...b, items: (b as typeof block).items.map((x, j) => (j === i ? { ...x, ...p } : x)) }) as Block);
            return (
              <PanelBody key={i} title={`Button ${i + 1}`}>
                <label className="field">Text<input type="text" value={it.text} onChange={(e) => set({ text: e.target.value })} /></label>
                <label className="field">Link<input type="text" value={it.url} placeholder="https://… or /a-page" onChange={(e) => set({ url: e.target.value })} /></label>
                <label className="field">Style
                  <select value={it.style} onChange={(e) => set({ style: e.target.value as "fill" | "outline" })}><option value="fill">Fill</option><option value="outline">Outline</option></select>
                </label>
                <label className="field">Colour<input type="color" value={it.color || "#2271b1"} onChange={(e) => set({ color: e.target.value })} /></label>
                <label className="check"><input type="checkbox" checked={it.pill} onChange={(e) => set({ pill: e.target.checked })} /> Rounded (pill)</label>
                <label className="check"><input type="checkbox" checked={it.sponsored} onChange={(e) => set({ sponsored: e.target.checked })} /> Sponsored / affiliate link (nofollow)</label>
                {block.items.length > 1 ? <button type="button" className="button-link-delete" onClick={() => onChange((b) => ({ ...b, items: (b as typeof block).items.filter((_, j) => j !== i) }) as Block)}>Remove button</button> : null}
              </PanelBody>
            );
          })}
        </div>
      );
    case "embed":
      return (
        <div className="sidebar-panels">
          {head}
          <PanelBody title="Settings">
            <label className="field">Video URL<input type="url" value={block.url} onChange={(e) => onChange({ url: e.target.value })} /></label>
            <label className="field">Caption<input type="text" value={block.caption} onChange={(e) => onChange({ caption: e.target.value })} /></label>
          </PanelBody>
        </div>
      );
    case "affiliate":
      return <AffiliateSettings data={block.data} onChange={(d) => onChange((b) => ({ ...b, data: { ...(b as typeof block).data, ...d } }) as Block)} openMedia={() => openMedia("affiliate")} head={head} />;
    case "paragraph":
      return (
        <div className="sidebar-panels">
          {head}
          <PanelBody title="Typography">
            <label className="field">Alignment
              <select value={block.align} onChange={(e) => onChange({ align: e.target.value as Align })}>
                <option value="">Left</option><option value="center">Center</option><option value="right">Right</option>
              </select>
            </label>
            <p className="description">Keep paragraphs under 120 words. Rank Math checks it.</p>
          </PanelBody>
        </div>
      );
    case "html":
    case "table":
      return (
        <div className="sidebar-panels">
          {head}
          <PanelBody title="HTML">
            <textarea rows={14} className="full code" value={block.html} onChange={(e) => onChange({ html: e.target.value })} aria-label="Block HTML" />
            <p className="description">Scripts, styles and unknown embeds are removed when you save.</p>
          </PanelBody>
        </div>
      );
    default:
      return <div className="sidebar-panels">{head}<p className="sidebar-empty">This block has no settings.</p></div>;
  }
}

function AffiliateSettings({ data, onChange, openMedia, head }: { data: AffiliateData; onChange: (d: Partial<AffiliateData>) => void; openMedia: () => void; head: React.ReactNode }) {
  const lines = (v: string) => v.split("\n");
  return (
    <div className="sidebar-panels">
      {head}
      <PanelBody title="Product">
        <label className="field">Product name<input type="text" value={data.title} onChange={(e) => onChange({ title: e.target.value })} /></label>
        <label className="field">Product URL (affiliate link)<input type="url" value={data.url} placeholder="https://www.amazon.com/dp/…?tag=…" onChange={(e) => onChange({ url: e.target.value })} /></label>
        <p className="description">The image, title button and price all link here, marked sponsored + nofollow.</p>
        <div className="field">
          Product image
          {data.image ? (
            <button type="button" className="featured-preview" onClick={openMedia} aria-label="Replace product image">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={data.image} alt="" />
            </button>
          ) : (
            <button type="button" className="featured-empty" onClick={openMedia}>Choose product image</button>
          )}
          <input type="url" value={data.image} placeholder="…or paste an image URL" onChange={(e) => onChange({ image: e.target.value })} aria-label="Product image URL" />
        </div>
        <label className="field">Image alt text<input type="text" value={data.imageAlt} placeholder={data.title} onChange={(e) => onChange({ imageAlt: e.target.value })} /></label>
        <label className="field">Badge (optional)<input type="text" value={data.badge} placeholder="Best overall" onChange={(e) => onChange({ badge: e.target.value })} /></label>
        <label className="field">Rating (0-5)<input type="number" min={0} max={5} step={0.5} value={data.rating} onChange={(e) => onChange({ rating: e.target.value })} /></label>
        <label className="field">Price (optional)<input type="text" value={data.price} placeholder="$199" onChange={(e) => onChange({ price: e.target.value })} /></label>
        <label className="field">Short description<textarea rows={3} value={data.description} onChange={(e) => onChange({ description: e.target.value })} /></label>
        <label className="field">Pros (one per line)<textarea rows={3} value={data.pros.join("\n")} onChange={(e) => onChange({ pros: lines(e.target.value) })} /></label>
        <label className="field">Cons (one per line)<textarea rows={3} value={data.cons.join("\n")} onChange={(e) => onChange({ cons: lines(e.target.value) })} /></label>
        <label className="field">Button text<input type="text" value={data.buttonText} onChange={(e) => onChange({ buttonText: e.target.value })} /></label>
        <label className="field">Disclosure (optional)<input type="text" value={data.disclosure} placeholder="We may earn a commission at no extra cost to you." onChange={(e) => onChange({ disclosure: e.target.value })} /></label>
      </PanelBody>
      <PanelBody title="Design">
        <label className="field">Layout
          <select value={data.layout} onChange={(e) => onChange({ layout: e.target.value as AffiliateData["layout"] })}>
            <option value="horizontal">Image left, details right</option>
            <option value="vertical">Stacked card</option>
            <option value="compact">Compact row</option>
          </select>
        </label>
        <label className="field">Box style
          <select value={data.style} onChange={(e) => onChange({ style: e.target.value as AffiliateData["style"] })}>
            <option value="card">Card with border</option>
            <option value="shadow">Floating shadow</option>
            <option value="outline">Accent outline</option>
            <option value="tinted">Tinted background</option>
          </select>
        </label>
        <label className="field">Button style
          <select value={data.buttonStyle} onChange={(e) => onChange({ buttonStyle: e.target.value as AffiliateData["buttonStyle"] })}>
            <option value="fill">Filled</option>
            <option value="outline">Outline</option>
            <option value="pill">Rounded pill</option>
            <option value="full">Full width</option>
          </select>
        </label>
        <label className="field">Accent colour
          <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="color" value={data.accent} onChange={(e) => onChange({ accent: e.target.value })} />
            {["#e8590c", "#2271b1", "#2b8a3e", "#c2255c", "#1d2327", "#f59f00"].map((c) => (
              <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`Use ${c}`} onClick={() => onChange({ accent: c })} />
            ))}
          </span>
        </label>
      </PanelBody>
    </div>
  );
}
