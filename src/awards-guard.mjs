// Module: awards-guard — URL/host/IP/DNS validation, bounded body reads and
// the guarded HTML fetch shared by static-motion and static audit fallbacks.
// Depends only on awards-core.
import { awardBad, awardErr, awardUpstream, AWARD_ALLOWED_HOSTS, AWARD_BASE_URL, AWARD_FILTERS, AWARD_FILTER_NAMES, AWARD_TIMEOUT_MS, AWARD_USER_AGENT } from './awards-core.mjs';

// ---- URL safety (SSRF guard) ----
// Parsed-address classification, not regex matching: WHATWG URL already
// canonicalizes alternate IPv4 spellings (0x7f000001 → 127.0.0.1, 2130706433
// → 127.0.0.1) and IPv4-mapped IPv6 (::ffff:127.0.0.1 → ::ffff:7f00:1), so
// policy decisions run on normalized forms. allowLocal relaxes LOOPBACK ONLY
// (127.0.0.0/8, ::1, localhost names) for intended local dev builds; private
// ranges, link-local, CGNAT, ULA, multicast/reserved and cloud metadata stay
// blocked regardless of allowLocal. See SECURITY.md.
const AWARD_METADATA_HOSTNAMES = new Set(["metadata.google.internal", "metadata.goog", "instance-data", "instance-data.ec2.internal"]);
const AWARD_LOCAL_HOST_SUFFIXES = [".local", ".internal", ".home.arpa"];
function awardIpv4Number(a, b, c, d) { return (((a << 24) >>> 0) + (b << 16) + (c << 8) + d) >>> 0; }
function awardInIpv4Range(n, base, bits) {
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return ((n & mask) >>> 0) === ((base & mask) >>> 0);
}
export function awardParseIpv4(s) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s || ""));
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  if (parts.some((p) => p > 255)) return null;
  return awardIpv4Number(parts[0], parts[1], parts[2], parts[3]);
}
export function awardClassifyIpv4(n) {
  if (awardInIpv4Range(n, 0x7f000000, 8)) return "loopback";
  if (awardInIpv4Range(n, 0x0a000000, 8)) return "private";
  if (awardInIpv4Range(n, 0xac100000, 12)) return "private";
  if (awardInIpv4Range(n, 0xc0a80000, 16)) return "private";
  if (awardInIpv4Range(n, 0x64400000, 10)) return "private"; // 100.64.0.0/10 CGNAT (incl. Alibaba metadata)
  if (awardInIpv4Range(n, 0xa9fe0000, 16)) return "link-local"; // 169.254/16 (incl. AWS/GCP/Azure IMDS)
  if (n === 0) return "unspecified";
  if (awardInIpv4Range(n, 0xe0000000, 4)) return "multicast";
  if (awardInIpv4Range(n, 0xf0000000, 4)) return "reserved"; // 240/4 incl. broadcast
  if (awardInIpv4Range(n, 0xc0000000, 24)) return "reserved"; // 192.0.0.0/24 (incl. Oracle metadata .192)
  if (awardInIpv4Range(n, 0xc0000200, 24)) return "reserved"; // 192.0.2.0/24 TEST-NET-1
  if (awardInIpv4Range(n, 0xc6120000, 15)) return "reserved"; // 198.18.0.0/15 benchmark
  if (awardInIpv4Range(n, 0xc6336400, 24)) return "reserved"; // 198.51.100.0/24 TEST-NET-2
  if (awardInIpv4Range(n, 0xcb007100, 24)) return "reserved"; // 203.0.113.0/24 TEST-NET-3
  return "public";
}
export function awardParseIpv6(s) {
  let t = String(s || "").toLowerCase();
  if (t.startsWith("[") && t.endsWith("]")) t = t.slice(1, -1);
  if (!t.includes(":")) return null;
  let head = t, tail = null;
  const dc = t.indexOf("::");
  if (dc >= 0) { head = t.slice(0, dc); tail = t.slice(dc + 2); }
  const groups = (part) => (part ? part.split(":") : []);
  const headG = groups(head), tailG = groups(tail);
  const bytes = [];
  const pushGroup = (g) => {
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(g)) {
      const n = awardParseIpv4(g);
      if (n === null) return false;
      bytes.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
      return true;
    }
    if (!/^[0-9a-f]{1,4}$/.test(g)) return false;
    const v = parseInt(g, 16);
    bytes.push((v >> 8) & 255, v & 255);
    return true;
  };
  for (const g of headG) if (!pushGroup(g)) return null;
  if (tail !== null) {
    const left = 16 - bytes.length;
    if (left < 0) return null;
    const tailBytes = [];
    for (const g of tailG) {
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(g)) {
        const n = awardParseIpv4(g);
        if (n === null) return null;
        tailBytes.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
        const v = parseInt(g, 16);
        tailBytes.push((v >> 8) & 255, v & 255);
      }
      if (bytes.length + tailBytes.length > 16) return null;
    }
    const voidCount = 16 - bytes.length - tailBytes.length;
    if (voidCount < 0) return null;
    for (let i = 0; i < voidCount; i++) bytes.push(0);
    bytes.push(...tailBytes);
  }
  if (bytes.length !== 16) return null;
  return bytes;
}
export function awardClassifyIpv6(bytes) {
  const allZero = bytes.every((b) => b === 0);
  if (allZero) return "unspecified";
  if (bytes.slice(0, 15).every((b) => b === 0) && bytes[15] === 1) return "loopback";
  const first10 = bytes.slice(0, 10).every((b) => b === 0);
  const mapped = first10 && bytes[10] === 0xff && bytes[11] === 0xff; // ::ffff:0:0/96
  const compatible = first10 && bytes[10] === 0 && bytes[11] === 0 && bytes.slice(12, 15).some((b) => b !== 0); // deprecated ::a.b.c.d
  if (mapped || compatible) {
    const v4 = awardClassifyIpv4(awardIpv4Number(bytes[12], bytes[13], bytes[14], bytes[15]));
    return mapped ? v4 : (v4 === "public" ? "reserved" : v4);
  }
  // NAT64 well-known prefix 64:ff9b::/96 embeds an IPv4 destination.
  if (bytes[0] === 0x00 && bytes[1] === 0x64 && bytes[2] === 0xff && bytes[3] === 0x9b && bytes.slice(4, 12).every((b) => b === 0)) {
    return awardClassifyIpv4(awardIpv4Number(bytes[12], bytes[13], bytes[14], bytes[15]));
  }
  if ((bytes[0] & 0xfe) === 0xfc) return "private"; // fc00::/7 unique-local
  if (bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0x80) return "link-local"; // fe80::/10
  if (bytes[0] === 0xff) return "multicast";
  if (bytes[0] === 0x20 && bytes[1] === 0x01 && bytes[2] === 0x0d && bytes[3] === 0xb8) return "reserved"; // 2001:db8::/32 documentation
  return "public";
}
export function awardClassifyHost(hostname) {
  let h = String(hostname ?? "").toLowerCase().replace(/\.+$/, "");
  if (!h) return { kind: "invalid", host: String(hostname ?? "") };
  if (h.startsWith("[") && h.endsWith("]")) h = h.slice(1, -1);
  if (h.includes(":")) {
    const bytes = awardParseIpv6(h);
    if (!bytes) return { kind: "invalid", host: h };
    return { kind: awardClassifyIpv6(bytes), version: 6, host: h };
  }
  const v4 = awardParseIpv4(h);
  if (v4 !== null) return { kind: awardClassifyIpv4(v4), version: 4, host: h };
  if (/^[0-9.]+$/.test(h)) return { kind: "invalid", host: h }; // numeric-looking but unparseable
  if (h === "localhost" || h.endsWith(".localhost")) return { kind: "loopback", version: null, host: h };
  if (AWARD_METADATA_HOSTNAMES.has(h)) return { kind: "metadata", version: null, host: h };
  if (AWARD_LOCAL_HOST_SUFFIXES.some((suf) => h.endsWith(suf))) return { kind: "local-name", version: null, host: h };
  return { kind: "public", version: null, host: h };
}
export function awardIsBlockedHost(hostname) {
  return awardClassifyHost(hostname).kind !== "public";
}
export function awardValidateHttpUrl(raw, { allowLocal = false } = {}) {
  if (typeof raw !== "string" || !raw.trim()) throw awardBad("url must be a non-empty http(s) string");
  if (raw.length > 2000) throw awardBad("url too long (max 2000 chars)");
  let u;
  try { u = new URL(raw.trim()); } catch { throw awardBad("url is not parseable: " + raw.slice(0, 120)); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw awardBad("only http/https urls are allowed, got: " + u.protocol);
  if (u.username || u.password) throw awardBad("urls with credentials are not allowed");
  const cls = awardClassifyHost(u.hostname);
  if (cls.kind === "public") return u.toString();
  if (allowLocal && cls.kind === "loopback") return u.toString();
  const e = new Error(awardBlockedReason(cls, u.hostname));
  e.code = "UNSUPPORTED_OPERATION";
  e.hostKind = cls.kind;
  throw e;
}
function awardBlockedReason(cls, hostname) {
  const h = String(hostname);
  if (cls.kind === "loopback") return "loopback target blocked (pass allowLocal:true for intended local dev builds): " + h;
  if (cls.kind === "metadata") return "cloud metadata endpoints are never fetched: " + h;
  if (cls.kind === "private") return "private-network targets are never fetched, even with allowLocal:true (allowLocal permits loopback only): " + h;
  if (cls.kind === "link-local") return "link-local targets are never fetched (" + h + ")";
  if (cls.kind === "unspecified" || cls.kind === "multicast" || cls.kind === "reserved") return "non-routable target blocked (" + cls.kind + "): " + h;
  if (cls.kind === "local-name") return "local-network hostname blocked (" + h + "); only loopback dev targets are permitted with allowLocal:true";
  return "unrecognized host is not fetched: " + h;
}

// ---- DNS resolution guard ----
// Best-effort and positive-blocking only: a hostname that RESOLVES to a
// prohibited address is refused; a lookup that fails (offline DNS) is not an
// error here — the real connection decides, and every redirect hop is
// re-validated anyway. Bounded: lookups that take too long return unchecked
// instead of stalling a tool call.
export async function awardCheckHostResolution(rawUrl, { lookup = null, allowLocal = false, timeoutMs = 1500 } = {}) {
  const out = { url: String(rawUrl), host: null, checked: false, blocked: false, addresses: [], blockedAddresses: [], reason: null };
  let u;
  try { u = new URL(String(rawUrl)); } catch { out.reason = "unparseable url"; return out; }
  const cls = awardClassifyHost(u.hostname);
  out.host = cls.host;
  if (cls.version !== null) { out.checked = true; return out; } // IP literals were classified at validation time
  const fn = lookup || awardDefaultLookup();
  if (typeof fn !== "function") { out.reason = "no dns lookup available"; return out; }
  let addrs;
  let timer = null;
  try {
    addrs = await Promise.race([
      Promise.resolve(fn(cls.host, { all: true })),
      new Promise((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); }),
    ]);
  } catch (e) { out.reason = "dns lookup failed: " + String((e && e.message) || e).slice(0, 120); return out; }
  finally { if (timer) clearTimeout(timer); }
  if (addrs === null || addrs === undefined) { out.reason = "dns lookup timed out"; return out; }
  const list = Array.isArray(addrs) ? addrs : [addrs];
  out.checked = true;
  for (const a of list) {
    const address = typeof a === "string" ? a : (a && a.address) || "";
    if (!address) continue;
    out.addresses.push(address);
    const k = awardClassifyHost(address).kind;
    const loopbackOk = allowLocal && k === "loopback";
    if (k !== "public" && !loopbackOk) out.blockedAddresses.push(address);
  }
  out.blocked = out.blockedAddresses.length > 0;
  return out;
}
function awardDefaultLookup() {
  const g = globalThis.process && globalThis.process.getBuiltinModule ? globalThis.process.getBuiltinModule : null;
  if (typeof g !== "function") return null;
  try { return g.call(globalThis.process, "node:dns").promises.lookup; } catch { return null; }
}

export function awardValidateAwardPath(pathOrUrl) {
  const s = String(pathOrUrl ?? "");
  if (/^https?:\/\//i.test(s)) {
    const u = new URL(s);
    if (!AWARD_ALLOWED_HOSTS.includes(u.hostname.toLowerCase())) throw awardBad("award source host not allowed: " + u.hostname);
    return u.pathname + (u.search || "");
  }
  if (!s.startsWith("/")) throw awardBad("award path must start with / (e.g. /sites/slug)");
  if (s.includes("..") || s.includes("\\") || /[\s<>"]/.test(s)) throw awardBad("unsafe award path");
  return s;
}

// ---- Filter URL builder (one filter per URL; rest applied client-side) ----
export function awardFilterUrl(filters = {}) {
  if (filters.color) {
    const c = String(filters.color).replace("#", "").toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(c)) throw awardBad("color must be a hex like #FF5733");
    return AWARD_BASE_URL + "/websites/%23" + c + "/";
  }
  if (filters.award) {
    if (!AWARD_FILTERS[filters.award]) throw awardBad("award must be one of " + AWARD_FILTER_NAMES.join("|"));
    return AWARD_BASE_URL + "/" + AWARD_FILTERS[filters.award] + "/";
  }
  const tag = filters.technology ?? (Array.isArray(filters.tags) ? filters.tags[0] : null);
  if (tag) {
    const t = String(tag).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
    if (!t || t.length > 60) throw awardBad("tag/technology must be 2-60 chars");
    return AWARD_BASE_URL + "/websites/" + encodeURIComponent(t) + "/";
  }
  return AWARD_BASE_URL + "/websites/";
}

// ---- Bounded body reader ----
// Reads at most maxBytes from a fetch Response without trusting
// content-length: a streaming read stops as soon as the threshold is
// crossed, so a missing or lying header cannot balloon memory. Falls back
// to res.text() (with a size post-check) when the response exposes no byte
// stream, which keeps plain test doubles working.
export async function awardReadBoundedBody(res, maxBytes, label = "response") {
  if (!res) throw awardUpstream(label + " has no response body");
  const len = res.headers && typeof res.headers.get === "function" ? Number(res.headers.get("content-length")) : NaN;
  if (Number.isFinite(len) && len > maxBytes) throw awardUpstream(label + " exceeds " + maxBytes + " bytes");
  const body = res.body;
  if (body && typeof body.getReader === "function") {
    const reader = body.getReader();
    const chunks = [];
    let total = 0;
    let oversize = false;
    try {
      for (;;) {
        const step = await reader.read();
        if (!step || step.done) break;
        const value = step.value;
        if (value === undefined || value === null) continue;
        total += typeof value === "string" ? value.length : (value.byteLength || 0);
        if (total > maxBytes) { oversize = true; throw awardUpstream(label + " exceeds " + maxBytes + " bytes"); }
        chunks.push(value);
      }
    } finally {
      if (oversize) { try { await reader.cancel(); } catch { /* stream already errored */ } }
    }
    const decoder = new TextDecoder("utf-8");
    let text = "";
    for (const c of chunks) text += typeof c === "string" ? c : decoder.decode(c, { stream: true });
    return text + decoder.decode();
  }
  const text = await res.text();
  if (typeof text === "string" && text.length > maxBytes) throw awardUpstream(label + " exceeds " + maxBytes + " bytes");
  return text || "";
}

// ---- Guarded HTML fetch (shared by static motion + audit static fallback) ----
// Manual redirects (≤3 hops) with per-hop URL classification and a
// best-effort DNS guard, one deadline per hop covering the body read, and a
// streaming bounded read. Returns {ok:true, url, finalUrl, html} or
// {ok:false, reason, status?}; only a contract violation (empty input)
// throws.
export async function awardFetchGuardedHtml(rawUrl, { fetchImpl, lookup = null, timeoutMs = AWARD_TIMEOUT_MS, maxBytes = 1500000, allowLocal = false, label = "page" } = {}) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) throw awardErr("BAD_ARGS", "url must be a non-empty string");
  let target;
  try { target = awardValidateHttpUrl(rawUrl, { allowLocal }); }
  catch (e) { return { ok: false, reason: (e && e.message) || String(e) }; }
  const fetchFn = fetchImpl || globalThis.fetch;
  if (typeof fetchFn !== "function") return { ok: false, reason: "no fetch available" };
  const guard = async (u) => {
    try {
      const dns = await awardCheckHostResolution(u, { lookup, allowLocal });
      return dns.blocked ? "host resolves to a blocked address (" + dns.blockedAddresses.join(", ") + ")" : null;
    } catch { return null; }
  };
  const firstBlock = await guard(target);
  if (firstBlock) return { ok: false, reason: firstBlock };
  let url = target;
  for (let hop = 0; hop <= 3; hop++) {
    const ctrl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs);
    let res = null;
    try {
      try {
        res = await fetchFn(url, { headers: { "user-agent": AWARD_USER_AGENT, accept: "text/html,*/*" }, redirect: "manual", signal: ctrl.signal });
      } catch (e) {
        return { ok: false, reason: timedOut ? "timeout fetching " + url : "network error: " + String((e && e.message) || e).slice(0, 120) };
      }
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers && typeof res.headers.get === "function" ? res.headers.get("location") : null;
        if (!loc) return { ok: false, reason: "redirect without location for " + url, status: res.status };
        if (hop === 3) return { ok: false, reason: "too many redirects for " + target };
        let next;
        try { next = awardValidateHttpUrl(new URL(loc, url).toString(), { allowLocal }); }
        catch (e) { return { ok: false, reason: "redirect blocked: " + ((e && e.message) || e), status: res.status }; }
        const hopBlock = await guard(next);
        if (hopBlock) return { ok: false, reason: hopBlock, status: res.status };
        url = next;
        continue;
      }
      if (res.status === 404) return { ok: false, reason: "HTTP 404 for " + url, status: 404 };
      if (!res.ok) return { ok: false, reason: "HTTP " + res.status + " for " + url, status: res.status };
      let html;
      try {
        html = await awardReadBoundedBody(res, maxBytes, label);
        res = null;
      } catch (e) {
        return { ok: false, reason: timedOut ? "timeout fetching " + url : String((e && e.message) || e).slice(0, 160) };
      }
      if (!html || !html.length) return { ok: false, reason: "empty body for " + url, status: 200 };
      return { ok: true, url: target, finalUrl: url, html };
    } finally {
      clearTimeout(timer);
      if (res && !res.bodyUsed) { try { if (res.body && typeof res.body.cancel === "function") await res.body.cancel(); } catch { /* socket already released */ } }
    }
  }
  return { ok: false, reason: "redirect loop for " + target };
}
