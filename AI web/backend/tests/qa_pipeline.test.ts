import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDatabase } from '../app/db/database.ts';
import { InferenceEngine } from '../app/reasoning/inference_engine.ts';
import { QAService } from '../app/qa/qa_service.ts';
import { classifyQuestion } from '../app/qa/question_classifier.ts';
import { SEEDED_TEST_QUESTIONS, ensureSampleDocumentsOnDisk } from '../app/db/seed.ts';
import { config } from '../app/config.ts';

test('question_classifier classifies all 8 question categories', () => {
  assert.equal(classifyQuestion('Who is Marie Curie?'), 'DEFINITION');
  assert.equal(classifyQuestion('What did Marie Curie discover?'), 'ATTRIBUTE');
  assert.equal(classifyQuestion('How are Acme Robotics and Acme Corp related?'), 'RELATIONSHIP');
  assert.equal(classifyQuestion('When was Acme Corp founded?'), 'TEMPORAL');
  assert.equal(classifyQuestion('Where was Marie Curie born?'), 'LOCATION');
  assert.equal(classifyQuestion("Why did Acme Corp's revenue grow?"), 'CAUSAL');
  assert.equal(classifyQuestion("Is Marie Curie's birthplace in Poland?"), 'YES_NO');
  assert.equal(classifyQuestion("List all of Marie Curie's awards."), 'LIST');
});

test('answers definition questions from labeled definition sentences', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'cognify-definition-'));
  try {
    const filePath = path.join(tempDir, 'stack.txt');
    await writeFile(
      filePath,
      'Stack Definition : A stack is a linear data structure that follows the principle of LIFO (Last In, First Out).',
      'utf-8',
    );

    const db = createDatabase(':memory:');
    const engine = new InferenceEngine(db);
    const { document } = await engine.ingestDocument({
      filePath,
      originalFilename: 'stack.txt',
      fileType: 'txt',
    });

    const answer = new QAService(db).ask('what is stack explain', document.id);
    assert.equal(answer.classified_type, 'DEFINITION');
    assert.equal(answer.answer_origin, 'extracted');
    assert.match(answer.answer_text, /Stack is a linear data structure that follows the principle of LIFO/);
    assert.equal(answer.evidence[0]?.source_sentence, 'Stack Definition : A stack is a linear data structure that follows the principle of LIFO (Last In, First Out).');
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('answers code and prose questions from indexed document segments', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'cognify-segment-'));
  try {
    const filePath = path.join(tempDir, 'linked-list.txt');
    await writeFile(
      filePath,
      'PART 1: SINGLY LINKED LIST. Pseudocode: BEGIN CREATE Node with fields data and next. INSERT data at head. END.',
      'utf-8',
    );

    const db = createDatabase(':memory:');
    const engine = new InferenceEngine(db);
    const { document } = await engine.ingestDocument({
      filePath,
      originalFilename: 'linked-list.txt',
      fileType: 'txt',
    });

    const answer = new QAService(db).ask('code of single linked list', document.id);
    assert.equal(answer.answer_origin, 'extracted');
    assert.match(answer.answer_text, /Step 1 - Identify the question/);
    assert.match(answer.answer_text, /Step 2 - Review the matching source context/);
    assert.match(answer.answer_text, /Step 3 - Conclude/);
    assert.match(answer.answer_text, /SINGLY LINKED LIST|Pseudocode/i);
    assert.equal(answer.evidence[0]?.source_sentence?.includes('SINGLY LINKED LIST'), true);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('arbitrary scoped questions return source context instead of not-found', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'cognify-arbitrary-'));
  try {
    const filePath = path.join(tempDir, 'linked-list.txt');
    await writeFile(filePath, 'A singly linked list stores data and a next pointer. It inserts nodes from the head.', 'utf-8');
    const db = createDatabase(':memory:');
    const engine = new InferenceEngine(db);
    const { document } = await engine.ingestDocument({ filePath, originalFilename: 'linked-list.txt', fileType: 'txt' });

    const answer = new QAService(db).ask('Explain the main idea in a way a beginner can understand', document.id);
    assert.notEqual(answer.answer_origin, 'not_found');
    assert.match(answer.answer_text, /linked list|source context/i);
    assert.ok(answer.evidence.length > 0);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('paraphrased and twisted questions route to usable question types', async () => {
  await ensureSampleDocumentsOnDisk();
  const db = createDatabase(':memory:');
  const engine = new InferenceEngine(db);

  const { document } = await engine.ingestDocument({
    filePath: path.join(config.sampleDocsDir, 'marie_curie.txt'),
    originalFilename: 'marie_curie.txt',
    fileType: 'txt',
  });

  const qa = new QAService(db);

  assert.equal(classifyQuestion('Please tell me about Marie Curie'), 'DEFINITION');
  assert.equal(classifyQuestion('Which country was Marie Curie born in?'), 'LOCATION');
  assert.equal(classifyQuestion('How old was Marie Curie?'), 'ATTRIBUTE');

  const summary = qa.ask('Please tell me about Marie Curie', document.id);
  assert.equal(summary.answer_origin, 'extracted');
  assert.ok(summary.evidence.length > 0);

  const birthplace = qa.ask('Which country was Marie Curie born in?', document.id);
  assert.equal(birthplace.answer_origin, 'inferred');
  assert.match(birthplace.answer_text, /Poland|birthplace/i);
});

test('full end-to-end battery of Section 16 questions returns expected origin and evidence', async () => {
  await ensureSampleDocumentsOnDisk();
  const db = createDatabase(':memory:');
  const engine = new InferenceEngine(db);

  await engine.ingestDocument({
    filePath: path.join(config.sampleDocsDir, 'marie_curie.txt'),
    originalFilename: 'marie_curie.txt',
    fileType: 'txt',
  });
  await engine.ingestDocument({
    filePath: path.join(config.sampleDocsDir, 'acme_corp.txt'),
    originalFilename: 'acme_corp.txt',
    fileType: 'txt',
  });

  const qa = new QAService(db);

  for (const item of SEEDED_TEST_QUESTIONS) {
    const res = qa.ask(item.question, null);
    assert.equal(
      res.classified_type,
      item.expectedType,
      `Type mismatch for "${item.question}": got ${res.classified_type}`,
    );
    assert.equal(
      res.answer_origin,
      item.expectedOrigin,
      `Origin mismatch for "${item.question}": got ${res.answer_origin} (answer: ${res.answer_text})`,
    );

    if (item.expectedOrigin === 'not_found') {
      assert.equal(res.evidence.length, 0);
    } else {
      assert.ok(
        res.evidence.length >= 1,
        `Expected evidence citations for "${item.question}"`,
      );
      if (item.expectedOrigin === 'inferred') {
        assert.ok(
          res.proof_trace && res.proof_trace.length >= 1,
          `Expected proof_trace for inferred question "${item.question}"`,
        );
      }
    }
  }
});
