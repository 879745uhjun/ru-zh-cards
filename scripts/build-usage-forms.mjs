#!/usr/bin/env node
// Build data/usage-forms.js: word forms used in phrase cards -> dictionary lemma,
// part of speech, and (for verbs) both aspects. Content comes from korpus
// lexicon/lexemes.jsonl + shared/lemmas.tsv; run it after phrase data changes:
//   node scripts/build-usage-forms.mjs --korpus ../korpus/extracted
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argK = (() => { const i = process.argv.indexOf('--korpus'); return i >= 0 ? process.argv[i + 1] : process.env.KORPUS_DIR; })();
const candidates = [argK, path.resolve(root, '..', 'korpus', 'extracted'), path.resolve(root, '..', 'korpus')].filter(Boolean);
const korpus = candidates.find(p => fs.existsSync(path.join(p, 'content', 'lexicon', 'lexemes.jsonl')));
if (!korpus) { console.error('找不到 korpus 目录，请用 --korpus 指定（需含 content/lexicon/lexemes.jsonl）'); process.exit(2); }

const acute = /[\u0300\u0301]/g;
const norm = (s) => String(s == null ? '' : s).replace(/\[([^\]]+)\]/g, '$1').replace(acute, '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

// 1. Collect every word token used in phrase cards.
const decks = [];
for (const file of fs.readdirSync(path.join(root, 'data')).sort()) {
  if (!/^(lesson\d+|b2lesson\d+|deck)\.js$/.test(file)) continue;
  const src = fs.readFileSync(path.join(root, 'data', file), 'utf8');
  const m = src.match(/window\.(RU_ZH_[A-Z0-9_]+)\s*=/);
  if (!m) continue;
  const w = {};
  try { vm.runInNewContext(src, { window: w }); } catch (e) { continue; }
  const deck = w[m[1]];
  if (deck && Array.isArray(deck.cards)) decks.push({ file, cards: deck.cards });
}
const needed = new Set();
const wordRe = /(?:[А-Яа-яЁёA-Za-z0-9]|\[[А-Яа-яЁё]\])+(?:[-–—](?:[А-Яа-яЁёA-Za-z0-9]|\[[А-Яа-яЁё]\])+)*/g;
for (const deck of decks) for (const card of deck.cards) {
  let m;
  while ((m = wordRe.exec(String(card.ru || '')))) {
    const k = norm(m[0]);
    if (k && /[а-я]/.test(k)) needed.add(k);
  }
}

// 2. Read lexicon.
const posKeep = new Set(['NOUN', 'ADJ', 'VERB', 'PRON', 'NUM', 'PROPN', 'DET']);
const lex = [];
for (const line of fs.readFileSync(path.join(korpus, 'content', 'lexicon', 'lexemes.jsonl'), 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const x = JSON.parse(line);
  if (!posKeep.has(x.pos) || !x.ru) continue;
  let zh = '';
  for (const s of x.senses || []) { if (s && s.zh) { zh = s.zh; break; } }
  lex.push({ id: x.id, ru: x.ru, pos: x.pos, aspect: x.aspect || '', partner: x.partner || '', zh, forms: x.forms || {} });
}
const lemmaNorm = new Map();
for (const x of lex) {
  const k = norm(x.ru);
  if (!lemmaNorm.has(k)) lemmaNorm.set(k, []);
  lemmaNorm.get(k).push(x);
}

// Fill missing verb partner with a verb whose partner points back to it (e.g. учить <- научить).
const verbByLemma = new Map();
for (const x of lex) if (x.pos === 'VERB') verbByLemma.set(norm(x.ru), x);
for (const x of lex) {
  if (x.pos !== 'VERB' || x.partner) continue;
  const mine = norm(x.ru);
  let found = null;
  for (const y of lex) {
    if (y.pos !== 'VERB' || !y.partner || norm(y.partner) !== mine) continue;
    if (y.aspect && x.aspect && y.aspect === x.aspect) continue;
    if (!found || (y.aspect && x.aspect && y.aspect !== x.aspect)) found = y;
  }
  if (found) x.partner = found.ru;
}
// Common verbs whose dictionary has no separate aspect partner: leave empty and say so in UI.
const aspectOverrides = { 'полистать': 'листа́ть' };

// 3. Index forms for needed keys only.
const forms = {};
const makeEntry = (x) => {
  const e = { lemma: x.ru, pos: x.pos };
  if (x.pos === 'VERB') {
    e.aspect = x.aspect || '';
    if (x.partner || aspectOverrides[norm(x.ru)]) e.partner = aspectOverrides[norm(x.ru)] || x.partner;
  }
  if (x.zh) e.zh = x.zh.length > 36 ? x.zh.slice(0, 35) + '…' : x.zh;
  return e;
};
const addForm = (key, x) => {
  if (!needed.has(key)) return;
  const list = forms[key] || (forms[key] = []);
  const e = makeEntry(x);
  if (!list.some(y => y.lemma === e.lemma && y.pos === e.pos)) list.push(e);
};
for (const x of lex) {
  addForm(norm(x.ru), x);
  for (const v of Object.values(x.forms)) {
    if (typeof v !== 'string') continue;
    for (const part of v.split('/')) {
      const k = norm(part);
      if (k) addForm(k, x);
    }
  }
}

// 4. Fallback from shared/lemmas.tsv (more inflected forms).
const lemmasFile = path.join(korpus, 'content', 'shared', 'lemmas.tsv');
if (fs.existsSync(lemmasFile)) {
  for (const line of fs.readFileSync(lemmasFile, 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [form, lemma] = line.split('\t');
    const k = norm(form);
    if (!needed.has(k) || forms[k]) continue;
    const target = lemmaNorm.get(norm(lemma));
    if (target && target.length) {
      const x = target[0];
      addForm(k, x);
    }
  }
}

// 5. A few words absent from the lexicon / lemmas table (names, placeholders, participles).
const extra = {
  'волге': { lemma: 'Во́лга', pos: 'PROPN', zh: '伏尔加河' },
  'петру': { lemma: 'Пётр', pos: 'PROPN', zh: '彼得（人名）' },
  'саша': { lemma: 'Са́ша', pos: 'PROPN', zh: '萨沙（人名）' },
  'миша': { lemma: 'Ми́ша', pos: 'PROPN', zh: '米沙（人名）' },
  'кому-чему': { lemma: 'кто-что', pos: 'PRON', zh: '谁；什么（代词模板）' },
  'кого-что': { lemma: 'кто-что', pos: 'PRON', zh: '谁；什么（代词模板）' },
  'кем-чем': { lemma: 'кто-что', pos: 'PRON', zh: '谁；什么（代词模板）' },
  'изучаемого': { lemma: 'изуча́ть', pos: 'VERB', aspect: 'ipf', partner: 'изучи́ть', zh: '学习，研究（现在时被动形动词）' },
  'изучаемом': { lemma: 'изуча́ть', pos: 'VERB', aspect: 'ipf', partner: 'изучи́ть', zh: '学习，研究（现在时被动形动词）' },
  'весь': { lemma: 'ве́сь', pos: 'PRON', zh: '整个，全部' },
  'всеми': { lemma: 'ве́сь', pos: 'PRON', zh: '整个，全部' },
  'всех': { lemma: 'ве́сь', pos: 'PRON', zh: '整个，全部' },
  'таким': { lemma: 'тако́й', pos: 'PRON', zh: '这样的，那样的' },
  'дневном': { lemma: 'дневно́й', pos: 'ADJ', zh: '白天的，一日的' }
};
for (const [k, e] of Object.entries(extra)) if (needed.has(k) && !forms[k]) forms[k] = [e];

// 6. Report unresolved inflectable tokens? Just report all residual tokens for review.
const missing = [...needed].filter(k => !forms[k] && /[а-я]/.test(k));
const out = {
  meta: {
    generatedAt: new Date().toISOString().slice(0, 10),
    source: 'korpus ' + path.basename(korpus),
    forms: Object.keys(forms).length,
    phraseCards: decks.reduce((s, d) => s + d.cards.length, 0)
  },
  forms
};
const output = '// Built from korpus by scripts/build-usage-forms.mjs: edit it there.\n' +
  'window.RU_ZH_USAGE_FORMS = ' + JSON.stringify(out) + ';\n';
fs.writeFileSync(path.join(root, 'data', 'usage-forms.js'), output, 'utf8');
console.log('usage-forms:', Object.keys(forms).length, 'forms for', out.meta.phraseCards, 'cards; bytes', Buffer.byteLength(output), 'unmatched needed', missing.length);
if (missing.length) console.log('unmatched sample:', missing.slice(0, 30).join(', '));
