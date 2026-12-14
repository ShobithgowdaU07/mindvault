import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  parseDocumentFile,
  splitIntoSentences,
} from '../app/extraction/parsers.ts';
import { extractFromSentence } from '../app/extraction/fact_extractor.ts';
import { ensureSampleDocumentsOnDisk } from '../app/db/seed.ts';
import { config } from '../app/config.ts';

test('splitIntoSentences respects abbreviation and decimal guards', () => {
  const input = 'Dr. Marie Curie won in 1903. Acme Corp. grew by 2.5 percent! Did she win?';
  const result = splitIntoSentences(input);
  assert.equal(result.length, 3);
  assert.equal(result[0], 'Dr. Marie Curie won in 1903.');
  assert.equal(result[1], 'Acme Corp. grew by 2.5 percent!');
  assert.equal(result[2], 'Did she win?');
});

test('parsers decode TXT, PDF, and DOCX sample documents with page numbers', async () => {
  await ensureSampleDocumentsOnDisk();

  const txtParsed = await parseDocumentFile(
    path.join(config.sampleDocsDir, 'marie_curie.txt'),
    'marie_curie.txt',
  );
  assert.equal(txtParsed.file_type, 'txt');
  assert.ok(txtParsed.segments.length >= 14);
  assert.equal(txtParsed.segments[0].page_number, 1);

  const pdfParsed = await parseDocumentFile(
    path.join(config.sampleDocsDir, 'marie_curie.pdf'),
    'marie_curie.pdf',
  );
  assert.equal(pdfParsed.file_type, 'pdf');
  assert.equal(pdfParsed.page_count, 2);
  assert.ok(pdfParsed.segments.some((s) => s.page_number === 1));
  assert.ok(pdfParsed.segments.some((s) => s.page_number === 2));

  const docxParsed = await parseDocumentFile(
    path.join(config.sampleDocsDir, 'acme_corp.docx'),
    'acme_corp.docx',
  );
  assert.equal(docxParsed.file_type, 'docx');
  assert.ok(docxParsed.segments.length >= 10);
  assert.ok(docxParsed.segments.some((s) => s.text.includes('Acme Corp')));
});

test('fact_extractor extracts expected triples across all templates', () => {
  const cases: {
    sentence: string;
    expected: { subject: string; predicate: string; object: string }[];
  }[] = [
    {
      sentence: 'Marie Curie was born in 1867 in Warsaw.',
      expected: [
        { subject: 'Marie Curie', predicate: 'born_year', object: '1867' },
        { subject: 'Marie Curie', predicate: 'born_in', object: 'Warsaw' },
      ],
    },
    {
      sentence: 'Warsaw is located in Poland.',
      expected: [{ subject: 'Warsaw', predicate: 'located_in', object: 'Poland' }],
    },
    {
      sentence: 'Poland is part of Central Europe.',
      expected: [{ subject: 'Poland', predicate: 'part_of', object: 'Central Europe' }],
    },
    {
      sentence: 'Marie Curie is a physicist.',
      expected: [{ subject: 'Marie Curie', predicate: 'is_a', object: 'physicist' }],
    },
    {
      sentence:
        'Stack Definition : A stack is a linear data structure that follows the principle of LIFO (Last In, First Out) .',
      expected: [
        {
          subject: 'Stack',
          predicate: 'is_a',
          object: 'linear data structure that follows the principle of LIFO (Last In, First Out)',
        },
      ],
    },
    {
      sentence:
        'Stack Definition : A stack is a linear data structure that follows the principle of LIFO (Last In, First Out) . The last element inserted is the first one to be removed .',
      expected: [
        {
          subject: 'Stack',
          predicate: 'is_a',
          object: 'linear data structure that follows the principle of LIFO (Last In, First Out)',
        },
      ],
    },
    {
      sentence: 'Marie Curie has Polish-French nationality.',
      expected: [{ subject: 'Marie Curie', predicate: 'has_attribute', object: 'Polish-French nationality' }],
    },
    {
      sentence: 'Marie Curie is the founder of the Curie Institute.',
      expected: [
        { subject: 'Marie Curie', predicate: 'has_role', object: 'founder' },
        { subject: 'Marie Curie', predicate: 'role_of', object: 'Curie Institute' },
      ],
    },
    {
      sentence: 'Marie Curie discovered radium.',
      expected: [{ subject: 'Marie Curie', predicate: 'discovered', object: 'radium' }],
    },
    {
      sentence: 'Marie Curie won the Nobel Prize in Physics in 1903.',
      expected: [
        { subject: 'Marie Curie', predicate: 'won_award', object: 'Nobel Prize in Physics' },
        { subject: 'Nobel Prize in Physics', predicate: 'awarded_in', object: '1903' },
      ],
    },
    {
      sentence: "Acme Corp's revenue grew because Acme Corp launched a new product line in 2020.",
      expected: [
        {
          subject: "Acme Corp's revenue grew",
          predicate: 'caused_by',
          object: 'Acme Corp launched a new product line in 2020',
        },
        {
          subject: 'Acme Corp launched a new product line in 2020',
          predicate: 'causes',
          object: "Acme Corp's revenue grew",
        },
      ],
    },
    {
      sentence: 'Supply chain automation caused faster delivery times.',
      expected: [
        {
          subject: 'Supply chain automation',
          predicate: 'causes',
          object: 'faster delivery times',
        },
      ],
    },
  ];

  for (const c of cases) {
    const out = extractFromSentence(c.sentence);
    assert.equal(out.triples.length, c.expected.length, `Sentence: ${c.sentence}`);
    c.expected.forEach((exp, i) => {
      assert.equal(out.triples[i].subject, exp.subject);
      assert.equal(out.triples[i].predicate, exp.predicate);
      assert.equal(out.triples[i].object, exp.object);
    });
  }
});
