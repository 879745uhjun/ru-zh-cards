# 俄汉记忆卡 · Windows 桌面版

这是一个真正的 Windows 桌面应用（原生 exe），不是把网页塞进浏览器窗口：

- 用 **WinForms + WebView2** 做外壳，窗口、图标、快捷键都是应用自己的
- 网页资源通过 **虚拟主机映射**（`https://app.local/`）加载，不启动本地 HTTP 服务
- 数据存在应用自己的目录里，不依赖浏览器缓存

## 打开方式

双击桌面上的 **RuZhCards**，或直接运行：

```
app-desktop\dist\RuZhCards\RuZhCards.exe
```

## 快捷键

| 按键 | 作用 |
| --- | --- |
| `F5` | 刷新页面 |
| `F11` | 最大化 / 还原 |
| `F12` | 打开开发者工具（排查问题用） |
| `Ctrl` + `+` / `-` / `0` | 放大 / 缩小 / 恢复缩放 |
| `Alt` + `←` / `→` | 后退 / 前进 |

窗口大小和位置会自动记住。

## 目录结构

```
app-desktop/
  src/Program.cs      应用源码（C#）
  lib/                WebView2 SDK 运行时 DLL
  app.ico             应用图标
  build.cmd           一键构建
  dist/RuZhCards/     构建产物（双击这里的 exe 使用）
    RuZhCards.exe
    www/              打包进去的网页资源
    data/window.txt   窗口状态
    RuZhCards.exe.WebView2/   应用自己的浏览器数据（学习进度等）
```

## 重新构建

双击 `build.cmd`。

它会重新编译 exe，并把项目根目录下的网页资源（html / css / js / data / icons / sources）复制到 `dist/RuZhCards/www`。

> 重新构建不会删除 `RuZhCards.exe.WebView2`，所以学习进度不会丢。
> 但如果整个 `dist` 目录被删掉，进度会一起消失——建议定期用页面里的「备份」功能导出。

## 环境要求

- Windows 10 / 11（64 位）
- 已安装 Microsoft Edge WebView2 Runtime（Win11 自带；Win10 一般随 Edge 安装）
- 构建需要 .NET Framework 4.x 自带的 `csc.exe`（系统自带，无需另外安装）

## 与网页版的关系

网页版完全不受影响，仍然发布在 GitHub Pages：

https://879745uhjun.github.io/ru-zh-cards/book.html

两份是同一套源码，`build.cmd` 只是把网页资源复制一份进应用。

## 安装包（发给别人用）

```
app-desktop\installeruild-installer.mjs   → dist\RuZhCards-Setup-<版本>.exe
```

- 安装向导：可选安装位置（浏览）、是否创建桌面快捷方式 / 开始菜单项 / 安装后立即打开，装的时候有进度
- 卸载：安装目录里的 `Uninstall.exe`（双击即卸载，会先弹确认），或「设置 → 应用」
- 静默参数：`--silent`、`--dir=D:\路径`、`--uninstall`

## 自动更新

启动后按站点根目录的 `update.json`（由 `build-update-manifest.js` 生成）比对，只下载 sha1 变化的文件；菜单「文件 → 检查更新…」可手动触发。

## 菜单

文件：检查更新 / 打开数据目录 / 打开网页资源目录 / 退出；帮助：关于（显示当前版本与安装路径）。
