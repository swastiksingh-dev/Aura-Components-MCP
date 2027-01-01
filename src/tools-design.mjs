// Module: tools-design ? design contract, motion plan, research and docs handlers.
import { textResult } from './protocol.mjs';
import { buildDocsPlan, buildDocsCheck } from './guide.mjs';
import { planDesign, searchResearch, readResearch } from './design-research.mjs';
import { planMotion } from './motion-plan.mjs';
import { bad, str, num } from './tool-validation.mjs';
export function designHandlers() {
  return {
    aura_plan_design: async (a) => { a = a || {};
      const brief = str(a.brief, 'brief');
      if (!brief || !brief.trim() || brief.length > 600) bad('brief must contain 1-600 characters');
      for (const key of ['project_type', 'audience', 'brand_notes', 'preferred_stack']) {
        if (a[key] !== undefined && (typeof a[key] !== 'string' || a[key].length > (key === 'brand_notes' ? 600 : key === 'audience' ? 300 : key === 'project_type' || key === 'preferred_stack' ? 120 : 600))) bad(key + ' must be a bounded string');
      }
      for (const [key, cap] of [['goals', 5], ['content_outline', 8], ['references', 5], ['constraints', 8]]) {
        if (a[key] !== undefined && (!Array.isArray(a[key]) || a[key].length > cap || a[key].some((v) => typeof v !== 'string' || v.length > 240))) bad(key + ' must be an array of at most ' + cap + ' strings (240 characters each)');
      }
      return textResult(planDesign(a)); },
    aura_motion_plan: async (a) => { a = a || {};
      for (const [key, cap] of [['purpose', 240], ['trigger', 120], ['target', 160], ['interaction', 120], ['stack', 120], ['constraints', 360]]) {
        if (a[key] !== undefined && (typeof a[key] !== 'string' || a[key].length > cap)) bad(key + ' must be a string of at most ' + cap + ' characters');
      }
      if (a.properties !== undefined && (!Array.isArray(a.properties) || a.properties.length > 5 || a.properties.some((x) => typeof x !== 'string' || x.length > 40))) bad('properties must contain at most 5 strings (40 characters each)');
      if (a.observation !== undefined) {
        if (!a.observation || typeof a.observation !== 'object' || Array.isArray(a.observation)) bad('observation must be an object');
        const observationKeys = new Set(['source', 'viewport', 'trigger', 'target', 'changes', 'limitations']);
        if (Object.keys(a.observation).some((key) => !observationKeys.has(key))) bad('observation contains an unsupported field');
        for (const [key, cap] of [['source', 300], ['viewport', 80], ['trigger', 120], ['target', 160]]) {
          if (a.observation[key] !== undefined && (typeof a.observation[key] !== 'string' || a.observation[key].length > cap)) bad('observation.' + key + ' must be a bounded string');
        }
        for (const [key, cap] of [['changes', 160], ['limitations', 200]]) {
          const values = a.observation[key];
          if (values !== undefined && (!Array.isArray(values) || values.length > 5 || values.some((x) => typeof x !== 'string' || x.length > cap))) bad('observation.' + key + ' must contain at most 5 bounded strings');
        }
      }
      return textResult(planMotion(a)); },
    aura_research_search: async (a) => { a = a || {};
      const query = str(a.query, 'query');
      if (!query || !query.trim() || query.length > 300) bad('query must contain 1-300 characters');
      const limit = a.limit === undefined ? 3 : num(a.limit, 'limit');
      if (!Number.isInteger(limit) || limit < 1 || limit > 5) bad('limit must be an integer from 1 to 5');
      return textResult(searchResearch(query, limit)); },
    aura_research_read: async (a) => { a = a || {};
      const id = str(a.id, 'id');
      if (!id || id.length > 100) bad('id must contain 1-100 characters');
      const card = readResearch(id);
      if (!card) { const e = new Error('research claim not found: ' + id); e.code = 'NOT_FOUND'; throw e; }
      return textResult(card); },
    aura_docs_plan: async (a) => { a = a || {}; return textResult(buildDocsPlan({ library: typeof a.library === 'string' ? a.library : undefined, need: typeof a.need === 'string' ? a.need : undefined })); },
    aura_docs_check: async (a) => { a = a || {}; return textResult(buildDocsCheck({ library: typeof a.library === 'string' ? a.library : undefined, code_excerpt: typeof a.code_excerpt === 'string' ? a.code_excerpt : undefined, docs_note: str(a.docs_note, 'docs_note') })); },
  };
}
