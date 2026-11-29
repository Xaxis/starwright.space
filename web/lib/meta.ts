/** A page's metadata. Next replaces the whole openGraph object when a page sets one, so every page
 * sets all of it here rather than inheriting the home page's. */
import type { Metadata } from "next";
import { NAME } from "./site";

export function pageMeta(p: { href: string; title: string; description: string }): Metadata {
  const title = `${p.title} · ${NAME}`;
  const description = clip(p.description);
  return {
    title: p.title,
    description,
    alternates: { canonical: p.href },
    openGraph: { type: "article", siteName: NAME, title, description, url: p.href },
    twitter: { card: "summary_large_image", title, description },
  };
}

const MAX = 160;

/** As many whole sentences as fit in a search result or share card. When they fill less than half
 * of it, the text runs on to its last clause break that fits, so the cut never falls mid-word. */
export function clip(text: string): string {
  // A sentence ends where a stop meets a space and a capital, so 0.73 and e.g. stay whole.
  let out = "";
  for (const s of text.trim().split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)) {
    const next = out ? `${out} ${s}` : s;
    if (next.length > MAX) break;
    out = next;
  }
  if (out.length >= MAX / 2) return out;
  const head = text.slice(0, MAX - 1);
  const at = Math.max(head.lastIndexOf(", "), head.lastIndexOf(": "), head.lastIndexOf("; "));
  const cut = at >= MAX / 2 ? head.slice(0, at) : head.slice(0, head.lastIndexOf(" "));
  return `${cut.replace(/[\s,;:]+$/, "")}…`;
}
