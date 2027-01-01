const FENCE_RE = /^(\s*)(`{3,}|~{3,})/;
const HEADING_RE = /^\s{0,3}#{1,6}\s+/;
const LIST_ITEM_RE = /^\s*(?:[-*+]|\d+[.)])\s+/;
const BLOCKQUOTE_RE = /^\s*>/;
const HR_RE = /^\s*(?:[-*_]\s*){3,}$/;
const TABLE_ROW_RE = /^\s*\|.*\|\s*$/;
const TABLE_SEP_RE = /^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/;

function isPlainParagraphLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (HEADING_RE.test(line)) return false;
  if (LIST_ITEM_RE.test(line)) return false;
  if (BLOCKQUOTE_RE.test(line)) return false;
  if (HR_RE.test(line)) return false;
  if (TABLE_ROW_RE.test(line) || TABLE_SEP_RE.test(line)) return false;
  return true;
}

/**
 * Converts single line breaks between plain paragraph lines into Markdown hard
 * breaks (`  \n`) while leaving headings, lists, blockquotes, tables, horizontal
 * rules, blank lines, and fenced code blocks completely untouched.
 */
export function normalizeMarkdownLineBreaks(content: string): string {
  const normalized = content.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const out: string[] = [];

  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = FENCE_RE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[2];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen) {
        inFence = false;
        fenceChar = "";
        fenceLen = 0;
      }
      out.push(line);
      continue;
    }

    if (inFence) {
      out.push(line);
      continue;
    }

    const nextLine = i + 1 < lines.length ? lines[i + 1] : null;
    if (
      nextLine !== null &&
      isPlainParagraphLine(line) &&
      isPlainParagraphLine(nextLine) &&
      !/[ ]{2,}$/.test(line) &&
      !line.endsWith("\\")
    ) {
      out.push(`${line}  `);
    } else {
      out.push(line);
    }
  }

  return out.join("\n");
}
