import path from "node:path";

const WINDOWS_RESERVED_NAMES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9"
]);

export function sanitizeFileStem(value, fallback = "youtube_summary") {
  const normalized = (value || "")
    .normalize("NFKC")
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "");

  const compact = normalized.replace(/\s+/g, "_").slice(0, 80);
  const candidate = compact || fallback;
  if (WINDOWS_RESERVED_NAMES.has(candidate.toUpperCase())) {
    return `${fallback}_${candidate}`;
  }
  return candidate;
}

export function ensureMarkdownExtension(fileStem) {
  return fileStem.toLowerCase().endsWith(".md") ? fileStem : `${fileStem}.md`;
}

export function buildOutputPath(outputDir, title, videoId) {
  const safeTitle = sanitizeFileStem(title || "youtube_summary");
  return path.join(outputDir, ensureMarkdownExtension(`${safeTitle}_${videoId}`));
}

export function decodeHtmlEntities(value) {
  let current = value || "";

  for (let i = 0; i < 4; i += 1) {
    const next = current
      .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
      .replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCodePoint(parseInt(code, 16)))
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");

    if (next === current) {
      break;
    }
    current = next;
  }

  return current;
}

export function formatIsoDate(date = new Date()) {
  return date.toISOString();
}

export function clipText(text, maxLength) {
  if (!text || text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxLength - 1)).trim()}...`;
}

export function formatTimestamp(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function extractCookies(headers) {
  const values = typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [];
  return values.map((value) => value.split(";")[0]).join("; ");
}
