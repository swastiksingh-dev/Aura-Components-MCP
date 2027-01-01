// Module: awards — stable re-export facade over the six award seams
// (core, guard, parse, score, client, blueprint). Callers and tests keep
// importing from here; behavior lives in the seam modules.
import { AWARD_ALLOWED_HOSTS, AWARD_ASSETS_URL, AWARD_BASE_URL, AWARD_FILTERS, AWARD_FILTER_NAMES, AWARD_MAX_BYTES, AWARD_RATE_MS, AWARD_SCHEMA_VERSION, AWARD_SECTIONS, AWARD_TIMEOUT_MS, AWARD_USER_AGENT, awardElementUrl, awardErr, awardNormalizeSlug, awardSiteUrl, awardThumbnailUrl, awardWatchTargetSlug } from './awards-core.mjs';
import { awardCheckHostResolution, awardClassifyHost, awardClassifyIpv4, awardClassifyIpv6, awardFetchGuardedHtml, awardFilterUrl, awardIsBlockedHost, awardParseIpv4, awardParseIpv6, awardReadBoundedBody, awardValidateAwardPath, awardValidateHttpUrl } from './awards-guard.mjs';
import { AWARD_PARSER_VERSION, awardDecodeEntities, awardIsNomineePage, awardParseCategories, awardParseDetail, awardParseElementGallery, awardParseElementPage, awardParseElementsSection, awardParseListing, awardParseListingEx, awardParseScore, awardStripTags } from './awards-parse.mjs';
import { awardCompareSites, awardCompactSite, awardExpandToken, awardFullSite, awardScoreSites, awardSiteIdeas, awardStemLite, awardSuggestQueries, awardTechFamily, awardThemeHint, awardTokens } from './awards-score.mjs';
import { awardStaticMotion, awardStaticSummary, createAwardClient } from './awards-client.mjs';
import { AWARD_BLUEPRINT_VERSION, awardBuildBlueprint } from './awards-blueprint.mjs';

export { AWARD_ALLOWED_HOSTS, AWARD_ASSETS_URL, AWARD_BASE_URL, AWARD_FILTERS, AWARD_FILTER_NAMES, AWARD_MAX_BYTES, AWARD_RATE_MS, AWARD_SCHEMA_VERSION, AWARD_SECTIONS, AWARD_TIMEOUT_MS, AWARD_USER_AGENT, awardElementUrl, awardErr, awardNormalizeSlug, awardSiteUrl, awardThumbnailUrl, awardWatchTargetSlug };
export { awardCheckHostResolution, awardClassifyHost, awardClassifyIpv4, awardClassifyIpv6, awardFetchGuardedHtml, awardFilterUrl, awardIsBlockedHost, awardParseIpv4, awardParseIpv6, awardReadBoundedBody, awardValidateAwardPath, awardValidateHttpUrl };
export { AWARD_PARSER_VERSION, awardDecodeEntities, awardIsNomineePage, awardParseCategories, awardParseDetail, awardParseElementGallery, awardParseElementPage, awardParseElementsSection, awardParseListing, awardParseListingEx, awardParseScore, awardStripTags };
export { awardCompareSites, awardCompactSite, awardExpandToken, awardFullSite, awardScoreSites, awardSiteIdeas, awardStemLite, awardSuggestQueries, awardTechFamily, awardThemeHint, awardTokens };
export { awardStaticMotion, awardStaticSummary, createAwardClient };
export { AWARD_BLUEPRINT_VERSION, awardBuildBlueprint };
