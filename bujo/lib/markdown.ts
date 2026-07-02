import { marked } from "marked";

marked.setOptions({ breaks: true, gfm: true });

/** Render journal markdown to HTML, stripping raw HTML from the source. */
export function renderMarkdown(src: string): string {
  // Single-user personal app, but still neutralize raw HTML in entries so a
  // pasted snippet can't inject markup/scripts into the page.
  const escaped = src.replace(/</g, "&lt;");
  return marked.parse(escaped, { async: false }) as string;
}
