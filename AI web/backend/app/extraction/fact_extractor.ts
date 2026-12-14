/**
 * Rule-Based Fact & Entity Extractor.
 *
 * Classical-AI Technique: Deterministic template-based triple extraction
 * (Subject, Predicate, Object) over segmented sentences + heuristic entity typing.
 */
import type { EntityType, TextSegmentRow } from '../db/models.ts';
import {
  EXTRACTION_TEMPLATES,
  classifyEntityType,
  detectEntityCandidates,
  type ExtractedTripleCandidate,
} from './patterns.ts';

export interface SegmentExtractionOutput {
  segment_id: number;
  entities: { name: string; entity_type: EntityType }[];
  triples: (ExtractedTripleCandidate & {
    subject_type: EntityType;
    object_type: EntityType | null;
  })[];
}

export function extractFromSentence(sentence: string): {
  entities: { name: string; entity_type: EntityType }[];
  triples: (ExtractedTripleCandidate & {
    subject_type: EntityType;
    object_type: EntityType | null;
  })[];
} {
  const entityMap = new Map<string, EntityType>();
  const triples: (ExtractedTripleCandidate & {
    subject_type: EntityType;
    object_type: EntityType | null;
  })[] = [];

  // 1. Heuristic entity candidates
  for (const cand of detectEntityCandidates(sentence)) {
    entityMap.set(cand, classifyEntityType(cand, sentence));
  }

  // 2. Match regex extraction templates
  for (const template of EXTRACTION_TEMPLATES) {
    const match = sentence.match(template.regex);
    if (!match) continue;

    const extracted = template.extract(match);
    for (const triple of extracted) {
      if (!triple.subject || !triple.object) continue;

      let subjHint: EntityType | undefined;
      let objHint: EntityType | undefined;

      if (triple.predicate === 'located_in' || triple.predicate === 'part_of') {
        objHint = 'location';
      } else if (triple.predicate === 'born_in' || triple.predicate === 'headquartered_in') {
        objHint = 'location';
      } else if (triple.predicate === 'born_year' || triple.predicate === 'founded_in' || triple.predicate === 'awarded_in' || triple.predicate === 'launched_in') {
        if (/^\d{4}$/.test(triple.object)) objHint = 'date';
      } else if (triple.predicate === 'role_of' || triple.predicate === 'subsidiary_of') {
        objHint = 'organization';
      } else if (triple.predicate === 'studied_at' || triple.predicate === 'works_at') {
        subjHint = 'person';
        objHint = 'organization';
      } else if (triple.predicate === 'studies' || triple.predicate === 'teaches') {
        subjHint = 'person';
        objHint = 'concept';
      } else if (triple.predicate === 'has_year') {
        subjHint = 'person';
      } else if (triple.predicate === 'won_award' || triple.predicate === 'discovered' || triple.predicate === 'invented') {
        subjHint = 'person';
        objHint = 'concept';
      } else if (triple.predicate === 'developed') {
        objHint = 'concept';
      }
      if (triple.templateName === 'labeled_definition') {
        subjHint = 'concept';
      }

      const subjectType = classifyEntityType(triple.subject, sentence, subjHint);
      entityMap.set(triple.subject, subjectType);

      let objectType: EntityType | null = null;
      if (!triple.objectIsLiteral) {
        objectType = classifyEntityType(triple.object, sentence, objHint);
        entityMap.set(triple.object, objectType);
      }

      triples.push({
        ...triple,
        subject_type: subjectType,
        object_type: objectType,
      });
    }
    // Once a specific template matches a sentence, avoid double-matching weaker fallbacks
    // unless needed; breaking here prevents "is located in" from also matching "is a" etc.
    break;
  }

  return {
    entities: Array.from(entityMap.entries()).map(([name, entity_type]) => ({
      name,
      entity_type,
    })),
    triples,
  };
}

export function extractFromSegments(segments: TextSegmentRow[]): SegmentExtractionOutput[] {
  return segments.map((seg) => {
    const { entities, triples } = extractFromSentence(seg.text);
    return {
      segment_id: seg.id,
      entities,
      triples,
    };
  });
}
