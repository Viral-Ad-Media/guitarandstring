import { scoreBand } from "@/lib/seo/analyzer";

export function Notice({ type = "success", children }: { type?: "success" | "error" | "warning" | "info"; children: React.ReactNode }) {
  return (
    <div className={`notice notice-${type}`} role={type === "error" ? "alert" : "status"}>
      {typeof children === "string" ? <p>{children}</p> : children}
    </div>
  );
}

export function ScoreBadge({ score, title }: { score: number | null | undefined; title?: string }) {
  const band = scoreBand(score);
  return (
    <span className={`rank-math-score ${band === "none" ? "" : band}`} title={title ?? "Rank Math SEO score"}>
      {score == null ? "N/A" : `${score} / 100`}
    </span>
  );
}

/** WordPress-style date: 2026/11/30 at 6:09 pm (UTC). */
export function wpDate(d: Date | null | undefined) {
  if (!d) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  const h = d.getUTCHours();
  return `${d.getUTCFullYear()}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())} at ${h % 12 || 12}:${p(d.getUTCMinutes())} ${h < 12 ? "am" : "pm"}`;
}

export type SP = Promise<Record<string, string | string[] | undefined>>;

export function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}
