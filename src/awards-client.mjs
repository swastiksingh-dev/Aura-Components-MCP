// Module: awards-client — polite rate-limited award fetch client, static
// summary rendering and bounded static-markup motion scan.
// Depends on awards-core and awards-guard.
import { awardErr, awardNotFound, awardUpstream, AWARD_ALLOWED_HOSTS, AWARD_BASE_URL, AWARD_MAX_BYTES, AWARD_RATE_MS, AWARD_TIMEOUT_MS, AWARD_USER_AGENT } from './awards-core.mjs';
import { awardFetchGuardedHtml, awardReadBoundedBody, awardValidateAwardPath, awardValidateHttpUrl } from './awards-guard.mjs';

// ---- Polite fetch client (1 req/s, bounded, distinct errors) ----
export function createAwardClient({ fetchImpl, timeoutMs = AWARD_TIMEOUT_MS, rateMs = AWARD_RATE_MS, userAgent = AWARD_USER_AGENT } = {}) {
  const fetchFn = fetchImpl || globalThis.fetch;
  if (typeof fetchFn !== "function") throw new Error("fetchImpl must be a function");
  let last = 0;
  let chain = Promise.resolve();
  const acquire = () => {
    const next = chain.then(async () => {
      const wait = last + rateMs - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
    });
    chain = next.catch(() => {});
    return next;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isRedirect = (status) => status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
  async function fetchAwardText(pathOrUrl, accept) {
    const path = awardValidateAwardPath(pathOrUrl);
    const startUrl = AWARD_BASE_URL + path;
    let url = startUrl;
    let retried = false;   // single retry shared by 5xx and network failures
    let redirects = 0;     // redirects do not consume the retry budget
    for (;;) {
      await acquire();
      const ctrl = new AbortController();
      let timedOut = false;
      // One deadline covers connect AND body read: a stalled stream aborts too.
      const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs);
      let res = null;
      let outcome = null;
      try {
        try {
          res = await fetchFn(url, { headers: { "user-agent": userAgent, accept }, redirect: "manual", signal: ctrl.signal });
        } catch (e) {
          outcome = { kind: timedOut ? "timeout" : "network", error: e };
        }
        if (!outcome) {
          const status = res.status;
          if (isRedirect(status)) {
            const loc = res.headers && typeof res.headers.get === "function" ? res.headers.get("location") : null;
            redirects += 1;
            if (!loc) outcome = { kind: "throw", error: awardUpstream("redirect without location for " + url) };
            else if (redirects > 5) outcome = { kind: "throw", error: awardUpstream("too many redirects fetching " + startUrl) };
            else {
              // Per-hop re-validation: fresh SSRF classification + host allow-list.
              try {
                const next = awardValidateHttpUrl(new URL(loc, url).toString());
                const host = new URL(next).hostname.toLowerCase();
                if (!AWARD_ALLOWED_HOSTS.includes(host)) throw awardUpstream("redirect leaves award hosts: " + host);
                url = next;
                outcome = { kind: "redirect" };
              } catch (e) {
                outcome = { kind: "throw", error: e && e.code ? e : awardUpstream("bad redirect for " + url) };
              }
            }
          } else if (status === 404) {
            outcome = { kind: "throw", error: awardNotFound("awwwards page not found: " + url) };
          } else if (status === 403 || status === 429) {
            const e = awardUpstream("awwwards is blocking requests (HTTP " + status + " on " + url + "). Try again later; blocks are never retried.");
            e.blocked = true;
            e.status = status;
            outcome = { kind: "throw", error: e };
          } else if (status >= 500 && status < 600) {
            outcome = retried
              ? { kind: "throw", error: awardUpstream("transient awwwards status " + status + " on " + url) }
              : { kind: "retry" };
          } else if (!res.ok) {
            outcome = { kind: "throw", error: awardUpstream("awwwards HTTP " + status + " on " + url) };
          } else {
            try {
              const html = await awardReadBoundedBody(res, AWARD_MAX_BYTES, "awwwards page");
              outcome = { kind: "html", html };
              res = null; // body fully consumed — nothing left to drain
            } catch (e) {
              outcome = { kind: "throw", error: e && e.code ? e : awardUpstream((timedOut ? "timeout fetching " : "awwwards body read failed for ") + url) };
            }
          }
        }
      } finally {
        clearTimeout(timer);
        if (res && !res.bodyUsed) { try { if (res.body && typeof res.body.cancel === "function") await res.body.cancel(); } catch { /* socket already released */ } }
      }
      if (outcome.kind === "html") return { text: outcome.html, finalUrl: url };
      if (outcome.kind === "redirect") continue;
      if (timedOut) throw awardUpstream("timeout fetching " + url);
      if (outcome.kind === "retry") {
        retried = true;
        await sleep(400);
        continue;
      }
      if (outcome.kind === "network") {
        if (!retried) { retried = true; await sleep(300); continue; }
        throw awardUpstream("network error fetching " + url + ": " + String((outcome.error && outcome.error.message) || outcome.error).slice(0, 200));
      }
      throw outcome.error;
    }
  }
  return {
    getAwardHtml: async (pathOrUrl) => {
      const got = await fetchAwardText(pathOrUrl, "text/html,*/*");
      return { html: got.text, finalUrl: got.finalUrl };
    },
    getAwardJson: async (pathOrUrl) => {
      const got = await fetchAwardText(pathOrUrl, "application/json,*/*");
      let json;
      try { json = JSON.parse(got.text); }
      catch { throw awardUpstream("awwwards returned invalid JSON for " + String(pathOrUrl).slice(0, 120)); }
      return { json, finalUrl: got.finalUrl };
    },
  };
}

// awardStaticSummary: one-line human rendering of a static-motion record.
// Lives with the data shape (locality); the blueprint handler just maps it.
export function awardStaticSummary(slug, st) {
  if (!st || st.status !== "static-markup") return null;
  return slug + ": " + [st.libs.length ? st.libs.join("+") : "vanilla", st.keyframes ? st.keyframes + " keyframes" : null, st.transitions ? st.transitions + " transitions" : null, st.canvases ? st.canvases + " canvas" : null, st.scrollCues.length ? "cues(" + st.scrollCues.slice(0, 4).join(",") + ")" : null].filter(Boolean).join(", ");
}

// ---- Static motion cues: real markup evidence without a browser ----
// Fetches a public reference URL (bounded, SSRF-guarded) and scans for
// animation library scripts, @keyframes, transitions, scroll cues, and
// media elements. Status is ALWAYS "static-markup" — this is observed page
// source, never runtime behavior: ScrollTrigger counts, scrub ratios, and
// easing vocabularies still require a recorded browser study. Failures
// return {status:"unavailable", reason} instead of throwing (except empty
// input, which is a contract violation → BAD_ARGS).
const AWARD_STATIC_LIBS = [
  { lib: "gsap", res: [/gsap(\.min)?\.js/i, /scrolltrigger/i, /gsap\./i] },
  { lib: "lenis", res: [/lenis/i] },
  { lib: "locomotive", res: [/locomotive/i] },
  { lib: "swiper", res: [/swiper/i] },
  { lib: "framer", res: [/framer/i] },
  { lib: "lottie", res: [/lottie/i, /dotlottie/i] },
  { lib: "three", res: [/three(\.min)?\.js/i, /three\./i] },
  { lib: "pixi", res: [/pixi/i] },
  { lib: "aos", res: [/aos(\.min)?\.js/i, /data-aos/i] },
  { lib: "barba", res: [/barba/i] },
];
const AWARD_STATIC_CUES = ["data-aos", "data-scroll", "scrolltrigger", "sticky", "parallax", "marquee", "reveal", "loader", "preloader"];

export async function awardStaticMotion(rawUrl, { fetchImpl, lookup = null, timeoutMs = AWARD_TIMEOUT_MS, maxBytes = 1500000, allowLocal = false } = {}) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) throw awardErr("BAD_ARGS", "url must be a non-empty string");
  const fail = (reason) => ({ status: "unavailable", url: String(rawUrl).slice(0, 200), reason: String(reason).slice(0, 200) });
  const got = await awardFetchGuardedHtml(rawUrl, { fetchImpl, lookup, timeoutMs, maxBytes, allowLocal, label: "static page" });
  if (!got.ok) return fail(got.reason);
  const html = got.html;
  const src = html.slice(0, maxBytes);
  const count = (re) => Math.min(999, (src.match(re) || []).length);
  const libs = AWARD_STATIC_LIBS.filter(({ res }) => res.some((re) => re.test(src))).map(({ lib }) => lib);
  return {
    status: "static-markup", url: got.url,
    libs, keyframes: count(/@keyframes\s/gi), animations: count(/animation\s*:/gi), transitions: count(/transition\s*:/gi),
    canvases: count(/<canvas/gi), videos: count(/<video/gi),
    scrollCues: AWARD_STATIC_CUES.filter((c) => src.toLowerCase().includes(c)),
    reducedMotion: /prefers-reduced-motion/i.test(src),
    bytes: src.length,
    evidence: "static page markup (not runtime observation): record a browser study for trigger counts and easing vocab",
    fetchedAt: new Date().toISOString(),
  };
}
