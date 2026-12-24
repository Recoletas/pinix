# Pinax 复用台账

## 来源

- 选定源：[`Recoletas/Pinax`](https://github.com/Recoletas/Pinax)；本地 clone 路径不作为团队依赖
- 分支/提交：`main` / `c70c3b4ae21ab4aa537227b73e2b20c2aa02824e`
- 最近审阅的上游：`pinax-upstream/main` / `6f96c92`（2026-09-23；59 commits ahead，非整树合并）
- 导入方式：从独立 clone 检出固定提交和移动适配后，按维护者决定压为 Pinix 单一根提交；Git ancestry 不作为上游来源记录
- 远程：`pinax-upstream` 保持 fetch-only 语义；Pinix 使用 `origin` → `git@github.com:Recoletas/pinix.git`
- 独立性：`.git/objects/info/alternates` 不存在；目标不含指向源代码的符号链接
- 源状态：所选源工作区干净。初始 cwd 的旧集成树有未提交工作，因此未作为基线、未复制其私人 `LOCAL.md` 或未登记 diff。
- 基线环境：Node 22.22.3，npm 10.9.8。初始快照依赖原样安装；2026-09-23 上游同步后新增依赖见下文
- 许可证：保留上游 `LICENSE`（PolyForm Noncommercial）与 `THIRD_PARTY_NOTICES.md`；本轮未换许可证

## 资产分类

2026-12-24 将从 d4ab838 开发的漫画移动适配集成到 d679ff9。沿用团队 Core 0.52 和 A 组现有工作，分镜、媒资及生成请求仍由 Core 管理。未覆盖依赖或服务地址。媒体文件回执及真实渠道仍属未验证。

2026-12-22 漫画单页改编与恢复。复用 Core 的 comicScriptService、画格及媒资合同，Pinix 注入一次请求与取消信号，裁选 Core 返回的四或六个镜头后调用现有建页服务。工作台位置沿用宿主偏好存储，仅记录标识和分区，保留最近 40 页。Android 缓存恢复复用 IndexedDB 适配器，在事务内核对归属并只补缺项。未新增包、权限或文件保存回执。

2026-12-15 漫画手机工作台二次适配。复用现有正文选段、素材、Core 分镜布局、媒资与请求归属，新增手机新建页面板和适配层缓存。Android 用已安装的 Capacitor Filesystem 在 Cache 目录存放有上限的图片副本，仅主库缺图时按本书、媒资和内容摘要查找。无额外权限、依赖或快照格式变更。临时恢复能力与 A 组文件保存验收分开，详见[调研和回归记录](./agent-runs/2026-12-15-comic-phone.md)。

2026-12-10 漫画手机工作台：以 Pinix `d4ab838` 为基线，在 `feat/comic-mobile-workbench` 适配漫画页面、分格编辑、阶段组件、构图工具、工作区切换插槽与AppShell手机导航。归类为“适配”，复用现有Core media、请求归属和存储owner；根据用户反馈将初版触控放大重排为单行页头、底部导航和任务分区。手机区域补偿桌面UI缩放、以实际触控几何验收，预览与版式调整显式切换。证据见本轮LOG，原生媒体落盘和真机结果单独验收。

同轮继续适配：快速生图改接现有Core `archiveComicPanelTakeWithRecovery` / `retryComicStagePersist`，复用请求活动通知和未知结果合同；大图比较、按目标保存的等待控制及页面管理为Host交互。页面管理通过Core唯一页面owner执行重命名、复制、`saveComicPages`原子排序；独立页不新增排序存储，作者显式组成序列后按原`pageNumber`排序。无新依赖、存储键、Core包或原生平台合同变更。复制复用不可变图片引用并生成新页/格/文字ID，清理在途请求。未把浏览器保存或会话内恢复队列计为A组原生媒体保存。

本轮Android模拟器验证继续适配现有`ImageModelPicker`：复用主题缩放owner，为手机弹窗补偿全局缩放、保证44px按钮、表单16px及滚动边界，并复用`pinax:mobile-back`关闭弹层。证据来自安装debug APK的Android15/WebView124，而非仅缩放桌面浏览器。重复浏览器及原生WebView测试放在`scripts/`，复用既有Core及平台写入链，合成分镜/图片通道仅为协议夹具。无依赖、Core版本、原生平台权限或媒体保存合同变化。

2026-11-06 Core开发工具：从Web基线`bb8dc68a`上的本轮工具增量同步`core-workflow.mjs`、`core-workflow-smoke.mjs`、`pack-core.mjs`及说明，归类为“原样复用”。仅连接独立Core源码或更新固定包，沿用唯一Core业务所有者；不增加移动数据模型，不改网络/原生接口。验证结果见本轮STATUS/LOG。

2026-11-06 Core0.15资料接续：基于Web `07209349`的既有来源规则，独立Core `c6fe1d9`固定包。章节/编码/报告/工作区/选段原路径转发，归档/解析由工厂绑定Host；数据库与解析库loader归类为“适配”，worker维持原入口，网络/原生不变。Pinix补齐pastedText/sourceInputMode保留；FNV碰撞与别名引用通过共享实现修复。完整20/200、四格式真实浏览器与worker/取消/原子失败/ZIP/刷新通过，移动构建/sync通过，真机未验。

2026-11-06 Core0.14媒体接续：来源为Web `edc2571e`的既有媒体行为，经独立Core `3aa5421`固定包消费。23个模块归类为“适配”：原路径转发/注入Host存储、事件、模型和供应商；不再维护移动业务副本。`ComicPagePreview`/`ComicPageEditor`/`ComicStageWorkbench`只适配共享显示选择与草稿保存，样式不变。图片选择键补齐备份/分类；Web模型广播不引入移动端，保留原字符串写入；`imageProviderService`/`videoJobService`及runtimeOrigin继续平台适配。verify:full 20/200、Core/npm消费、真实浏览器阶段图片/分镜刷新与导出通过，1100/390明暗截图已查看并清理；mobile构建/sync通过，真机未验。

2026-11-06 Core迁移补充：基于Web本地bc86af23后续增量适配章节调用点；书籍/大纲/速记/条目编辑及上下文/正文规则改由独立Core 0.10开发包提供。资料检索lazy facade原样复用Web，正文页与composable两个入口均接通。完整200例及verify:mobile通过，未验证Android真机落盘。

| 上游资产 | 目标位置 | 分类 | 本轮差异 / 验证 |
|---|---|---|---|
| `src/pages/Authoring.vue`, `src/components/authoring/` | 原路径 | 适配 | 同步写作审阅/续写及工作台更新；保留 durable persistence；本轮 Web build 与核心测试通过 |
| `src/services/storage/workspaceBackupBundle.js`, Settings backup UI | 原路径 | 适配 | 同步完整工作区 ZIP；JSON/ZIP 恢复后等待 Android mirror durable ack；浏览器 smoke 通过，Android 插件真实落盘待真机 |
| `src/services/memory/`, authoring review/history | 原路径 | 原样/适配 | 同步来源化记忆、审阅和改写能力；沿用现有候选与作者确认边界 |
| `src/i18n/`, interface-language styles | 新增 | 新增 | 中/英 UI locale；正文内容不会随界面语言翻译 |
| `src/components/writing/`, `src/services/writing/` | 原路径 | 原样 | Tiptap、writing units、schema、repository、历史与导出不重写 |
| `src/services/agents/context/` | 原路径 | 原样 | compiler/manifest/authorization 完整保留；没有另造 mobile context |
| `src/services/agents/authoring/`, orchestrator/tool registry | 原路径 | 原样 | session/tool loop/SSE/取消/恢复完整保留 |
| Ghost/Block/Rehearsal/IF composables | 原路径 | 适配 | Ghost 采用增加 durable flush；其余合同不变 |
| `authoringKnowledgeQuerySession.js` | 原路径 | 原样 | 来源/scope/revision 保留；未宣称任意历史人物知识完整上线 |
| project/memory services | 原路径 | 原样 | 权威与候选分界保留；Mem0 服务请求改集中 origin |
| world store/components/context/import | 原路径 | 适配 | 数据和 UI 原样；研究 fetch 仅改服务 origin，三条导入未改 |
| media/source/archive | 原路径 | 适配 | 原 owner 保留；内置媒体代理集中 origin；文本导出增加 Android Share |
| `src/services/api.js`, server | 原路径 | 适配 | 所有核心 axios/SSE 走 runtime origin；Express/provider 仍独立运行 |
| `shared/` | 原路径 | 原样 | 合同无 Vue/原生依赖，完整迁入 |
| tests/scripts/build config | 原路径 | 适配 | 同步架构体积/结构门禁、工作区备份 smoke 和 CI；保留 20/200 预算与移动检查 |
| responsive CSS / 390px authoring sheet | 原路径 | 原样 | 作为移动试验保留；不是 Android 真机通过证据 |
| Electron 打包链、旧服务器部署 | 已移除 | 排除（2026-09-16） | 移除 Forge、三个桌面 Vite 配置、原生预编译/安装包 smoke、旧 PM2/Nginx 配置及命令；8 项 Electron 直接依赖移除，无 Android/Web 构建消费者 |
| 桌面兼容/迁移、协作/地图/漫画/游戏体验 | 原路径 | 保留 | desktop gate 核心测试、迁移 smoke、协作配置矩阵仍消费兼容模块；地图等仍为注册功能，不按名称删除；better-sqlite3 仍由服务端协作存储使用 |
| docs/skills/collaboration files | 原路径 | 适配 | 历史源码文档仍在 Git；当前 STATUS/PLAN/README 换为移动事实，新增三 skills |
| `src/platform/`, `android/`, Capacitor config | 新路径 | 新增 | 平台 adapter 与 Android 宿主；不拥有第二份业务模型 |
| `ios/` | 不存在 | 未建立 | 无 macOS/Xcode 证据，不建空目录冒充支持 |

## 未提交源差异政策

本轮没有从其他源工作区带入未提交代码。以后如需吸收 Pinax 修复，先 fetch 并固定上游 SHA；单根历史与上游没有共同祖先，因此在任务分支按补丁语义 cherry-pick 或生成 documented patch，并记录原提交、目标文件、语义差异和回归，不手工复制后抹去来源。

本轮同步使用固定 SHA 的提交/文件差异审阅与补丁语义合入，未整树 merge。排除了上游 Web 部署与品牌文档等不适用内容；保留 Pinix 启动 hydration、runtime API origin、Android mirror、分享导出与独立团队文档。新增的上游衍生素材及许可见 `THIRD_PARTY_NOTICES.md` 与 `public/third-party/`。

## 后续上游同步约定

Pinix 与 Pinax 保持独立发布；不抽第二份“核心包”，也不要求两端同时改。需要上游修复时，由维护者按小切片处理：

1. `git fetch pinax-upstream`，记录本次起止 SHA；不要在 Pinix 上游远程分支开发或 push。
2. 先读提交摘要和文件差异，选一个对移动端有价值的功能/修复。跳过品牌、部署、纯 Web 展示和不相关重构，不为了“追平”整批迁移。
3. 检查依赖闭包、数据 owner、API/存储合同、媒体/许可；与 Capacitor seam 冲突时在 Pinix 手工适配，不覆盖本地 adapter。
4. 合并后跑核心 `verify:full`；平台影响另跑 `mobile:check`、`mobile:sync`，并按风险决定浏览器或设备 smoke。
5. 在此处增加 SHA、范围、跳过项、移动适配和验证证据。一个同步批次尽量保持一个可 review 的主题。

不要求每次同步完整复制源提交历史，不做自动双向同步。需求两边都出现时，先确认其领域合同稳定；稳定后再考虑抽共享包，不能仅为减少复制就引入 monorepo 或发布流程负担。

## 依赖与许可增量

移动基础依赖为 Capacitor 8：core/cli/android、App、Filesystem、Keyboard、Share、StatusBar。2026-09-23 上游功能闭包新增 `autosize`、`dexie`、`jszip`、`uuid`、`vue-i18n`，锁定记录见 `package-lock.json`；JSZip 用于完整工作区 ZIP，Dexie 用于媒体/资料持久化闭包。正式发布前仍需复核完整依赖树的许可与 Android 传递依赖；第三方通知见 `THIRD_PARTY_NOTICES.md`。

## 2026-11-06 Core 0.16：体验/跑团与状态运行时

源Web基线`c33dfbca`，从同一工作批提取到独立Core `e56a0bc133efdb675be17af95f0967cdf2e11e16`，包sha256见vendor provenance。**适配**：gameStore、experience原路径、contextCompression与场景摘要/回合合同转为实际共享消费；物理存储/锁/随机/事件留Host。**保留差异**：Pinix自身模型通道、不安装Web专用Pi/提示快照模块；请求trace复用已有owner。**同步修复**：排除失败分支快照、移除旧生成长度上限、补主Pinax跑团场景上下文。**未验证**：APK/真机/真实供应商质量；**不在本批**：Next及SQLite启用。

本轮Web/Pinix verify:full均exit0（30文件290例 / 20文件200例），两端跑团315项与会话故障矩阵20项通过；Core85例、245模块Node独立导入、静态检查和隔离npm消费通过。两端真实浏览器验证离线生成/重试、冻结骰点、刷新恢复、失败分支隔离与取消落盘；Pinix mobile:check/build/sync通过。未做APK/真机或真实模型质量验收。
