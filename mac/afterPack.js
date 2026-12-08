// electron-builder afterPack 钩子：
// 没有 Apple 开发者证书时，至少给 .app 做 ad-hoc 签名（codesign --sign -）。
// 这样 macOS 的提示是「无法验证开发者」（可右键→打开），而不是「已损坏」。
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const appName = context.packager.appInfo.productFilename; // 例如 俄汉记忆卡
  const appPath = path.join(context.appOutDir, appName + '.app');
  console.log('[afterPack] ad-hoc sign:', appPath);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' });
  // 顺带验证签名
  execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], { stdio: 'inherit' });
};
