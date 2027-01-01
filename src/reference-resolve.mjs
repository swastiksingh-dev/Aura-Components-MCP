// Module: reference-resolve — shared parsing/classification for Aura catalogue
// references and Awwwards site references. Accepts id/slug/URL forms, rejects
// cross-kind mistakes with an actionable error, and never fabricates a URL.
import { awardBad, awardNormalizeSlug } from './awards-core.mjs';

const AURA_HOSTS = new Set(['aura.build', 'www.aura.build']);
const AWARD_HOSTS = new Set(['awwwards.com', 'www.awwwards.com']);
const AURA_KINDS = new Set(['aura_component', 'aura_skill', 'aura_design_system']);
const KIND_LABELS = {
  aura_component: 'Aura component',
  aura_skill: 'Aura skill',
  aura_design_system: 'Aura design system',
  awwwards_site: 'Awwwards site',
};

const refBad = awardBad;

export function looksLikeAuraId(value) {
  const s = String(value ?? '').trim();
  if (!s) return false;
  if (/^\d+$/.test(s)) return true;
  return /^[0-9a-f]{4,64}$/i.test(s) && /[0-9]/.test(s) && /[a-f]/i.test(s);
}

function decodeSeg(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function parseUrlLike(text) {
  let candidate = text;
  if (/^(?:www\.)?(?:aura\.build|awwwards\.com)\//i.test(candidate)) candidate = 'https://' + candidate;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) return null;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    throw refBad('invalid reference URL: ' + candidate.slice(0, 160));
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw refBad('reference URL must use http or https');
  const host = url.hostname.toLowerCase();
  const segs = url.pathname.split('/').filter(Boolean).map(decodeSeg);
  if (segs.some((seg) => /\s/.test(seg))) throw refBad('reference URL path contains whitespace');
  if (AURA_HOSTS.has(host)) {
    if (segs[0] === 'component' && segs[1] && segs.length === 2) return { kind: 'aura_component', value: segs[1], source: 'url' };
    if (segs[0] === 'skills' && segs[1] && segs.length === 2) return { kind: 'aura_skill', value: segs[1], source: 'url' };
    if (segs[0] === 'design-systems' && segs[1] && segs.length === 2) return { kind: 'aura_design_system', value: segs[1], source: 'url' };
    if (segs[0] === 'components') throw refBad('Aura search URL does not identify one component; pass a component id, slug or /component/<slug> URL');
    throw refBad('unsupported Aura URL path; use /component/<slug>, /skills/<id> or /design-systems/<slug>');
  }
  if (AWARD_HOSTS.has(host)) {
    if (segs[0] === 'sites' && segs.length === 2 && segs[1]) return { kind: 'awwwards_site', value: segs[1], source: 'url' };
    throw refBad('Awwwards reference URL must be /sites/<slug>; listing URLs are not site references');
  }
  throw refBad("unsupported reference URL host '" + host + "'; expected aura.build or awwwards.com");
}

export function parseReference(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') throw refBad('reference must be a string or number');
  const input = String(raw).trim();
  if (!input) throw refBad('reference must not be empty');
  if (input.length > 500) throw refBad('reference is too long (max 500 chars)');
  let text = input;
  let prefix = null;
  const pm = /^(awwwards|aura):(.*)$/i.exec(text);
  if (pm) {
    prefix = pm[1].toLowerCase();
    text = pm[2].trim();
    if (!text) throw refBad("reference after '" + prefix + ":' must not be empty");
  }
  const parsedUrl = parseUrlLike(text);
  if (parsedUrl) {
    if (prefix === 'awwwards' && parsedUrl.kind !== 'awwwards_site') throw refBad("awwwards: prefix cannot wrap a non-Awwwards reference");
    if (prefix === 'aura' && !AURA_KINDS.has(parsedUrl.kind)) throw refBad("aura: prefix cannot wrap an Awwwards URL");
    return { raw: String(raw), input, ...parsedUrl, prefix, explicitUrl: true };
  }
  if (/[\/?#]/.test(text)) throw refBad('reference contains a path but is not a supported aura.build or awwwards.com URL');
  if (/\s/.test(text)) throw refBad('reference must be one id/slug/URL, not multiple words');
  if (prefix === 'awwwards') return { raw: String(raw), input, kind: 'awwwards_site', kindHint: 'awwwards_site', value: text, source: 'prefixed', prefix, explicitUrl: false };
  if (prefix === 'aura') return { raw: String(raw), input, kind: null, kindHint: 'aura', value: text, source: 'prefixed', prefix, explicitUrl: false };
  return { raw: String(raw), input, kind: null, kindHint: null, value: text, source: 'bare', prefix: null, explicitUrl: false };
}

export function resolveAuraReference(raw, expectedKind, { tool = null } = {}) {
  if (!AURA_KINDS.has(expectedKind)) throw refBad('unknown Aura reference kind: ' + expectedKind);
  const surface = tool ? ' for ' + tool : '';
  const parsed = parseReference(raw);
  const expectedLabel = KIND_LABELS[expectedKind];
  if (parsed.kind === 'awwwards_site' || parsed.kindHint === 'awwwards_site') {
    throw refBad("'" + parsed.input.slice(0, 120) + "' is an Awwwards reference, not a " + expectedLabel + surface + '; pass an Aura id/slug/URL (e.g. 071C579 or https://www.aura.build/component/<slug>) or use aura_award_inspect/aura_design_blueprint for Awwwards slugs');
  }
  if (parsed.kind && parsed.kind !== expectedKind) {
    throw refBad("'" + parsed.input.slice(0, 120) + "' is " + KIND_LABELS[parsed.kind] + ', not ' + expectedLabel + surface + '; pass a matching Aura URL or id/slug');
  }
  const value = parsed.value;
  if (!value) throw refBad(expectedLabel + ' reference must not be empty' + surface);
  return { kind: expectedKind, value, source: parsed.kind ? parsed.source : parsed.prefix || 'bare', input: parsed.input, raw };
}

export function resolveAwwwardsReference(raw, { tool = null } = {}) {
  const surface = tool ? ' for ' + tool : '';
  const parsed = parseReference(raw);
  if ((parsed.kind && AURA_KINDS.has(parsed.kind)) || parsed.kindHint === 'aura') {
    throw refBad("'" + parsed.input.slice(0, 120) + "' is an Aura reference, not an Awwwards site slug/URL" + surface + '; use aura_get_component/aura_design_blueprint for Aura references, or pass an awwwards.com/sites/<slug> slug/URL');
  }
  const explicitAwwwards = parsed.kind === 'awwwards_site' || parsed.kindHint === 'awwwards_site';
  if (!explicitAwwwards && looksLikeAuraId(parsed.value)) {
    throw refBad("'" + parsed.input.slice(0, 120) + "' looks like an Aura component id, not an Awwwards site slug" + surface + '; use aura_get_component or aura_design_blueprint with Aura references (prefix awwwards: only if it is genuinely an Awwwards slug)');
  }
  const slug = awardNormalizeSlug(parsed.value);
  return { kind: 'awwwards_site', slug, value: slug, source: parsed.kind ? parsed.source : parsed.prefix || 'bare', input: parsed.input, raw, explicitUrl: parsed.explicitUrl === true };
}

async function lookupAuraComponent(parsed, catalog) {
  if (!catalog || typeof catalog.getItem !== 'function') {
    return { input: parsed.input, kind: 'aura_component', status: 'unresolved', note: 'catalogue lookup unavailable for Aura reference' };
  }
  try {
    const got = await catalog.getItem('components', parsed.value);
    const item = got && got.item;
    if (!item || (item.id === undefined && item.slug === undefined)) {
      return { input: parsed.input, kind: 'aura_component', status: 'unresolved', note: 'Aura component not found: ' + parsed.value };
    }
    if (item.premium === true) {
      return { input: parsed.input, kind: 'aura_component', status: 'unresolved', note: 'Aura component is Pro (paid); free-only blueprint cannot use it' };
    }
    if (item.premium !== false) {
      return { input: parsed.input, kind: 'aura_component', status: 'unresolved', note: 'Aura component entitlement is unknown; free-only blueprint refused it' };
    }
    return {
      input: parsed.input,
      kind: 'aura_component',
      status: 'resolved-catalog',
      componentId: item.id ?? item.slug,
      componentSlug: item.slug ?? null,
      componentTitle: item.title ?? null,
      pageUrl: typeof item.page_url === 'string' ? item.page_url : null,
      ...(Array.isArray(item.tags) ? { tags: item.tags.slice(0, 12) } : {}),
    };
  } catch (e) {
    if (e && e.code === 'NOT_FOUND') {
      return { input: parsed.input, kind: 'aura_component', status: 'unresolved', note: 'Aura component not found: ' + parsed.value };
    }
    if (e && e.code === 'BAD_ARGS' && /pro|paid/i.test(String(e.message || ''))) {
      return { input: parsed.input, kind: 'aura_component', status: 'unresolved', note: 'Aura component is Pro or not free; free-only blueprint refused it' };
    }
    throw e;
  }
}

export async function classifyBlueprintReference(raw, { catalog = null } = {}) {
  const parsed = parseReference(raw);
  const explicitAwwwards = parsed.kind === 'awwwards_site' || parsed.kindHint === 'awwwards_site';
  if (explicitAwwwards) return { input: parsed.input, kind: 'awwwards', slug: awardNormalizeSlug(parsed.value) };
  if (parsed.kind && parsed.kind !== 'aura_component' && AURA_KINDS.has(parsed.kind)) {
    return { input: parsed.input, kind: 'aura_component', status: 'unresolved', note: KIND_LABELS[parsed.kind] + ' is not a blueprint reference; use an Aura component id/slug/URL' };
  }
  if (parsed.kind === 'aura_component' || parsed.kindHint === 'aura' || looksLikeAuraId(parsed.value)) {
    return lookupAuraComponent(parsed, catalog);
  }
  return { input: parsed.input, kind: 'awwwards', slug: awardNormalizeSlug(parsed.value) };
}
