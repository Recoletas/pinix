# Pinax Mobile 日志

## 2026-12-24 漫画工作台接入 Core 0.52 分支

以 d679ff9 为集成基线，保留 A 组备份、编辑器底栏和 Core 固定依赖。核对正文选段、两格制作、重开与位置偏好。修正模拟器测试数据的矩形坐标，并补充浏览器建页后的上下格无重叠断言。详见[集成验证及前后对照](./agent-runs/2026-12-24-comic-052.md)。

## 2026-12-22 手机单页分镜与编辑恢复

从素材新建一页时可先预览分镜，修改或勾选后再建页。增加滑动切格、跨重开的位置恢复、输入未失焦时退后台尝试保存、生成条件提醒及 Android 图片缓存写回。新偏好已登记到备份清单。离线验证覆盖了两格生成、选用和重开，以及主库缺失和写回中断。详见[测试与联调边界](./agent-runs/2026-12-22-comic-resume.md)。

## 2026-12-15 漫画手机工作台与失图恢复

调研 MediBang Paint、CLIP STUDIO PAINT、ibisPaint、Procreate Pocket 与 Firefly 手机版的画布、工具栏、参数和选图位置。从素材卡直达漫画，用底部面板默认新建上下两格。整页可点格，分格面板先呈现当前画面，模型、来源、描述和生成连续排列，另有阶段制作、文字和页面设置。预览大图支持双指缩放和拖动。修正了素材页样式和延时提示影响下一页、跨段选区越界、同世界书跨书素材混入、新建页刷新选择丢失与重开模型回到列表首项。

强停后 WebView 可能只剩选图引用。沿用 Core 的媒资和请求归属，主库尝试严格事务，Android 缓存可核验的新漫画图副本，不能读回时明确显示缺图并允许重读。模拟器验证表明即使应用内可见图片，主库仍可能没有对应二进制。此处没有更改 A 组设备保存合同，没有承诺旧图或缓存的持久性。

最终验证完成。浏览器 225/225，模拟器三轮 24/24，保留原测试环境另验 8/8。手机基础检查 22/22，移动端构建和同步、APK 构建与签名校验通过。世界书导入测试曾超时，未修改时限，全量复测 200/200 及独立复测 6/6 通过。详见[调研和回归记录](./agent-runs/2026-12-15-comic-phone.md)。未连接真实模型，未在物理设备上操作。

## 2026-12-10 漫画模拟器三轮验收与模型弹窗修复

按用户要求实际准备本机Android虚拟测试环境，未改系统虚拟化设置或重启系统。独立任务工具使用Microsoft JDK21.0.13.1、SDK Platform36、Build Tools35/36及Emulator37.3.10；下载来自官方渠道并核对归档校验值。模拟器实际`-accel-check`为WHPX可用；CIM/可选功能的静态值不能替代模拟器实际运行检查。复用已有Gradle8.14.3缓存构建原Android工程，未改依赖锁、Core版本、包名、权限或平台保存合同。

首次debug APK构建/安装通过。在Android15/API35、AOSP WebView124.0.6367.219中发现模型弹窗未补偿全局85%缩放，元素几何和命中点不一致，按钮也小于手机目标。对现有`ImageModelPicker`复用主题owner补偿手机弹层缩放，调整44px按钮、16px表单、受限高度滚动，并接已有`pinax:mobile-back`，先关闭模型层再导航。在既有媒体集成用例内追加缩放来源与原生返回断言，没有增加测试文件或用例数。

修正后APK实际构建成功（244任务，27执行/217缓存，exit0）。产物`android/app/build/outputs/apk/debug/app-debug.apk`，11935229字节，SHA256为`fd38a268923c3418db32c08e4439fb8eab3aa3849e363d0f898c30b99ae59bfa`。它是普通debug APK，测试数据与测试请求拦截保留在外部脚本和独立模拟器内，未作为产品fixture打包。

原生脚本`scripts/comics-android-emulator-check.mjs`核对指定的`emulator-*`及AVD身份后才清空应用测试数据，连接已安装APK的原生WebView，分三轮执行，共19/19、exit0：第一轮6项覆盖模型弹窗、两格连续生成/独立归属、后台和实际`am force-stop`后重开以及系统返回关闭大图；第二轮6项覆盖401保留分镜、继续生成、停止等待/刷新不自动重发；第三轮7项覆盖保存故障只补保存、原生软键盘收起底栏、输入框可见、暗色横屏填满视口及无未捕获异常。截图等布局、键盘和原生绘制稳定后采集，已实际查看弹窗、键盘、横屏画面。

本轮`npm run verify:full` exit0：20/20文件、200/200例、lint/Web/docs/架构体积/结构/diff通过。`npm run verify:mobile` exit0（22/22及移动构建），`npm run mobile:sync` exit0（移动构建和5插件同步）。浏览器初测三轮204/204；模型弹窗修正后再次三轮204/204、exit0，分别保留每轮68项结果。原生最后复测19/19、exit0，截图已核对。验证记录与产物摘要见`docs/agent-runs/2026-12-10-comic-virtual-tests.md`。

边界：测试从预置合成作品、素材、一页两格开始，通道与不同颜色图片为外部确定性夹具，非真实模型质量证据。重开证明该模拟器WebView localStorage/IndexedDB工作区恢复，不证明A组原生媒体文件回执或应用数据被清除后的恢复。正文收素材、系统文件选择器、中文IME组合态、物理真机和真实渠道另验。测试结束关闭虚拟设备、恢复同一开发预览入口；工具和AVD可供复测。无推送部署。无需新增skill规则。

## 2026-12-10 漫画手机交互逐项优化

在同一分支 `feat/comic-mobile-workbench` 继续五项优化。画面区使用明确的「已选用画面 / 草稿已确认 / 最终成品已确认 / 图片待保存 / 请求结果未知」状态，制作区提示下一步；选用阶段图与确认阶段分别保留，重新选用同一张阶段图不会撤销已有确认，直接候选与阶段图之间可明确切换展示。

新增共用大图比较，手机全屏查看、左右滑动和上一张/下一张切换，只有「使用这张」才更新选择，关闭保留原选择。读取失败、选用保存失败均有反馈；Esc、系统返回事件和焦点恢复复用已有临时层合同。默认85%缩放下实测仍占满390px视口、采用按钮44px，320px、深浅主题和横屏均检查。合成两格实际上传图的大图及页面管理截图已查看；截图不含真实书稿、账号或密钥。

快速生图移除自行归档逻辑，改用现有Core恢复队列；图片生成成功后保存失败可「只重试保存」，不再调用模型。页面文字保存提供浏览器保存状态、失败后保留输入与重试，修正原切页flush钩子自注册及吞掉失败的问题。换页/离开路由/刷新前先flush；失败时保留当前编辑。读取生成结果时通过Core草稿owner合并作者最新输入，避免异步媒体读取覆盖编辑。

等待状态按页/格/阶段归属并跨组件重挂载保留，显示秒数和停止等待。停止前尚未发出请求按已停止处理，已发出的请求按结果未知保留；没有自动重试或宣称渠道已取消。请求活动通知会更新当前界面，切格后回来仍能停止/恢复；上传与批量请求的目标也在开始时冻结。使用现有请求活动表和Core持久化owner，未增加业务存储副本。

手机点页名或菜单、桌面页面管理提供改名、复制及序列内前后移。复制复用图片引用、生成新页/格/文字ID，清理所有在途请求；序列内插入与排序经原`saveComicPages`一次写入，明确过滤当前作品。独立页需作者显式组成序列后排序，不更改既有单页排序合同或新增存储键。

本轮浏览器脚本实际68/68（exit0），覆盖候选显式采用/滑动、保存故障后只补保存、草稿失败留存、复制身份/作品隔离/原子页序、停止等待/刷新不重发、切格恢复、阶段确认保持与晚返回归属。已有Vitest媒体用例内追加保存故障、复制与排序断言，未增加测试文件或用例数量。`npm run verify:full` exit0：20/20文件、200/200例、lint无新增error、Web/docs构建、架构体积/结构门禁和diff通过。一次与浏览器并行的全套运行出现世界书PDF导入5秒超时；最终单线程独立执行通过，没有更改用例超时或测试预算。`npm run verify:mobile` exit0（检查22/22、移动构建）；`npm run mobile:sync` exit0（移动构建、5个Capacitor插件同步）。更新手册、计划、状态与复用台账后再次构建文档并检查diff。

无新依赖、Core包、平台权限或存储键；未推送部署。原生界面只说明工作区已更新及设备保存尚未接入，A组媒体文件/回执、APK、真机IME/系统返回/进程强停和真实渠道质量仍未验。浏览器网络为隔离确定性夹具，不计为真实模型或原生文件保存验收。沿用现有skill，无需新增规则。

## 2026-12-10 漫画手机信息架构重设计

用户反馈初版仍像桌面面板缩小，本轮按现有 `ui-style-check` 补做完整首屏与任务路径评估。初版重复的工作区/页面/分格导航、预览和配置占据首屏，制作操作藏在长表单内，桌面默认85%缩放还使44px CSS控件小于实际触控目标。

重设计保留原数据owner与Core媒体流程，改为单行页头（返回写作、当前页、页面菜单）和底部页目录/整页预览/分格编辑。手机隐藏桌面工作区标签，编辑区用横向缩略图选格和画面/制作/文字/页面设置四个分区。切分区回到开头，当前格、内容、候选保留；整页点格直接进入画面编辑，调整版式显式展开工具。选中画面的手机预览采用只读图片，避免阅读时拖动改变取景。手机漫画区域补偿UI缩放，沿用主题与偏好所有者，键盘打开时收起底部导航。

验收目标为390px未滚动首屏可见画面输入和生成按钮、点击整页中的格子一步进入对应编辑、制作分区直接出现上传、文字和页面设置独立可达。实际合成书稿截图在默认85%缩放下生成按钮为140×44px，底边528px、底栏顶779px；画面和当前图片均可见。另查看320px、844×390横屏及深浅主题，覆盖键盘状态模拟。沿用现有规则，无需另增skill。

本轮实际命令均exit0：`npm run verify:full`（2线程、20文件200例、lint/Web/docs/架构门禁/diff）；漫画浏览器脚本50/50；`npm run mobile:check` 22/22；`npm run mobile:sync`（移动构建和5插件同步）。在已有测试中追加分区切换断言，浏览器新增首屏、直接进入对应格、上传/文字/导出可达性、四档实际缩放和键盘状态检查。初次并发全套有两项5秒超时，改为2线程运行通过，用例、预算和超时均保持原配置。模拟图片请求只证明合同；APK、真机IME/系统返回/进程强停、真实模型和A组原生媒体持久化仍需单独验证。

## 2026-12-10 漫画工作台手机适配

`feat/comic-mobile-workbench` 从 `d4ab838` 实施首版。保留既有页面、Core媒体业务与唯一存储owner，手机可直接切换页面计划/整页制作和目录/页面/当前格。主要按钮、表单与切格按钮至少44px，候选缩略图放大并提供可访问选择状态；切格栏在编辑区滚动时吸顶，输入字号16px，横屏低高度导航压缩，底部留安全区。桌面收起检查器后缩屏仍能打开当前格，空画面或缺素材时显示生成条件提示。

在现有200例内补充空画面提示回归，漫画浏览器脚本新增10项检查，覆盖桌面收起后缩屏、触控尺寸、候选选择、切区保留和刷新恢复。Windows架构检查使用平台路径分隔符识别测试及页面目录，修复原脚本将测试依赖计为生产实验依赖的问题，沿用原门槛。

实际验证均exit0：`npm run verify:full`（20文件/200用例、lint、Web构建、架构门禁、diff、VitePress）；`node scripts/comics-nightly-check.mjs`（40/40，运行时选择本机Chrome、复用隔离Vite）；`npm run mobile:check`（22/22）；`npm run mobile:sync`（移动构建、5插件同步）。另用隔离合成书稿经真实界面建两格、上传并确认两张图片，查看390px明暗主题及844x390横屏截图，320px无横向溢出。模拟图片渠道只验证请求/候选合同。

当前环境只检测到Java8，APK构建、Android真机输入法/系统返回/强停恢复及真实模型尚未验证。漫画页与媒体元数据仍被现有原生快照排除，需与A组接媒体文件及保存回执后单独验收。复用台账、计划和漫画用户手册已同步。

## 2026-12-15 — 升级到 @pinax/core 0.52.0（最新内核）并验证

- 从 `Recoletas/pinax-core` main（`b943ef8`，v0.52.0）打包升级 Pinix：`vendor/core/pinax-core-0.52.0.tgz` + provenance、`package.json`/lockfile；在含 A 方向工作的 `fix/a-workspace-zip-export` 基础上新建分支 `feat/core-0.52-mobile`。
- 宿主适配：移植 `proposeWorldTurn`/`requestProposalTool` 并注入体验回合协调器（0.45+ 新要求）；Dexie 账本库升级到 Core schema v5–12（worldClaims/disclosures/claimUses/manuscriptEditions/manuscriptChapterRevisions 等表，v6 含旧数据迁移）并同步 factLedger 导出；工作区备份校验改用 `manifest.domains.factLedger` 契约（账本备份 schemaVersion 24）；工具消息断言改用 `parts[0].output`。
- 验证：Core 0.52 `npm test` 19 files/172 tests exit 0；Pinix ext4 `verify:full` 20/20 files、200/200 tests、exit 0，`mobile:check` 22/22；模拟器（Android 16）新 APK 保留旧数据并验证 20 章书稿/切章、8 个底部面板布局与工具栏无重叠、世界书新条目写入、ZIP 备份（账本 schemaVersion 24、13 张表、无 unavailable、12 条目）与恢复预览、真实 DeepSeek 助手问答、只读快照失败提示+恢复后切后台落盘。

## 2026-12-14 — 修复手机底部弹出层与工具栏重叠（20 章长稿走查）

- 模拟器（Android 16）用真实项目走查：DeepSeek 生成 20 章×约 2000 字《长夜书院》经「导入书稿」导入；测过章节 CRUD/切换、编辑器工具、批注→改写候选→采用、角色/设定新建与 AI 补全、地点、推演（Rehearse→草稿→采用）、助手、双栏、历史、暗色主题、AI 设置连接测试、ZIP/JSON 导出与章节/分镜导出等。未发现新的半屏/溢出 bug，但发现底部弹出层盖住工具栏。
- 根因：手机底部工具栏（48px 按钮 + 1px 边框 + 6px 横向滚动条）约 55px，而 inspector、双栏、推演、干预 composer/ghost、快捷词都硬编码 `bottom: 44px`，导致弹出层压住工具栏顶部约 9px（双栏时图标被裁切、顶部点击命中被遮挡）。
- 修复：手机端 `.writing-tool-rail` 隐藏横向滚动条；`.writing-page` 定义 `--writing-mobile-tool-rail-height: calc(49px + env(safe-area-inset-bottom, 0px))`，上述弹出层统一按其顶起；`uiControlContract` 并入回归断言。
- 验证：模拟器新 APK 上 Split view 与 Characters 面板底 797 vs 工具栏顶 798（overlap=0），工具栏顶部命中 Comments；`npm run verify:full` exit 0（20/20 文件、200/200 用例），`mobile:check` 22/22。

## 2026-12-14 — 修复大纲/角色/设定检查器窄屏正文半屏

- `src/pages/Authoring.block-native.css`：把 `.wall__main.has-inspector:has(> .writing-inspector.is-catalog-workbench)` 的四列网格规则限定在 `@media (min-width: 1181px)`。该规则特异性高于 ≤1180 媒体查询的覆盖层/单列重置，导致窄屏仍使用 `240px minmax(360px,1fr) clamp(520px,38vw,600px) 52px`，正文只占一半并留下空白。
- 复现/验证（Web 390px 视口 + Android 16 模拟器新 APK）：修复前大纲/角色/设定 `grid-template-columns: 240px 360px 520px 51.99px`、`wall__dossier` 204px；修复后与批注一致单列、`wall__dossier` 390/412px 满宽；800/1024px 与批注一致，1440px 仍保留宽屏 catalog 列。`uiControlContract` 并入回归断言。
- 验证：`npm run verify:full` exit 0（20/20、200/200）；`npm run mobile:check` 22/22；`build:mobile`、`cap-sync`、`assembleDebug` exit 0。

## 2026-11-06 Core 开发与各端更新

按作者最新目标收缩范围：共享业务在独立 Core 仓库修改，Web/Pinix通过版本更新消费，不把UI默认文件存储、原生设备或Next迁移作为这条流程的前提。本轮新增开发连接、恢复、状态和固定包更新命令；开发连接只改变node_modules，正式安装继续使用不可覆盖的tarball/provenance。Core代码本轮没有改动。

验证（本轮实际运行，均exit0）：Web/Pinix `npm run core:workflow:smoke`，覆盖两宿主隔离、源码编辑、Vite实际读取、依赖清单不变、恢复、脏源/同版本变更拒绝、断链恢复与npm ci；临时宿主安装实际0.16包并连接独立源码/导入/恢复；Web `npm run core:smoke`；两端定向eslint；Web `npm run verify:full` 30文件290例，Pinix同命令20文件200例；Pinix `npm run mobile:check` 22/22。未新增Vitest用例。无作者数据、用户服务或Next变更，未推送部署；本轮未做Windows命令或设备实测。

共享逻辑兼容修改后，各端只更新依赖、验证并构建；新端口或破坏接口仍需Host适配。操作说明见 `docs/engineering/core-development.md`。不需要新增工作流规则。

## 2026-09-23 — 同步成果提交与推送

- 已将 Pinax 优化同步、Android 持久化 seam、此前桌面工具精简及当前团队文档交接提交为 `7d432b7`（`chore(android): sync reviewed Pinax improvements`），推送到 `origin/chore/android-trim-tooling`；远端新建分支并设置 upstream tracking。没有推 main、改写历史或推 Pinax 上游。
- 可从 [GitHub PR 创建页](https://github.com/Recoletas/pinix/pull/new/chore/android-trim-tooling)发起审查；合并前由团队按 PR 流程 review。

## 2026-09-23 — 上游同步后的文档收敛

- `/root` / `chore/android-trim-tooling`：统一 STATUS 当前主线与工作分支口径，移除复用台账里的个人本地源路径；记录当前上游 SHA、实际引入的功能依赖和后续“小切片”同步流程。README、文档导航、计划与验证页改为按职责/证据级别阅读，强调 Android sync 不等于 APK/真机通过。
- 修正 Android 主线下一步为配置 JDK 21/SDK 36、构建 APK、安装设备、按模板验收；历史机器工具链检查标明为 2026-09-16 观察值，不当作当前所有组员的环境事实。
- 验证：`npm run verify:full` exit 0（20/20 files、200/200 tests、Web/docs build、架构体积/结构门禁及 diff）；`node scripts/check-public-links.mjs` exit 0（6 个公共入口、29 条本地链接、0 断链）。

## 2026-09-23 — 同步 Pinax 上游优化

- `/root` / `chore/android-trim-tooling`：审阅并同步 `pinax-upstream/main@6f96c92`（相对 Pinix 固定基线 `c70c3b4` 前进 59 commits）；不做整树合并。带入写作审阅/续写、资料来源与记忆、完整工作区 ZIP、英文界面、图片模型配置校验、运行时拆分，以及依赖、许可、必要素材和架构/CI 门禁。排除不适用于 Pinix 的 Web 部署、品牌与上游文档；保留 Android 启动恢复、API 地址、持久化和分享 adapter。
- 备份恢复耐久性：轻量 JSON 与完整 ZIP 还原后显式等待 `flushNativeStorageMirror()`；原生快照失败时保留当前会话、不自动刷新，并明确提示用户不要强杀。
- 验证：`npm run verify:full` exit 0（20/20 files、200/200 tests、lint、Web build、架构体积/结构门禁、diff、docs build）；`npm run mobile:check` exit 0（22/22）；`npm run mobile:sync` exit 0（Web 资源构建及 5 个 Android 插件同步）；`npm run ci:authoring-smoke` 与 `npm run ci:workspace-backup-smoke` exit 0（无 Key 合成数据场景）。
- 限制：浏览器 smoke 只验证 Web 工作流/备份合同，不证明 Android 原生写盘；此次补充了同步接缝但需设备故障矩阵复核。未构建 APK、未跑真机、未调用真实模型；未提交或推送。

## 2026-09-16 — 新成员上手与 Android 文档完善

- `/root` / `chore/android-trim-tooling`：新增 `docs/getting-started.md`，覆盖克隆、Node、无 Key 写作、Windows/WSL 工具链隔离、可选 Android Studio / 命令行安装、JDK 21/SDK 36、Gradle、APK 安装、可选 AI 服务及常见报错。Windows 使用 `gradlew.bat`，Bash 使用 `./gradlew`；明确 Android CLI 迁移提示与官方参考入口。
- 新增 `docs/templates/android-acceptance.md`：构建、安装、中文输入、保存/强杀/恢复、离线/导出与真实模型分别记录，不将 Web 或 sync 通过等同于设备通过。
- 统一 README、CONTRIBUTING、docs 导航及 VitePress 品牌/入口；修正团队文档的 Git 历史说明，补齐首个 PR、评审和维护者发布清单；历史 Web 路线图与当前 STATUS/PLAN 分开。业务入口与读写 owner、依赖、平台接口均未改变。
- 验证：10 份文档的 79 个本地链接及 53 处 npm 命令引用检查通过；`npm run verify:full` exit 0（20/20 文件、200/200 用例、Web/docs build；lint 0 error、141 个既有 warning）；`npm run ci:authoring-smoke` exit 0，覆盖无 Key 欢迎页、低敏诊断、合成稿件导入/章名修改/刷新恢复；`git diff --check` 通过。
- 限制：Windows 安装步骤未实机执行，未安装 JDK/SDK、未构建 APK、未做 Android 真机与真实模型验收；旧世界书间歇测试风险仍保留。文档及此前精简改动尚在本地，下一 owner 为集成维护者，发布后安排新成员按指南独立走通并填写验收模板。

## 2026-09-16 — Android 工具链核查与继承工具精简

- `/root` / `chore/android-trim-tooling`：删除 9 个仅用于 Electron 打包、原生预编译/安装包 smoke 和旧 PM2/Nginx 部署的文件，删除对应 package scripts/main 字段及 8 项 Electron 直接依赖。
- 锁文件包记录 1451 → 1045，保留包版本无变化、无新增路径；`npm ci --offline --no-audit --no-fund` exit 0。服务端仍消费 better-sqlite3，桌面迁移/兼容模块仍有回归消费者，因此保留；业务读写 owner 与数据合同不变。
- Windows PATH 实测 Java `1.8.0_121`（JRE）；检查的环境目录未发现 JDK 21 或 Android SDK，纠正原先以 WSL PATH 推断整台机器缺少 Java 的口径。未写入个人安装路径，未安装工具链或构建 APK。
- `doctor`、旧数据迁移 smoke、协作传输矩阵（43/43）exit 0。`verify:full` 首次 exit 1：`worldBookQuickImport.test.js:239` 草稿切换期望 geography、实际 origin；未改用例或业务代码，复跑 exit 0（20/20 files、200/200 tests、Web/docs build、lint/diff 通过）。保留首次失败记录，不视为已修复该间歇问题。
- 删除内容可从初始提交 `3b2021b` 恢复；后续由 Android 集成维护者配置同一操作系统内的 JDK 21 + SDK 36，继续 APK/真机验收。
- `mobile:check` exit 0（22/22）；`mobile:sync` exit 0（含 mobile Web build，5 个 Android 插件同步）。这不代表 APK 或设备验收通过。

## 2026-09-15 — 独立移动基线

- 选择干净且已验证的 Pinax `main@c70c3b4ae21ab4aa537227b73e2b20c2aa02824e`，导入完整源码树到 `/home/recoletas/Pinax`；无 alternates，源仓库未修改。
- 基线：Node 22.22.3、npm 10.9.8；`npm ci`、`npm run doctor`、`npm run verify:full` 通过（20/20 文件、200/200 用例、Web/docs build）。
- 安装同代 Capacitor 8.5.2 core/cli/android 及 App、Filesystem、Keyboard、Share、StatusBar；生成并同步 `android/`。
- 新增平台层：API origin、原生双槽校验快照、启动恢复、前后台/返回/键盘、安全区和分享导出。
- 写作自动保存和 Ghost 采用接入 durable flush；原生落盘失败不会显示已保存或清除待采用事务。
- 建立移动产品/竞争、架构、复用、团队、验证文档，重写新库 STATUS/PLAN/README；新增三个 canonical skills 和双客户端链接。
- 环境边界：未发现 Java、Android SDK、adb 或 Gradle，因此没有 APK 或真机结论；未使用任何模型 Key。
- 最终验证：`verify:full` exit 0（20/20、200/200、Web/docs build）；`ci:authoring-smoke` PASS；context lifecycle 6/6；stream/recovery PASS；`verify:mobile` 22/22 + mobile build；`cap sync android` 成功。
- 历史重建前的平台与核心链节点为 `46d5bfd feat(mobile): establish Android platform foundation`；其内容已并入 Pinix 根快照。
- `./gradlew assembleDebug` 实跑 exit 1，原因是 `JAVA_HOME` 未设置且系统无 `java`。UI audit 在启动 5173 后完成：55 captures、0 console errors、0 scenario failures、20 个上游既有 a11y 告警，详见 STATUS。

## 2026-09-15 — Pinix 单根仓库历史

- 按维护者明确决定，将 Pinix `main` 从上游继承历史改为单一根提交；此前 413 提交的本地安全引用为 `backup/pre-pinix-root-rewrite-20260915`，未推送该引用。
- 推送远端为 `origin` → `git@github.com:Recoletas/pinix.git`；`pinax-upstream` 保持 fetch-only 语义。
- Git ancestry 不再承载上游血缘；来源继续由固定基线 SHA、`LICENSE`、`THIRD_PARTY_NOTICES.md` 和 `docs/reuse-ledger.md` 追踪。运行时代码、依赖和平台接口未因历史重建而改变。
- CI 的 push diff 基准会检测旧提交可达性和共同祖先；首次 push 或历史重建时回退为空树检查，避免强推后的三点 diff 无 merge base。
