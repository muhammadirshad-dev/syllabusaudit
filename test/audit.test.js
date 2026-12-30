'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { parseRequirements, passages, audit, toCsv } = require('../audit.js');
const { listModels, chunks, ask } = require('../ai.js');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'examples', name), 'utf8');

test('reads requirements with other wordings and comments', () => {
  const list = parseRequirements('# my list\n1. Office hours | consultation, drop-in\n\n- Attendance policy');
  assert.deepStrictEqual(list, [
    { id: 'R1', name: 'Office hours', phrases: ['consultation', 'drop-in'] },
    { id: 'R2', name: 'Attendance policy', phrases: [] },
  ]);
});

test('keeps a heading with its paragraph and loses no text', () => {
  const list = passages('Grading\nQuizzes are worth 20%.\n\nContact\n');
  assert.deepStrictEqual(list, [{ line: 1, text: 'Grading\nQuizzes are worth 20%.' }, { line: 4, text: 'Contact' }]);
  const long = passages('word '.repeat(1000), 100);
  assert.ok(long.every((p) => p.text.length <= 100));
  assert.strictEqual(long.map((p) => p.text).join(' ').split(/\s+/).length, 1000);
});

test('matches whole words, listed phrases, similar words, or nothing', () => {
  const list = passages('You may visit during consultation hours.\n\nThe assessment has a weighting of 50%.\n\nPlates are stacked.');
  const result = audit(parseRequirements('Office hours | consultation hours\nWeighting of each assessment\nLate work\nAttendance policy'), list);
  assert.deepStrictEqual(result.map((r) => r.status), ['phrase', 'words', 'none', 'none']);
  assert.strictEqual(result[0].index, 0);
  assert.deepStrictEqual(result[1].matched, ['weighting', 'assessment']);
  // "late" must not be found inside "Plates".
  assert.deepStrictEqual(result[2].missing, ['late', 'work']);
});

test('warns when the passage says something is missing', () => {
  const [result] = audit(parseRequirements('Attendance policy'), passages('There is no attendance policy.'));
  assert.strictEqual(result.status, 'phrase');
  assert.strictEqual(result.caution, true);
});

test('gives the expected answers for the example files', () => {
  const result = audit(parseRequirements(read('requirements.txt')), passages(read('syllabus.txt')));
  assert.deepStrictEqual(result.map((r) => r.status), ['phrase', 'phrase', 'none', 'phrase', 'none', 'phrase', 'none', 'phrase', 'phrase']);
});

test('blocks spreadsheet formulas', () => {
  assert.strictEqual(toCsv([['=1+1', ' @x', 'a "b"']]), '"\'=1+1","\' @x","a ""b"""');
});

test('lists only local models', async () => {
  const tags = async () => ({ ok: true, json: async () => ({ models: [{ name: 'a' }, { name: 'b:cloud' }, { name: 'c', remote_host: 'x' }] }) });
  assert.deepStrictEqual(await listModels(tags), ['a']);
});

test('sends every passage and accepts only a quote that is really there', async () => {
  const list = [{ line: 1, text: 'a'.repeat(5990) }, { line: 2, text: 'Office hours are on Monday.' }];
  assert.deepStrictEqual(chunks(list), [[0], [1]]);
  const reply = (...answers) => async (url, options) => {
    assert.strictEqual(url, 'http://127.0.0.1:11434/api/generate');
    assert.strictEqual(JSON.parse(options.body).stream, false);
    return { ok: true, json: async () => ({ response: JSON.stringify(answers.shift()), done_reason: 'stop' }) };
  };
  const requirement = { name: 'Office hours', phrases: [] };
  const no = { found: false, passage: 0, quote: '' };
  const yes = await ask('m', requirement, list, { fetcher: reply(no, { found: true, passage: 2, quote: 'office hours are on' }) });
  assert.deepStrictEqual(yes, { found: true, index: 1, quote: 'office hours are on' });
  const invented = await ask('m', requirement, list, { fetcher: reply(no, { found: true, passage: 2, quote: 'Friday at noon' }) });
  assert.deepStrictEqual(invented, { found: false, unverified: true });
  await assert.rejects(ask('m', requirement, list, { fetcher: reply({ nonsense: 1 }) }));
});
