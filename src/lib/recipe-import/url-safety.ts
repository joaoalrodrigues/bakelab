import dns from "node:dns/promises";
import net from "node:net";

export const FORNOLAB_IMPORTER_USER_AGENT =
  "FornoLabImporter/1.0 (+https://fornolab.app)";

export const URL_FETCH_TIMEOUT_MS = 8_000;
export const URL_FETCH_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const URL_FETCH_MAX_REDIRECTS = 5;

export type UrlSafetyErrorCode =
  | "invalid_url"
  | "blocked_private_address"
  | "too_many_redirects"
  | "timeout"
  | "response_too_large"
  | "http_blocked"
  | "network_error";

export interface SafeFetchResult {
  ok: true;
  finalUrl: string;
  status: number;
  contentType: string;
  body: string;
}

export interface SafeFetchFailure {
  ok: false;
  code: UrlSafetyErrorCode;
  status?: number;
  finalUrl: string;
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  // 0.0.0.0/8 (this network)
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC1918 private)
  if (a === 10) return true;
  // 100.64.0.0/10 (carrier-grade NAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC1918 private)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 (IETF protocol) & 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 0) return true;
  // 192.168.0.0/16 (RFC1918 private)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (benchmarking)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 224.0.0.0/4 (multicast) & 240.0.0.0/4 (reserved)
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().trim();
  if (ip === "::" || ip === "::1" || ip === "0:0:0:0:0:0:0:1" || ip === "0:0:0:0:0:0:0:0") {
    return true;
  }

  // IPv4-mapped IPv6 (e.g., ::ffff:127.0.0.1 or ::ffff:169.254.169.254)
  const v4Mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(ip);
  if (v4Mapped) {
    return isPrivateIpv4(v4Mapped[1]);
  }

  // IPv4-mapped IPv6 hex form (e.g., ::ffff:7f00:1)
  const v4MappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(ip);
  if (v4MappedHex) {
    const hi = Number.parseInt(v4MappedHex[1], 16);
    const lo = Number.parseInt(v4MappedHex[2], 16);
    const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    return isPrivateIpv4(v4);
  }

  // Unique local addresses fc00::/7 (fc.. or fd..)
  if (/^f[cd][0-9a-f]{2}:/.test(ip)) return true;
  // Link-local fe80::/10 (fe8.. - feb..)
  if (/^fe[89ab][0-9a-f]:/.test(ip)) return true;
  // Multicast ff00::/8
  if (/^ff[0-9a-f]{2}:/.test(ip)) return true;

  return false;
}

export function isBlockedIpAddress(address: string): boolean {
  const clean = address.trim().replace(/^\[|\]$/g, "");
  const version = net.isIP(clean);
  if (version === 4) return isPrivateIpv4(clean);
  if (version === 6) return isPrivateIpv6(clean);
  return true;
}

export function isBlockedHostname(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host) return true;

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal" ||
    host === "metadata"
  ) {
    return true;
  }

  if (net.isIP(host) !== 0) {
    return isBlockedIpAddress(host);
  }

  return false;
}

export function validateHttpUrl(rawUrl: string): URL | null {
  const trimmed = (rawUrl ?? "").trim();
  if (!trimmed || trimmed.length > 2000) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (!parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function assertSafePublicUrl(rawUrl: string): Promise<
  | { ok: true; url: URL }
  | { ok: false; code: "invalid_url" | "blocked_private_address" }
> {
  const parsed = validateHttpUrl(rawUrl);
  if (!parsed) {
    return { ok: false, code: "invalid_url" };
  }

  if (isBlockedHostname(parsed.hostname)) {
    return { ok: false, code: "blocked_private_address" };
  }

  // Literal public IPs already passed `isBlockedIpAddress` inside `isBlockedHostname`
  const bareHost = parsed.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(bareHost) !== 0) {
    return { ok: true, url: parsed };
  }

  try {
    const records = await dns.lookup(bareHost, { all: true, verbatim: true });
    if (!records || records.length === 0) {
      return { ok: false, code: "invalid_url" };
    }
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        return { ok: false, code: "blocked_private_address" };
      }
    }
    return { ok: true, url: parsed };
  } catch {
    return { ok: false, code: "invalid_url" };
  }
}

async function readResponseTextWithLimit(
  response: Response,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false; code: "response_too_large" }> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, code: "response_too_large" };
    }
  }

  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      return { ok: false, code: "response_too_large" };
    }
    return { ok: true, text };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          return { ok: false, code: "response_too_large" };
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { ok: true, text: new TextDecoder("utf-8").decode(merged) };
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  accept?: string;
}

/**
 * Performs an SSRF-protected HTTP(S) GET request:
 * - Only http/https
 * - Rejects private/internal/loopback/metadata IPs before fetch AND on every redirect hop
 * - Never forwards cookies or credentials
 * - Enforces short timeout and streaming body byte cap
 * - Identifies itself with `FornoLabImporter/1.0`
 */
export async function safeFetchPublicText(
  rawUrl: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResult | SafeFetchFailure> {
  const timeoutMs = options.timeoutMs ?? URL_FETCH_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? URL_FETCH_MAX_BYTES;
  const maxRedirects = options.maxRedirects ?? URL_FETCH_MAX_REDIRECTS;
  const accept =
    options.accept ?? "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5";

  let currentUrl = rawUrl.trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const check = await assertSafePublicUrl(currentUrl);
      if (!check.ok) {
        return {
          ok: false,
          code: check.code,
          finalUrl: currentUrl,
        };
      }

      const response = await fetch(check.url.toString(), {
        method: "GET",
        redirect: "manual",
        credentials: "omit",
        cache: "no-store",
        signal: controller.signal,
        headers: {
          "User-Agent": FORNOLAB_IMPORTER_USER_AGENT,
          Accept: accept,
        },
      });

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get("location")
      ) {
        if (hop === maxRedirects) {
          return {
            ok: false,
            code: "too_many_redirects",
            status: response.status,
            finalUrl: check.url.toString(),
          };
        }
        const location = response.headers.get("location")!;
        currentUrl = new URL(location, check.url).toString();
        continue;
      }

      if (!response.ok) {
        return {
          ok: false,
          code:
            response.status === 401 ||
            response.status === 403 ||
            response.status === 429
              ? "http_blocked"
              : "network_error",
          status: response.status,
          finalUrl: check.url.toString(),
        };
      }

      const readResult = await readResponseTextWithLimit(response, maxBytes);
      if (!readResult.ok) {
        return {
          ok: false,
          code: readResult.code,
          status: response.status,
          finalUrl: check.url.toString(),
        };
      }

      return {
        ok: true,
        finalUrl: check.url.toString(),
        status: response.status,
        contentType: response.headers.get("content-type") ?? "",
        body: readResult.text,
      };
    }

    return {
      ok: false,
      code: "too_many_redirects",
      finalUrl: currentUrl,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return {
        ok: false,
        code: "timeout",
        finalUrl: currentUrl,
      };
    }
    return {
      ok: false,
      code: "network_error",
      finalUrl: currentUrl,
    };
  } finally {
    clearTimeout(timer);
  }
}
