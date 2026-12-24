#!/usr/bin/env node
// Build everything in a staging directory before replacing any installed data.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import vm from 'node:vm';
import { stripCapitalStress } from './capital-stress.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const korpus = path.resolve(process.env.KORPUS_DIR || path.join(root, '..', 'korpus'));
const searchOnly = process.argv.includes('--search-only');
const git = (...args) => execFileSync('git', args, { cwd: korpus, encoding: 'utf8' }).trim();
const revision = git('rev-parse', 'HEAD');
const lockFile = path.join(root, 'korpus.lock.json');
const lock = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
const stage = path.join(root, '.korpus-sync');
const data = path.join(root, lock.output);

function assignments(folder, name) {
  const window = {};
  const code = fs.readFileSync(path.join(folder, name + '.js'), 'utf8');
  vm.runInNewContext(code, { window }, { timeout: 5000 });
  return window;
}

function inventory(folder) {
  const lessonCards = {};
  for (const file of fs.readdirSync(folder).sort()) {
    if (!/^(deck|lesson\d+)\.js$/.test(file)) continue;
    const [deck] = Object.values(assignments(folder, file.slice(0, -3)));
    if (!deck.cards.length) throw new Error('空卡组 ' + file);
    lessonCards[file] = deck.cards.length;
  }
  const sources = assignments(folder, 'phrase-sources').RU_PHRASE_SOURCES_EXTRA;
  return { lessonCards, phraseSourceKeys: Object.keys(sources).length };
}

function texts(folder) {
  const window = {};
  for (const name of ['sources', 'extra-texts', 'texts-b1-data', 'texts-b2-data']) {
    Object.assign(window, assignments(folder, name));
  }
  delete window.RU_ZH_SOURCES; // Card references can change independently of the reading passages.
  return structuredClone(window);
}

function install(files) {
  const backup = path.join(stage, 'backup');
  fs.mkdirSync(backup);
  const installed = [];
  try {
    for (const name of files) {
      const dest = name === 'korpus.lock.json' ? lockFile : path.join(data, name);
      const prior = path.join(backup, name);
      if (fs.existsSync(dest)) fs.copyFileSync(dest, prior);
      fs.renameSync(path.join(stage, name), dest);
      installed.push({ dest, prior });
    }
  } catch (error) {
    for (const { dest, prior } of installed.reverse()) {
      if (fs.existsSync(prior)) fs.renameSync(prior, dest);
      else fs.rmSync(dest);
    }
    throw error;
  }
}

fs.mkdirSync(stage);
try {
  execFileSync('go', ['-C', 'rulint', 'run', './cmd/rulint', 'export-ru-zh-cards', stage], {
    cwd: korpus, stdio: 'inherit', env: { ...process.env, KORPUS: korpus }
  });
  if (git('rev-parse', 'HEAD') !== revision || git('status', '--porcelain', '--', 'content', 'mappings', 'rulint')) {
    throw new Error('请使用已提交的 Korpus 版本同步，确保锁文件对应实际数据。');
  }
  stripCapitalStress(stage);
  if (searchOnly && !isDeepStrictEqual(texts(stage), texts(data))) {
    throw new Error('课文已更新，请运行 npm run korpus:sync 同步全部内容。');
  }
  const files = fs.readdirSync(stage).filter(name => !searchOnly || /^(korpus-search|text-search(-b[12])?)\.js$/.test(name));
  if (!files.includes('korpus-search.js') || files.some(name => lock.ownedByRuZhCards.includes('data/' + name))) {
    throw new Error('Korpus 导出清单不匹配。');
  }
  if (!searchOnly) {
    lock.revision = revision;
    lock.inventory = inventory(stage);
  }
  lock.searchRevision = revision;
  fs.writeFileSync(path.join(stage, 'korpus.lock.json'), JSON.stringify(lock, null, 2) + '\n');
  install([...files, 'korpus.lock.json']);
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
