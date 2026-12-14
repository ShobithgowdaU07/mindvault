/**
 * Rule-Based Question Classifier (Section 8.1).
 *
 * Classical-AI Technique: Deterministic regex/keyword-trigger classification
 * mapping natural-language questions into one of 8 symbolic query categories:
 * DEFINITION, ATTRIBUTE, RELATIONSHIP, TEMPORAL, LOCATION, CAUSAL, YES_NO, LIST.
 */
import type { QuestionType } from '../db/models.ts';

export function classifyQuestion(questionText: string): QuestionType {
  let q = questionText
    .trim()
    .toLowerCase()
    .replace(/^(?:please\s+|could you\s+|can you\s+|would you\s+)/, '')
    .replace(/^(?:tell me(?: about)?|give me(?: details)?(?: about)?|explain(?: to me)?|describe)\b\s*/i, '')
    .replace(/^about\b\s*/, '')
    .replace(/\s+/g, ' ');

  // 1. LIST triggers
  if (/^(?:list\b|list all\b|what are (?:the|all)\b|name all\b|which\b.*\ball\b)/.test(q)) {
    return 'LIST';
  }

  // 2. CAUSAL triggers
  if (
    /^(?:why\b|what caused\b|how did .* happen)/.test(q) ||
    /\bwhy\s+(?:did|does|is|was)\b/.test(q) ||
    /\bwhat\s+(?:did|does|will)\s+.+\s+cause\b/.test(q)
  ) {
    return 'CAUSAL';
  }

  // 3. TEMPORAL triggers
  if (/^(?:when\b|what year\b|in what year\b|which year\b)/.test(q)) {
    return 'TEMPORAL';
  }

  // 4. LOCATION triggers
  if (
    /^(?:where\b|in which (?:city|country|state|region|place)\b)/.test(q) ||
    (/^(?:which|what)\s+(?:city|country|state|region|place|location)\b/.test(q) &&
      /\b(?:born|birthplace|headquarter|located|lives|in)\b/.test(q))
  ) {
    return 'LOCATION';
  }

  // 5. RELATIONSHIP triggers (must check before YES_NO for "is X part of Y" / "how are X and Y related")
  if (
    /^(?:how (?:are|is) .+ related\b)/.test(q) ||
    /\brelated to\b/.test(q) ||
    /\b(?:part of|relationship between)\b/.test(q)
  ) {
    return 'RELATIONSHIP';
  }

  // 6. DEFINITION / ENTITY SUMMARY triggers
  if (/^(?:who is\b|who was\b|what is\b|what was\b|define\b|what (?:information|facts) (?:is|are) (?:available|known) about\b)/.test(q)) {
    // Disambiguate "what is the role/headquarters/birthplace..." -> ATTRIBUTE or LOCATION
    if (/\b(?:birthplace|headquarters|location)\b/.test(q)) {
      return 'LOCATION';
    }
    if (/\b(?:role|color|age|nationality|price|size|year)\b/.test(q)) {
      return 'ATTRIBUTE';
    }
    return 'DEFINITION';
  }

  // 7. ATTRIBUTE & REVERSE-ENTITY triggers ("Who studies X?", "Which university does Y attend?", "Which year is Y studying in?")
  if (
    /^(?:who\s+(?:studies|studied|invented|discovered|developed|produces|launched|founded|works|attends|teaches)\b)/.test(q) ||
    /^(?:which\s+(?:university|institution|school|year|organization|city|country|award|product)\b)/.test(q) ||
    /^(?:how many\b|how old\b|how much\b|what color\b|what did\b|what does\b|what awards?\b|what products?\b|what role\b|what year\b)/.test(
      q,
    )
  ) {
    return 'ATTRIBUTE';
  }

  // 8. YES_NO triggers
  if (/^(?:is|are|was|were|did|does|do|can|has|have|had)\b/.test(q)) {
    return 'YES_NO';
  }

  // Fallback by embedded keywords
  if (/\b(?:discovered|produces|launched|role|nationality|studies|attends|invented|developed)\b/.test(q)) {
    return 'ATTRIBUTE';
  }

  return 'DEFINITION';
}
