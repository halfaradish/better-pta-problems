# 更好的题目集（Better PTA Problem Sets）

一个针对 [PTA（pintia.cn）](https://pintia.cn) 的浏览器扩展：在「活跃题目集」「所有题目集」列表页**按课程分组与筛选**，并给卡片加上课程徽章与截止倒计时，解决不同课程题目集混在一起、难以浏览的问题。

主要能力：

- **课程分组 / 筛选与跨页聚合**——复用 PTA 自己的列表接口，筛选条常驻吸顶并区分课程开放状态；
- **答题状态与进度**——卡片显示 `已完成` / `未完成` / `未答题` 胶囊与 `已作答 N/M`，口径为「有提交就算」；
- **题目关闭提醒**——两条通道，任一开启即生效：**浏览器通知**（v0.10，默认开、零配置、纯本地，截止前 3 天 / 1 天各弹一次，点击直达题目集）与**邮件提醒**（可选，v0.6，配自建轻量后端，浏览器没开也能收到）；
- **自动答题**（实验，v0.9，默认关）——用你自己的 LLM 账号作答判断 / 单选 / 填空 / 编程题 / 函数题（编码题批量并行：一次收题 → 并发请求模型 → 逐题真实提交；v0.12.1 起题干/选项含图题（含纯图片编程题）支持视觉模型识别；v0.12.2 起可只重做判分错误的编码题，已通过的题不再消耗 token；v0.12.3 起流式生成只要还在出字就不再按 300s 总上限中断；v0.12.4 面板改版：单页行式布局 + 高级设置抽屉，说明文字改为悬停提示，「含图题」默认开启）；
- 另有「新标签页打开题目集」（默认开）等小开关。

当前版本 **v0.12.5**：**适配 PTA 2026-12 列表页改版 + Firefox for Android 142+ 支持**——题目集卡片改直达 `/exam` 链接、关闭时间新文案（`开放 … 关闭 …`）与相对倒计时（`（…后）`）识别、旧 `/overview` 继续兼容（修复改版后筛选条/徽章/进度整套静默失效）；Firefox for Android 142+ 可装（manifest 最低版本、弹窗整页布局与移动端提示，自动答题为实验支持）；Chromium 弹窗恢复固定 360px 宽度（不再被百分比 `max-width` 压成竖条）。v0.12.4 的**自动答题面板改版**、v0.12.3 的**流式生成不按 300s 总上限误杀**、题干图片识别、批量并行等详见逐版本历史[《路线图》](./docs/路线图.md)，文档索引见文末。

商店发布：已支持 Chrome / Edge / Firefox 三份 manifest 与 `--target` 多目标构建，商店 zip、Firefox `web-ext lint`、manifest 校验都进了 CI；提交步骤见[《商店上架》](./docs/商店上架.md)，数据口径见[《隐私政策》](./docs/隐私政策.md)。

## 目录结构

```
better-pta-problems/
├── src/                      # 扩展源码（构建入口）
│   ├── manifest/             # base.json + chrome/edge/firefox 三份 overlay（单一版本来源）
│   ├── shared/               # 内容脚本与弹窗共用：ext() 跨浏览器 API、设置定义与迁移、提醒通道判定、通知档位判定、PTA URL 形状、时间、小工具
│   ├── content/              # 内容脚本：课程识别与归并、跨页聚合、答题进度、视图渲染、原生卡片装饰、提醒上报
│   ├── background/           # 后台（Chrome service worker / Firefox 事件页）：浏览器通知、邮件转发、OpenCode 网关转发
│   └── popup/                # 工具栏弹窗（主页面＝开关列表 + 三个入口行；提醒 / 课程规则 / 配置导入导出各为右滑子页面）
├── extension/                # 构建产物 + 静态资源（发版 zip 里的 extension/ 子文件夹来源，可直接加载）
│   ├── manifest.json         # MV3 清单
│   ├── background.js         # ← 由 src/background/ 构建
│   ├── content/
│   │   ├── core.js           # ← 由 src/content/ 构建（勿直接编辑）
│   │   └── styles.css        # 注入样式（PTA 令牌，明暗跟随页面主题）
│   ├── popup/                # ← popup.js 由 src/popup/ 构建
│   └── icons/                # 扩展图标
├── dist/                     # 构建/打包产物（gitignore）：edge/、firefox/、store/*.zip
├── test/                     # node:test 单元测试（识别/归并/整组分页/时间文案/设置迁移/数据源记账/答题进度口径/通知档位/三份 manifest）
├── preview.html              # 设计预览页（复刻 PTA DOM + mock 接口 + 实际运行 core.js 产物）
├── package.json              # 构建（esbuild）、manifest 校验、商店打包与测试脚本
├── server/                   # 邮件提醒通道的后端（Node + node:sqlite + Nodemailer，部署见其 README）
├── docs/                     # 设计文档与使用指南（索引见文末《文档》）
│   ├── 安装教程.md
│   ├── 核心结论.md
│   ├── 课程识别策略.md
│   ├── 布局设计.md
│   ├── 自动答题.md
│   ├── 自动答题初探.md
│   ├── 提醒.md
│   ├── 路线图.md
│   ├── 发版流程.md
│   ├── 商店上架.md
│   └── 隐私政策.md
└── tools/                    # 多目标构建、三份 manifest、商店/GitHub 打包、图标生成、本地预览服务器
```

## 安装与更新

**普通用户**：到 [Releases](https://github.com/halfaradish/better-pta-problems/releases) 下载最新的 `better-pta-problems-v*.zip`，解压到一个固定位置，双击里面的 `安装教程.html` 跟着做即可。压缩包解压后是一个目录，里面是扩展本体 `extension/` 与《安装教程》——在 `chrome://extensions`（Edge 为 `edge://extensions`）打开开发者模式，点「加载已解压的扩展程序」，**选解压目录里的 `extension` 子文件夹**。升级时把新包里的 `extension` 覆盖到同一位置、回扩展页在卡片上点「刷新」（↻），设置不会丢。完整说明见[《安装教程》](./docs/安装教程.md)（同一份正文打包时渲染成压缩包里的 `安装教程.html`）。

**从商店安装**（Chrome Web Store / Edge Add-ons / Firefox AMO）：上架后可直接在商店搜索“更好的题目集”。Firefox 桌面需 140+，**Firefox for Android 需 142+**；Android 上从浏览器菜单 →「扩展」打开弹窗，列表增强、进度与提醒可用，自动答题为实验支持。商店版与 sideload 版的扩展 ID 不同，`chrome.storage` 不会自动迁移——从旧版升级前先在弹窗「配置导入导出」里导出，装好商店版再导入。提交与上架进度见[《商店上架》](./docs/商店上架.md)。

**从仓库源码**（开发者）：`chrome://extensions` → 开发者模式 →「加载已解压的扩展程序」→ 选仓库里的 `extension/` 目录（构建产物已随仓库提交，克隆后无需先构建）。

本地预览：浏览器直接打开 `preview.html`（mock 了数据与接口，实际运行 `core.js`，可验证聚合/筛选/折叠/模式切换）。

## 开发

源码在 `src/`，用 [esbuild](https://esbuild.github.io/) 打包。`extension/` 是**提交进仓库的 Chrome 构建**（漂移守卫对象，`preview.html` 与 GitHub 发行包都用它）；Edge / Firefox 构建在 `dist/` 下按目标生成，不提交。

```bash
npm install
npm run build                          # 默认 --target chrome，写回 extension/
npm run build -- --target chrome       # extension/
npm run build -- --target edge         # dist/edge/
npm run build -- --target firefox      # dist/firefox/
npm run build -- --target all          # 三份都出
npm run dev                            # 监听重建 Chrome
npm run validate:manifests             # 三份 manifest 的公共字段 + Chromium/Firefox 专属键
npm run lint:firefox                   # web-ext lint（AMO 上传前置检查）
npm run package:store -- --target all  # dist/store/ 三个商店 zip（根目录 manifest）
npm run package                        # GitHub Release 用的 extension/ + 安装教程 zip
npm test                               # 174 例单测（含三份 manifest 契约、ext() 跨浏览器口与 Android UA 判定）
```

- 改代码改 `src/` 下的文件；`extension/` 里的 `content/core.js`、`background.js`、`popup/popup.js` 是产物（首行有「构建产物」标记），不要直接编辑。
- 三份 manifest 的唯一来源是 `src/manifest/base.json` + `chrome/edge/firefox.json` overlay；版本号只改 `base.json`，重新构建后会写进 `extension/manifest.json`。
- 跨浏览器 API 统一走 `src/shared/ext.js` 的 `ext()`：Chrome/Edge 用 `chrome.*`，Firefox 用 `browser.*`；不要在业务代码里直接写 `chrome.`。
- 发行包由 [tools/package.mjs](./tools/package.mjs) 组装；商店包由 [tools/package-store.mjs](./tools/package-store.mjs) 组装（zip 根目录直接是 `manifest.json`，不带父目录与安装教程）。
- CI（[check.yml](./.github/workflows/check.yml)）在每次推送/PR 跑单测、`build --target all`、产物漂移守卫、三份 manifest 校验、Firefox `web-ext lint`、GitHub 发行包与三个商店包的打包冒烟。
- Firefox 构建要求桌面 140+、Android 142+（`data_collection_permissions` 与运行时同意 API），使用 `background.scripts` 事件页；Chrome/Edge 使用 `background.service_worker`。
- 发版（维护者）见[《发版流程》](./docs/发版流程.md)；商店提交见[《商店上架》](./docs/商店上架.md)。

## 已知限制

- **PTA 改版**：接口路径、`.pc-list`、分页条类名（`paginationWrapper_*`）等若变化，表现为聚合退化为当前页分组或静默不注入，页面本身不受影响；控制台有警告。
- **聚合请求按路由记录**：PTA 标签切换是 SPA（同一文档），扩展把页面发出的列表请求按路径分别记录（v0.3.1 修复：此前取"全局最新请求"，快速切换标签"所有→活跃→没加载完就切回"会把活跃页的请求错当所有页的数据源，导致串页）。换页时筛选状态自动重置为全部。
- **聚合失败自动恢复**（v0.5.3）：切换路由会中止在途的旧聚合请求（不产生报错）；请求失败（网络抖动等）30 秒后自动重试，期间暂用上次聚合结果，从未成功过才退回当前页数据——插件视图可能短暂变少，页面本身不受影响。
- **排序语义**：组序 = 聚合数据（即用户在 PTA 选的排序）中各组首次出现的位置；组内保持该排序。
- **"已开考"徽章启发式**：关联考试 + 已开始 + （开放中或 7 天内关闭）时显示；极老考试集与 PTA 展示可能有细微出入。卡片自带 PTA 精确倒计时（"距离关闭还有…"）时不再叠加插件的倒计时。
- **答题进度的适用范围**（v0.8）：只对**考试型**（PTA 返回了 `examIdByProblemSetId` 关联）且**已开始、未关闭**的题目集显示——非考试型题目集 PTA 不提供进度接口（它自己的概览页也只显示"未答题/答题中"），已关闭的题目集不再取数（补做不了，也避免为几十个历史题目集逐个打接口）。进度按 2 分钟缓存，刚答完题切回列表页可能最多滞后 2 分钟。
- **暗色模式**：设置弹窗跟随系统（暗色取 PTA `.dark` 的实际取值）；注入的列表页 UI 与悬浮答题面板跟随 **PTA 自己的主题开关**（实测它的 `dark` 类挂在 `<body>` 上，所以是页面主题说了算，不是系统）。
- **提醒的同步时机**：打开 PTA 任意页面约 2 秒后自动上报一次；「进行中」页的聚合刷新可在会话中途捕获教师改期；配置变更即时推送。两个通道各自独立开关（v0.7.1 起不再依赖「启用增强」，关掉页面增强也能收提醒）。
- **浏览器通知只在浏览器运行时才会响**（v0.10）：完全退出期间不弹，重新打开浏览器后会补判一轮（只要还没到截止时间，错过的档位会补上）；系统通知被关（专注助手等）时也不会弹，弹窗入口行会红字提示「系统通知已关」。要覆盖关机时段请用邮件通道。
- **Firefox 140+ / Android 142+**：桌面 Firefox 要求 140 或更高；Firefox for Android 要求 142+（`data_collection_permissions` 与运行时同意 API 自 142 起支持）。Android 上列表分组、答题进度、浏览器通知与邮件提醒可用；自动答题依赖题目页的桌面结构（侧栏题型锚点、编程编辑器），移动端为实验支持，收集不到题型/编辑器时请改用桌面版。Firefox 的通知不支持按钮，提醒只能点通知正文打开；host 权限可被用户撤销，开启自动答题/邮件提醒时弹窗会补请权限与数据收集同意。Android 的 `storage.sync` 不与 Mozilla 账号同步，设置只在本机。
- **商店版与 sideload 版扩展 ID 不同**：`chrome.storage` 不随安装方式迁移；换渠道前先用「配置导入导出」备份。

## 文档

| 文档 | 内容 |
|---|---|
| [安装教程](./docs/安装教程.md) | 面向普通用户：解压后怎么装进浏览器、怎么升级、常见问题（打包时渲染成压缩包里的 `安装教程.html`） |
| [核心结论](./docs/核心结论.md) | 可行性依据、数据来源与接口细节、徽章推导、SPA 稳定性设计、备选方案对比、风险缓解、验证记录 |
| [课程识别策略](./docs/课程识别策略.md) | 六层识别管线、归并算法与阈值、真实数据验证 |
| [布局设计](./docs/布局设计.md) | 视图状态机（全部=分组/平铺、课程筛选=平铺）、卡片元素、吸顶筛选条、本地预览 |
| [自动答题](./docs/自动答题.md) | 使用步骤、模型服务与 API Key 配置、跳过与中止、含图题与编程题的真实提交语义 |
| [自动答题初探](./docs/自动答题初探.md) | exam-submissions 保存协议、题型页 DOM 表单形状、LLM 自动答题的实现与限制 |
| [提醒](./docs/提醒.md) | 两条提醒通道（浏览器通知 / 邮件）的开关与配置步骤、提醒范围、边界与「已完成的不再提醒」 |
| [路线图](./docs/路线图.md) | 已完成版本（逐版本登记）、计划中的 v1.0 |
| [发版流程](./docs/发版流程.md) | 维护者：tag 自动发版、发行包结构、本地打包与校验、tag 重发 |
| [商店上架](./docs/商店上架.md) | 维护者：Chrome/Edge/Firefox 提交清单、权限理由、数据披露、审核风险与更新流程 |
| [隐私政策](./docs/隐私政策.md) | 读取哪些数据、何时外发、第三方服务、用户控制与联系方式 |
