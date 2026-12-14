#!/usr/bin/env node
/* 安卓正式签名版构建：prepare(版本戳) → cap sync → assembleRelease（release keystore 签名）
   → 校验签名 → 覆盖 download/RuZhCards-Android.apk（同源下载）→ 推仓库 → 挂到对应 Release 附件。
   签名材料在 D:/Tools/ruzhcards-signing.txt（KEY=VALUE，含密码；勿入仓库，须双备份）。
   缺 keystore 时以退出码 2 结束（auto-publish 钩子会非致命跳过）。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SIGN_FILE = 'D:/Tools/ruzhcards-signing.txt';
const log = (s) => console.log('[android-release] ' + s);

function readSigning() {
  const out = {};
  try {
    for (const line of fs.readFileSync(SIGN_FILE, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^(RUZH_[A-Z_]+)=(.*)$/);
      if (m) out[m[1]] = m[2].trim();
    }
  } catch {}
  return out;
}

let sign = {};
if (process.env.RUZH_STORE_PASS) {
  // CI 模式：密钥经环境变量/Secrets 注入（RUZH_KEYSTORE_B64 为 keystore 的 base64）
  sign.RUZH_STORE_PASS = process.env.RUZH_STORE_PASS;
  sign.RUZH_KEY_PASS = process.env.RUZH_KEY_PASS || process.env.RUZH_STORE_PASS;
  sign.RUZH_ALIAS = process.env.RUZH_ALIAS || 'ruzhcards';
  if (process.env.RUZH_KEYSTORE_B64) {
    const ksPath = path.join(os.tmpdir(), 'ruzhcards-release.keystore');
    fs.writeFileSync(ksPath, Buffer.from(process.env.RUZH_KEYSTORE_B64, 'base64'));
    sign.RUZH_KEYSTORE = ksPath;
  } else if (process.env.RUZH_KEYSTORE) {
    sign.RUZH_KEYSTORE = process.env.RUZH_KEYSTORE;
  }
} else {
  sign = readSigning();
}
const keystore = sign.RUZH_KEYSTORE || 'D:/Tools/ruzhcards-release.keystore';
if (!fs.existsSync(keystore) || !sign.RUZH_STORE_PASS) {
  console.error('[android-release] 缺少签名材料（' + SIGN_FILE + '），跳过正式 APK 构建');
  process.exit(2);
}

const env = {
  ...process.env,
  JAVA_HOME: process.env.JAVA_HOME || 'D:/Tools/jdk-21',
  ANDROID_HOME: process.env.ANDROID_HOME || 'D:/Tools/android-sdk',
  GRADLE_USER_HOME: process.env.GRADLE_USER_HOME || 'D:/Tools/gradle-home',
  RUZH_KEYSTORE: keystore,
  RUZH_STORE_PASS: sign.RUZH_STORE_PASS,
  RUZH_KEY_PASS: sign.RUZH_KEY_PASS || sign.RUZH_STORE_PASS,
  RUZH_ALIAS: sign.RUZH_ALIAS || 'ruzhcards',
};
const run = (cmd, opts = {}) => execSync(cmd, { cwd: ROOT, env, stdio: 'inherit', shell: true, ...opts });

run('node scripts/prepare-android.mjs');
run('npx cap sync android');
run('.\\gradlew.bat assembleRelease --console=plain', { cwd: path.join(ROOT, 'android') });

const relDir = path.join(ROOT, 'android/app/build/outputs/apk/release');
const apk = path.join(relDir, 'app-release.apk');
if (!fs.existsSync(apk)) { console.error('[android-release] 未生成 app-release.apk'); process.exit(3); }

// 签名校验（取已装 build-tools 中版本最高者）
const btRoot = 'D:/Tools/android-sdk/build-tools';
const btLatest = fs.readdirSync(btRoot).sort().pop();
try {
  const verify = execSync(`"${btRoot}/${btLatest}/apksigner.bat" verify --print-certs "${apk}"`, { env, shell: true, encoding: 'utf8' });
  log('签名校验通过：' + verify.split(/\r?\n/).find((l) => /Signer #1 certificate DN|SHA-256/.test(l))?.trim());
} catch (e) {
  console.error('[android-release] 签名校验失败：' + String(e.stdout || e.message).slice(-300));
  process.exit(4);
}

const verSrc = fs.readFileSync(path.join(ROOT, 'data/versions.js'), 'utf8');
const ver = (verSrc.match(/"current"\s*:\s*"([\d.]+)"/) || [])[1] || 'unknown';
const stableDest = path.join(ROOT, 'download/RuZhCards-Android.apk');
const verDest = path.join(relDir, 'RuZhCards-Android-' + ver + '.apk');
fs.mkdirSync(path.join(ROOT, 'download'), { recursive: true });
fs.copyFileSync(apk, stableDest);
fs.copyFileSync(apk, verDest);
const sha = crypto.createHash('sha256').update(fs.readFileSync(stableDest)).digest('hex');
log('APK v' + ver + ' 大小 ' + (fs.statSync(stableDest).size / 1024 / 1024).toFixed(1) + 'MB sha256 ' + sha);

run(`node scripts/gh-publish.mjs "release: 安卓签名APK v${ver}"`);
try {
  run(`gh release view v${ver} --repo 879745uhjun/ru-zh-cards`);
  run(`gh release upload v${ver} "${stableDest}" "${verDest}" --repo 879745uhjun/ru-zh-cards --clobber`);
  log('Release v' + ver + ' 附件已更新');
} catch {
  log('Release v' + ver + ' 不存在，跳过附件上传（同源 download/ 已更新）');
}
log('done');
