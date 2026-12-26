# Yaka · Beta v2.20.1

离线可用的俄汉对照记忆卡。按“书 → 单元 → 卡片”组织，逐词标重音和语法，并支持查原课文/对话来源。

## 打开方式

双击 \`index.html\`，默认进入“新东方大学俄语（3）”书首页。不需要安装依赖，也不需要联网。

**桌面版**：

| 平台 | 获取方式 | 说明 |
|---|---|---|
| Windows | 下载页 / Releases 里的 Yaka-Setup.exe | 安装向导可选安装位置，装完有桌面与开始菜单快捷方式，启动后自动检查更新 |
| macOS | Releases 里的 Yaka-mac.dmg（Apple 芯片）/ Yaka-mac-intel.zip（Intel） | 未签名，首次打开需右键「打开」 |

桌面端源码：Windows 在 app-desktop/（WinForms + WebView2），macOS 在 mac/（Electron，说明见 docs/mac-build.md）。

## 页面

| 页面 | 作用 |
|---|---|
| \`index.html\` | 卡片学习模式 |
| \`book.html\` | 书首页 / 单元目录 |
| \`unit.html\` | 本课全部 |
| \`plan.html\` | 学习计划：顺序 / 复习 / 自定义 |
| \`sources.html\` | 全局来源查询 |
| \`changelog.html\` | 更新日志 |
| download.html | 下载桌面版（Windows 安装包 / macOS dmg） |

## 当前内容

- 8 个单元，360 张卡
- 第 1 课 57 张
- 第 2 课 27 张
- 第 3 课 51 张
- 第 4 课 50 张
- 第 5 课 41 张
- 第 6 课 45 张
- 第 7 课 46 张
- 第 8 课 43 张

## 功能

- 三种对照模式：对照 / 俄 → 汉 / 汉 → 俄
- 学习模式：点击单词才显示该词语法
- 卡片固定高度，翻页不跳动
- 编辑权限开关，默认关闭
- 顶部固定快捷栏：上一级、上一页、下一页、书首页、整课、计划、来源、日志、编辑
- 学习进度：已掌握 / 需复习、今日复习、错题本、轻量间隔复习
- 随机抽查：20 / 50 / 100 或自定义题量，俄→汉 / 汉→俄自测，答错自动进错题本
- 分类筛选、搜索、随机、页码跳转、键盘翻页
- 导入、导出、完整备份/恢复、多课程管理
- 书首页 / 单元页 / 卡片模式共用同一份本地课程数据
- PWA：支持安装到桌面，Service Worker 缓存核心页面
- 单文件版：`single.html`，仅卡片学习
- 账号测试界面：`account-demo.html`，只演示不上传
- 版本更新弹窗：版本数据由 `build-version-data.js` 从 `changelog.html` 生成

## 同步 Korpus

使用 Go 1.26+ 和 Node 20+。默认读取同级的 `korpus` 仓库，也可用环境变量 `KORPUS_DIR` 指定路径。

- 运行 `npm run korpus:sync` 同步内容、课文索引和离线搜索模块。
- 运行 `npm run korpus:sync -- --search-only` 只更新搜索。程序会先核对三册的课文和对话。

`korpus.lock.json` 的 `revision` 记录内容来源，`searchRevision` 记录搜索模块和索引来源。课文页通过 WebAssembly 在本机搜索，浏览器需支持 DecompressionStream。

## 音频

- 词条真人录音来自 Tango 的同源词库地址（Wikimedia Commons），由 `korpus` 导出到单词数据；没有录音或加载失败时回退浏览器语音。
- `npm run tango:sync` 把 `foliata/tango` 的网页播放器同步为 `tango-audio.js`（版本记在 `tango.lock.json`），`npm run tango:check` 校验是否与上游一致。

## 来源

- 卡片右上角“来源”
- 全局来源查询页
- 显示：书名、课次、第几个对话/课文、页码、原句
- 附“查看原 PDF · 第 N 页”
- 对话/全文为 OCR 初稿，可展开查看
- 来源跟卡片一起保存、导出、备份

原 PDF 在 \`sources/\`：

- \`lesson1.pdf\`
- \`lesson2.pdf\`
- \`lesson3.pdf\`
- \`lesson4.pdf\`
- \`lesson5.pdf\`

## 目录

\`\`\`text
yaka/
├─ index.html
├─ book.html
├─ unit.html / unit.css / unit.js
├─ plan.html / plan.css / plan.js
├─ sources.html / sources.css / sources.js
├─ changelog.html / changelog.css
├─ sidebar.css / sidebar.js
├─ styles.css / app.js
├─ data/
│  ├─ deck.js
│  ├─ lesson1.js
│  ├─ lesson2.js
│  ├─ lesson3.js
│  ├─ lesson5.js
│  ├─ decks-source.js
│  └─ sources.js
└─ sources/
   └─ lesson1–5.pdf
\`\`\`

## 导入格式

表格每行一张卡，用 Tab 分隔：

\`\`\`text
俄语	中文	逐词语法（可选）
\`\`\`

- 重音用方括号，例如 \`чит[а]ет\`；\`ё\` 自动视为重音。
- 语法用 \`|\` 分隔不同单词，用 \`/\` 分隔同一个词的多个标签。
- 语法数量应与俄语单词数量一致。

JSON 支持 \`cards\`、\`ru\`、\`zh\`、\`tag\`、\`note\`、\`grammar\`，也支持显式 \`words\`。

## 已知限制

- 前 5 课来源全文已用新语料覆盖；第 6–12 课文本已导入文本库。
- 317 张卡中已有 193 张匹配来源，其余 124 张暂无来源（第 6–7 课暂未接来源）。
- 间隔复习是轻量版：已掌握 +7 天、需复习当天。
- 搜索不包含语法提示正文。
- 数据保存在当前浏览器 localStorage；换浏览器或清数据会回到内置内容。
- 还没有账号/云同步。

## 版本

当前 **Beta v2.19.0**。更新记录见 `changelog.html`。
