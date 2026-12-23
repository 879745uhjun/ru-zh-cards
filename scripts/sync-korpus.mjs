#!/usr/bin/env node
/* 从 korpus 导出 ru-zh-cards 的俄语内容数据。
   用法：KORPUS_DIR=<korpus 路径> npm run korpus:sync
   默认查找同级 ../korpus；导出只覆盖 korpus 生成的文件，versions/deploy/decks-source/text-search 不动。 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const korpus = process.env.KORPUS_DIR || path.resolve(ROOT, '..', 'korpus');
const exporter = path.join(korpus, 'tools', 'export_ru_zh_cards.py');
if (!fs.existsSync(exporter)) {
  console.error('找不到 korpus 导出脚本：' + exporter);
  console.error('请先取得 korpus 仓库，或设置 KORPUS_DIR 指向它的路径。');
  process.exit(1);
}
const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const res = spawnSync(py, [exporter, path.join(ROOT, 'data')], { cwd: korpus, stdio: 'inherit' });
process.exit(res.status == null ? 1 : res.status);
