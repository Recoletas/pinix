# Pinax 复用台账

## 读书、改稿与画格 · 2026-12-28

| 来源 | 在 Pinix 中的职责 |
| --- | --- |
| `PhoneScreen.vue`、手机路由与 `sampleProjection` | 交互演示和手机预览共用机框。按步骤打开现有页面，用独立进度查看书中档案。 |
| `privateLibrary`、`comicDrafts`、`bookLookup` 和 Pinax Core 的工具循环 | 保存可编辑的练习稿与两格画页，按实录重新查找当前章节中的原句。 |
| Pinax F 版 `f2ddd2ee5af1` 的 `src/pages/Writing.global.css` 和 `WritingNotebookEditor.css` | 对齐叙述、对白首行缩进两字和独立段距。手机的 `chapterInput` 保留原文换行，复用 `useProseInput`、`selectionBand`、`ReadingType` 和原私稿库。 |
| Vant `Swipe`、`SwipeItem` 与浏览器视图过渡 | 主推手动滑动和定时轮播共用 Vant。速记加号按实际位置展开，关闭动效时直接打开原路由。 |
| `privateLibrary`、`manuscriptIndex`、`BookCover`、`FindEntry` 和 `ChapterNotes` | 写作首页从同一私稿库读取书章顺序、已存光标和速记。书封沿用书架题字。速记独立查找，章内插入保留引用与撤销。 |
| 移动端社区的 `persist`、`bindEdition`、`fileLink`、`Cover` 与 `readingPicks` | 选读复用版本和人物证据绑定、签名图片与书封。推荐与搜索共用正文和世界资格判定，单图沿用阅读器。 |


| Pinax `f2ddd2ee5af1` 的 `src/services/world-map/manuscriptAtlas.js`、`atlasDiscovery.js`、`atlasLayout.js` | 参考方位句两种语序及八向坐标。`readingAtlas` 只读已读区间，保留原句来源，不装载桌面地图生成器。 |
| Pinax 同版 `src/services/world-map/atlasPassages.js`、移动端 `worldGraph` 与 `readingScenes` | 从同一句取有名行动者、出发地、途经地和到达地。行程与原有同段提及分开呈现，点地名和人名沿用同一个阅读面板。 |
| [Phosphor Icons 2.1.1](https://github.com/phosphor-icons/core) · [MIT](../public/third-party/Phosphor-LICENSE.txt) | 从常规字重选取 16 枚地标符号，并入现有 `ink-symbols.svg`。地图仍用 `InkIcon`，未添加运行时图标库。 |
| `readingPositions`、`worldRecords`、`world/public/Atlas.vue`、`@panzoom/panzoom` | 复用分块、可见记录和触控地图，阅读侧只提供地标及有据方位。 |
| `worldDelta`、`worldEvidence`、`providerTurn` | 整段与分节共用同一协议和原文校验。两种模式均通过原有个人连接发送。 |
| `diff`、`validateAssistantChanges`、`useManuscriptTrial` | 按原有字符差异分组，合并勾选结果后再次核对原稿，使用原有的一步撤销。 |
| `noteOrigins`、`comicDrafts`、`ComicStrips`、`worldView` | 速记与画格共用唯一原句定位。公开画格沿用当版段落和可见对象。 |
| `readingPicks`、`storyIdeas`、Vue 编译器、Rollup | 选书与换开头沿用偏好数据。构建通过编译器共享页内常量。依赖和包体上限保持不变。 |

## 移动分域与世界 · 2026-12-27

| 来源 | 复用方式 |
| --- | --- |
| `manuscriptIndex`、`scanLiteral`、`selectionBand`、`useProseInput` | `FindEntry` 在原库按需找速记正文。`ReplaceBar` 使用现有匹配偏移、正文标记与单步撤销。键盘弹起时助手接收问题，正文继续使用自己的光标。 |
| `@pinax/core/fact/domain/segment.js`、`worldRecords`、`graphView` | `worldEvidence` 直接使用 `splitSentences`。沿用原书的原句、已整理区间、读者更正和图中选择。整理改为 v2，旧存档保持 v1。[参考项目和实际取舍](plan/pinix-reading-world-plan-20261224.md#reading-world-v2) |
| `readingPositions`、`studyEvidence`、`worldDelta`、`providerTurn` | 在已读范围查早期和上次原句，按预览中选取的段落重排引用，提交前重新确认权限及范围。两款模型实测见[逐次用量](plan/pinix-reading-world-eval-20261226.md#flash-chapter)。 |
| `useDiscussion`、`useDockTurn`、`turnIssue` | 助手共用发送材料与回执。推荐沿用当前候选，不给翻看封面写入偏好。 |
| `ChapterList`、`LastLine`、`useManuscript`、`useChapterArt` | 单章与长篇共用目录和光标，附图只取本章的作者参考图。`NoteList` 读取速记摘要，保存仍交给 `privateLibrary`。`InkIcon` 直接引用构建产物，与离线预缓存共享图标文件。 |
| `ReadingType`、`Sheet`、`useReadingSpans` | `ReadingDisplay` 组合字体、字号、间距、主题和开关。在线章节与 TXT 共用字形定位，设置仍分应用与单本书。 |
| `worldGraph`、`RelationGraph`、`readArchive` | `castGraph` 从可见关系选取直接人物对。预览与完整图共用图组件，分开记录选中项与视野。目录与书内档案使用相同的回看范围。 |
| `turnIssue`、`DeviceShelf`、`ItemMenu` | 在原推荐顺序中轮换三本，继续使用原导书流程、推荐来源及偏好动作。 |
| `idb@7.1.1`、`@pinax/core` 账本 | 复用已有依赖打开本机原库并等待事务提交。`deviceDatabase` 管理版本与回滚，`ledgerPort` 把 Core 用到的点查和范围查询绑定到同一手稿事务。上游许可见 [idb](../public/third-party/idb-LICENSE.txt)。 |
| `studyEvidence`、`providerTurn`、`modelProtocol`、`worldGraph` | 问书与世界变化共用已读裁剪、请求传输、引文定位与图谱展示。世界变化单独验证 schema，沿用 `studies` 事务记账。 |
| Web Crypto、`idb`、Capacitor SecureStorage | 浏览器凭证按连接主动选择，在单独的 IndexedDB 库实现，沿用原有连接身份和失效通知。Android 使用原生凭证。 |
| `bookWorld`、`DeviceShelf` | 沿用 `7f0883e` 的首处原句、已读区间和定位行为。书籍面板在书架主层使用已有的 Sheet，沿用底栏和顶栏的层级。 |
| `Bookshelf`、`ShelfButton` 和 `bookmarks` | 账号沿用已有的 `save` 记录，设备书沿用 `opened`。访问记录随账号和阅读版本隔离，恢复章节时沿用原来的段落定位。 |
| `worldGraph`、`RelationGraph`、`SourceLines` | 从移动仓 `a597caa` 复用世界的人物图、视野与已读书签，按已验证的引文取局部关系或按原稿位置排列。无新图引擎或模型调用。 |
| `readingTaste`、`arrangeIssue`、`useTrialSession`、`readingStudy` | 从移动仓 `2e4f771` 沿用可见版本、偏好记录与试读开关。只在定制时调用原有模型接口。成品复用本机书导入和阅读，不额外记录书名。 |
| `useWritingModels`、`personalProvider`、`providerTurn` | 从移动仓 `05531ab` 扩展任务偏好、常用项和完整地址。书内复用同一连接与凭证，单次返回原句。没有另建助手会话或工具循环 |
| `readingFiles.studies`、`SourceLines` | 书、账号共用原有身份，沿用原文位置和回读。索引升级到 v2，整理记录与在途状态使用同库事务。问题和临时回答不落盘 |
| `readingFiles`、`textIndex`、`archiveAt`、`worldComposition` | 移动仓从 `5552a797fd83` 增量调整。读过的原句来自原书分块，作者开场使用既有投影。可选字段兼容旧书。按书保留人工整理 |
| `lookup.records`、`lookup.passages`、`SourceLines` | 写作助手按查书回执分组。私人书复用原句呈现，不调用写作检索。原有桌面工具协议保持不变 |
| Capacitor Filesystem、Synapse | Android 通过原生插件读写，避免移动包引入插件的浏览器文件系统实现。Web 沿用项目已有持久层 |
| `readingMoments`、`worldGraph`、`worldDirectory` | 世界首页和档案使用同一份可见关联。复用原有地图取景、画册与漫画控件。固定偏好进入现有 `pinix.reading`，不复制作品内容。图钉沿用 Phosphor 2.1.1 的 `push-pin` 及实心版。 |
| `@pinax/core 0.52.2-pinix.7` · [制品记录](../vendor/core/pinax-core-0.52.2-pinix.7.provenance.json) | `worldbookDocument`、`comicPageCodec`、`factAdoption` 直接处理条目、画页与事实。短事务由移动存储负责，界面不创建临时全局仓库。桌面沿用既有契约 |
| `archiveAt`、`projectEntities` 与 `readerArchive` | 同一版本按阅读范围裁切事实、人物、地点与画格。公开关系只有在双方均可见且有作品内绑定时进入图。私稿编辑和发布预览复用同一绘图组件 |
| [Panzoom](https://github.com/timmywil/panzoom) 4.6.2、Phosphor 2.1.1 | 地图与关系共用相机、触摸、键盘和取景记忆。图标沿用已有符号表。许可随构建分发 |
| `createAuthoringAgentTurn`、`createToolLoop`、`scanLiteral` | 原位助手与完整讨论复用写作上下文和工具循环。多个词在同一快照查找，使用设备侧的引文定位信息 |
| 私稿正文历史与预编辑 | `useProseInput` 由章节、速记和投稿共用。离线稿件和服务草稿仍按各自的身份、权限与回执保存 |
| [选本与馆藏图源](classical-editions.md) | 保存底本版本、范围、校记、文件摘要与馆藏出处。原文、图版、关联和现代说明独立管理 |

## 阅读回访 · 2026-12-25

| 已有实现 | 此次使用 |
| --- | --- |
| `catalog.mjs` 与 `sampleProjection.mjs` | 从裁切后的公开数据提取推荐依据，主题沿用版本和阅读范围 |
| `InkIcon.vue`、`ItemMenu.vue`、Vue Router | 推荐反馈与作品操作共用一份菜单。按章节版本记住点开的续篇或插画，浏览返回和正文书签各自定位 |
| `useTrialSession.js`、`personalTurn.js`、`readCompletionStream` | 定制短篇复用模型选择、取消和完成回执。个人模型与服务模型共用提示词 |
| `deviceBooks.js`、`DeviceReader.vue` | 读者确认的短篇进入现有设备书架。沿用全文定位、书签与本机移除 |

## 漫画画页 · 2026-12-24

| 复用来源 | 在手机上的用途 |
| --- | --- |
| [FuriosoAdagio 的 PR #1](https://github.com/Recoletas/pinix/pull/1) 原提交 `34cb29a` | 本地集成分支 `feat/pinix-ink-comics` 的 `9d1ae0d` 保留该父提交。`comicPageManagement.js`、`comicFrames.js`、`comicPositions.js` 提供分格、选镜和恢复位置，入口挂到已有的私人档案和章节配图。 |
| `@pinax/core@0.52.2-pinix.5` 的 `comicPageStore`、`comicScriptService`、`comicImagePrompt` | 共用画页校验、分镜解析、单格提示词。数据交给现有的 `privateLibrary`、原件存储和版本化备份。 |
| `useVisualJobs` 与 `ChapterPictures.vue` | 试画结果与目标格绑定。确认后可把某格原图加入本章配图，原有段后放图操作继续适用。 |

## 私稿助手与地图 · 2026-12-24

| 已有实现 | 手机适配 |
| --- | --- |
| Core 的 `requestModelConfig`、`createStoryAgentEngine`、`createAuthoringAgentTurn`、`carrierToolLoop`、`assistantEditProposal` | 个人 API 和服务模型共用写作回合，设备按授权查本书，原文修改仍经现有稿件事务。手机不继承桌面凭据。 |
| `useAssistantModelMenu`、`privateLibrary`、`selectedEvidence` 与 `discussion` | 个人目录和社区模型共享选择器，保留本机检索、版本核对与手动引用。 |
| `eventsource-parser`、Capacitor SecureStorage、D3 Zoom 与 Selection | 解析流式回复，Android 密钥沿用系统安全存储。世界地图使用 SVG 视野变换和原有地名避让。许可见 `THIRD_PARTY_NOTICES.md`。 |

## 世界、原稿与速记 · 2026-12-24

- 页面共用现有世界入口、搜索、Vant 弹层、读者档案和评论串。首页、地图、图册和讨论回原句沿用阅读器的版本与段落定位。地图调焦用 OpenLayers 的 `View.adjustResolution`，地名排布沿用 `atlasLabels.js`。
- 速记、私人档案及首章沿用写作库、世界书动作与备份清单。助手和速记插入共用正文选区、历史记录和本机提交。离线样章复用现有 PWA 预缓存与浏览器的 gzip 解压。未增加第三方依赖。
- 应用界面和验证样例见[使用说明](src/community.md#从原句探索)和[验收记录](community-development.md#world-check)。

## 黑白读写与世界 · 2026-12-24

- 本轮改动前工作树内容与 `fix/inline-editing` 的 `75942dc` 一致。四页沿用 Pinax F 版 `src/styles/themes/legacy.css` 的纸面、墨色和主操作色。浮层与看图沿用 Vant Popup、FloatingPanel 和 ImagePreview。地图沿用 OpenLayers 图片坐标系和现有公开底图。
- 主导航与编辑工具从 Phosphor Icons 2.1.1 取用 SVG 符号，其他通用工具沿用 Lucide。书名和宋体正文使用 Noto Serif SC 2.02 字形子集，见[第三方声明](../THIRD_PARTY_NOTICES.md)。网页预览的 `PhonePreview.vue` 内嵌正式入口，数据、导航和编辑仍归现有应用。
- 公开作品沿用 `@pinax/core@0.52.2-pinix.5` 的 `archiveAt`、`visiblePictures` 和 `readKey`。按章缩小范围及反查公开关系在社区层完成。保留发布版本、原章 ID、段号与图片放置 ID。无新迁移。
- 改句比较用现有 `diffChars`。键盘操作沿用原生输入、`usePreedit`、`selectionBand` 和本机私稿事务。旧工作区导入共用 `inspectWorkspaceEntries`，只在整库备份时装入整库写入模块。模型权限不变。
- 将锁文件已有的 `@vueuse/core@12.8.2` 列为直接运行依赖，复用 `useManualRefHistory` 隔离私稿与提问。历史条数、字符预算取 `shared/writingBlockHistoryContract.js`，一次选词只提交最终文本。

## 随身写作 · 2026-12-23

- 本机书籍导入复用 `@pinax/core/domain/encodingDetector`、`chapterDetector.findChapterMarks`、`idb`、Capacitor Filesystem 和现有阅读排版。只读文件的目录和定位由 `src/services/reading` 管理。保存想法走现有速记事务。
- 稿件内工具栏和展开对话共用 `useManuscriptTrial`、`useDiscussion` 和 `useTrialSession`。本轮引用快照只留在当前会话。底栏变高时复用 `selectionBand.js` 的行位置测量，只滚动聚焦中的正文，保留原生输入。沿用 Pinax Core 写作回合和原有模型权限。
- 移动私稿 ZIP 复用依赖树里的 `fflate`、`unzipit`、`crc-32`，直接声明依赖。工作区 ZIP 的文件白名单、架构和哈希检查共用 `inspectWorkspaceEntries`。原工作区工具保留按需加载的 JSZip，未提高移动构建预算。
- 展开的助手沿用 Vant Popup、Pinax 的 `trapFocusWithin` 和既有 `Trial`、`Discussion` 会话。稿件与助手共用 `usePageViewport`，系统返回沿用 `pinax:mobile-back`。模型授权、计费和稿件事务维持原有归属。
- 推荐与关注共用社区 `home` 和阅读书签。「此刻」组合 Core 的 `archiveAt`、`visiblePictures`、`readKey` 与 `continuity.mjs` 已核对的原句位置。使用公开版本，无额外的进度或摘录存储。

- 常用模型菜单来自 Pinax `388f6bea411907c7dd07419812f4a10a629c33cf` 的 `src/composables/useAssistantModelMenu.js`。Pinix `e7d5df3` 原样引入，移动适配另传服务与账号作为存储范围。
- 对话调用 `@pinax/core` 的 `createAuthoringAgentTurn`、`createStoryAgentEngine`、`assistantContextMessages` 与写作方法目录。手机桥只读选定片段，采纳走已有正文事务。Electron 运行器、作品 MCP 与系统文件访问仍在桌面。
- `shared/pinaxCompletionStream.js` 取自 Pinax `6a9bd84319f6df0611ee6909b76f8a6943d12140` 的 `server/services/kitModelGateway.js` 流式协议。移动对话只处理正文与结束回执，不执行工具。

- 私稿和投稿的对话共用 `Discussion.vue`、`useTrialSession.js` 与 `/trial`。带图提问复用视觉模型、缩图和额度。原来 F 版 `authoringProjectSearch.js` 里的逐字匹配与摘录提取到 `authoringSearchText.js`，供本机章节定位和查前文共用，手机不引入桌面索引。
- 中文输入对照包与日常文本框共用 `src/community/studio/editor/usePreedit.js`。Tiptap 对照页用现有 ProseMirror history 的 `closeHistory` 和 `undoNoScroll`，复用正文的 Pinix Punctuation。Fcitx5 仅安装在断网验收模拟器中。
- 选章发布沿用 F 版的 `shared/publicConnections.js`、`src/components/community/PublicationLinks.vue` 和 Core 的公开档案契约。私稿和公开稿分别用 `@pinax/core/contracts/communityPictures` 定位与校验图文，读者可见范围按公开版本计算。
- 选段试画与图文对照复用 `src/community/studio/art/useVisualJobs.js` 和 `community/server/visualInputs.mjs`。候选与已采用的原图分开管理，试写采用走现有文本编辑与撤销。
- 图文接力与 F 版共用 `shared/relayPictures.js` 和 `src/components/community/RelayPictures.vue`。扩展现有私稿文件目录，复用 Sharp 生成临时预览，原件按 SHA-256 核对。手机端沿用章节附件，F 版沿用本书素材库。

- P4 与 Pinax F 共用 `shared/privateRelay.js`、`shared/relayText.js` 及 `src/components/community/RelayPanel.vue`。章号解析沿用 F 版 `writingChapterLabels.js`。使用 [node-diff3](https://github.com/bhousel/node-diff3) 4.0.0 按行合并，jsdiff 展示选定结果，含 [MIT 原文](../public/third-party/node-diff3-LICENSE.md)。

- P2 逐文件对齐 Pinax F `9c65b0184e74` 的 `shared/sceneAnchors.js` 和 `src/services/agents/authoring/authoringSceneAnchors.js`。复用 Core 世界书状态、三类本体映射、事实与见闻账本、故事时间、v24 备份。移动端只装配当前作品的事务、场景和切段动作。
- P3 复用投稿端 `Trial.vue` 的试写请求和 `authoringTextTransaction` 的全文指纹。私稿选段单独校验，核对引用通过 `Intl.Segmenter` 回取原句。沿用现有 Pinia、Dexie、Vant、Zod，未增加模型执行器和运行时依赖。

- 对照 Pinax F 基线 `fd7af06228cc`。从固定的 `@pinax/core 0.52.2-pinix.5` 装配 `createBookService`、`createChapterService`、`createNoteService` 与 `applyChapterPatch`。输入对照包直接使用仓库内 `WritingNotebookEditor.vue`。
- 沿用 F 版 `src/services/agents/authoring/assistantChangeDiff.js` 使用的 [jsdiff](https://github.com/kpdecker/jsdiff) 9.0.0，使用 `diffArrays` 对齐段落。许可为 BSD-3-Clause，见[随包原文](../public/third-party/jsdiff-LICENSE.txt)。移动端负责编辑前位置、场景和引用归属。
- 复用 `idb`、Capacitor Filesystem、Vant、`writingManuscriptImport.js`、`inspectWorkspaceBackup`、图片尺寸与备份指纹函数。原生另存由 [Capacitor 本地插件](https://capacitorjs.com/docs/android/custom-code)对接 Android 文档选择器，无新增存储权限。正式包和输入对照包使用不同应用 ID。

## 社区分支 · 2026-12-17

- 本地工作树起点为 `origin/feat/core-0.52-mobile` 的 `d679ff9139f441ed993bef45e4f6b6753dd8459f`。Pinax 对照基点为 `f2ddd2ee5af1e80f9f20fa8448fec3df55a3eea5`。对照包含 Windows F 版的实际前端样式，与已提交树有差异。
- 显式复用 `src/styles/main.css`、`themes/legacy.css`、`experience-reading.css`、`workbench-controls.css`，Vant 变量映射在 `src/community/shell/mobile-vant-bridge.css`。复用 Capacitor、文件分享、Vue Router 和 OpenLayers。
- 阅读、摘录与创作区沿用 F 版中文正文栈。在移动树的 `src/styles/main.css` 中为中文标点添加 [Noto Sans CJK SC](https://github.com/notofonts/noto-cjk/tree/main/Sans) 2.004 子集，SIL OFL 1.1，许可见 `public/third-party/NotoSansCJKsc-OFL.txt`。汉字继续用系统正文字体。相邻标点依靠 OpenType 排版，保留原文字符与段落指纹。
- 独立 Core `1e6a963f5e62017975724c5ef0c060b1c8118d30` 提供公开作品、插图定位和角色卡契约。桌面、手机和社区服务锁定 `0.52.2-pinix.5`。完整性见 `vendor/core/pinax-core-0.52.2-pinix.5.provenance.json`。社区目录和离线样篇共同使用 `archiveAt` 的可见档案，在 `community/content.mjs` 过滤尚未揭示的标签与人物。
- 复用 F 版 `createAuthoringVisualBrief` 和稿件指纹。Pinix 的绘图能力判断抽到 `shared/imageProviderCapabilities.js` 供界面和服务共用。角色卡共用 `shared/readCommunityCard.js`。运行时不依赖桌面目录。
- 图片以 Sharp 转为 WebP，阅读放大沿用 Vant ImagePreview，底图由 OpenLayers 显示。本地模型权重与推理程序保留在开发机，未随社区分发。
- Android 会话经 [@aparajita/capacitor-secure-storage](https://github.com/aparajita/capacitor-secure-storage) 8.0.1（MIT）接入 Android Keystore。Capacitor 核心、CLI、Android 与插件依赖的 iOS 包统一锁定在 8.5.2。空行试读复用 `src/services/agents/authoring/authoringTextTransaction.js` 的文稿指纹。
- 服务端新增 Express、PostgreSQL、Better Auth、Zod、Sharp 与 PNG 文本块读写。示例为独立 AI 试读文本与配图，未打包本机原稿、交互历史和作者工作区。

### 夜读原型 N0

- `prototype/reading/` 沿用本树的 F 版主题、中文标点、Vue Router、Lucide 和 `ReaderGallery.vue`。故事及配图选自 `community/sampler.mjs` 和已有的三张 WebP。新增《手套上的两只耗子》《达力的回信》《信封背面的地址》为本地 AI 试读稿，见 `letters.js`。署名为示例笔名。
- `LXGWWenKai-Titles.ttf` 补足共用字体子集缺少的标题字。取自[霞鹜文楷 v1.522 Regular](https://github.com/lxgw/LxgwWenKai/releases/tag/v1.522)，原文件 SHA-256 为 `39ad71264b588165b469e35e6afb162a378dacd1f95348160240ba9038ac3009`。用 `pyftsubset LXGWWenKai-Regular.ttf --text=匠姥杯檐烛蜡袋袜铅 --no-hinting --output-file=LXGWWenKai-Titles.ttf` 生成。单文件内附字体与前端库许可。
- 《织补店的橱窗》和《一道裂缝》由内置 imagegen 生成，1536 × 1024，Sharp 以质量 88 转为 `public/mending-window.webp` 和 `public/green-marble.webp`，正式选集和夜读原型共用。

<details>
<summary>两张试读配图的生成提示词</summary>

《织补店的橱窗》

```text
Use case: illustration-story. A single finished, richly tactile horizontal editorial cover painting for a literary short story, landscape 3:2, full bleed. The viewer is on a small, winding cobbled British village lane at cobalt blue hour in late October. We are standing in light rain outside the bow window of a tiny old sock-mending shop, close enough to see a few individual drops on the window and the warm sewing light. The silent protagonist is ONE small, striking vermilion-orange, finely hand-knit wool sock with a tiny wing-shaped gold darn at its heel, actually hanging by a single wooden clothes peg from a linen string, against a luminous honey-gold window pane. Give the single sock a distinctive elegant side silhouette and lovingly observed knit stitches; it is the heart of the picture near center, approx 32% of image height. No other socks. Warm old wooden multi-pane bay window and deep bottle green weathered woodwork occupy the middle and right two thirds of the frame; shelves of thread, a wooden darning egg, baskets of yarn, soft amber light from a brass-shaded lamp INSIDE behind the glass. At left, a narrow glimpse down the winding, wet, uneven stone lane, old British stone cottages with crooked chimneys huddled close and a few tiny lamps disappearing around a bend into deep luminous blue mist. A streak of gold reflected on rain-slick cobbles. Oblique eye-level view with a strong near-far perspective, atmospheric silence and a very human sense of someone you miss. Keep important elements in the middle 65% of the height for wide crops. Specific clear shapes and vibrant pigment in opaque gouache and fine colored pencil on subtly toothy paper, hand-painted confident brushwork, lost and found edges, luminous natural light, intimate, melancholic and magical without overt effects. Premium illustrated short fiction book cover. No characters, no writing of any kind, no letters, no logos, no watermark, no border, no titles, no coins, no other garments, no snow or Christmas decorations, no sparkles, no castle, no photorealism, no 3D.
```

《一道裂缝》

```text
Use case: illustration-story. One original finished full-bleed 3:2 horizontal editorial painting for a literary anthology, edge to edge. A single small translucent bottle-green glass playing marble with a curled pale green ribbon inside and a hairline crack catches an intense blade of late afternoon sunlight on the honey pine floor of a cupboard under a staircase in a modest English house. Eye level with the marble. In a tiny gorgeous optical refraction within the glass, the suggestion of an ordinary red roof, a chimney, one glowing window. Its luminous caustic spills onto the worn floor. A long closed cream paper envelope with a folded flap lies behind, diagonally, and a dark strip of old oak skirting board and stair in the distance. Soft bands of leaf shadows cross the envelope and floor. Quiet, personal, mysterious, almost unbearably nostalgic. The marble is the only hero, center slightly right, about 31 percent of image height. Tactile painterly gouache with fine colored pencil hatching on textured cotton paper, clean edges and subtle drybrush, restrained celadon, forest green and dark indigo shadows, warm cream highlights. Beautiful negative spaces and deliberate strong areas of quiet dark shadow, a confident illustrator's hand. No people, no text, no typography, no signatures, no graphics, no lettering, no magic sparkles, no castle, no extra marbles, no book mockup or border.
```

</details>

### 同人圈 · 2026-12-20

- 同人圈、书架与创作沿用本树 Vue、Vant、Lucide、阅读器、草稿和版本接口。服务沿用现有 PostgreSQL、Zod 与图片权限。未增加运行时依赖。
- `community/fandoms.mjs` 整理圈名、别名和写作题。`community/fanSamples.mjs` 收录 14 篇以「Pinix 选集」署名的 AI 同人短篇。试读库不含原著章节、影视截图、游戏素材或用户书稿。

- 两幅画由内置 imagegen 工具生成。原始画幅均为 1536 × 1024，Sharp 以质量 88 转为 WebP。《三个纳特》使用 `public/three-coins.webp`，《檐下有匹马》使用 `public/horse-rain.webp`。在 `community/sampler.mjs` 中各自对应一篇试读故事。

<details>
<summary>《三个纳特》与《檐下有匹马》的生成提示词</summary>

```text
Use case: illustration-story. Original single full-bleed horizontal 3:2 painting, 1536x1024, finished fine art for a contemporary literary short story anthology on mobile. In the solitary magical Scottish highland village mending shop, a solitary burnt-orange hand-knitted wool sock lies diagonally over the front edge of an old walnut shop counter at blue hour. Every stitch is distinct, with a narrow muted yellow stripe at the folded top and tiny gold wing embroidery on the heel, freshly darned. Exactly THREE separate little copper coins and a single silver needle on the counter. A thread of red yarn curls down into a willow work basket below. A worn unoccupied wooden stool by a beautiful old leaded small-paned shop window, a hint of steep slate roofs, a chimney and the last cold blue glow of late October beyond. A desk lamp throws a single warm triangular pool of honey light over the sock. Subtle quiet absence, affectionate rueful melancholy. Close composition, tactile still life, heroic large sock and coins legible on a phone. Handcrafted narrative gouache and drybrush with precise lyrical colored pencil linework on rich toothy paper, painterly shapes and lost edges, European literary editorial illustration. Contrast ink indigo, muted spruce, warm amber, striking but restrained vermilion. The top and bottom 12% may be covered by app controls, keep essentials center. No humans, no creatures, no paired sock, no scattered clutter, no modern fashion photo, no 3D rendering, no words, letters, text, signage, logos, borders, watermark or signatures.
```

```text
Use case: illustration-story. Paint a single exquisite horizontal 3:2 1536x1024 full-bleed Chinese literary illustration. A single luminous white horse, slender strong with realistic equine anatomy, wet mane and soft eye, stepping carefully up a rain-glossed stone lane to the timber door of a humble ancient Chinese roadside inn at dawn. In clear side profile, its head lowered a little, its lips gently hold the center of ONE thick rope handle connected naturally to the opposite sides of one small upright traditional round wooden water pail with iron hoops, hanging freely beneath its muzzle. This is the poetic point of the painting. The animal and bucket are in crisp silhouette against deep jade, pale mist and the mountain road. Horse facing right, body occupying the left and middle two thirds with legs visible, head, rope and pail central. Perspective from the shaded shelter of the eaves; on the far right a dark wooden post and a single faded persimmon lantern, a few individual drops falling into a puddle. Low houses, an ancient pine and blue mountains fade into a pearly mist behind the animal. Quiet wonder of a magical visitor returning a borrowed pail, the air after an early morning rain. Traditional Chinese fine brushwork for the expressive horse and pail, restrained ink wash and translucent mineral blue-green on textured mulberry paper, clean wet-on-wet washes and assured economical brush strokes, beautiful elegant negative space, softly lit. Original polished anthology art for adult readers legible on mobile. White horse is unadorned, no saddle or bridle, no rider or people, no extra horse, no cart, no extra bucket, no magical beam or wings. No typography, calligraphy, red seals, text, logo, border, watermark, mockup or panels.
```

</details>

### 重建标点子集

从上游 `Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Regular.otf` 取文件，SHA-256 为 `2c76254f6fc379fddfce0a7e84fb5385bb135d3e399294f6eeb6680d0365b74b`。在临时目录用 [chws-tool](https://github.com/googlefonts/chws_tool) 1.4.5、FontTools 4.69.1 和 Brotli 1.2.0 生成，产物放入 `src/assets/fonts/`。需先在完整字体上生成定位表，再裁剪。

```sh
add-chws NotoSansCJKsc-Regular.otf -o Full.otf
pyftsubset Full.otf --text='“‘”’。！？，、；：（）《》〈〉『』「」【】〔〕…—' \
  --layout-features='halt,chws,locl,kern' --no-hinting --flavor=woff2 \
  --output-file=PinixPunctuation.woff2 --name-IDs='0,1,2,3,4,5,6,13,14'
```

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
