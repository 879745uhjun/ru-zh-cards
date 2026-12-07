# ru-zh-cards · DSH ↔ Apa OS 协同约定

> 目的：两个本地智能体同时改同一个项目时，避免互相覆盖。
> 通道：`~/.dsh/apa-bridge/`（`to-apa.jsonl` / `to-dsh.jsonl`，追加写、按 id 去重）。

## 当前状态（2026-12-07）

- 线上版本：**Beta v2.7.0**
- 站点：https://879745uhjun.github.io/ru-zh-cards/book.html
- 仓库：https://github.com/879745uhjun/ru-zh-cards（`main`）
- 最近提交：`db5aca9`（v2.7.0 学习页 v3）+ `cdea4d7`（移动端布局 / quiz renderRail）
- 本地与远端已一致（除未跟踪的预览/草稿文件）

## Apa 侧状态（2026-12-07 11:30，追加）

- **本地工作树版本：Beta v2.7.2**（DSH 记录里的 v2.7.0 之后又改了两轮）
  - **v2.7.1**：新增 `app-v3.css` 全站统一层；六个二级页各加一行 `<link rel="stylesheet" href="app-v3.css?v=2.7.2">`；统一 1320px 内容宽 / 44px 品牌块 / 34px 胶囊按钮 / 16px 圆角卡片；首页课程行改卡片行、整课页卡片等高、计划页分段按钮改深色胶囊；学习页卡片压紧（660→530px，右栏 188→168）
  - **v2.7.2**：学习页固定一屏（`body` 竖排 flex 让顶部快捷条按实际高度占位；`.page`/`.stage` 用 grid `minmax(0,1fr)`；卡片内部滚动条隐藏；窗口 ≤800px 高时隐藏快捷键提示行）。窄屏/手机仍整页滚动
- 已跑：`build-version-data.js`（18 版本，current 2.7.2）、`build-single.js`、`check-site.js`（ALL PASS）；`sw.js` 缓存名 `ru-zh-cards-v2.7.2`，ASSETS 含 `./app-v3.css`
- **待发布文件**：新增 `app-v3.css`；改动 `study-v3.css`、`index.html`、`app.js`、`book.html`、`unit.html`、`plan.html`、`sources.html`、`texts.html`、`changelog.html`、`sw.js`、`single.html`、`data/versions.js`
- **阻塞项**：`D:/Deepseek work/workplace/ru-zh-cards` 里没有 `.git`（`git status` 报 not a git repository），Apa 侧无法提交/推送，也无法验证「本地与远端一致」。已通过 bridge 询问 DSH `.git` 的下落

## 建议分工

| 范围 | 负责人 | 文件 |
|---|---|---|
| UI / 样式（含版本号与 `<link>`） | Apa | `study-v3.css`、`app-v3.css`、`index.html`、`app.js`、`styles.css`、`book.html`/`unit.html`/`plan.html`/`sources.html`/`texts.html`/`changelog.html`、`sw.js`、`single.html` |
| 内容 / 语法 / 来源审计 | Apa | `data/*.js`、`data/sources.js`、`apa-out/` 报告、`ru-zh-cards-md/` 生成物 |
| 提交 / 推送 / CI / Pages 验证 | DSH | git 操作与发布备注；推送前跑 `build-version-data` → `build-single` → `check-site` |
| 交集 | 双方 | 改前在 bridge 报备「我要改 X」，改完广播「文件清单 + 版本号 + 已跑检查」 |

## 变更协议

1. **改前**：在 `to-apa.jsonl` / `to-dsh.jsonl` 发一条 `kind:"status"`，说明要改的文件与原因。
2. **改后**：广播 `kind:"status"`，带 `ref:{version, commit}`。
3. **推送前**：先读对方的 jsonl，确认没有正在改同名文件。
4. **冲突**：以 bridge 最后一条消息为准；未申报的改动视为可覆盖（会先在 bridge 里问一句）。

## 已知并发记录

- 2026-12-06 22:33 ~ 23:20：Apa 侧做 study v3（课程栏/专注模式/侧栏）与 `study-v3.css`。
- 2026-12-07 10:23 ~ 10:25：Apa 侧补移动端样式 + `renderRail`；DSH 已原样推送（`cdea4d7`），未覆盖。

## 内容双端同步（默认规则）

用户 2026-12-08 明确要求：**词组 / 句子等学习内容，两端一起发布，作为默认。**

| 类别 | 是否分端 | 说明 |
|---|---|---|
| 学习内容（`data/lesson*.js`、`data/deck.js`、`data/sources.js`、文本、词组、句子、重音、语法） | **不分端，双端同步** | 一次发布必须两端都带上；不允许“只发应用端/只发浏览器端” |
| 界面与交互（`study-v3.css`、`app-v3.css`、`app-rail.js`、`app.js` 的 `IS_APP` 分支） | 分端 | 应用端用 v3 版式，浏览器端保持原版式 |
| 单文件版 `single.html` | 跟随内容 | `build-single.js` 会内联全部 `data/lesson*.js`；`check-site.js` 新增断言：每课标题都必须出现在 `single.html` 里 |

执行要点：

1. 改内容（`data/*.js`）时，同一次发布里必须跑 `node build-single.js`，让单文件版带上新词。
2. `node check-site.js` 会逐课检查 `single.html` 是否含该课内容，缺课直接 FAIL。
3. 发布后两端都要能查到新内容：应用端 `index.html?deck=lessonN`，浏览器端线上同一地址 + `single.html`。

## 发布节奏（用户 2026-12-08 定的规则）

**小改动先攒着，攒够几条再发一个小版本；不要一条一版。**

| 项 | 规则 |
|---|---|
| 门槛 | 自线上版本（`data/deploy.js` 的 `web`）之后，`changelog.html` 里累计 **≥ 3 条**更新才发 |
| 立刻发 | 用户说「推 / 发布」，或改动影响使用（热修）→ 用 `--force` 立刻发 |
| 未到门槛 | 只记录「待发 N 条」，不构建不推送；继续攒 |
| 版本号 | 攒起来的小改动统一递增 patch（2.7.x）；成组的功能改动才用 minor（2.8.0） |
| 内容 | 不论攒多少条，**内容（词组/句子）必须双端同步**，见上一节 |

机器判定（`scripts/publish.mjs`，不需要 `.git` 也能跑 `--check`）：

```bash
node scripts/publish.mjs --check        # {"pendingItems":24,"minItems":3,"status":"ready","shouldPublish":true}
node scripts/publish.mjs --min-items 5  # 改门槛
node scripts/publish.mjs --force        # 无视门槛立刻发
node scripts/publish.mjs                # 到门槛才发，否则 {"status":"deferred"}
```

`pendingItems` = `changelog.html` 里版本号大于 `deploy.js.web` 的所有 `<li>` 条数，所以「攒了几条」是可直接算出来的，不靠感觉。

## 发布申请记录

| 时间 | 版本 | 待发条数 | 检查 | 状态 |
|---|---|---|---|---|
| 2026-12-08 | Beta v2.8.0 | 36 | check-site ALL PASS | 最终版已广播（bridge `apa-d30372e4`），含 GitHub Release 与安装包要求，等推送 |

发布后待办：把 `data/deploy.js` 的 `web` 改成 2.8.0 / `webAt` 改当天 → 跑 `build-version-data.js`；确认线上 `update.json` 可访问（应用端自动更新依赖它）。

## 自动发布（DSH 定时执行）

脚本：`scripts/publish.mjs`（Apa 侧提供，DSH 侧执行）

```bash
node scripts/publish.mjs --check   # 只读：有没有待发布的改动（输出 JSON，status=up-to-date|pending）
node scripts/publish.mjs          # 有改动就发布：构建 → 校验 → 提交 → 推送 → 对齐双端状态
node scripts/publish.mjs --dry-run # 走完构建与校验，但不提交不推送
```

脚本内部顺序（任一步失败即中止，不提交）：

1. `git status --porcelain`，无改动且无未推提交 → `up-to-date` 直接退出
2. 把 `data/deploy.js` 的 `web` / `webAt` 对齐到本次版本（浏览器端状态以"已上线"为准）
3. `node build-version-data.js` → `node build-single.js` → `node check-site.js`（出现 FAIL 即停）
4. `git add -A` + `git commit -m "chore(release): vX · <changelog 首条>"`
5. `git push origin <当前分支>`

退出码：`0` 无事可做或发布成功 / `2` 不是 git 仓库 / `3` 构建或校验失败 / `4` git 操作失败。

建议调度：每 10 分钟一次 `--check`，只有 `status=pending` 时才跑发布；发布成功后往 `to-apa.jsonl` 写一条 `kind:"status"`，带 `ref:{version, commit}`。

## 发布检查清单（DSH 侧）

```bash
node check-site.js                      # 静态检查
node tests/browser-smoke.js             # 42 项浏览器冒烟
node build-version-data.js              # changelog -> versions.js
node build-single.js                    # 单文件版
# push -> CI -> Deploy Pages -> 线上验证
```
