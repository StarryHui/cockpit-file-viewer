# Cockpit File Viewer (`cockpit-file-viewer`)

一个基于 Cockpit 官方开发规范与 **PatternFly 6** 构建的轻量级原生文件浏览与预览插件，自动同步 Cockpit 深浅色主题与管理员权限，**服务器端零常驻 Node 进程**、**零外网 CDN 依赖**。

A native Cockpit plugin built with **React + PatternFly 6 + esbuild** for browsing, previewing (code, Markdown, images, audio/video), editing, and managing server files directly inside the Cockpit web console.

---

## 核心特性 / Features

- **Cockpit 原生风格与国际化（i18n）**：基于 PatternFly 6 组件与样式变量，自动同步 Cockpit 浅色/深色主题与顶部「管理员权限（Administrative access）」开关（`superuser: "try"`）；采用 Cockpit 官方 GNU gettext `po/*.po` → `po.<lang>.js.gz` 国际化机制，内置简体中文（`zh_CN`）、繁体中文（`zh_TW`）与英文，自动跟随 Cockpit 顶部语言设置，新增语言只需基于 `po/file-viewer.pot` 添加 `po/<lang>.po`。
- **双视图切换与性能优化**：
  - 支持 **列表视图 / 网格视图** 一键切换，默认打开当前用户家目录，支持面包屑导航与路径直达输入、显示/隐藏点文件、实时目录搜索过滤。
  - 网格视图支持可见区域懒加载（`IntersectionObserver`）+ 并发限流 + LRU 缓存自动回收内存的图片缩略图，可一键开关。
- **全能在线预览（无需下载）**：
  - **代码 / 文本**：内置 `highlight.js` 语法高亮与行号显示；大文件（>5 MB）提供安全保护，可选择只读预览前 512 KB 或直接下载。
  - **Markdown**：支持「渲染预览 / 源码 / 编辑」三模式切换（`marked` + `DOMPurify` 安全过滤）。
  - **图片**（PNG / JPG / GIF / WebP / SVG / BMP / ICO / AVIF）：支持缩放、90° 旋转、分辨率展示、透明棋盘底纹，以及当前目录上一张/下一张切换（支持键盘 `←` / `→`）。
  - **音视频**（MP3 / WAV / OGG / FLAC / MP4 / WebM 等）：浏览器内置原生播放器，切换或关闭预览时自动释放 Blob 内存。
  - 支持 **右侧可拖拽缩放预览面板** + **全屏预览/编辑弹窗**。
- **完整文件管理与系统运维操作**：
  - **在线文本编辑**：支持 `Ctrl+S` / `Cmd+S` 保存、`Tab` 缩进、未保存离开防呆提醒。
  - **上传 / 下载**：支持多文件选择上传、全窗口拖拽上传（基于 Cockpit 原生 `fsreplace1` 二进制分块流通道，带进度条）；支持单文件下载与**文件夹打包下载**（`.tar.gz` / `.zip`）。
  - **基础操作**：新建文件/文件夹、重命名、复制、移动、批量操作、删除（二次确认）、复制绝对路径。
  - **运维增强**：可视化修改权限与所有者（`chmod` 八进制与 r/w/x 矩阵同步、`chown`、支持递归目录）、压缩（`.tar.gz` / `.zip` / `.tar`）与解压（内置路径防穿越安全校验）。

---

## 安装方式 / Installation

### 方式 1：Debian / Ubuntu `.deb` 包安装

从 GitHub Releases 下载 `cockpit-file-viewer_<version>_all.deb`：

```bash
sudo apt install ./cockpit-file-viewer_*_all.deb
```

### 方式 2：通过 npm 一键安装

```bash
# 系统级安装（安装到 /usr/local/share/cockpit/file-viewer）
sudo npx cockpit-file-viewer install

# 或仅当前用户安装（~/.local/share/cockpit/file-viewer）
npx cockpit-file-viewer install --user

# 卸载
sudo npx cockpit-file-viewer uninstall
```

### 方式 3：从源码编译安装

需要 Node.js >= 18 和 npm：

```bash
git clone https://github.com/StarryHui/cockpit-file-viewer.git
cd cockpit-file-viewer
npm ci
sudo npm run install:cockpit   # 或 sudo make install
```

安装完成后刷新 Cockpit Web 控制台，侧边栏即可看到 **文件浏览**（英文环境为 **File Viewer**）。

---

## 开发与打包 / Development & Packaging

```bash
# 类型检查
npm run typecheck

# 开发模式（监听重新构建）
npm run watch

# 生产构建（输出压缩后的静态文件到 dist/）
npm run build:prod

# 构建 Debian .deb 安装包
make deb
```

### GitHub Actions 自动发布

仓库已配置两套工作流：
- `.github/workflows/ci.yml`：在 push / PR 时自动执行 TypeScript 检查、生产构建、`.deb` 包构建校验与 `npm pack` 校验。
- `.github/workflows/release.yml`：推送 `v*` 标签（例如 `git tag v1.0.0 && git push --tags`）时自动构建 `.deb` 和 `.tgz` 并发布 GitHub Release；支持 **npm Trusted Publishers（OIDC 免密钥 + `--provenance` 来源证明）** 以及 `NPM_TOKEN` 回退自动发布到 npm。

---

## 系统依赖 / Runtime Requirements

- Cockpit >= 239（推荐 Cockpit 300+ / PatternFly 6）
- `python3`（标准库，无需额外 pip 依赖）
- `tar`

## License

[MIT](./LICENSE)
