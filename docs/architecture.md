# Pinax Mobile 架构

共享 Core 的日常开发与跨端更新见 [Core 开发与更新](./engineering/core-development.md)。

## 原则与边界

移动产品复用 Pinax 业务内核，不维护第二份移动数据模型。布局可以重构，业务写入必须回到原 owner。平台层只翻译存储、文件、网络、生命周期和宿主能力。

```text
Vue 页面 / authoring 组件
        ↓
composable（任务与交互编排）
        ↓
领域服务 / transaction / repository（唯一业务 owner）
        ↓                         ↘
useStorage 同步工作集             compiler → manifest → authorization
        ↓                                      ↓
nativeStorageMirror durable ack        frozen run / orchestrator / stream
                                               ↓
                                       editable Ghost → explicit adoption
```

## 模块责任

| 责任 | 实际路径 | owner 规则 |
|---|---|---|
| 启动与路由 | `src/main.js`, `src/router/`, `src/layouts/AppShell.vue` | 原生用 hash history；启动恢复结束前不 mount |
| 正文与结构 | `src/components/writing/`, `src/services/writing/` | schema、unit ID、revision 和 repository 不在平台层复制 |
| 写作工作台 | `src/pages/Authoring.vue`, `src/components/authoring/`, `src/composables/useAuthoring*` | 现有正式入口；移动交互从组件切片演进，不复制整页 |
| 世界书与资料 | `src/stores/worldStore.js`, `src/components/worldbook/`, `src/services/worldbook*` | bookId→worldbookId 优先；active 仅显式回退 |
| AI 上下文 | `src/services/agents/context/` | eligibility/conflict/representation/packing 与 manifest 授权是唯一链路 |
| 会话与工具 | `src/services/agents/authoring/`, `narrativeAgentOrchestrator.js`, `narrativeToolRegistry.js` | 冻结目标、版本依赖、取消/迟到结果、工具身份不由移动 UI 绕过 |
| 候选采用 | `useAuthoringGhostAdoptionWorkflow.js` 及写作事务 | 候选不等于正文；显式采用、保护点、幂等重试、durable ack 后清候选 |
| 平台差异 | `src/platform/` | 不拥有 book/worldbook/candidate，只提供 capability adapter |
| Android 宿主 | `android/`, `capacitor.config.json` | 只加载 `dist` 本地资源；不配置远程 `server.url` |
| provider 服务 | `server/` | 共享 Key 和 provider 代理留服务端；移动 bundle 不引用 Node/Electron 实现 |

2026-11-06：Core0.11.0提供双槽快照状态机、版本/恢复仓储及冻结任务逻辑；本机平台文件只装配Filesystem、目录和排除键。设备确认按发起时编辑/章节更新状态，晚到成功不清新恢复稿，失败或异常保留输入。Android同步已验，APK与真机未验。

2026-11-06 Core0.12.0接续：worldStore只绑定共享state/getters/actions与平台端口；记忆候选、历史outbox与事实/知情账本共享Core。Dexie仍由平台创建，历史读取统一用已存在的v4账本装载器。移动localmirror能力为关闭，JSON原生快照和恢复路径继续使用；未迁移作者数据到另一套数据库。

## 持久化决策 ADR-M001

现有 repository 依赖同步 `localStorage` 成功布尔值，直接替换为异步插件会让 Promise 被误判为成功并波及大量 owner。本轮采用渐进桥接：

1. localStorage 仍是进程内同步工作集，所有旧 owner 和 schema 不变。
2. Android 使用 Filesystem 应用私有 Data 目录写两份交替快照；每份有 schema、单调 revision 和内容校验值。模型/研究密钥配置与大体量二进制媒体明确排除，不被复制进恢复快照。
3. 启动 mount 前读取两槽中最新有效快照，只补回 WebView 工作集中缺失的键，不用旧快照覆盖仍存在的新值；一槽写坏仍可回退。
4. `setItem/setTextItem/removeItem` 安排后台镜像；正文“已保存”和 Ghost“已采用”额外等待显式 `flushNativeStorageMirror()`。
5. 轻量 JSON 与完整工作区 ZIP 恢复结束后也显式等待 `flushNativeStorageMirror()`；Android 快照失败时 UI 不宣称持久化完成、不自动刷新，并提示用户保持应用打开。
6. 落盘失败保留正文恢复稿或 pending adoption，重试不重新生成、不重复插入。

这是一条已接核心写作链与备份恢复确认点的可靠迁移桥，不是“全部数据已具备数据库事务”的声明。普通世界书编辑和所有历史调用者仍需逐 owner 提升为显式异步提交回执；跨正文与资料的多 owner 更新仍需恢复日志或明确补偿策略。

## 网络决策 ADR-M002

`src/platform/network/runtimeOrigin.js` 是设备 API 地址唯一入口。Web 未配置时保持 `/api` 相对请求和 Vite 代理；原生通过 `VITE_PINAX_API_ORIGIN` 指向可达 HTTPS 服务。axios、SSE fetch、Mem0、世界书研究和内置媒体网关均使用同一解析器。原协议的 AbortSignal、requestId/toolCallId 和 SSE reducer 保留。

服务端 base URL 与模型 provider base URL 是两个概念：前者定位 Pinax 代理，后者仍在原模型配置合同中。客户端哨兵 Key 不替代服务端授权、限流或项目权限。

## 生命周期决策 ADR-M003

- native 启动先恢复，避免空状态先渲染后覆盖。
- App 进入后台与系统返回先 flush；自定义 `pinax:mobile-back` 可由上层抽屉/对话框拦截。
- Keyboard 事件只提供根 class 和高度变量，不在输入组合态重建编辑器。
- pagehide/visibilitychange 继续保留，但不宣称系统强杀必有回调。
- Android 文件导出写 Cache 后调用系统 Share；Web 保留 Blob 下载。

## Harness 不变量

```text
明确书/章/单元/意图
→ 有来源/版本的候选资料
→ eligibility / conflict / representation / character packing
→ CompiledContextManifest + tool authorization
→ frozen run + tool loop + SSE/cancel
→ validated editable candidate
→ live dependency recheck
→ explicit adoption transaction
→ durable persistence confirmation
→ history / observer / derived state
```

`totalChars` 是字符预算，不是精确 token。正文已发生事实、已确认计划、未采纳灵感和备选走法保持原 representation/authority 边界；“截至本章”不自动等价于人物知识。

## 能力开关与品牌

Android 是当前打包目标；Electron/Forge 打包工具链与旧固定路径 PM2/Nginx 部署配置已移除。Web 保留开发预览和回归能力。`electron/` 中的数据迁移与兼容源码仍由既有回归脚本使用；本仓库不再安装 Electron 或提供桌面打包命令。服务端继续持有 provider 代理与协作 SQLite，不随桌面打包依赖一并删除。

品牌开发值在 `src/config/product.js`，原生 manifest 在 `capacitor.config.json`；`mobile:check` 防止二者关键值漂移（正式换品牌仍应集中提交）。大型地图、漫画/画布、体验和多人协作源码保留，移动发布入口是否开放由后续真实适配证据决定，不能以删代码换轻量。


2026-11-06 Core0.13.0：媒体元数据/图片历史/引用保护及素材来源/合并规则共用Core工厂；Blob、图片解码、FileReader与IndexedDB在`browserMediaBinaryStore`。数据库名/版本及原生JSON快照合同不变，未把IDB资产假称为Capacitor文件。旧缺作品字段的图片历史仍按原调用作用域迁移。verify:full 20/200、实际浏览器二进制/刷新/备份回填与移动构建/Android同步通过；APK/真机未验。


2026-11-06 Core0.14.0：漫画页、分镜版本、生成/归档/恢复与导出等23个模块共享。ComicPageEditor草稿保存使用共享字段合并，预览/编辑/阶段工作台经统一display selection读取stage图片与计数，保留原CSS和布局。渠道配置通过Host字符串写入端口，未引入Web模型广播；新增图片选择键已接备份和键分类。网络/下载/原生地址继续Host。资料归档、体验与SQLite应用接线未完成，不再声明全部前置完成。


2026-11-06 Core0.15：资料归档/分块/工作区和解析/编码/章节/报告/选段/EPUB顺序共用Core。BrowserSourceArchiveStore留Host，原v1数据库与三个id-keyPath仓不变；跨表提交完成后确认、错误不回落内存、连接及时关闭。worker和PDF/JSZip/Mammoth库加载留Host，DOCX同时适配浏览器arrayBuffer与Node buffer。未改原生网络地址或正式设定绑定，未承诺归档原始PDF二进制。真实浏览器四格式/worker/取消/ZIP/刷新及完整20/200通过，移动构建/sync通过，真机未验。

### Core 0.16 体验与跑团

独立包共享完整体验状态工厂和动作、回合事务及跑团/主持/恢复规则。`gameStore`绑定原Pinia状态，原服务文件注入存储、生成、归档与事件能力；不建立移动第二份业务模型。安全RNG、Web Locks、去抖/卸载与存储仍在Host。所有旧存档ID/schema/键保持，分支恢复排除失败回合。

模型仍走Pinix原通道；共享主Pinax现行场景上下文和不写死输出长度的规则，不新增Web专用Pi桥/提示快照仓储。两端行为合同和浏览器故障恢复已验证，移动构建及Android同步通过；未做真实模型、APK或设备验收。
