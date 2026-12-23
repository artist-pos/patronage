import { lookup } from "dns/promises";
import { isIP } from "net";

/**
 * Fetch a URL a user gave us, without letting them aim our server at itself.
 *
 * Blocks non-http(s) schemes, credentials in the URL, unusual ports, and any
 * host that resolves to a private, loopback, link-local (cloud metadata),
 * carrier-grade NAT or multicast address. Redirects are followed by hand so
 * each hop is checked the same way.
 */

export class UnsafeUrlError extends Error {}

function isPrivateV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) return isPrivateV4(ip);
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateV4(v6.slice(7));
  return (
    v6 === "::" || v6 === "::1" ||
    v6.startsWith("fc") || v6.startsWith("fd") ||   // unique local
    v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb") || // link-local
    v6.startsWith("ff")                              // multicast
  );
}

async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError("That isn't a valid web address.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new UnsafeUrlError("Only web addresses can be read.");
  if (url.username || url.password) throw new UnsafeUrlError("Addresses with a login in them can't be read.");
  if (url.port && !["80", "443", "8080", "8443"].includes(url.port)) throw new UnsafeUrlError("That port can't be read.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) {
    throw new UnsafeUrlError("That address can't be read.");
  }
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true, verbatim: true });
  if (addrs.length === 0 || addrs.some((a) => isPrivateIp(a.address))) {
    throw new UnsafeUrlError("That address can't be read.");
  }
  return url;
}

export async function safeFetch(raw: string, init: RequestInit & { maxRedirects?: number; maxBytes?: number } = {}): Promise<{ res: Response; text: string; finalUrl: string }> {
  const { maxRedirects = 4, maxBytes = 3 * 1024 * 1024, ...rest } = init;
  let current = raw;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const url = await assertPublicUrl(current);
    const res = await fetch(url, { ...rest, redirect: "manual" });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, url).toString();
      continue;
    }
    // Read at most maxBytes, so a huge page can't tie up the function.
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel();
          break;
        }
        chunks.push(value);
      }
    }
    const text = new TextDecoder().decode(Buffer.concat(chunks.map((c) => Buffer.from(c))));
    return { res, text, finalUrl: url.toString() };
  }
  throw new UnsafeUrlError("That address redirects too many times.");
}
