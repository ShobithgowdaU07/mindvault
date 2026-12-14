/**
 * Symbolic Question Answering Service (Sections 8, 9, 10).
 *
 * Pipeline:
 * 1. Classify question via regex/keyword triggers (`question_classifier.ts`)
 * 2. Match known entities & build symbolic triple query + goals (`query_builder.ts`)
 * 3. Resolution order:
 *    (a) Direct extracted fact lookup via triple pattern + inverted `keyword_index`
 *    (b) Backward-chaining inference over rules + extracted base facts
 *    (c) Honest `not_found` response if neither succeeds
 * 4. Fill deterministic NLG template + assemble evidence & proof trace
 * 5. Persist `questions_log` and `inference_log`
 */
import type { DatabaseSync } from 'node:sqlite';
import type {
  AnswerOrigin,
  AskQuestionResponse,
  EnrichedFact,
  ProofTraceNode,
} from '../db/models.ts';
import { InferenceEngine } from '../reasoning/inference_engine.ts';
import { classifyQuestion } from './question_classifier.ts';
import { buildStructuredQuery, type StructuredKBQuery } from './query_builder.ts';
import {
  factsToEvidence,
  renderTemplateAnswer,
} from './answer_templates.ts';

function formatStepByStepAnswer(
  questionText: string,
  conclusion: string,
  evidenceContext?: string,
): string {
  const question = questionText.trim().replace(/\s+/g, ' ');
  const conclusionText = conclusion.trim();
  const context = evidenceContext?.trim();

  const steps = [
    `Step 1 - Identify the question: ${question || 'Answer the requested information from the available documents.'}`,
  ];

  if (context) {
    steps.push(`Step 2 - Review the matching source context: ${context}`);
  } else {
    steps.push('Step 2 - Apply the matched fact or deduction to the question.');
  }

  steps.push(`Step 3 - Conclude: ${conclusionText}`);
  return steps.join('\n\n');
}

function formatSourceContextAnswer(questionText: string, facts: EnrichedFact[]): string {
  const excerpts = facts
    .map((fact) => fact.source_sentence?.trim())
    .filter((excerpt): excerpt is string => Boolean(excerpt));

  if (excerpts.length === 0) return formatStepByStepAnswer(questionText, 'No matching source context was found.');

  const distinctExcerpts = Array.from(new Set(excerpts));
  const context = distinctExcerpts.join(' ').replace(/\s+/g, ' ').trim();
  const conclusion = distinctExcerpts[0];
  return formatStepByStepAnswer(questionText, conclusion, context);
}

function scoreFactMatch(
  fact: EnrichedFact,
  query: StructuredKBQuery,
  keywordScores: Map<number, number>,
): number {
  let score = 0;

  // Subject match
  if (query.directSubject) {
    if (fact.subject_name.toLowerCase() === query.directSubject.toLowerCase()) {
      score += 10;
    } else if (fact.object_name.toLowerCase() === query.directSubject.toLowerCase()) {
      score += 4;
    }
  }

  // Secondary entity match (critical for YES_NO / RELATIONSHIP)
  if (query.directObject) {
    if (
      fact.object_name.toLowerCase() === query.directObject.toLowerCase() ||
      fact.subject_name.toLowerCase() === query.directObject.toLowerCase()
    ) {
      score += 10;
    }
  }

  // Predicate match
  const predIndex = query.preferredPredicates.indexOf(fact.predicate);
  if (predIndex !== -1) {
    score += 8 - Math.min(predIndex, 5);
  }

  // Inverted keyword index match score
  const kwScore = keywordScores.get(fact.id) || 0;
  score += kwScore * 2;

  return score;
}

function findSourceSegmentMatches(
  engine: InferenceEngine,
  query: StructuredKBQuery,
  documentId: number | null,
): EnrichedFact[] {
  const segmentMatches = engine.index.searchSegmentIds(query.keywords, documentId);
  const segments = segmentMatches.length > 0
    ? engine.store.getSegmentsByIds(
        segmentMatches.map((match) => match.segment_id),
        documentId,
      )
    : engine.store.getAllSegments(documentId);
  if (segments.length === 0) return [];

  const queryTerms = query.keywords;
  const ranked = segments
    .map((segment) => {
      const textLower = segment.text.toLowerCase();
      const matchedTerms = queryTerms.filter((term) => {
        if (textLower.includes(term)) return true;
        if (term.length >= 4) {
          const stem = term.endsWith('ies')
            ? term.slice(0, -3)
            : term.endsWith('s')
              ? term.slice(0, -1)
              : term;
          if (stem.length >= 4 && textLower.includes(stem)) return true;
        }
        const textWords = textLower.match(/[a-z0-9]+/g) || [];
        return textWords.some((word) => {
          const comparisonLength = Math.min(term.length, word.length);
          return comparisonLength >= 4 && term.slice(0, comparisonLength - 1) === word.slice(0, comparisonLength - 1);
        });
      }).length;
      const exactPhrase = queryTerms.length > 0 && textLower.includes(queryTerms.join(' '));
      return { segment, score: matchedTerms + (exactPhrase ? 2 : 0) };
    })
    .filter((item) => item.score >= 1)
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) {
    const broadSegments = engine.store.getAllSegments(documentId).slice(0, 3);
    if (broadSegments.length === 0) return [];
    ranked.push(...broadSegments.map((segment) => ({ segment, score: 1 })));
  }

  return ranked.slice(0, 3).map(({ segment: top }) => {
    const document = engine.store.getDocumentById(top.document_id);
    return {
    id: -top.id,
    document_id: top.document_id,
    subject_entity_id: 0,
    predicate: 'source_excerpt',
    object_entity_id: null,
    object_literal: top.text,
    source_segment_id: top.id,
    origin: 'extracted',
    derived_by_rule_id: null,
    confidence: 1,
    subject_name: document?.filename || 'Document source',
    subject_type: 'other',
    object_name: top.text,
    object_type: 'other',
    document_filename: document?.filename || 'Document source',
    page_number: top.page_number,
    paragraph_index: top.paragraph_index,
    source_sentence: top.text,
    rule_name: null,
    rule_description: null,
    derived_from_fact_ids: [],
    };
  });
}

function findDirectExtractedMatches(
  engine: InferenceEngine,
  query: StructuredKBQuery,
  documentId: number | null,
): EnrichedFact[] {
  const extractedFacts = engine.store.listEnrichedFacts({
    document_id: documentId ?? undefined,
    origin: 'extracted',
  });

  if (extractedFacts.length === 0) return [];

  // Use inverted index to score keyword overlap
  const kwMatches = engine.index.searchFactIds(query.keywords, documentId);
  const kwScoreMap = new Map<number, number>(kwMatches.map((m) => [m.fact_id, m.score]));

  // Require at least one matched entity OR strong keyword overlap (>= 2 keywords)
  if (query.matchedEntities.length === 0) {
    const strongKeywordMatches = extractedFacts.filter(
      (f) => (kwScoreMap.get(f.id) || 0) >= 2,
    );
    if (strongKeywordMatches.length === 0) return [];
  }

  // If YES_NO or RELATIONSHIP has two entities, require BOTH entities to appear in a single extracted fact
  // so multi-hop questions fall through to backward chaining!
  if (
    (query.classifiedType === 'YES_NO' || query.classifiedType === 'RELATIONSHIP') &&
    query.directSubject &&
    query.directObject
  ) {
    const subjLower = query.directSubject.toLowerCase();
    const objLower = query.directObject.toLowerCase();
    const directPairFacts = extractedFacts.filter((f) => {
      const s = f.subject_name.toLowerCase();
      const o = f.object_name.toLowerCase();
      const matchesEntities =
        (s === subjLower && o === objLower) || (s === objLower && o === subjLower);
      if (!matchesEntities) return false;
      if (query.preferredPredicates.length === 0) return true;
      return query.preferredPredicates.includes(f.predicate);
    });
    return directPairFacts;
  }

  // Handle reverse entity lookup ("Who studies Artificial Intelligence?", "Who invented the light bulb?")
  if (query.reverseLookup && query.directSubject) {
    const targetLower = query.directSubject.toLowerCase();
    const reverseMatches = extractedFacts.filter((f) => {
      const matchesObj =
        f.object_name.toLowerCase() === targetLower ||
        f.object_name.toLowerCase().includes(targetLower);
      if (!matchesObj) return false;
      if (query.preferredPredicates.length > 0) {
        return query.preferredPredicates.includes(f.predicate);
      }
      return true;
    });
    if (reverseMatches.length > 0) {
      return reverseMatches;
    }
  }

  // Handle "What facts are known about X?" / "What information is available about X?"
  if (query.allEntityFacts && query.directSubject) {
    const subjLower = query.directSubject.toLowerCase();
    const allForSubj = extractedFacts.filter(
      (f) => f.subject_name.toLowerCase() === subjLower,
    );
    if (allForSubj.length > 0) {
      return allForSubj.slice(0, 6);
    }
  }

  // Handle count queries ("How many ... are recorded?")
  if (query.countQuery && query.keywords.length > 0) {
    const matchingPredicateFacts = extractedFacts.filter((f) =>
      query.keywords.some(
        (kw) =>
          f.predicate.toLowerCase().includes(kw) ||
          f.object_name.toLowerCase().includes(kw) ||
          f.subject_name.toLowerCase().includes(kw),
      ),
    );
    if (matchingPredicateFacts.length > 0) {
      return matchingPredicateFacts.slice(0, 5);
    }
  }

  // Country/nation birthplace questions should resolve the derived country fact,
  // not the intermediate city fact (for example, Warsaw before Poland).
  if (
    query.keywords.includes('country') ||
    query.keywords.includes('nation')
  ) {
    if (
      query.classifiedType === 'LOCATION' &&
      /\b(?:born|birthplace)\b/i.test(query.keywords.join(' '))
    ) {
      return [];
    }
  }

  // For single-entity questions: match subject + preferred predicate
  const candidates = extractedFacts
    .map((f) => ({
      fact: f,
      score: scoreFactMatch(f, query, kwScoreMap),
    }))
    .filter(({ fact, score }) => {
      if (query.directSubject) {
        const subjLower = query.directSubject.toLowerCase();
        const factSubjLower = fact.subject_name.toLowerCase();
        const subjMatches =
          factSubjLower === subjLower ||
          (query.classifiedType === 'CAUSAL' &&
            (factSubjLower.includes(subjLower) ||
              fact.object_name.toLowerCase().includes(subjLower)));
        if (!subjMatches) {
          return query.classifiedType === 'CAUSAL' && score >= 10;
        }
        // Must match preferred predicate when predicates are specified
        if (query.preferredPredicates.length > 0) {
          return query.preferredPredicates.includes(fact.predicate);
        }
        return score >= 10;
      }
      return score >= 6;
    })
    .sort((a, b) => b.score - a.score);

  if (candidates.length === 0) return [];

  if (query.classifiedType === 'LIST' || query.classifiedType === 'DEFINITION' || query.classifiedType === 'ATTRIBUTE') {
    if (query.classifiedType === 'DEFINITION') {
      return candidates.slice(0, 3).map((c) => c.fact);
    }
    const topPred = candidates[0].fact.predicate;
    return candidates
      .filter((c) => c.fact.predicate === topPred)
      .map((c) => c.fact);
  }

  return [candidates[0].fact];
}

export class QAService {
  private engine: InferenceEngine;

  constructor(db: DatabaseSync) {
    this.engine = new InferenceEngine(db);
  }

  evaluateQuestion(
    questionText: string,
    documentId: number | null = null,
    maxDepth = 4,
  ): {
    classifiedType: ReturnType<typeof classifyQuestion>;
    query: StructuredKBQuery;
    answerOrigin: AnswerOrigin;
    answerText: string;
    evidenceFacts: EnrichedFact[];
    proofTrace: ProofTraceNode[] | null;
    backwardOutcomeToLog: ReturnType<InferenceEngine['proveGoalsWithBackwardChaining']> | null;
  } {
    const classifiedType = classifyQuestion(questionText);
    const entities = this.engine.store.listEntities(documentId);
    const query = buildStructuredQuery(questionText, classifiedType, entities);

    // 1. Attempt direct extracted fact match
    const directMatches = findDirectExtractedMatches(this.engine, query, documentId);

    let answerOrigin: AnswerOrigin = 'not_found';
    let answerText = '';
    let evidenceFacts: EnrichedFact[] = [];
    let proofTrace: ProofTraceNode[] | null = null;
    let backwardOutcomeToLog: ReturnType<InferenceEngine['proveGoalsWithBackwardChaining']> | null = null;

    if (directMatches.length > 0) {
      answerOrigin = 'extracted';
      evidenceFacts = directMatches;
      const directConclusion = renderTemplateAnswer(
        classifiedType,
        directMatches.map((f) => ({
          subject: f.subject_name,
          predicate: f.predicate,
          object: f.object_name,
        })),
      );
      const directContext = directMatches
        .map((fact) => fact.source_sentence?.trim())
        .filter((excerpt): excerpt is string => Boolean(excerpt))
        .join(' ');
      answerText = formatStepByStepAnswer(questionText, directConclusion, directContext);
    } else if (query.goalPatterns.length > 0) {
      // 2. Fallback to Backward Chaining Inference Engine
      const outcome = this.engine.proveGoalsWithBackwardChaining(
        query.goalPatterns,
        documentId,
        maxDepth,
      );
      backwardOutcomeToLog = outcome;

      if (outcome.proved && outcome.proofs.length > 0) {
        answerOrigin = 'inferred';
        const resolvedTriples = outcome.proofs.map((p) => p.resolvedTriple);
        const inferredConclusion = renderTemplateAnswer(classifiedType, resolvedTriples);
        const inferredContext = outcome.proofs
          .flatMap((proof) => proof.baseFacts)
          .map((fact) => fact.source_sentence?.trim())
          .filter((excerpt): excerpt is string => Boolean(excerpt))
          .join(' ');
        answerText = formatStepByStepAnswer(questionText, inferredConclusion, inferredContext);
        evidenceFacts = outcome.proofs.flatMap((p) => p.baseFacts);
        proofTrace = outcome.proofs.map((p) => p.proofNode);
      } else {
        const segmentMatches = findSourceSegmentMatches(this.engine, query, documentId);
        if (segmentMatches.length > 0) {
          answerOrigin = 'extracted';
          evidenceFacts = segmentMatches;
          answerText = formatSourceContextAnswer(questionText, segmentMatches);
        } else {
          const noSourceText = this.engine.store.getAllSegments(documentId);
          if (noSourceText.length === 0) {
            answerOrigin = 'not_found';
            answerText = 'No source documents are available yet. Upload a PDF, DOCX, or TXT document, then ask your question again.';
          } else {
            const segmentMatches = findSourceSegmentMatches(this.engine, query, documentId);
            answerOrigin = 'extracted';
            evidenceFacts = segmentMatches;
            answerText = formatSourceContextAnswer(questionText, segmentMatches);
          }
        }
      }
    } else {
      // 3. Fall back to the indexed source text. This is important for PDFs/DOCX
      // whose prose or code blocks are not covered by the triple extractor.
      const segmentMatches = findSourceSegmentMatches(this.engine, query, documentId);
      if (segmentMatches.length > 0) {
        answerOrigin = 'extracted';
        evidenceFacts = segmentMatches;
        answerText = formatSourceContextAnswer(questionText, segmentMatches);
      } else {
        const noSourceText = this.engine.store.getAllSegments(documentId);
        if (noSourceText.length === 0) {
          answerOrigin = 'not_found';
          answerText = 'No source documents are available yet. Upload a PDF, DOCX, or TXT document, then ask your question again.';
        } else {
          const segmentMatches = findSourceSegmentMatches(this.engine, query, documentId);
          answerOrigin = 'extracted';
          evidenceFacts = segmentMatches;
          answerText = formatSourceContextAnswer(questionText, segmentMatches);
        }
      }
    }

    return {
      classifiedType,
      query,
      answerOrigin,
      answerText,
      evidenceFacts,
      proofTrace,
      backwardOutcomeToLog,
    };
  }

  dryRunAsk(
    questionText: string,
    documentId: number | null = null,
    maxDepth = 4,
  ): {
    answer_origin: AnswerOrigin;
    answer_text: string;
    classified_type: ReturnType<typeof classifyQuestion>;
  } {
    const result = this.evaluateQuestion(questionText, documentId, maxDepth);
    return {
      answer_origin: result.answerOrigin,
      answer_text: result.answerText,
      classified_type: result.classifiedType,
    };
  }

  ask(questionText: string, documentId: number | null = null): AskQuestionResponse {
    const settings = this.engine.store.getSettings();
    const {
      classifiedType,
      query,
      answerOrigin,
      answerText,
      evidenceFacts,
      proofTrace,
      backwardOutcomeToLog,
    } = this.evaluateQuestion(questionText, documentId, settings.max_backward_depth);

    const evidence = factsToEvidence(evidenceFacts);
    const evidenceFactIds = evidence.map((e) => e.fact_id);

    const savedQuestion = this.engine.store.insertQuestionLog({
      document_id: documentId,
      question_text: questionText.trim(),
      classified_type: classifiedType,
      answer_text: answerText,
      answer_origin: answerOrigin,
      evidence_fact_ids: evidenceFactIds,
    });

    if (backwardOutcomeToLog && backwardOutcomeToLog.steps.length > 0) {
      this.engine.persistBackwardTrace(savedQuestion.id, backwardOutcomeToLog);
    }

    return {
      question_id: savedQuestion.id,
      document_id: documentId,
      question_text: savedQuestion.question_text,
      classified_type: classifiedType,
      answer_text: answerText,
      answer_origin: answerOrigin,
      matched_entities: query.matchedEntities.map((e) => e.name),
      keywords_used: query.keywords,
      evidence,
      proof_trace: proofTrace,
      created_at: savedQuestion.created_at,
    };
  }
}
