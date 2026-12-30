// SyllabusAudit: look for each requirement in a syllabus and show where it was found.
(function (root) {
  'use strict';

  // Words that appear in almost any requirement, so they prove nothing.
  const IGNORE = new Set(
    ('a an the and or of to in on for with is are be by as at from that this these those it its their how what which when who ' +
      'will should must can may has have there all any each course syllabus module include included includes including ' +
      'statement state stated clear clearly provide provided section information').split(' '),
  );

  // A very light stemmer, so "objectives" matches "objective".
  const stem = (word) =>
    word.replace(/ies$/, 'y').replace(/(ss)es$/, '$1').replace(/([^s])s$/, '$1').replace(/(.{4,})(?:ing|ed)$/, '$1').replace(/(.{3,})e$/, '$1');

  const tokens = (text) => text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  // Padded with spaces so that a phrase only matches whole words.
  const key = (text) => ` ${tokens(text).map(stem).join(' ')} `;

  // One requirement per line: "Office hours | consultation hours, drop-in". Lines starting with # are comments.
  function parseRequirements(text) {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const [main, ...rest] = line.split('|');
        return {
          name: main.replace(/^\s*(?:[-*•]|\d{1,3}[.)])\s+/, '').trim(),
          phrases: rest.join(',').split(',').map((p) => p.trim()).filter((p) => tokens(p).length),
        };
      })
      .filter((r) => r.name)
      .map((r, i) => ({ id: `R${i + 1}`, ...r }));
  }

  const isHeading = (line) =>
    /^#{1,6}\s/.test(line) ||
    (line.length <= 60 && !/^[-*•|]/.test(line) && !/[.!?,;%]$/.test(line) && !/:\s+\S/.test(line) && line.split(/\s+/).length <= 7);

  // Split a long string at spaces, so that no passage is too big to read or to give to a model.
  function pieces(text, max) {
    const out = [];
    let rest = text;
    while (rest.length > max) {
      const space = rest.lastIndexOf(' ', max);
      const cut = space > max / 2 ? space : max;
      out.push(rest.slice(0, cut));
      rest = rest.slice(cut).trim();
    }
    out.push(rest);
    return out;
  }

  // A passage is a paragraph together with the heading above it. Nothing is dropped.
  function passages(text, max = 900) {
    const out = [];
    let current = null;
    let headings = [];
    const flush = () => {
      if (current) out.push(current);
      current = null;
    };
    text.split(/\r?\n/).forEach((raw, i) => {
      const line = raw.trim();
      if (!line) return flush();
      if (isHeading(line)) {
        flush();
        headings.push({ text: line, line: i + 1 });
        return undefined;
      }
      for (const part of pieces(line, max)) {
        if (current && current.text.length + part.length > max) flush();
        if (current) current.text += `\n${part}`;
        else {
          current = { line: headings[0] ? headings[0].line : i + 1, text: [...headings.map((h) => h.text), part].join('\n') };
          headings = [];
        }
      }
      return undefined;
    });
    flush();
    if (headings.length) out.push({ line: headings[0].line, text: headings.map((h) => h.text).join('\n') });
    return out;
  }

  const CAUTION = /\b(no|not|never|without|none|tbc|tbd|tba|to be (announced|confirmed|decided|added))\b|n['’]t\b/i;

  // status: "phrase" (a listed phrase or the whole requirement appears), "words" (some words appear), "none".
  function find(requirement, list) {
    const keys = list.map((p) => key(p.text));
    const written = new Map(tokens(requirement.name).filter((w) => !IGNORE.has(w) && w.length > 1).map((w) => [stem(w), w]));
    const wanted = [...written.keys()];
    // A word found in fewer passages says more about where the requirement is.
    const weight = new Map(wanted.map((w) => [w, Math.log(1 + list.length / (1 + keys.filter((k) => k.includes(` ${w} `)).length))]));
    const total = wanted.reduce((sum, w) => sum + weight.get(w), 0);

    const rows = keys.map((k, index) => {
      const matched = wanted.filter((w) => k.includes(` ${w} `));
      const phrase = [requirement.name, ...requirement.phrases].find((p) => k.includes(key(p)));
      const score = total ? matched.reduce((sum, w) => sum + weight.get(w), 0) / total : 0;
      return { index, matched, phrase, score };
    });

    const byScore = (a, b) => b.score - a.score || a.index - b.index;
    const phraseRows = rows.filter((r) => r.phrase).sort(byScore);
    const wordRows = rows.filter((r) => r.matched.length >= Math.min(2, wanted.length) && r.score >= 0.5).sort(byScore);
    const hits = phraseRows.length ? phraseRows : wordRows;
    const best = hits[0];
    if (!best) return { status: 'none', index: null, phrase: '', matched: [], missing: [...written.values()], also: [], caution: false };

    return {
      status: phraseRows.length ? 'phrase' : 'words',
      index: best.index,
      phrase: best.phrase || '',
      matched: best.matched.map((w) => written.get(w)),
      missing: wanted.filter((w) => !best.matched.includes(w)).map((w) => written.get(w)),
      also: hits.slice(1, 4).map((r) => list[r.index].line),
      caution: CAUTION.test(list[best.index].text),
    };
  }

  const audit = (requirements, list) => requirements.map((r) => find(r, list));

  const LABELS = { phrase: 'Phrase found', words: 'Similar words only', none: 'Not found' };

  // Cells that could run as spreadsheet formulas are quoted as text.
  function toCsv(table) {
    const cell = (value) => {
      const text = String(value ?? '');
      return `"${(/^\s*[=+\-@]|^[\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
    };
    return table.map((line) => line.map(cell).join(',')).join('\r\n');
  }

  const api = { parseRequirements, passages, find, audit, toCsv, key, LABELS };
  if (typeof module !== 'undefined') module.exports = api;
  else root.SyllabusAudit = api;
})(this);
