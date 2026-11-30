"use client";

import { useState } from "react";
import {
  DESCRIPTION_MAX, DESCRIPTION_MIN, GROUP_LABELS, SEO_TITLE_MAX, parseKeywords, scoreBand, type SeoResult, type TestGroup,
} from "@/lib/seo/analyzer";

type Values = { title: string; seoTitle: string; seoDescription: string; excerpt: string; slug: string; focusKeyword: string };

function Counter({ len, min, max }: { len: number; min?: number; max: number }) {
  const pct = Math.min(100, (len / max) * 100);
  const color = len > max ? "var(--rm-bad)" : min && len < min ? "var(--rm-ok)" : "var(--rm-good)";
  return (
    <>
      <div className="rm-length"><span style={{ width: `${pct}%`, background: color }} /></div>
      <div className="rm-count" style={{ color }}>{len} / {max}</div>
    </>
  );
}

export function KeywordInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState("");
  const keywords = parseKeywords(value);
  const add = (k: string) => {
    const t = k.replace(/,/g, " ").trim();
    if (!t || keywords.length >= 5) return;
    onChange([...keywords, t].join(", "));
    setDraft("");
  };
  return (
    <div className="rm-keywords">
      {keywords.map((k, i) => (
        <span key={k} className={`rm-tag${i === 0 ? " primary" : ""}`} title={i === 0 ? "Primary focus keyword" : "Secondary keyword"}>
          {k}
          <button type="button" aria-label={`Remove ${k}`} onClick={() => onChange(keywords.filter((x) => x !== k).join(", "))}>×</button>
        </span>
      ))}
      <input
        type="text"
        value={draft}
        placeholder={keywords.length ? "Add secondary keyword" : "Example: guitar strings"}
        onChange={(e) => {
          if (e.target.value.endsWith(",")) add(e.target.value.slice(0, -1));
          else setDraft(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(draft);
          } else if (e.key === "Backspace" && !draft && keywords.length) {
            onChange(keywords.slice(0, -1).join(", "));
          }
        }}
        onBlur={() => draft && add(draft)}
        aria-label="Focus keyword"
      />
    </div>
  );
}

export function SeoPanel({
  result, values, onChange, siteUrl, minScore, enforce, isPost,
}: {
  result: SeoResult;
  values: Values;
  onChange: (patch: Partial<Values>) => void;
  siteUrl: string;
  minScore: number;
  enforce: boolean;
  isPost: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<Record<TestGroup, boolean>>({ basic: true, additional: false, title: false, readability: false });
  const title = values.seoTitle || values.title;
  const desc = values.seoDescription || values.excerpt;
  const host = siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const band = scoreBand(result.score);

  return (
    <div className="rm-panel">
      <div className={`rm-score-head ${band}`}>
        <div className="rm-score-num">{result.score}<small>/100</small></div>
        <div>
          <strong>{band === "good" ? "Great!" : band === "ok" ? "Good" : "Needs improvement"}</strong>
          <p>
            {isPost && enforce
              ? result.score >= minScore
                ? `SEO approved: ${minScore}+ is required to publish.`
                : `Publishing needs ${minScore}+. Fix the red items below.`
              : `Aim for ${minScore}+.`}
          </p>
        </div>
      </div>

      <section className="rm-section">
        <h3>Preview</h3>
        <div className="rm-serp">
          <div className="rm-serp-url">{host} › {values.slug || "…"}</div>
          <div className="rm-serp-title">{title.length > SEO_TITLE_MAX ? `${title.slice(0, SEO_TITLE_MAX - 1)}…` : title || "Add a title"}</div>
          <div className="rm-serp-desc">{desc ? (desc.length > DESCRIPTION_MAX ? `${desc.slice(0, DESCRIPTION_MAX - 1)}…` : desc) : <em>Add a meta description to control what search engines show.</em>}</div>
        </div>
        <button type="button" className="button" onClick={() => setEditing(!editing)}>{editing ? "Close Editor" : "Edit Snippet"}</button>
        {editing ? (
          <div className="rm-snippet-editor">
            <label>
              Title
              <input type="text" value={values.seoTitle} placeholder={values.title} onChange={(e) => onChange({ seoTitle: e.target.value })} />
            </label>
            <Counter len={title.length} max={SEO_TITLE_MAX} />
            <label>
              Permalink
              <input type="text" value={values.slug} onChange={(e) => onChange({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-") })} />
            </label>
            <Counter len={result.stats.permalinkLength} max={75} />
            <label>
              Description
              <textarea rows={4} value={values.seoDescription} placeholder={values.excerpt || "Meta description"} onChange={(e) => onChange({ seoDescription: e.target.value })} />
            </label>
            <Counter len={desc.length} min={DESCRIPTION_MIN} max={DESCRIPTION_MAX} />
          </div>
        ) : null}
      </section>

      <section className="rm-section">
        <h3>Focus Keyword</h3>
        <KeywordInput value={values.focusKeyword} onChange={(v) => onChange({ focusKeyword: v })} />
        <p className="description">The first keyword is scored. Add up to four secondary keywords (the team workflow uses two).</p>
        <div className="rm-stats">
          <span>{result.stats.words} words</span>
          <span>Density {result.stats.density}%</span>
          <span>{result.stats.internalLinks} internal / {result.stats.externalLinks} external links</span>
        </div>
      </section>

      {(Object.keys(GROUP_LABELS) as TestGroup[]).map((g) => {
        const tests = result.tests.filter((t) => t.group === g);
        const errors = tests.filter((t) => t.status !== "ok").length;
        return (
          <section key={g} className="rm-group">
            <button type="button" className="rm-group-head" aria-expanded={open[g]} onClick={() => setOpen({ ...open, [g]: !open[g] })}>
              <span>{GROUP_LABELS[g]}</span>
              <span className={`rm-errors${errors ? "" : " none"}`}>{errors ? `${errors} Error${errors > 1 ? "s" : ""}` : "All Good"}</span>
              <span aria-hidden="true">{open[g] ? "▴" : "▾"}</span>
            </button>
            {open[g] ? (
              <ul className="rm-tests">
                {tests.map((t) => (
                  <li key={t.id} className={t.status}>
                    <span className="rm-icon" aria-label={t.status === "ok" ? "Passed" : t.status === "warn" ? "Partly passed" : "Failed"}>
                      {t.status === "ok" ? "✓" : t.status === "warn" ? "!" : "✕"}
                    </span>
                    {t.message}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        );
      })}

      {result.notices.length ? (
        <section className="rm-section">
          <h3>Content workflow checks</h3>
          <ul className="rm-tests">
            {result.notices.map((n) => (
              <li key={n} className="warn"><span className="rm-icon">!</span>{n}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
