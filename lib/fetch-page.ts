import { lookup } from "node:dns/promises";
import net from "node:net";

// Server-side page fetcher with SSRF protection: only public http(s) hosts,
// redirects followed manually (each hop re-checked), timeout and size cap.

const USER_AGENT = "RankLensBot/1.0 (website audit)";

export class AuditError extends Error {}

export interface FetchedPage {
  finalUrl: string;
  status: number;
  headers: Headers;
  body: string;
  bytes: number;
  truncated: boolean;
  ms: number;
}

function isPrivateIPv4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local / cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224 // multicast & reserved
  );
}

function isPrivateIP(ip: string): boolean {
  if (net.isIPv4(ip)) return isPrivateIPv4(ip);
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateIPv4(v6.slice(7));
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80");
}

async function assertPublic(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new AuditError("Only http and https addresses can be audited.");
  if (url.username || url.password) throw new AuditError("Addresses with credentials can't be audited.");

  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new AuditError("That address isn't publicly reachable.");
  }

  const addresses = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new AuditError("That domain doesn't seem to exist.");
  if (addresses.some((a) => isPrivateIP(a.address))) throw new AuditError("That address isn't publicly reachable.");
}

async function readLimited(res: Response, maxBytes: number) {
  if (!res.body) return { text: "", bytes: 0, truncated: false };
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  let truncated = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      truncated = true;
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return { text: new TextDecoder("utf-8").decode(merged), bytes, truncated };
}

export async function safeFetch(
  rawUrl: string,
  { maxBytes = 3_000_000, timeoutMs = 10_000 }: { maxBytes?: number; timeoutMs?: number } = {},
): Promise<FetchedPage> {
  let url = new URL(rawUrl);
  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    for (let hop = 0; hop <= 5; hop++) {
      await assertPublic(url);
      const res = await fetch(url, {
        redirect: "manual",
        signal: ctrl.signal,
        cache: "no-store",
        headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8" },
      });

      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        url = new URL(location, url);
        continue;
      }

      const body = await readLimited(res, maxBytes);
      return {
        finalUrl: url.toString(),
        status: res.status,
        headers: res.headers,
        body: body.text,
        bytes: body.bytes,
        truncated: body.truncated,
        ms: Date.now() - started,
      };
    }
    throw new AuditError("That site redirects too many times.");
  } catch (err) {
    if (err instanceof AuditError) throw err;
    if (err instanceof Error && err.name === "AbortError") throw new AuditError(`The site took longer than ${timeoutMs / 1000}s to respond.`);
    throw new AuditError("Couldn't reach that site. Check the address and try again.");
  } finally {
    clearTimeout(timer);
  }
}

/** Fetches a small text file (robots.txt, llms.txt…). Returns null if missing or if the server returns HTML instead. */
export async function fetchTextFile(url: string): Promise<string | null> {
  try {
    const res = await safeFetch(url, { maxBytes: 500_000, timeoutMs: 5_000 });
    const text = res.body.trim();
    if (res.status !== 200 || !text || text.startsWith("<!") || /^<html/i.test(text)) return null;
    return text;
  } catch {
    return null;
  }
}
