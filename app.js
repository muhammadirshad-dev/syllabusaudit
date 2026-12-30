'use strict';

const $ = (id) => document.getElementById(id);
const DECISIONS = ['Not reviewed', 'Met', 'Partly met', 'Not met'];

let requirements = [];
let passages = [];
let results = [];
let decisions = [];
let notes = [];
let opinions = [];
let version = 0; // changes on every new check, so late model answers are ignored
let stopper = null;

const EXAMPLE_REQUIREMENTS = `Learning outcomes | course objectives, by the end of this course
Assessment weighting | grading breakdown, how you are graded
Late submission policy | late work
Academic integrity | plagiarism, cheating
Accessibility and disability support | accommodations
Instructor contact details | email, office hours
Weekly schedule | course calendar
Required reading | textbook, set text
Attendance policy | attendance`;

const EXAMPLE_SYLLABUS = `BIO 101: Cells and Life (fictional example course)

Instructor
Dr. A. Example. Email: a.example@example.edu
Office hours: Tuesday 2-4 pm, Room 12.

Course objectives
By the end of this course you will be able to describe cell structure and explain how cells divide.

How you are graded
Quizzes 20%, laboratory reports 30%, final examination 50%.

Deadlines
Work handed in late loses 10% per day. Extensions must be requested before the deadline.

Honesty in your work
Copying another person's work or using it without credit is plagiarism and will be reported.

Set text
Introduction to Cells (fictional textbook), chapters 1 to 8.

Attendance
Attendance is not graded.`;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text; // never innerHTML: document text stays text
  if (className) node.className = className;
  return node;
}

// The passage with the matched words marked.
function highlight(text, words) {
  const quote = element('blockquote');
  const roots = new Set(words.map((w) => SyllabusAudit.key(w).trim()));
  for (const part of text.split(/([\p{L}\p{M}\p{N}]+)/u)) {
    quote.append(part && roots.has(SyllabusAudit.key(part).trim()) ? element('mark', part) : part);
  }
  return quote;
}

function renderSummary() {
  const count = (status) => results.filter((r) => r.status === status).length;
  const reviewed = decisions.filter((d) => d !== DECISIONS[0]).length;
  $('summary').textContent =
    `${count('phrase')} phrase found, ${count('words')} similar words only, ${count('none')} not found. ` +
    `You have decided ${reviewed} of ${requirements.length}.`;
}

function evidence(i) {
  const r = results[i];
  const box = element('div');
  if (r.status === 'none') {
    box.append(element('p', 'Not found in the text you gave. It may be worded differently, so check before you decide.'));
  } else {
    const p = passages[r.index];
    const why = r.status === 'phrase' ? `Matched the phrase "${r.phrase}"` : `Matched the words "${r.matched.join('", "')}"`;
    const missing = r.status === 'words' && r.missing.length ? `; did not find "${r.missing.join('", "')}" there` : '';
    box.append(element('p', `${why}${missing}. Line ${p.line}:`, 'why'));
    box.append(highlight(p.text, r.status === 'phrase' ? r.phrase.split(/\s+/) : r.matched));
    if (r.caution) box.append(element('p', 'Read carefully: this passage contains "not", "no", "without" or "to be announced".', 'caution'));
    if (r.also.length) box.append(element('p', `Also see line ${r.also.join(', ')}.`, 'why'));
  }
  return box;
}

function renderResults() {
  $('results').replaceChildren(...requirements.map((requirement, i) => {
    const li = element('li');
    const title = element('h3', `${requirement.id}. ${requirement.name} `);
    title.append(element('span', SyllabusAudit.LABELS[results[i].status], `badge ${results[i].status}`));
    li.append(title, evidence(i));
    if (opinions[i]) li.append(element('p', opinions[i], 'opinion'));

    const decisionLabel = element('label', `Your decision for ${requirement.id}`);
    const select = element('select');
    select.append(...DECISIONS.map((d) => new Option(d, d)));
    select.value = decisions[i];
    select.addEventListener('change', () => {
      decisions[i] = select.value;
      renderSummary();
    });
    decisionLabel.append(select);
    const noteLabel = element('label', `Note for ${requirement.id}`);
    const note = element('input');
    note.type = 'text';
    note.value = notes[i];
    note.addEventListener('input', () => (notes[i] = note.value));
    noteLabel.append(note);
    li.append(decisionLabel, noteLabel);
    return li;
  }));
}

function stale(message) {
  version += 1;
  if (stopper) stopper.abort();
  $('report').hidden = true;
  $('status').textContent = message;
}

function run() {
  stale('');
  requirements = SyllabusAudit.parseRequirements($('requirements').value);
  passages = SyllabusAudit.passages($('syllabus').value);
  if (!requirements.length || !passages.length) {
    $('status').textContent = 'Add at least one requirement and the syllabus text.';
    return;
  }
  results = SyllabusAudit.audit(requirements, passages);
  decisions = requirements.map(() => DECISIONS[0]);
  notes = requirements.map(() => '');
  opinions = [];
  $('report').hidden = false;
  $('status').textContent = `Checked ${requirements.length} requirements against the whole text. The report is below.`;
  renderSummary();
  renderResults();
}

$('check').addEventListener('click', run);
$('example').addEventListener('click', () => {
  $('requirements').value = EXAMPLE_REQUIREMENTS;
  $('syllabus').value = EXAMPLE_SYLLABUS;
  run();
});

// Edited text makes the old report wrong, so hide it until it is checked again.
const changed = () => stale('Press "Check syllabus" to update. Your decisions and notes will be cleared.');
for (const id of ['requirements', 'syllabus']) {
  $(id).addEventListener('input', changed);
  $(`${id}-file`).addEventListener('change', async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    if (!/\.(txt|md)$/i.test(file.name) || file.size > 1e6) {
      $('status').textContent = 'Choose a .txt or .md file under 1 MB. For Word or PDF files, copy the text and paste it.';
      return;
    }
    $(id).value = await file.text();
    changed();
  });
}

$('csv').addEventListener('click', () => {
  const rows = requirements.map((r, i) => {
    const found = results[i];
    const p = found.index === null ? null : passages[found.index];
    return [r.id, r.name, SyllabusAudit.LABELS[found.status], p ? p.line : '', p ? p.text : '', opinions[i] || '', decisions[i], notes[i]];
  });
  const csv = SyllabusAudit.toCsv([['ID', 'Requirement', 'Search result', 'Line', 'Passage', 'Local model', 'Reviewer decision', 'Reviewer note'], ...rows]);
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv' }));
  const link = element('a');
  link.href = url;
  link.download = 'syllabus-audit.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('print').addEventListener('click', () => window.print());

$('connect').addEventListener('click', async () => {
  $('ai-status').textContent = 'Looking for Ollama…';
  try {
    const models = await LocalAI.listModels();
    $('model').replaceChildren(...models.map((name) => new Option(name, name)));
    $('model').disabled = $('ask').disabled = !models.length;
    $('ai-status').textContent = models.length ? `Found ${models.length} local model(s). Choose a text model, not an embedding model.` : 'Ollama is running but has no local model.';
  } catch {
    $('ai-status').textContent = 'Could not reach Ollama. Check that it is running and that this page is allowed to connect (see the README).';
  }
});

$('ask').addEventListener('click', async () => {
  const asked = version;
  const todo = results.map((r, i) => (r.status === 'phrase' ? -1 : i)).filter((i) => i >= 0);
  if (!todo.length) {
    $('ai-status').textContent = 'Every requirement already has a phrase match.';
    return;
  }
  stopper = new AbortController();
  $('ask').disabled = true;
  $('stop').disabled = false;
  try {
    for (const [n, i] of todo.entries()) {
      $('ai-status').textContent = `Asking about ${requirements[i].id} (${n + 1} of ${todo.length})…`;
      const answer = await LocalAI.ask($('model').value, requirements[i], passages, { signal: stopper.signal });
      if (asked !== version) break;
      if (answer.found) opinions[i] = `Local model suggests line ${passages[answer.index].line}: "${answer.quote}"`;
      else if (answer.unverified) opinions[i] = 'Local model claimed a match, but its quote is not in the syllabus, so it was rejected.';
      else opinions[i] = 'Local model did not find it either.';
      renderResults();
    }
    if (asked === version) $('ai-status').textContent = 'Done. The model can be wrong in both directions. You decide.';
  } catch {
    $('ai-status').textContent = stopper.signal.aborted ? 'Stopped.' : 'The request failed. Check that you chose a text model and that Ollama is running.';
  }
  $('ask').disabled = false;
  $('stop').disabled = true;
});
$('stop').addEventListener('click', () => stopper && stopper.abort());
