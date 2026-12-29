# 暴雨档案 · STORM ARCHIVE

> 《重返未来：1999》非官方剧情查阅器
> 本体连接 GitHub 检测更新、拉取剧情包，将上游阅读版转换为更简洁的 Markdown；内置快照，离线可读。

![档案室](docs/screenshots/archive-room.jpg)

| 阅读器 | 阅读设置 |
| --- | --- |
| ![阅读器](docs/screenshots/reader.jpg) | ![纸面与主题](docs/screenshots/reader-settings.jpg) |

| 双语对照 | 跨卷跳转 |
| --- | --- |
| ![双语对照](docs/screenshots/bilingual.jpg) | ![跨卷跳转](docs/screenshots/jump-dialog.jpg) |

| 暴雨夜主题 | 卡匣检索 |
| --- | --- |
| ![暴雨夜主题](docs/screenshots/reader-storm-night.jpg) | ![检索](docs/screenshots/search.jpg) |

| 档案同步 | 移动端 |
| --- | --- |
| ![档案同步](docs/screenshots/sync.jpg) | ![移动端档案室](docs/screenshots/mobile-archive.jpg) |

---

## 这是什么

**暴雨档案**是一个为《重返未来：1999》制作的本地优先剧情查阅器：

- 书架覆盖**主线、活动剧情、角色剧情、轶事、其他剧情、独立小径**六大类；
- 正文内置对白、旁白、标题卡、选项分支与「小径」（Trail）；
- 本体不内置整座仓库，而是**连接上游 GitHub 仓库检查更新**，只拉取发生变化的章节并转换；
- 同时附带五语种**内置快照**，安装后立刻可读，断网也能用；
- 视觉借鉴《重返未来：1999》的剧场感：近黑的底、骨白的字、一点铁锈橙，每一卷有自己的海报和年代色，换卷时下一场“暴雨”，**不使用通用后台面板或玻璃拟态风格**；
- 阅读器拥有 35+ 项可调设置，支持多种纸面主题、字体、版式、对白呈现方式、雨声、自动滚动、阅读方案与自定义 CSS；
- 安装多个语言包后可在阅读器开启**双语对照**；目录提供**跨卷跳转**，可在主线、活动、角色、轶事、其他与小径之间直接切换；
- 同时提供 Windows 便携版、Web/PWA 与 **Android APK**（Android 7.0+，使用 Capacitor 8 原生壳）。

> 剧情文本来自社区维护的仓库 [Ayanami0312/Reverse1999-Story-Compendium](https://github.com/Ayanami0312/Reverse1999-Story-Compendium)。
> 本应用是非官方、非商业同人项目，与游戏开发商、发行商及上游整理者无隶属或合作关系。详见文末「版权与声明」。

---

## 直接使用

### Windows（推荐，免安装便携版）

1. 解压 `release/v1.0.0-build7/` 中的 `StormArchive-1.0.0-build7-Windows-x64-portable.zip` 到任意文件夹。
2. 双击 `StormArchive.exe`（构建 6 及更早的版本是 `暴雨档案.exe`）。
3. 首次启动会载入内置快照；此后点击顶部的 **同步** 即可检查更新。

- 便携版不写注册表、不需要管理员权限；换电脑或移动时要连同整个文件夹一起。
- 界面由 Windows 的 WebView2 显示：Windows 11 自带，Windows 10 大多已经装好；缺少时程序会提示并打开微软的下载页。
- 用过构建 5 或更早的版本时，第一次打开会自动复制原来的书架、进度与设置（复制前请先关掉旧版）；旧版的数据保留不动。
- 未做商业代码签名，Windows 首次运行可能显示「已保护你的电脑」：点「更多信息」→「仍要运行」。
- 数据保存在 `%APPDATA%\StormArchive\WebView2`，可在应用内「设置 → 本地数据」管理或清除。
- 压缩包内的 `README.txt` 附有同样的快速上手说明。

### Android（APK，Android 7.0+）

1. 取 `release/v1.0.0-build7/` 中的 `StormArchive-1.0.0-build7-Android.apk`。
2. 在 Android 7.0（API 24）及以上设备上安装；首次安装时按系统提示允许当前文件管理器或浏览器「安装未知应用」。
3. 首次启动会载入内置快照，之后可离线阅读。

- 应用 ID：`studio.stormarchive.reverse1999`；版本 `1.0.0`（versionCode 7）；minSdk 24 / targetSdk 36。
- APK 已使用发布密钥签名，`apksigner` 校验通过 **APK Signature Scheme v2 + v3**。
- 签名证书 SHA-256 指纹：`46:35:90:A7:5E:89:6D:E0:D2:2A:2B:6E:65:36:34:3A:AA:76:01:F9:D1:FB:5D:7E:0D:D2:F3:69:BB:3E:D3:85`。
- 数据保存在应用私有存储中，卸载应用会连同书架、进度与设置一并清除。
- 五语种内置快照、字体与检索索引全部随 APK 离线提供；原生壳不注册 Service Worker。

### 任意 PC / 浏览器 / PWA

`dist/` 是完整的静态站点（相对路径构建，可放在任意子目录）；也可以直接解压 `release/v1.0.0-build7/` 中的 `StormArchive-1.0.0-build7-Web-static.zip`。把整个目录部署到任意静态服务器即可，例如：

```bash
# 任选一种方式托管
npx serve dist
# 或上传到 GitHub Pages / Cloudflare Pages / Nginx / 对象存储静态网站
```

打开页面后：

- 首次打开会载入默认语种的内置快照；
- 通过浏览器安装为 PWA 后可以像桌面应用一样使用；
- Service Worker 会缓存应用外壳、字体、检索数据与剧情包，断网仍可阅读已加载的内容；
- 本应用无任何账号系统与后端服务，全部数据保存在浏览器/设备本地（IndexedDB 与 localStorage）。

### macOS / Linux

- 浏览器 PWA 方式可直接使用（解压 Web 静态包或运行 `npm run build && npx serve dist`）。
- 需要独立桌面窗口时，可在对应系统上执行 `npm install && npm run dist:dir`（或 `electron-builder --mac dmg` / `--linux AppImage`）生成对应平台产物；本仓库的 Windows 便携包不包含其他平台二进制。

---

## 功能地图

### 档案室

- 六个分类页签 + 全部卷宗，显示每卷的幕数、小径数、字数、预计阅读时间；
- 台上的一卷自动接着最近在读的章节；点其他海报换上台，再点一次开始读；
- 检索、语言切换、同步状态、更新提醒；
- 海报用游戏美术：主线是章节封面，活动是主视觉图，角色故事与轶事是角色立绘；其他、小径与新收录的卷按分类套用手绘版式；附阅读进度、收藏/已阅状态、新收录标记；
- 支持收录顺序、编号顺序、标题顺序排序；
- 可同时安装多个语种包并即时切换；
- 语言选择面板已置于卷首与卷宗卡片之上，不会再被其他内容遮挡。

### 阅读器

- 章题区、逐幕目录、幕内小径徽记、卷末导航；
- 目录上方的「换一卷」会打开跨卷跳转页，按分类筛选或搜索后直接跳到当前语种的任意一卷；
- **双语对照**：至少安装两个语言包时，可从顶栏选择主语言与对照语言。台词和旁白上下成组，主语言在上，对照语言在下；支持连续滚动与分幕翻页；
- 当对照语种尚未收录当前卷、正文缺失，或两边的幕次无法一一对应时，应用会自动识别并**暂时停用**双语对照，保留用户的对照偏好，切换到已收录且可对齐的卷宗时自动恢复；
- 连续滚动与分幕翻页两种模式；分幕模式支持左右方向键翻页与上一幕/下一幕按钮；
- 目录自动跟随、书签（记住幕与段落）、收藏、导出章节 `.md`、全屏、专注模式；
- 自动滚动、当前段落聚焦、段落渐显；
- 用 Web Audio 合成的夜雨环境声（不会请求音频文件）；
- 小径三种呈现：侧栏抽屉 / 随正文显示 / 隐藏（只保留顶部入口）；
- 卷末提供上一卷 / 下一卷与「回到档案室」。

### 阅读设置

阅读器右上角「阅读设置」（快捷键 `S`）分为五个页签：

| 页签 | 可调项 |
| --- | --- |
| **字体** | 中文正文字体（思源宋体 / 思源黑体 / 霞鹜文楷 / 小薇明朝 / 系统宋体 / 系统楷体）、西文字体（Cormorant / Bodoni Moda / Special Elite / IBM Plex Mono / 系统衬线）、字重、字号、行距、字距、段间距、首行缩进、对齐方式、对白样式（左栏 / 行内 / 剧本 / 极简）、说话人着色、旁白样式、选项样式 |
| **版式** | 版心宽度、页边留白、章题区显示、幕序号显示、小径呈现方式 |
| **纸面** | 八套主题（夜场 / 日场 / 手稿 / 档案纸 / 暴雨夜 / 夜航 / 旧银幕 / 自调，默认「夜场」）、自定义纸色/墨色/朱砂、亮度、对比度、纸纹、胶片颗粒、暗角、书脊暗影、雨线与雨线浓度 |
| **阅读** | 连续滚动 / 分幕翻页、翻页动效、自动滚动速度、聚焦当前段落、段落渐显、目录跟随、雨声开关与音量、快捷键速查 |
| **方案** | 保存/套用/删除多套阅读方案、导入导出阅读设置、恢复默认、自定义 CSS |

- 所有改动立即生效并保存在本机；
- 应用外壳、档案室、检索、同步与设置统一使用「夜场」配色；仍在使用旧默认「手稿」或「旧银幕」的用户会在首次启动时一次性换到「夜场」，其他显式选择的主题保持不变，换过之后也可以再选回来；
- 阅读器顶栏的「日场 / 夜场」可以直接在浅色与深色之间切换；
- 「思源宋体」「霞鹜文楷」等字体已随应用打包，离线可用；
- 「我的方案」可保存多套不同场景的阅读偏好；
- 自定义 CSS 可进一步覆盖阅读区任何选择器（例如 `.reading-canvas .speaker`、`--rd-accent`）。

### 档案同步

- 启动后静默检查（可关闭/调整间隔）与手动检查两种方式；
- 比较「当前档案本地提交」与「上游最新提交」；
- 提交有变化时递归读取仓库目录树，比较 README 与各章节 blob SHA：
  - 仅下载发生变化或新增的章节；
  - 未变的章节直接复用本地 Markdown 与检索索引；
  - 自动处理上游移除的章节；
  - 展示新增/更新/移除的卷宗清单；
- 首次拉取某个语种会下载全部章节并转换；
- 支持一次拉取/重新检查、取消进行中的同步；
- 可选 GitHub Token 提高 API 配额；
- 可选自定义 API 地址与文件镜像模板（可用于反向代理/加速节点）；下载文件时依次尝试自定义镜像 → `raw.githubusercontent.com` → `jsDelivr`；
- **本地源文件夹导入**：无法访问 GitHub 时，可以在同步面板中选择上游仓库的语言文件夹（或仓库根目录）直接在本机转换建档；
- 支持导出当前语种的简洁 Markdown 压缩包（含 `README.md`、`manifest.json` 与分类目录）；
- 内置快照：上游提交 `e0a4c73952bc`，五个语种均可载入为离线快照。

各语种内置快照规模（与上游 2026-12-15 的 `e0a4c73` 对齐）：

| 语种 | 章节 | 剧情单元 | 小径 |
| --- | ---: | ---: | ---: |
| 简体中文 | 147 | 1,636 | 671 |
| 繁體中文 | 136 | 1,505 | 620 |
| English | 137 | 1,509 | 620 |
| 日本語 | 136 | 1,505 | 620 |
| 한국어 | 136 | 1,505 | 620 |

### 检索

- 完全本地的全文检索，不需要联网；
- 覆盖章节标题、幕名、对白、旁白、选项与小径；
- 支持按分类筛选、按已安装语种切换；
- 结果带命中片段高亮与命中字段标记，点击直接跳到对应幕并高亮关键词。

### 阅览记录

- 在读 / 已读完 / 收藏 / 全部四种筛选；
- 记录阅读百分比、所在幕、最近阅读时间，可收藏与继续阅读；
- 所有书签集中列出，点击可跳回对应章节的幕与段落。

---

## 剧情包与更新机制

### 上游目录

默认数据源：

```
https://github.com/Ayanami0312/Reverse1999-Story-Compendium
└─ readable/story_reader_linked/
   ├─ zh-CN/README.md + mainline|activity|character|anecdote|other|trails/*.md
   ├─ zh-TW/…
   ├─ en/…
   ├─ ja/…
   └─ ko/…
```

默认读取该仓库的 `unified` 分支。`main` 与原作者的仓库保持一致；每次同步后，仓库里的自动流程（`.github/scripts/unify.mjs`）把人名、加粗、斜体统一成同一种 Markdown 写法，核对文字没有变化，再发布到 `unified`。遇到不认识的标签时流程会报错停止，应用继续使用上一次发布的内容。

### 检测更新

1. `GET /repos/{owner}/{repo}/commits/{branch}` 获取最新提交；
2. 若本地已记录相同提交且仓库一致，则无需更多请求；
3. 否则 `GET /repos/{owner}/{repo}/git/trees/{sha}?recursive=1` 获取目录树；
4. 读取该语种的 `README.md`，解析分类、卷宗标题、顺序与声明数量；
5. 将 README 与目录树核对：补充 README 漏列但树上存在的章节，丢弃 README 中已不存在的条目；
6. 与本地 manifest 的 `files`（path → git blob sha）和章节元数据比较，得出新增/更新/移除列表。

### 增量拉取与转换

- 新增/变化的章节：通过 raw/CDN 拉取原文 → 转换 → 解析为块结构 → 建立检索记录 → 存入 IndexedDB；
- 仅标题/分类/顺序改变而文件未变的章节：复用本地正文并更新索引；
- 未变章节：直接复用；
- 全部转换成功后才在单个事务中写入，并发上限为 5；
- 支持中断取消，不会留下半成品。

### 从上游 Markdown 到简洁 Markdown

上游 `readable/story_reader_linked` 已经是面向阅读的版本，但仍包含大量导航、每章目录、折叠的「客户端原文」、原始锚点与重复元数据。本应用在拉取时进行二次整理：

**移除 / 归一化**

- `<!-- reading-navigation:start -->…<!-- reading-navigation:end -->` 上下章导航；
- 每章的 `## 目录 / Contents / 目次 / 목차 / 目錄` 与其列表；
- 所有 `<details>客户端原文</details>` 原始客户端台词副本；
- `<a id="episode-…"></a>` 锚点、`reader-body` 注释；
- 上游用于分段的 `{p}` 占位与 `{img}` 图片占位（转换为段落分隔/移除）；
- `***` 场景分隔统一为 `---`；
- 折叠空白、压缩多余空行、统一 CRLF 为 LF；
- 标题、提要、小径、选项与元信息保留。

**重排**

- 输出带最小 YAML front matter 的章节 `.md`；
- 保留 `# 章节`、`> 提要`、`## 幕`、`### 小径 · 名称` 的清晰层级；
- 将上游省略的小径说话人格式（如 `镇民Ⅰ: …`）归一为与正文一致的 `**说话人:** 台词`；
- 重新生成面向应用的检索记录与块结构（对白、旁白、标题卡、选项、注释、小径元信息等）。

**实测结果**（脚本 `npm run verify:pipeline`，对本地上游提交的 692 个章节文件逐章解析）：

```
zh-CN  147 章 · 1,636 幕 · 671 小径
zh-TW  136 章 · 1,505 幕 · 620 小径
en     137 章 · 1,509 幕 · 620 小径
ja     136 章 · 1,505 幕 · 620 小径
ko     136 章 · 1,505 幕 · 620 小径
TOTAL  692 文件 · 7,660 幕 · 3,151 小径 · 48.7 MB → 35.0 MB（缩小 28.0%）· 0 错误
```

### 内置快照

- `scripts/build-seed.ts` 读取上游本地副本，生成 `public/seed/seed.{lang}.json.gz` 与 `index.json`；
- 快照的 `files` 哈希与上游 Git 树中的 LF blob SHA 一致（已逐文件核对）；
- 首次启动且本地无档案时自动载入当前偏好语种（默认简体中文）；
- 其他语种可在同步面板选择后「载入内置快照」，或直接「从 GitHub 拉取」；
- 快照随应用一起打包，离线安装即可阅读所有五个语种。

### 配额与可配置项

在 **设置 → 数据源** 可调整：

- 仓库所有者 / 仓库名 / 分支 / GitHub API 地址；
- 个人访问令牌（只保存在本机，随设置导出时会剔除）；
- 自定义文件镜像模板（占位符 `{owner}` `{repo}` `{ref}` `{path}`）；
- 自动检查更新开关与间隔（15 分钟至 12 小时）；
- 配置变更即时保存；手动「检查更新」不受自动检查间隔影响。

> GitHub 未登录 API 配额为每小时 60 次。一次正常检查通常消耗 1–2 次（无变化时 1 次；有变化时再请求目录树），原始文件下载走 raw/CDN，不占 API 配额。

### 本地源文件夹兜底

在同步面板点击「从本地源文件夹导入」并选择：

- 上游仓库的某个语言文件夹（例如 `readable/story_reader_linked/zh-CN`），或
- 上游仓库根目录；

应用会在本机完成同样的“读取 → 转换 → 建档”流程，并替换该语种本地档案。文件可以来自任意方式获得的上游仓库副本（git clone、下载 ZIP 等）。

---

## 阅读快捷键

| 按键 | 功能 |
| --- | --- |
| `J` / `K` | 下一幕 / 上一幕 |
| `←` / `→` | 分幕翻页模式下翻页 |
| `[` / `]` | 减小 / 增大正文字号 |
| `B` | 在当前位置夹入书签 |
| `T` | 收起 / 展开目录（移动端为打开 / 关闭抽屉目录） |
| `S` | 打开阅读设置 |
| `F` | 进入 / 退出专注模式 |
| `Ctrl/⌘ + K` | 全局检索 |
| `Esc` | 关闭设置、书签、小径等浮层；退出专注模式 |
| `F11` | 桌面版切换全屏 |

---

## 从源码运行与构建

要求：Node.js ≥ 20（本项目在 Node 26 / npm 11 / Windows 10 环境开发与验证）、npm。

```bash
npm install
npm run dev            # http://127.0.0.1:5173
```

开发时可另开终端运行 Electron（Windows/Linux/macOS 均可）：

```bash
npm run electron:dev
```

常见脚本：

```bash
npm run typecheck        # TypeScript 类型检查
npm run verify:pipeline  # 校验上游 692 个章节的转换结果（需要本地上游副本）
npm run seed             # 重新生成五语种内置快照（需要本地上游副本）
npm run icons            # 重新生成 PWA 图标与 Windows .ico
npm run build            # 类型检查 + Vite 生产构建 + 清理旧 .woff 回退
npm run preview          # 本地预览 dist（127.0.0.1:4173）
npm run dist:win         # 构建 Windows x64 便携 ZIP（输出到 out/windows，只能在 Windows 上执行）
npm run dist:dir         # 用 Electron 生成当前系统的未打包目录（out/electron，供 macOS / Linux 使用）
npm run android:assets   # 重新生成 Android 图标与启动页
npm run android:sync     # 构建 Web 并同步到 Android 工程
npm run android:apk      # 构建、签名、校验并输出 Android APK（out/android）
npm run release:check    # 发布前检查版本号、更新日志与 Git 状态
npm run release          # 检查 → 打三个包 → 归档到 release/ 并打标签
node scripts/docs-shots.mjs       # 重新生成 README 截图（含双语对照与跨卷跳转）
node scripts/qa-improvements.mjs  # 双语对照 / 跨卷跳转 / 语言面板 / 编号显示回归
node scripts/qa-theme-extra.mjs   # 次级页面、主题迁移与编号回归
node scripts/qa-android-seed-fallback.mjs  # Android 风格资源目录（.gz 被展开为 .json）启动回归
```

- `npm run seed` / `verify:pipeline` 默认读取仓库同级的 `../_upstream/repo`，可通过环境变量 `UPSTREAM_REPO` 指向任意上游工作副本。
- `docs-shots.mjs`、`qa-improvements.mjs` 与 `qa-theme-extra.mjs` 使用本机 Chrome（`C:/Program Files/Google/Chrome/Application/chrome.exe`）和 `npm run preview` 提供的 `http://127.0.0.1:4173/` 服务；`qa-android-seed-fallback.mjs` 会自行启动临时静态服务器。
- Android 构建要求 Node.js ≥ 22、JDK 21 与 Android SDK 36（Platform 36、Build-Tools 36.0.0；Capacitor 8 的默认 Gradle 配置还会解析 Build-Tools 35.0.0，本机两套均已安装）。`scripts/build-android.ps1` 会在未设置 `JAVA_HOME` / `ANDROID_HOME` 时查找仓库同级的 `../toolchains/jdk-21` 与 `../toolchains/android-sdk`；也可以直接用 Android Studio 打开 `android/` 工程。
- Android 发布签名配置位于 `android/app/build.gradle`，读取 `android/keystore.properties`；密钥文件为 `android/keystore/storm-archive-release.jks`（别名 `stormarchive`）。这两个文件已被 `.gitignore` 排除，**请务必备份**：后续 APK 升级必须使用同一把密钥，否则 Android 会拒绝覆盖安装。
- 重新生成发布密钥的示例命令（`keytool` 随 JDK 提供）：

  ```bash
  keytool -genkeypair -v -keystore android/keystore/storm-archive-release.jks \
    -storetype PKCS12 -alias stormarchive -keyalg RSA -keysize 4096 -validity 10000 \
    -dname "CN=Storm Archive, OU=Reverse 1999 Fan Project, O=Storm Archive, L=Local, ST=Local, C=CN"
  ```

  随后在 `android/keystore.properties` 写入 `storeFile=keystore/storm-archive-release.jks`、`storePassword=...`、`keyAlias=stormarchive`、`keyPassword=...`。
- Windows 版的外壳在 `windows/`，用系统自带的 C# 编译器（.NET Framework 4）编译，不需要另装工具；`windows/lib/` 是微软 WebView2 SDK 1.0.4402.50 的两个文件与许可证。只想要文件夹时可执行 `node scripts/build-windows.mjs --dir`。
- 测试 Windows 版时用 `--user-data-dir=<文件夹>` 换一个数据目录，环境变量 `STORM_DEBUG_PORT` 可打开远程调试端口。
- 在没有图形桌面的 CI 或受限环境中直接运行 Electron，可能遇到与系统用户数据目录相关的启动失败；本机测试时使用 `--user-data-dir` 指向可写目录即可。普通桌面用户无需关心。
- 安装依赖时如需使用 Electron 镜像，可设置 `ELECTRON_MIRROR`（例如 `https://npmmirror.com/mirrors/electron/`）。

### 版本与发布

每次发布由「版本号 + 构建号」确定，对应 `package.json` 的 `version` 与 `buildNumber`：

- **构建号**每次发包加 1，同时也是 Android 的 `versionCode`，不能重复或回退；
- **版本号**在功能有变化时提高。

发布包归档在 `release/v<版本号>-build<构建号>/`，包含三个安装包、`RELEASE_NOTES.md` 与 `SHA256SUMS.txt`。安装包不进 Git，只留在本机和 GitHub Releases（从构建 5 起），发布说明与校验值由 Git 记录。从构建 6 起，安装包与 GitHub Releases 的文件名只用英文，构建 7 起包内的程序与说明也一样，`npm run release` 会检查；各版改动见 [CHANGELOG.md](CHANGELOG.md)。

| 目录 | 日期 | 对应源码 |
| --- | --- | --- |
| `release/v1.0.0-build7/` | 2026-12-29 | 标签 `v1.0.0-build7` |
| `release/v1.0.0-build6/` | 2026-12-28 | 标签 `v1.0.0-build6` |
| `release/v1.0.0-build5/` | 2026-12-26 | 标签 `v1.0.0-build5` |
| `release/v1.0.0-build4/` | 2026-12-26 | 标签 `v1.0.0-build4` |
| `release/v1.0.0-build3/` | 2026-12-26 | 标签 `v1.0.0-build3` |
| `release/v1.0.0-build2/` | 2026-12-17 | 标签 `v1.0.0-build2` |
| `release/v1.0.0-build1/` | 2026-12-16 | 没有留存 |
| `release/v1.0.0-preview/` | 2026-12-15 | 没有留存（只剩程序主体，不能直接运行） |

发布新版本：

1. 修改 `package.json` 的 `buildNumber` 与 `android/app/build.gradle` 的 `versionCode`；需要提高版本号时运行 `npm version <版本号> --no-git-tag-version`，其余要同步的位置由 `npm run release:check` 逐一指出；
2. 在 `CHANGELOG.md` 增加一节，标题形如 `## 1.1.0 构建 8 — 2027-01-10`；
3. 提交全部改动；
4. 运行 `npm run release`。版本号不一致、有未提交的改动、版本已发布过，或三个包不是同一次构建，都会中止；
5. 提交新生成的发布说明与校验值。

### 项目结构

```
storm-archive/
├─ src/
│  ├─ core/                 # 纯逻辑：类型、转换、解析、检索、GitHub、IndexedDB、偏好
│  │  ├─ types.ts
│  │  ├─ converter.ts       # 上游 Markdown → 简洁 Markdown & 块解析
│  │  ├─ catalog.ts         # 语言 README 目录解析与目录树对账
│  │  ├─ github.ts          # GitHub API / raw / 镜像下载
│  │  ├─ packs.ts           # 更新检测、增量拉取、快照、本地导入
│  │  ├─ db.ts              # IndexedDB 封装
│  │  ├─ search.ts          # 全文检索
│  │  ├─ background.ts      # 在后台线程里检索、安装内置快照（searchWorker.ts / installWorker.ts）
│  │  ├─ preferences.ts     # 35+ 项阅读设置、主题、默认值
│  │  └─ hash.ts / fontLoader.ts / format.ts
│  ├─ state/                # ArchiveContext、Toast、hash 路由
│  ├─ components/           # 档案室、阅读器、同步、检索、设置、装饰图形
│  ├─ assets/covers/        # 书架海报，文件名是章节编号（游戏美术，不适用 MIT License）
│  ├─ data/faces/           # 各语种的人名与头像对照表
│  ├─ styles/               # 手工编写的视觉系统（base / library / reader / overlays / settings）
│  └─ main.tsx / App.tsx
├─ public/
│  ├─ seed/                 # 五语种内置快照（.json.gz）与索引
│  ├─ faces/                # 正文人名前的人物头像（游戏美术，不适用 MIT License）
│  ├─ icons/ · icon.svg     # PWA 图标
│  ├─ manifest.webmanifest
│  └─ sw.js                 # Service Worker
├─ windows/                 # Windows 版外壳（WebView2，C#）
├─ electron/                # macOS / Linux 与开发用的 Electron 外壳（主进程与 preload、storm:// 协议）
├─ android/                 # Capacitor 8 Android 原生工程（签名、图标、启动页、SystemBars）
├─ capacitor.config.json    # Capacitor 应用 ID、离线资源目录与系统栏配置
├─ scripts/                 # seed / pipeline 校验 / 图标 / 截图 / dist 清理 / Android 构建与 QA
├─ docs/                    # 便携版说明与 README 截图
├─ build/                   # icon.ico / icon.png
├─ screenshots/             # 开发 QA 截图（不参与打包）
├─ release/                 # 按版本归档的安装包、发布说明与校验值
├─ out/                     # 打包中间产物，可随时删除
├─ dist/                    # Vite 构建输出
├─ package.json / tsconfig.json / vite.config.ts / index.html
└─ README.md / CHANGELOG.md / LICENSE
```

### 技术栈

- **React 19 + TypeScript + Vite 8**，无 Tailwind、无 UI 组件库；全部界面与装饰图形手写 CSS/SVG；
- **WebView2**（Windows 版，外壳用 C# / .NET Framework 4 编写）；
- **Electron 45**（macOS / Linux 与开发调试）；
- **Capacitor 8.7.1**（Android WebView 原生壳，minSdk 24 / targetSdk 36，Gradle 8.14.3 / AGP 8.13.0）；
- **IndexedDB (`idb`)** 保存语种包、章节、检索索引、进度、书签；
- **fflate** 解压内置快照，**JSZip** 导出 Markdown 压缩包；
- **Fontsource** 本地字体：Noto Serif/Sans SC、Cormorant Garamond、Bodoni Moda、Cinzel、Special Elite、IBM Plex Mono、ZCOOL XiaoWei、LXGW WenKai（字体文件按需加载，霞鹜文楷的样式表也延迟到选用时载入）；
- 无后端、无遥测、无分析脚本；除 GitHub 更新检查与下载（以及可选镜像）外不发起网络请求。

---

## 验证记录

在本轮开发环境中实际完成：

- `npm run typecheck`：通过；
- `npm run verify:pipeline`：五语种 692 文件、7,660 幕、3,151 小径、0 错误；
- 内置快照与上游 Git 树哈希逐文件比对：690+ 文件全部一致；
- Playwright（Chromium）桌面与移动端交互回归：
  - 首次自动载入内置快照、档案室分类与排序、卷首继续阅读；
  - 章节目录跳转、继续滚动、分幕翻页、方向键翻页、翻至卷末；
  - 阅读进度保存、刷新后恢复到原幕原段、读完状态写入书架与阅览记录；
  - 书签添加/跳转/删除，收藏与筛选；
  - 检索（中英文/标题/正文）、快捷键 `Ctrl+K`、搜索结果跳转并高亮；
  - 阅读设置全部页签（字体、主题、对白样式、纸面质感、阅读引导、雨声、方案、自定义 CSS）与刷新后持久化；
  - 字体按需加载（霞鹜文楷动态 CSS 与字体文件）；
  - 从 GitHub 实际拉取 English 语种 137 章并完成转换与入库（约 15 秒）；
  - 从本地源文件夹导入 繁體中文 136 章并完成转换；
  - 导入后再次检查更新，正确识别为「时间线可以对齐 / 0 章节变化」；
  - 导出单章 Markdown、导出 Markdown 压缩包、清除阅读记录、移除语种包；
  - 生产构建的 Service Worker 安装、离线刷新、离线打开阅读器与离线全文检索；
  - 打包后的 Electron 可执行文件（构建 5 及更早，从最终 ZIP 解压的 `暴雨档案.exe`）启动、`storm://` 协议、自定义标题栏、内置快照与阅读器；
  - Windows 便携 ZIP 构建成功。
- 未完成/未验证项：
  - macOS / Linux 二进制未在本机生成与签名；
  - 正式代码签名未配置（Windows 首次运行会有 SmartScreen 提示）。

### 本轮改进验证（Playwright / Chromium）

- 语言选择面板的层级回归：展开后可覆盖卷首与卷宗区并正常点击；
- 双语对照：载入 English 内置快照后开启对照、更换主语言并自动互换上下顺序、分幕模式下保持对照；在 English 未收录的卷宗（例如主线 114）自动显示停用提示并恢复单语显示，回到已收录章节后自动恢复对照；
- 双语布局切换后，TOC 跳转与已保存的幕位置仍能正确恢复；
- 跨卷跳转：独立窗口列出全部六个分类，可从主线直接跳到活动剧情等其他大类；
- 编号显示：首页卡片/卷首、阅读器面包屑/目录/章题、卷末导航、检索结果、阅览记录、同步变更列表均不再显示章节编号；阅读器也不再显示原始幕编号与小径序号；
- 默认主题迁移：首次启动从旧默认「手稿」「旧银幕」换到「夜场」，显式选择的「暴雨夜」等主题不被覆盖；
- 移动端 390×844：档案室、阅读器与双语对照上下排列版式正常；
- 全流程 0 个 page error。

### Android 构建与签名验证

- Capacitor 8.7.1 工程，`studio.stormarchive.reverse1999`，versionName 1.0.0（构建 1 为 versionCode 1，构建 2 为 versionCode 2，构建 3 为 versionCode 3，构建 4 为 versionCode 4，构建 5 为 versionCode 5，构建 6 为 versionCode 6，构建 7 为 versionCode 7），minSdk 24 / targetSdk 36；
- Gradle 8.14.3 + AGP 8.13.0 + JDK 21 执行 `assembleRelease` 成功；
- `apksigner verify --verbose --print-certs`：`Verifies`，v2 / v3 签名均通过，单签名者，RSA 4096，证书 SHA-256 指纹如「直接使用」章节；
- `zipalign -c -P 16 -v 4`：`Verification successful`；
- `aapt2 dump badging`：应用标签「暴雨档案」、包名、版本、minSdk/targetSdk 与启动 Activity 均正确，图标为 Old Screen 自适应图标；
- Android 资源打包会把 `seed.*.json.gz` 展开并去掉 `.gz` 后缀，`fetchSeedFile` 已增加回退到同名 `.json` 的逻辑；用模拟 Android 资源布局的 Web 服务器验证：`.json.gz` 返回 404 后改用 `.json` 成功启动档案室并载入 18 卷，页面无错误；
- 当前环境没有可用的 Android 真机，且 Windows Hypervisor Platform 未启用，未执行模拟器/真机上的 `adb install` 与启动测试。

---

## 已知边界与设计取舍

- 为满足「相对简洁的 Markdown」与离线阅读，**上游折叠框内的「客户端原文」和异文变体不进入阅读正文**；只保留阅读版正文、选项及其分支回应；
- 双语对照在同一幕内按台词和段落结构匹配，未配对的内容单独显示。译本增删、合并台词时可能出现局部偏差；对照语种缺卷或幕次顺序不一致时整卷暂停对照；
- 界面暂时隐藏章节编号、原始幕编号与小径序号，内部路由、检索、排序、进度与书签仍依赖这些编号；目录幕序数、书签序号等列表序号不受影响，后续可再统一定义编号样式；
- 上游中以 `{img}` 标记的图片没有随仓库打包，转换为段落分隔并移除占位；如未来上游提供图片资源，可在现有管线上扩展资源下载；
- 语言包目录解析以当前 README 结构为基础，同时对标题命名、目录树缺漏、README 漏列与多语种标题做了容错与回退；若上游未来彻底改变文件结构，需要同步更新 `catalog.ts` / `converter.ts`；
- GitHub 更新检测依赖公共 API，未登录用户受每小时 60 次限制；应用不会绕过配额限制，镜像只影响原始文件下载；
- 内置快照是上游某一时刻的副本，不会自动更新，除非重新运行 `npm run seed` 并发布新版本；日常剧情更新通过 GitHub 同步完成；
- 书签、阅读进度、设置按设备/浏览器存储，不会云同步；卸载/清除浏览器数据会导致本地数据不可见；
- Windows 版不再内嵌浏览器内核，改用系统的 WebView2，解压后约 73 MB（构建 5 为 405 MB）；体积主要是内置快照、书架海报与字体。未签名的大体积主程序会被火绒等安全软件长时间扫描，构建 5 及更早的版本开机后第一次打开因此要等半分钟以上；
- Android 版以 Capacitor WebView 承载现有界面，APK 约 81 MB；WebView 中依赖浏览器点击下载的 Markdown 导出（单章 `.md` / 压缩包）未做原生下载适配，需要导出时建议使用 PC 或 Web 版；
- Android 原生壳不注册 Service Worker（资源已随 APK 打包）；内置快照在资源打包时会被 AAPT2 解压并去掉 `.gz` 后缀，应用通过 `.json.gz` → `.json` 的读取回退兼容；
- 项目不包含任何账号、评论、上传、遥测、在线统计或广告模块。

---

## 版权与声明

- 本项目是**非官方、非商业**的同人剧情查阅工具，与《重返未来：1999》的开发商、发行商及其他权利人无隶属或合作关系，也未获其背书。
- 《重返未来：1999》的名称、角色、剧情文本、美术及相关内容的权利归其各自权利人所有。
- 内置快照与从 GitHub 拉取的剧情内容来自社区归档仓库 [Ayanami0312/Reverse1999-Story-Compendium](https://github.com/Ayanami0312/Reverse1999-Story-Compendium)。该仓库及上游整理者与本项目无隶属关系。
- 若喜欢这些故事，请支持游戏官方版本。若发现剧情文本错漏，请向对应上游仓库反馈。
- 书架海报（`src/assets/covers/`）取自《重返未来：1999》的章节封面、活动主视觉图、剧情画面与角色立绘，裁切调整后使用，版权归深蓝互动所有。
- 人物头像（`public/faces/`）取自《重返未来：1999》，缩小并调低饱和度后使用，版权归深蓝互动所有。
- 本仓库**源代码**以 MIT License 发布（见 [LICENSE](LICENSE)）；该许可不适用于剧情文本、角色、名称、书架海报、人物头像或内置快照中的游戏内容。

---

## 致谢

- 剧情文本与阅读版整理：[Ayanami0312/Reverse1999-Story-Compendium](https://github.com/Ayanami0312/Reverse1999-Story-Compendium) 及其上游维护者、贡献者；
- 字体：Noto Serif/Sans SC、Cormorant Garamond、Bodoni Moda、Cinzel、Special Elite、IBM Plex Mono、ZCOOL XiaoWei、LXGW WenKai（SIL Open Font License 等，各自版权归原作者）；
- 所有让这些故事被保存下来的人。
