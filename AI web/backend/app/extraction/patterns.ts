/**
 * Rule-Based Extraction Patterns, Entity Heuristics, and Stopwords.
 *
 * Classical-AI Technique: Pattern-based symbolic extraction (regex + lexical
 * heuristics + hardcoded stopword list). Zero NLP toolkits, POS taggers, or ML NER.
 */
import type { EntityType } from '../db/models.ts';

export const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'at', 'by',
  'for', 'with', 'about', 'against', 'between', 'into', 'through', 'during',
  'before', 'after', 'above', 'below', 'to', 'from', 'up', 'down', 'in', 'out',
  'on', 'off', 'over', 'under', 'again', 'further', 'once', 'here', 'there',
  'all', 'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such',
  'no', 'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
  'can', 'will', 'just', 'should', 'now', 'is', 'are', 'was', 'were', 'be',
  'been', 'being', 'have', 'has', 'had', 'having', 'do', 'does', 'did', 'doing',
  'what', 'which', 'who', 'whom', 'this', 'that', 'these', 'those', 'am', 'of',
  'as', 'it', 'its', 'they', 'them', 'their', 'he', 'him', 'his', 'she', 'her',
  'hers', 'we', 'our', 'you', 'your', 'where', 'why', 'how', 'many', 'much',
  'list', 'tell', 'me', 'give', 'show', 'find', 'please', 'all',
]);

export interface ExtractedTripleCandidate {
  subject: string;
  predicate: string;
  object: string;
  objectIsLiteral?: boolean;
  templateName: string;
}

export interface ExtractionTemplate {
  name: string;
  regex: RegExp;
  extract: (match: RegExpMatchArray) => ExtractedTripleCandidate[];
}

function cleanPhrase(raw: string): string {
  return raw
    .trim()
    .replace(/^[Tt]he\s+(?=[A-Z])/, '')
    .replace(/^(?:a|an)\s+/i, '')
    .replace(/[.;,!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanSubject(raw: string): string {
  return raw
    .trim()
    .replace(/^(?:The|the)\s+(?=[A-Z])/, '')
    .replace(/[.,;!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const PERSON_TITLES = /\b(?:Mr\.|Mrs\.|Ms\.|Dr\.|Prof\.|President|CEO|CTO|Director|Founder)\b/i;
const ORG_SUFFIXES = /\b(?:Corp\.?|Corporation|Inc\.?|Ltd\.?|LLC|University|Institute|Foundation|Company|Labs?|Group|Platform|Organization)\b/i;
const DATE_PATTERN = /^(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}|\d{4}|\d{1,2}\/\d{1,2}\/\d{2,4})$/i;
const LOCATION_HINT_WORDS = new Set([
  'Warsaw', 'Poland', 'Paris', 'France', 'Central Europe', 'Europe', 'Austin',
  'Texas', 'United States', 'USA', 'London', 'United Kingdom', 'Berlin', 'Germany',
  'Tokyo', 'Japan', 'California', 'New York', 'Boston', 'Chicago', 'Seattle',
]);

/**
 * Classify an entity string into one of the Schema's 6 entity types
 * using deterministic lexical/regex rules.
 */
export function classifyEntityType(
  name: string,
  contextSentence = '',
  roleHint?: EntityType,
): EntityType {
  if (roleHint) return roleHint;
  const trimmed = name.trim();
  if (DATE_PATTERN.test(trimmed) || /^\d{4}$/.test(trimmed)) {
    return 'date';
  }
  if (ORG_SUFFIXES.test(trimmed)) {
    return 'organization';
  }
  if (LOCATION_HINT_WORDS.has(trimmed)) {
    return 'location';
  }
  const titleMatch = new RegExp(`(?:Mr\\.|Mrs\\.|Ms\\.|Dr\\.|Prof\\.|President)\\s+${escapeRegex(trimmed)}`, 'i');
  if (contextSentence && titleMatch.test(contextSentence)) {
    return 'person';
  }
  if (
    contextSentence &&
    new RegExp(`\\b${escapeRegex(trimmed)}\\b\\s+(?:was born|studied at|discovered|won|is a physicist|is a chemist|is the CEO|is the founder)`, 'i').test(
      contextSentence,
    )
  ) {
    return 'person';
  }
  if (
    contextSentence &&
    new RegExp(`(?:located in|born in \\d{4} in|part of|headquartered in)\\s+(?:the\\s+)?${escapeRegex(trimmed)}\\b`, 'i').test(
      contextSentence,
    )
  ) {
    return 'location';
  }
  if (PERSON_TITLES.test(trimmed)) {
    return 'person';
  }
  if (/^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}$/.test(trimmed)) {
    // Two or three capitalized words without org/location suffix -> likely person or concept
    return 'person';
  }
  if (/^[a-z]/.test(trimmed) || /\b(?:radium|polonium|physics|chemistry|radioactivity|revenue|platform|sensors)\b/i.test(trimmed)) {
    return 'concept';
  }
  return 'other';
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Hand-written regex extraction templates (Section 7.3).
 * Ordered from most specific to more general patterns.
 */
export const EXTRACTION_TEMPLATES: ExtractionTemplate[] = [
  // 1. "<X> was born in <YEAR> in <LOCATION>"
  {
    name: 'born_year_and_location',
    regex: /^(.+?)\s+was\s+born\s+in\s+(\d{4})\s+in\s+([^.!?]+)[.!?]?$/i,
    extract: (m) => {
      const subj = cleanSubject(m[1]);
      const year = m[2].trim();
      const loc = cleanPhrase(m[3]);
      return [
        { subject: subj, predicate: 'born_year', object: year, objectIsLiteral: true, templateName: 'born_year_and_location' },
        { subject: subj, predicate: 'born_in', object: loc, templateName: 'born_year_and_location' },
      ];
    },
  },
  // 2. "<X> was founded/established in <YEAR> in <LOCATION>"
  {
    name: 'founded_year_and_location',
    regex: /^(.+?)\s+was\s+(?:founded|established)\s+in\s+(\d{4})\s+in\s+([^.!?]+)[.!?]?$/i,
    extract: (m) => {
      const subj = cleanSubject(m[1]);
      const year = m[2].trim();
      const loc = cleanPhrase(m[3]);
      return [
        { subject: subj, predicate: 'founded_in', object: year, objectIsLiteral: true, templateName: 'founded_year_and_location' },
        { subject: subj, predicate: 'headquartered_in', object: loc, templateName: 'founded_year_and_location' },
      ];
    },
  },
  // 3. "<X> was born/founded/established in <DATE/LOCATION>"
  {
    name: 'born_or_founded_in',
    regex: /^(.+?)\s+was\s+(born|founded|established)\s+in\s+([^.!?]+)[.!?]?$/i,
    extract: (m) => {
      const subj = cleanSubject(m[1]);
      const verb = m[2].toLowerCase();
      const target = cleanPhrase(m[3]);
      const pred = verb === 'born' ? (/^\d{4}$/.test(target) ? 'born_year' : 'born_in') : 'founded_in';
      return [{ subject: subj, predicate: pred, object: target, objectIsLiteral: /^\d{4}$/.test(target), templateName: 'born_or_founded_in' }];
    },
  },
  // 3b. "<City> is the capital of <Country>" -> role + located_in for spatial transitivity
  {
    name: 'capital_of',
    regex: /^(.+?)\s+(?:is|was)\s+the\s+capital\s+of\s+(?:the\s+)?([^.!?]+)[.!?]?$/i,
    extract: (m) => {
      const city = cleanSubject(m[1]);
      const country = cleanSubject(m[2]);
      return [
        { subject: city, predicate: 'has_role', object: 'capital', objectIsLiteral: true, templateName: 'capital_of' },
        { subject: city, predicate: 'role_of', object: country, templateName: 'capital_of' },
        { subject: city, predicate: 'located_in', object: country, templateName: 'capital_of' },
      ];
    },
  },
  // 4. "<X> is the <ROLE> of <Y>"
  {
    name: 'role_of',
    regex: /^(.+?)\s+(?:is|was)\s+the\s+([^.!?]+?)\s+of\s+(?:the\s+)?([^.!?]+)[.!?]?$/i,
    extract: (m) => {
      const subj = cleanSubject(m[1]);
      const role = cleanPhrase(m[2]);
      const org = cleanSubject(m[3]);
      return [
        { subject: subj, predicate: 'has_role', object: role, objectIsLiteral: true, templateName: 'role_of' },
        { subject: subj, predicate: 'role_of', object: org, templateName: 'role_of' },
      ];
    },
  },
  // 5. "<X> is a subsidiary of <Y>"
  {
    name: 'subsidiary_of',
    regex: /^(.+?)\s+is\s+a\s+subsidiary\s+of\s+([^.!?]+)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'subsidiary_of', object: cleanSubject(m[2]), templateName: 'subsidiary_of' },
    ],
  },
  // 5b. "<Person> works at/for <Org>"
  {
    name: 'works_at',
    regex: /^(.+?)\s+(?:works|worked)\s+(?:at|for)\s+(?:the\s+)?([^.!?]+)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'works_at', object: cleanSubject(m[2]), templateName: 'works_at' },
    ],
  },
  // 6. "<X> is located in <Y>" / "<X> is headquartered in <Y>"
  {
    name: 'located_in',
    regex: /^(.+?)\s+is\s+(located|headquartered|based|situated)\s+in\s+(?:the\s+)?([^.!?]+)[.!?]?$/i,
    extract: (m) => {
      const pred = m[2].toLowerCase() === 'headquartered' ? 'headquartered_in' : 'located_in';
      return [
        { subject: cleanSubject(m[1]), predicate: pred, object: cleanPhrase(m[3]), templateName: 'located_in' },
      ];
    },
  },
  // 7. "<X> is part of <Y>"
  {
    name: 'part_of',
    regex: /^(.+?)\s+is\s+(?:a\s+)?part\s+of\s+(?:the\s+)?([^.!?]+)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'part_of', object: cleanPhrase(m[2]), templateName: 'part_of' },
    ],
  },
  // 8. "<X> won <AWARD> in <YEAR>"
  {
    name: 'won_award_in_year',
    regex: /^(.+?)\s+won\s+(?:the\s+)?(.+?)\s+in\s+(\d{4})[.!?]?$/i,
    extract: (m) => {
      const subj = cleanSubject(m[1]);
      const award = cleanPhrase(m[2]);
      const year = m[3].trim();
      return [
        { subject: subj, predicate: 'won_award', object: award, templateName: 'won_award_in_year' },
        { subject: award, predicate: 'awarded_in', object: year, objectIsLiteral: true, templateName: 'won_award_in_year' },
      ];
    },
  },
  // 9. "<X> won <AWARD>"
  {
    name: 'won_award',
    regex: /^(.+?)\s+won\s+(?:the\s+)?([^.!?]+)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'won_award', object: cleanPhrase(m[2]), templateName: 'won_award' },
    ],
  },
  // 10. "<X> discovered <Y>"
  {
    name: 'discovered',
    regex: /^(.+?)\s+discovered\s+(?:the\s+)?([^.!?]+)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'discovered', object: cleanPhrase(m[2]), templateName: 'discovered' },
    ],
  },
  // 10b. "<X> invented/developed/created <Y>"
  {
    name: 'invented_or_developed',
    regex: /^(.+?)\s+(invented|developed|created)\s+(?:the\s+)?([^.!?]+)[.!?]?$/i,
    extract: (m) => {
      const verb = m[2].toLowerCase() === 'invented' ? 'invented' : 'developed';
      return [
        { subject: cleanSubject(m[1]), predicate: verb, object: cleanPhrase(m[3]), templateName: 'invented_or_developed' },
      ];
    },
  },
  // 11. "<X> studied at <Y>" / "<X> attends <Y>"
  {
    name: 'studied_at',
    regex: /^(.+?)\s+(?:studied\s+at|attends|attended)\s+(?:the\s+)?([^.!?]+)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'studied_at', object: cleanSubject(m[2]), templateName: 'studied_at' },
    ],
  },
  // 11b. "<X> studies <Y>"
  {
    name: 'studies_subject',
    regex: /^(.+?)\s+(?:studies|is\s+studying)\s+(?:the\s+)?([^.!?]+)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'studies', object: cleanPhrase(m[2]), templateName: 'studies_subject' },
    ],
  },
  // 11c. "<X> is in his/her/their <ORDINAL> year"
  {
    name: 'study_year',
    regex: /^(.+?)\s+(?:is|was)\s+in\s+(?:his|her|their|the)?\s*([^.!?]+?\s+year)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'has_year', object: cleanPhrase(m[2]), objectIsLiteral: true, templateName: 'study_year' },
    ],
  },
  // 11d. "<X> teaches <Y>"
  {
    name: 'teaches_subject',
    regex: /^(.+?)\s+(?:teaches|taught)\s+(?:the\s+)?([^.!?]+)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'teaches', object: cleanPhrase(m[2]), templateName: 'teaches_subject' },
    ],
  },
  // 12. "<X> because <Y>" (check before launched/produces so causal clause splits cleanly)
  {
    name: 'causal_because',
    regex: /^(.+?)\s+because\s+([^.!?]+)[.!?]?$/i,
    extract: (m) => {
      const effect = cleanSubject(m[1]);
      const cause = cleanPhrase(m[2]);
      return [
        { subject: effect, predicate: 'caused_by', object: cause, objectIsLiteral: true, templateName: 'causal_because' },
        { subject: cause, predicate: 'causes', object: effect, templateName: 'causal_because' },
      ];
    },
  },
  // 13. "<X> caused <Y>"
  {
    name: 'causal_caused',
    regex: /^(.+?)\s+(?:caused|causes|led to)\s+([^.!?]+)[.!?]?$/i,
    extract: (m) => {
      const cause = cleanSubject(m[1]);
      const effect = cleanPhrase(m[2]);
      return [
        { subject: cause, predicate: 'causes', object: effect, templateName: 'causal_caused' },
      ];
    },
  },
  // 14. "<X> launched <Y> in <YEAR>"
  {
    name: 'launched_in_year',
    regex: /^(.+?)\s+launched\s+(?:the\s+)?(.+?)\s+in\s+(\d{4})[.!?]?$/i,
    extract: (m) => {
      const subj = cleanSubject(m[1]);
      const item = cleanPhrase(m[2]);
      const year = m[3].trim();
      return [
        { subject: subj, predicate: 'launched', object: item, templateName: 'launched_in_year' },
        { subject: item, predicate: 'launched_in', object: year, objectIsLiteral: true, templateName: 'launched_in_year' },
      ];
    },
  },
  // 15. "<X> produces/manufactures <Y>"
  {
    name: 'produces',
    regex: /^(.+?)\s+(?:produces|manufactures|develops|builds)\s+([^.!?]+)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'produces', object: cleanPhrase(m[2]), templateName: 'produces' },
    ],
  },
  // "<Concept> Definition: A <concept> is a <definition>"
  {
    name: 'labeled_definition',
    regex: /^(.+?)\s+Definition\s*:\s*(?:a|an|the)\s+([A-Z][\w-]*(?:\s+[\w-]+)*?)\s+is\s+(?:a|an)\s+([^.!?]+?)(?:[.!?](?=\s|$)|$)/i,
    extract: (m) => [
      {
        subject: cleanPhrase(m[1]),
        predicate: 'is_a',
        object: cleanPhrase(m[3]),
        objectIsLiteral: true,
        templateName: 'labeled_definition',
      },
    ],
  },
  // 15b. "<X> is the <superlative> <thing> in <Region>"
  {
    name: 'superlative_in',
    regex: /^(.+?)\s+(?:is|was)\s+the\s+((?:tallest|longest|largest|highest|oldest|biggest|smallest|fastest|deepest)\s+[^.!?]+?\s+in\s+(?:the\s+)?[^.!?]+)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'is_a', object: cleanPhrase(m[2]), objectIsLiteral: true, templateName: 'superlative_in' },
    ],
  },
  // 16. "<X> is a/an <Y>"
  {
    name: 'is_a',
    regex: /^(.+?)\s+(?:is|was)\s+(?:a|an)\s+([^.!?]+)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'is_a', object: cleanPhrase(m[2]), objectIsLiteral: true, templateName: 'is_a' },
    ],
  },
  // 17. "<X> has/have <Y>"
  {
    name: 'has_attribute',
    regex: /^(.+?)\s+(?:has|have|holds)\s+([^.!?]+)[.!?]?$/i,
    extract: (m) => [
      { subject: cleanSubject(m[1]), predicate: 'has_attribute', object: cleanPhrase(m[2]), objectIsLiteral: true, templateName: 'has_attribute' },
    ],
  },
];

/**
 * Tokenize text into normalized lowercased content keywords (stopword-filtered).
 */
export function tokenizeKeywords(text: string): string[] {
  const tokens = text
    .toLowerCase()
    .replace(/'s\b/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));

  return Array.from(new Set(tokens));
}

/**
 * Propose entity candidates from a sentence using regex heuristics
 * (capitalized multi-word phrases, 4-digit years, numeric+unit values).
 */
export function detectEntityCandidates(sentence: string): string[] {
  const candidates = new Set<string>();

  // Capitalized single or multi-word names (not just sentence-initial stopword)
  const capRegex = /\b([A-Z][a-zA-Z0-9'-]*(?:\s+(?:of|in|the|and|for)?\s*[A-Z][a-zA-Z0-9'-]*)*)\b/g;
  let m: RegExpExecArray | null;
  while ((m = capRegex.exec(sentence)) !== null) {
    const val = m[1].trim();
    if (val.length >= 2 && !STOPWORDS.has(val.toLowerCase())) {
      candidates.add(val);
    }
  }

  // Known date years (1000-2099)
  const yearRegex = /\b(1\d{3}|20\d{2})\b/g;
  while ((m = yearRegex.exec(sentence)) !== null) {
    candidates.add(m[1]);
  }

  return Array.from(candidates);
}
