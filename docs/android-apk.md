# 安卓 APK 封装清单（Capacitor 路线）

> 状态：**工具链已装、脚手架已打通，debug APK 已构建**（2026-12-12）。工具链在 `D:\\Tools\\jdk-21`（Microsoft OpenJDK 21.0.13.1）、`D:\\Tools\\android-sdk`（platforms 35/36、build-tools 35/36/37、platform-tools 37）、`D:\\Tools\\gradle-home`（含国内镜像 init.gradle）；用户级 JAVA_HOME/ANDROID_HOME 已设。Capacitor 9：appId=`com.ruzhcards.app`（数字开头段的备选 ID 被 Capacitor 校验拒绝）、compileSdk/targetSdk 36（androidx core 降至 1.17.1 适配稳定 SDK 通道）。首个 debug 包：`android/app/build/outputs/apk/debug/app-debug.apk`（5.5MB，badging 核验通过；versionName 仍 1.0，待与 web 版本同步脚本一起改）。MuMu 模拟器（900×1600 实例、横屏密度 240，CSS≈1067×600）实测通过：安装/启动/选书→模块→单词导航、显示释义、四档评分写入进度（已掌握计数更新）均正常；横屏矮高度卡面重叠问题已在网页端 2.9.36 修复（短高度阈值 520→640 改整页滚动），APK 重打包复装验证。下载页 Android 卡已接 Release 固定名下载（`RuZhCards-Android.apk`，测试版/调试签名，2.9.39 起随版附件），正式签名版生成后再替换附件并接入自动发布。
> 路线与现有桌面壳一致：Windows=WinForms+WebView2、macOS=Electron，安卓用 Capacitor(WebView) 封装同一份网页资源。

## 1. 环境（一次性，约需 3–5 GB 磁盘，本机 C/D 盘空间充足）

- JDK 21（Temurin）：`winget install EclipseAdoptium.Temurin.21.JDK` 或 Adoptium 安装包；
- Android cmdline-tools：下载后 `sdkmanager "platforms;android-35" "build-tools;35.0.0" "platform-tools"`，设 `ANDROID_HOME`；
- Node（已有 v24）。
- Android Studio 可选（要模拟器时才需要；命令行构建只依赖 JDK+SDK）。

## 2. 脚手架

```powershell
npm i @capacitor/core @capacitor/cli @capacitor/android
npx cap init "俄汉记忆卡" com.ruzhcards.app --web-dir=android-www
npx cap add android
```

- `capacitor.config.ts`：appId=`com.ruzhcards.app`、appName=`俄汉记忆卡`、webDir 指向 staging 目录；
- staging 准备脚本仿 `mac/prepare.mjs`：从仓库根目录拷网页文件（html/css/js/data/icons 等），**排除** `sources/*.pdf`（10MB，应用内链接改指线上，见下）与 `app-desktop/dist` 等构建产物；
- 图标/启动图：由现有 `icons/icon-512.png`（再补 1024）派生各密度 mipmap 与 adaptive icon（前景+纯色背景）、启动页图。

## 3. 本项目适配点

- **来源识别**：`texts.js`/`app.js` 的 `isAppShell()` 增加 Capacitor 识别（`window.Capacitor?.isNativePlatform()`），使课文 PDF 链接指向线上 GitHub Pages（与桌面端现有逻辑一致）；
- **导入导出**：页内 `<input type=file>` 与下载在 WebView 里需接 Capacitor Filesystem/Share 插件（导出备份写文件后拉起系统分享）；先验最小路径（浏览器下载兜底）再补插件；
- **实体返回键**：默认行为（最小化/退出）先行验证；如需拦截（弹窗先关、模块内回退）后续加 `backButton` 监听；
- **安全区与键盘**：viewport 加 `viewport-fit=cover`，页眉/底栏加 `env(safe-area-inset-*)` 内边距；真机验搜索框聚焦时页面上滚与键盘遮挡；
- **存储**：WebView 的 localStorage 独立于手机浏览器（与桌面端同理），迁移靠应用内「导出备份 → 导入备份」；
- **更新策略（推荐捆绑式）**：APK 内置一份网页资源（同桌面 www 同步逻辑），内容更新随新版 APK；壳内「检查更新」复用现有 update.json 比对后提示下载新 APK。远程加载式（直开线上页）可作备选但离线首开不可靠，不推荐。

## 4. 签名

- 一次性生成 release keystore：`keytool -genkeypair -keystore release.keystore -alias ruzhcards -keyalg RSA -keysize 2048 -validity 9125`；
- **keystore 与密码必须妥善备份（建议两处离线保存）**——丢失即无法覆盖升级老应用，用户只能卸载重装（本地进度丢失）；
- CI 里以 secrets 注入（base64 编码的 keystore + 密码），仓库不存明文。

## 5. 构建与版本同步

- debug 侧载包：`./gradlew assembleDebug`（自动调试签名，先行验证）；
- release：`assembleRelease` 出 APK（侧载）、`bundleRelease` 出 AAB（上架）；
- 版本号同步脚本仿 mac `prepare.mjs`：构建前把 web 的 current 版本写入 `android/app/build.gradle` 的 versionName，versionCode 用整数递增（建议 `29000 + 小版号*100 + 补丁号`，如 2.9.34→2934 规则见脚本）；
- CI：GitHub Actions（ubuntu）setup-java(temurin21) + setup-android → npm ci → cap sync → gradle 签名构建 → 产物传 Release。

## 6. 测试（模拟器 + 至少 1 台真机）

- 冷启动离线可用（飞行模式打开不白屏）、首页直达默认课本设置生效；
- 导入/导出备份文件选择器可用、返回键行为符合预期；
- 横竖屏切换不丢状态、安全区（刘海挖孔屏）页眉不被遮、系统字号放大 125% 不溢出；
- 课文 PDF 链接在线打开、搜索聚焦键盘不遮输入框；
- 核心链路冒烟：选书→模块→背卡评分→重开进度保留（可用既有 86 项思路在 WebView 内抽测）。

## 7. 分发

- **侧载（先行，零成本）**：APK 作为 Release 附件（固定名 `RuZhCards-Android.apk` 供下载页 latest 链接），下载页 Android 卡按钮改真实下载；
- **Google Play（可选，$25 一次性）**：需隐私政策页（GitHub Pages 新增一页说明“数据仅存本地、不收集”）、数据安全表、手机/平板截图、feature graphic(1024×500)、内容分级问卷；新应用 targetSdk 需达标（≥35），审核数天。

## 8. 工作量粗估

环境安装半天内；脚手架+适配约 1 天；签名与 CI 打通半天；真机回归半天。正式上架资料另计（Play 审核另需数天）。
多端进度同步（账号/后端）不在本清单内，属更大工程，需单独立项。
