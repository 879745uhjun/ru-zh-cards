# macOS 桌面版（Electron 外壳）

Windows 那边是 WinForms + WebView2；macOS 这边用 **Electron** 包同一份网页资源，界面和应用端一致（左快捷栏 / 专注模式 / 固定一屏 / 全屏）。

## 结构

```
mac/
  main.js          主进程：把 www 目录挂到 app://ruzh/，开窗口、F11 全屏
  prepare.mjs      把仓库根目录的网页资源拷进 mac/www（打包前必须跑）
  package.json     electron-builder 配置（dmg + zip，arm64/x64）
  www/             生成的，不进仓库
.github/workflows/mac-build.yml   GitHub Actions：在 macos-14 上打出 dmg
```

## 本地构建（需要一台 Mac）

```bash
cd mac
npm install
npm start          # 开发预览（会先 prepare 再启动）
npm run dist       # 产出 dist/*.dmg 和 dist/*.zip
```

## CI 构建（不需要 Mac）

- 手动：Actions → **build-mac** → Run workflow
- 自动：推一个 `v*` 标签，构建产物会自动附到同名 Release 上

产物在 Actions 的 Artifacts 里（`ruzhcards-mac`），里面有 `*.dmg` 与 `*.zip`。

## 签名与公证（决定：暂不做）

**2026-12-08 决定：小范围使用，先不签名、不公证。**

原因：签名要 Apple Developer Program（$99/年）+ 证书 + CI 接 secrets；这个项目目前只在小范围使用，不值得。

影响与做法（2026-12-08 修正：下载后提示「已损坏」的问题）：

- 构建时给 `.app` 做 **ad-hoc 签名**（`codesign --force --deep --sign -`，见 `mac/afterPack.js`），
  并关闭 `hardenedRuntime`（未签名的 hardened 包会被 macOS 直接判「已损坏」）。
- 用户第一次打开：**右键点 App →「打开」→ 再点「打开」**；如果仍提示「已损坏」，在终端执行一次：
  `xattr -cr /Applications/俄汉记忆卡.app`
- 也可以先执行 `xattr -dr com.apple.quarantine <下载的 .dmg 或 .app>` 再去打开。
- Mac 版**默认关闭 electron-updater**（`main.js` 里由 `RUZH_UPDATER=1` 才启用）：未签名包自更新会破坏签名，
  下次启动就「已损坏」；换版走「下载新 dmg 覆盖安装」。

以后要公开分发（给不认识的人下载）再回来做签名：见下面原来的步骤。

要正式分发，在仓库 Secrets 里配：

| Secret | 说明 |
|---|---|
| `CSC_LINK` | `.p12` 证书的 base64 或路径 |
| `CSC_KEY_PASSWORD` | 证书密码 |
| `APPLE_ID` / `APPLE_APP_SPECIFIC_PASSWORD` / `APPLE_TEAM_ID` | 公证（notarize）用 |

配好后把 workflow 里的 `CSC_IDENTITY_AUTO_DISCOVERY: 'false'` 去掉，并在 `mac/package.json` 的 `build.mac` 里加 `"notarize": true`。

## 自动更新（已接 electron-updater）

- 应用启动 4 秒后静默检查一次，菜单「文件 → 检查更新…」可手动检查
- 走 GitHub Releases：`mac/package.json` 里 `build.publish` 指向 `879745uhjun/ru-zh-cards`
- **Release 里必须有 `latest-mac.yml`**（electron-updater 靠它比对版本），以及 `*.zip` 和 `*.blockmap`
- 流程：发现新版本 → 弹窗问是否下载 → 下载中窗口进度条 → 下完问是否重启安装
- 注意：`latest-mac.yml` 里的版本号来自 `mac/package.json`，而它由 `prepare.mjs` 从 `data/versions.js` 同步，所以**每次发版必须先跑 `prepare.mjs` 再打包**

## 已知限制

- **未签名**：见上一节，自动更新在未签名包上可能被 Gatekeeper 拦；小范围使用可接受，出问题就手动换 dmg。
- **包体积**：Electron 会带一个 Chromium，dmg 大约 80–100 MB（Windows 版只有 9.5 MB）。
- **两套外壳**：Windows（WinForms）和 macOS（Electron）各有一套更新/打包逻辑，改界面只在网页资源里改，两边都受益。

## 本地跑 browser smoke 测试

```bash
npm install playwright --prefix /d/tmp/pw          # 任意临时目录装一份即可
NODE_PATH=/d/tmp/pw/node_modules   PW_EXECUTABLE="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"   node tests/browser-smoke.js
```

用本机 Edge 跑，不用额外下 Chromium；当前 42 项全 PASS。
