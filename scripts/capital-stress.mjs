/* 重音落在词首大写字母上时不标：大写本身就说明了（Это，不写 Э́то）。全大写的词例外，如 ЮНЕ́СКО。
   直接运行会处理 data/ 里的现有文件；korpus:sync 在安装前也会调用。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CAPITAL_STRESS = /(?<![А-Яа-яЁё\u0301])([А-ЯЁ])\u0301(?![А-ЯЁ])/g;

export function stripCapitalStress(folder) {
  let changed = 0;
  for (const name of fs.readdirSync(folder)) {
    if (!name.endsWith('.js') || name === 'korpus-search.js') continue;
    const file = path.join(folder, name), text = fs.readFileSync(file, 'utf8');
    const next = text.replace(CAPITAL_STRESS, (_, letter) => { changed++; return letter; });
    if (next !== text) fs.writeFileSync(file, next);
  }
  return changed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log('去掉大写重音', stripCapitalStress(fileURLToPath(new URL('../data/', import.meta.url))), '处');
}
