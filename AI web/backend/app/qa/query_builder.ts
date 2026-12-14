/**
 * Symbolic Query Builder & Entity/Keyword Extractor (Section 8.2 - 8.3).
 *
 * Classical-AI Technique: Tokenizes question, strips hardcoded stopwords,
 * matches tokens/phrases against the Knowledge Base `entities` table, and
 * translates `(classified_type, entities, keywords)` into direct triple-pattern
 * queries and backward-chaining goal triple patterns.
 */
import type { EntityWithFrame, QuestionType, TriplePattern } from '../db/models.ts';
import { escapeRegex, tokenizeKeywords } from '../extraction/patterns.ts';

export interface StructuredKBQuery {
  classifiedType: QuestionType;
  matchedEntities: EntityWithFrame[];
  keywords: string[];
  preferredPredicates: string[];
  directSubject: string | null;
  directObject: string | null;
  goalPatterns: TriplePattern[];
  requiresAffirmationMatch: boolean;
  reverseLookup?: boolean;
  allEntityFacts?: boolean;
  countQuery?: boolean;
}

/**
 * Find known KB entities mentioned in the question, sorted longest-match-first
 * so "University of Paris" or "Marie Curie" takes precedence over shorter fragments.
 */
export function matchEntitiesInQuestion(
  questionText: string,
  allEntities: EntityWithFrame[],
): EntityWithFrame[] {
  const normalizedQuestion = questionText
    .toLowerCase()
    .replace(/'s\b/g, '')
    .replace(/[?!.,;:"()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Deduplicate entity names across documents while keeping order
  const uniqueByName = new Map<string, EntityWithFrame>();
  for (const ent of allEntities) {
    const key = ent.name.toLowerCase();
    if (!uniqueByName.has(key)) {
      uniqueByName.set(key, ent);
    }
  }

  const sorted = Array.from(uniqueByName.values()).sort(
    (a, b) => b.name.length - a.name.length,
  );

  const matched: EntityWithFrame[] = [];
  const matchedSpans: string[] = [];

  for (const ent of sorted) {
    const entLower = ent.name.toLowerCase().trim();
    if (entLower.length < 2) continue;

    // Exact word-boundary match first
    const wordRegex = new RegExp(`\\b${escapeRegex(entLower)}\\b`, 'i');
    if (wordRegex.test(normalizedQuestion)) {
      const coveredByLonger = matchedSpans.some(
        (longer) => longer.includes(entLower) && longer !== entLower,
      );
      if (!coveredByLonger) {
        matched.push(ent);
        matchedSpans.push(entLower);
      }
    }
  }

  // Preserve order of appearance in the question
  matched.sort((a, b) => {
    const idxA = normalizedQuestion.indexOf(a.name.toLowerCase());
    const idxB = normalizedQuestion.indexOf(b.name.toLowerCase());
    return idxA - idxB;
  });

  return matched;
}

export function buildStructuredQuery(
  questionText: string,
  classifiedType: QuestionType,
  allEntities: EntityWithFrame[],
): StructuredKBQuery {
  const qLower = questionText.toLowerCase();
  const matchedEntities = matchEntitiesInQuestion(questionText, allEntities);
  const keywords = tokenizeKeywords(questionText);

  const primaryEntity = matchedEntities[0]?.name || null;
  const secondaryEntity = matchedEntities[1]?.name || null;

  let preferredPredicates: string[] = [];
  const goalPatterns: TriplePattern[] = [];
  let reverseLookup = false;
  let allEntityFacts = false;
  const countQuery = /^how many\b/.test(qLower);

  if (/^who\s+(?:studies|studied|invented|discovered|developed|produces|launched|founded|works|attends|teaches)\b/.test(qLower)) {
    reverseLookup = true;
  }

  if (classifiedType === 'DEFINITION') {
    if (
      /\b(?:information|facts)\s+(?:is|are)\s+(?:available|known)\s+about\b/.test(qLower) ||
      /\b(?:tell me about|give me details|describe|explain)\b/.test(qLower)
    ) {
      allEntityFacts = true;
      preferredPredicates = [];
    } else {
      preferredPredicates = ['is_a', 'has_role', 'role_of', 'founded_in', 'headquartered_in'];
    }
    if (primaryEntity) {
      goalPatterns.push(
        { subject: primaryEntity, predicate: 'is_a', object: '?val' },
        { subject: primaryEntity, predicate: 'affiliated_with', object: '?val' },
      );
    }
  } else if (classifiedType === 'LOCATION') {
    if (/\bborn\b|\bbirthplace\b/.test(qLower)) {
      if (/\b(?:country|nation)\b/.test(qLower)) {
        preferredPredicates = ['birthplace_in', 'born_in'];
        if (primaryEntity) {
          goalPatterns.push(
            { subject: primaryEntity, predicate: 'birthplace_in', object: '?loc' },
            { subject: primaryEntity, predicate: 'born_in', object: '?loc' },
          );
        }
      } else {
        preferredPredicates = ['born_in', 'birthplace_in'];
        if (primaryEntity) {
          goalPatterns.push(
            { subject: primaryEntity, predicate: 'born_in', object: '?loc' },
            { subject: primaryEntity, predicate: 'birthplace_in', object: '?loc' },
          );
        }
      }
    } else if (/\bheadquarter/.test(qLower)) {
      preferredPredicates = ['headquartered_in', 'located_in'];
      if (primaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'headquartered_in', object: '?loc' },
          { subject: primaryEntity, predicate: 'located_in', object: '?loc' },
        );
      }
    } else if (/\bstudied\b|\bstudy\b/.test(qLower)) {
      preferredPredicates = ['studied_at', 'studied_in'];
      if (primaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'studied_in', object: '?loc' },
          { subject: primaryEntity, predicate: 'studied_at', object: '?loc' },
        );
      }
    } else if (/\baffiliated\b/.test(qLower)) {
      preferredPredicates = ['affiliated_with_location', 'located_in'];
      if (primaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'affiliated_with_location', object: '?loc' },
          { subject: primaryEntity, predicate: 'located_in', object: '?loc' },
        );
      }
    } else {
      preferredPredicates = ['located_in', 'headquartered_in', 'born_in', 'affiliated_with_location'];
      if (primaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'located_in', object: '?loc' },
          { subject: primaryEntity, predicate: 'affiliated_with_location', object: '?loc' },
          { subject: primaryEntity, predicate: 'birthplace_in', object: '?loc' },
        );
      }
    }
  } else if (classifiedType === 'TEMPORAL') {
    if (/\bborn\b/.test(qLower)) {
      preferredPredicates = ['born_year'];
    } else if (/\bfound|establish/.test(qLower)) {
      preferredPredicates = ['founded_in', 'active_since'];
      if (primaryEntity) {
        goalPatterns.push({ subject: primaryEntity, predicate: 'active_since', object: '?year' });
      }
    } else if (/\blaunch/.test(qLower)) {
      preferredPredicates = ['launched_in'];
    } else if (/\bwon|award|prize/.test(qLower)) {
      preferredPredicates = ['awarded_in'];
    } else if (/\bstud/.test(qLower)) {
      preferredPredicates = ['has_year'];
    } else {
      preferredPredicates = ['born_year', 'founded_in', 'awarded_in', 'launched_in', 'active_since', 'has_year'];
    }
  } else if (classifiedType === 'CAUSAL') {
    if (/\bwhat caused\b/.test(qLower)) {
      preferredPredicates = ['causes', 'indirectly_causes', 'caused_by'];
      if (primaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'causes', object: '?effect' },
          { subject: primaryEntity, predicate: 'indirectly_causes', object: '?effect' },
        );
      }
    } else {
      preferredPredicates = ['caused_by', 'causes', 'indirectly_causes'];
      if (primaryEntity) {
        goalPatterns.push(
          { subject: '?cause', predicate: 'indirectly_causes', object: primaryEntity },
          { subject: '?cause', predicate: 'causes', object: primaryEntity },
        );
      }
    }
  } else if (classifiedType === 'ATTRIBUTE') {
    if (/\bdiscover/.test(qLower)) {
      preferredPredicates = ['discovered', 'contributed_to'];
      if (primaryEntity) {
        goalPatterns.push({ subject: primaryEntity, predicate: 'contributed_to', object: '?val' });
      }
    } else if (/\binvent/.test(qLower)) {
      preferredPredicates = ['invented', 'contributed_to', 'discovered'];
      if (primaryEntity) {
        goalPatterns.push({ subject: primaryEntity, predicate: 'contributed_to', object: '?val' });
      }
    } else if (/\bdevelop/.test(qLower)) {
      preferredPredicates = ['developed', 'produces'];
      if (primaryEntity) {
        goalPatterns.push({ subject: primaryEntity, predicate: 'produces', object: '?val' });
      }
    } else if (/\bproduc|manufactur|build/.test(qLower)) {
      preferredPredicates = ['produces', 'developed'];
    } else if (/\blaunch/.test(qLower)) {
      preferredPredicates = ['launched'];
    } else if (/\brole|position|title/.test(qLower)) {
      preferredPredicates = ['has_role', 'role_of'];
    } else if (/\bwork/.test(qLower)) {
      preferredPredicates = ['works_at', 'affiliated_with'];
    } else if (/\byear\b/.test(qLower)) {
      preferredPredicates = ['has_year', 'born_year', 'founded_in', 'launched_in', 'awarded_in'];
    } else if (/\b(?:how old|age)\b/.test(qLower)) {
      preferredPredicates = ['born_year', 'has_attribute'];
      if (primaryEntity) {
        goalPatterns.push({ subject: primaryEntity, predicate: 'born_year', object: '?year' });
      }
    } else if (/\battend|\buniversity\b|\bschool\b|\bcollege\b|\binstitution\b/.test(qLower)) {
      preferredPredicates = ['studied_at', 'studied_in'];
      if (primaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'studied_at', object: '?loc' },
          { subject: primaryEntity, predicate: 'studied_in', object: '?loc' },
        );
      }
    } else if (/\bstud/.test(qLower)) {
      preferredPredicates = ['studies', 'studied_at', 'studied_in'];
      if (primaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'studies', object: '?subj' },
          { subject: primaryEntity, predicate: 'studied_in', object: '?loc' },
        );
      }
    } else if (/\baward|prize|won/.test(qLower)) {
      preferredPredicates = ['won_award', 'honored_with'];
      if (primaryEntity) {
        goalPatterns.push({ subject: primaryEntity, predicate: 'honored_with', object: '?val' });
      }
    } else if (/\bteaches|taught\b/.test(qLower)) {
      preferredPredicates = ['teaches'];
    } else {
      preferredPredicates = ['has_attribute', 'has_year', 'studies', 'discovered', 'invented', 'developed', 'produces', 'launched', 'has_role'];
    }
  } else if (classifiedType === 'LIST') {
    if (/\baward|prize|honor/.test(qLower)) {
      preferredPredicates = ['won_award', 'honored_with'];
      if (primaryEntity) {
        goalPatterns.push({ subject: primaryEntity, predicate: 'honored_with', object: '?val' });
      }
    } else if (/\bdiscover/.test(qLower)) {
      preferredPredicates = ['discovered'];
    } else if (/\bproduct/.test(qLower)) {
      preferredPredicates = ['produces', 'launched'];
    } else {
      preferredPredicates = [
        'won_award',
        'discovered',
        'produces',
        'launched',
        'is_a',
        'has_attribute',
      ];
    }
  } else if (classifiedType === 'RELATIONSHIP') {
    if (/\bpart of\b/.test(qLower)) {
      preferredPredicates = ['part_of'];
      if (primaryEntity && secondaryEntity) {
        goalPatterns.push({ subject: primaryEntity, predicate: 'part_of', object: secondaryEntity });
      }
    } else if (/\bsubsidiary\b/.test(qLower)) {
      preferredPredicates = ['subsidiary_of', 'affiliated_with_location'];
      if (primaryEntity && secondaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'subsidiary_of', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'affiliated_with_location', object: secondaryEntity },
        );
      }
    } else if (/\baffiliat/.test(qLower)) {
      preferredPredicates = ['affiliated_with', 'affiliated_with_location', 'role_of', 'subsidiary_of'];
      if (primaryEntity && secondaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'affiliated_with', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'affiliated_with_location', object: secondaryEntity },
        );
      }
    } else {
      preferredPredicates = [
        'role_of',
        'subsidiary_of',
        'part_of',
        'located_in',
        'affiliated_with',
        'affiliated_with_location',
      ];
      if (primaryEntity && secondaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'affiliated_with', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'affiliated_with_location', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'located_in', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'part_of', object: secondaryEntity },
        );
      }
    }
  } else if (classifiedType === 'YES_NO') {
    if (/\bbirthplace\b|\bborn\b/.test(qLower)) {
      preferredPredicates = ['born_in', 'birthplace_in'];
      if (primaryEntity && secondaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'birthplace_in', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'born_in', object: secondaryEntity },
        );
      }
    } else if (/\bstud/.test(qLower)) {
      preferredPredicates = ['studied_at', 'studied_in'];
      if (primaryEntity && secondaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'studied_in', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'studied_at', object: secondaryEntity },
        );
      }
    } else if (/\baffiliat/.test(qLower)) {
      preferredPredicates = ['affiliated_with', 'affiliated_with_location'];
      if (primaryEntity && secondaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'affiliated_with_location', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'affiliated_with', object: secondaryEntity },
        );
      }
    } else if (/\blocat/.test(qLower) || /\bin\b/.test(qLower)) {
      preferredPredicates = ['located_in', 'birthplace_in', 'studied_in', 'affiliated_with_location'];
      if (primaryEntity && secondaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'located_in', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'birthplace_in', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'studied_in', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'affiliated_with_location', object: secondaryEntity },
        );
      }
    } else if (/\bdiscover/.test(qLower)) {
      preferredPredicates = ['discovered', 'contributed_to'];
      if (primaryEntity && secondaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'discovered', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'contributed_to', object: secondaryEntity },
        );
      }
    } else if (/\bwon|award/.test(qLower)) {
      preferredPredicates = ['won_award', 'honored_with'];
      if (primaryEntity && secondaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'won_award', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'honored_with', object: secondaryEntity },
        );
      }
    } else {
      preferredPredicates = [
        'located_in',
        'part_of',
        'is_a',
        'affiliated_with',
        'affiliated_with_location',
        'birthplace_in',
        'studied_in',
      ];
      if (primaryEntity && secondaryEntity) {
        goalPatterns.push(
          { subject: primaryEntity, predicate: 'located_in', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'part_of', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'affiliated_with', object: secondaryEntity },
          { subject: primaryEntity, predicate: 'affiliated_with_location', object: secondaryEntity },
        );
      }
    }
  }

  return {
    classifiedType,
    matchedEntities,
    keywords,
    preferredPredicates,
    directSubject: primaryEntity,
    directObject: secondaryEntity,
    goalPatterns,
    requiresAffirmationMatch: classifiedType === 'YES_NO',
    reverseLookup,
    allEntityFacts,
    countQuery,
  };
}
