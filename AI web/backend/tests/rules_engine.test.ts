import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../app/db/database.ts';
import { KnowledgeBaseStore } from '../app/knowledge_base/kb_store.ts';
import { InvertedIndex } from '../app/knowledge_base/inverted_index.ts';
import { ensureSeededRules } from '../app/reasoning/rules.ts';
import { runForwardChaining } from '../app/reasoning/forward_chaining.ts';
import { runBackwardChaining } from '../app/reasoning/backward_chaining.ts';

function setupMiniKnowledgeBase() {
  const db = createDatabase(':memory:');
  const store = new KnowledgeBaseStore(db);
  const index = new InvertedIndex(db);
  ensureSeededRules(store);

  const doc = store.createDocument({
    filename: 'mini_test.txt',
    file_type: 'txt',
    page_count: 1,
    raw_text_path: '/tmp/mini_test.txt',
    status: 'ready',
  });

  const segments = store.insertSegments(doc.id, [
    { page_number: 1, paragraph_index: 0, sentence_index: 0, text: 'Marie Curie was born in Warsaw.' },
    { page_number: 1, paragraph_index: 0, sentence_index: 1, text: 'Warsaw is located in Poland.' },
    { page_number: 1, paragraph_index: 0, sentence_index: 2, text: 'Poland is part of Central Europe.' },
    { page_number: 1, paragraph_index: 0, sentence_index: 3, text: 'A caused B.' },
    { page_number: 1, paragraph_index: 0, sentence_index: 4, text: 'B caused C.' },
  ]);

  const eMarie = store.upsertEntity(doc.id, 'Marie Curie', 'person', segments[0].id);
  const eWarsaw = store.upsertEntity(doc.id, 'Warsaw', 'location', segments[0].id);
  const ePoland = store.upsertEntity(doc.id, 'Poland', 'location', segments[1].id);
  const eEurope = store.upsertEntity(doc.id, 'Central Europe', 'location', segments[2].id);
  const eA = store.upsertEntity(doc.id, 'A', 'concept', segments[3].id);
  const eB = store.upsertEntity(doc.id, 'B', 'concept', segments[3].id);
  const eC = store.upsertEntity(doc.id, 'C', 'concept', segments[4].id);

  store.insertFact({
    document_id: doc.id,
    subject_entity_id: eMarie.id,
    predicate: 'born_in',
    object_entity_id: eWarsaw.id,
    object_literal: null,
    source_segment_id: segments[0].id,
    origin: 'extracted',
    derived_by_rule_id: null,
  });
  store.insertFact({
    document_id: doc.id,
    subject_entity_id: eWarsaw.id,
    predicate: 'located_in',
    object_entity_id: ePoland.id,
    object_literal: null,
    source_segment_id: segments[1].id,
    origin: 'extracted',
    derived_by_rule_id: null,
  });
  store.insertFact({
    document_id: doc.id,
    subject_entity_id: ePoland.id,
    predicate: 'part_of',
    object_entity_id: eEurope.id,
    object_literal: null,
    source_segment_id: segments[2].id,
    origin: 'extracted',
    derived_by_rule_id: null,
  });
  store.insertFact({
    document_id: doc.id,
    subject_entity_id: eA.id,
    predicate: 'causes',
    object_entity_id: eB.id,
    object_literal: null,
    source_segment_id: segments[3].id,
    origin: 'extracted',
    derived_by_rule_id: null,
  });
  store.insertFact({
    document_id: doc.id,
    subject_entity_id: eB.id,
    predicate: 'causes',
    object_entity_id: eC.id,
    object_literal: null,
    source_segment_id: segments[4].id,
    origin: 'extracted',
    derived_by_rule_id: null,
  });

  return { db, store, index, doc };
}

test('forward chaining reaches fixpoint and derives multi-hop facts with provenance', () => {
  const { store, index, doc } = setupMiniKnowledgeBase();

  const res = runForwardChaining(store, index, doc.id);
  assert.equal(res.fixpoint_reached, true);
  assert.ok(res.inferred_count >= 4);

  const inferred = store.listEnrichedFacts({ document_id: doc.id, origin: 'inferred' });
  const triples = inferred.map((f) => `${f.subject_name}|${f.predicate}|${f.object_name}`);

  assert.ok(triples.includes('Warsaw|located_in|Central Europe'));
  assert.ok(triples.includes('Marie Curie|birthplace_in|Poland'));
  assert.ok(triples.includes('Marie Curie|birthplace_in|Central Europe'));
  assert.ok(triples.includes('A|indirectly_causes|C'));

  for (const fact of inferred) {
    assert.ok(fact.derived_by_rule_id !== null);
    assert.ok(fact.derived_from_fact_ids.length >= 1);
  }
});

test('backward chaining proves multi-hop goals with proof tree and handles impossible goals', () => {
  const { store } = setupMiniKnowledgeBase();
  const rules = store.listRules();
  const extracted = store.listEnrichedFacts({ origin: 'extracted' });

  // 2-hop goal: Marie Curie birthplace_in Central Europe
  const outcome = runBackwardChaining(
    { subject: 'Marie Curie', predicate: 'birthplace_in', object: 'Central Europe' },
    extracted,
    extracted,
    rules,
  );
  assert.equal(outcome.proved, true);
  assert.ok(outcome.proofs.length >= 1);
  assert.equal(outcome.proofs[0].proofNode.status, 'inferred_by_rule');
  assert.equal(outcome.proofs[0].proofNode.rule_name, 'birthplace_country_inference');
  assert.ok(outcome.proofs[0].baseFacts.length >= 3);

  // Impossible goal must return proved = false
  const failed = runBackwardChaining(
    { subject: 'Marie Curie', predicate: 'birthplace_in', object: 'Mars' },
    extracted,
    extracted,
    rules,
  );
  assert.equal(failed.proved, false);
  assert.equal(failed.proofs.length, 0);
});
