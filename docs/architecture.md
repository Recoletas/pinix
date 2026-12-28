# Pinax Mobile 架构

## 手机入口与依赖方向

`scripts/preview-demo.mjs` 使用 Vite 的 `demo` 模式，将演示单独构建到 `out/tour-端口`，只监听本机。外层 `demo/Tour.vue` 管理讲解和目录，同源手机页 `demo/client.js` 装载原有应用。`demo/phone.js` 只按目录标识选择目标，切换前经过编辑器的保存检查。普通构建不包含演示脚本。

默认端口 5196 使用仓库样书。`--classroom` 只在本机显式读取 `tmp/classroom`，端口 5198。`--community` 用 5191 接入 5182 的本机社区，允许与 `--classroom` 合用。服务不可用时可用离线材料。已读范围演示只作用于离线书目，账号进度由真实阅读产生。

手机从 `src/community/shell/main.js` 启动。四个主入口依次是阅读、世界、写作、书架。`shell/dock.js` 记住各入口最后的位置，切换阅读身份时清空。原生版和网页共用路由与正文组件。工作台验收使用单独的 `authoring-smoke` 构建模式。

| 范围 | 入口与职责 |
| --- | --- |
| `shell` | `Community.vue` 挂载导航和面板。`runtime` 按身份、会话、阅读位置与主题分别维护状态。`ui` 只提供底板、图标等原语。 |
| `reading` | 阅读推荐和书架，在线章节、本机书、章末接读。 |
| `world` | 世界目录、作品首页与档案。向正文和发布预览提供相同的地图与关系图。 |
| `studio` | `editor` 管正文输入和历史，`submission` 管投稿，`assistant` 管原位问答，`art` 管画格，`publish` 和 `relay` 分管公开发布与私人接力。 |
| `social` | 段评、讨论、消息、阅读偏好与治理。 |

`scripts/architecture/community-boundaries.mjs` 解析 Vue 脚本及其递归导入，包括懒加载和再导出。业务目录通过各自的 `public` 入口交换组件。应用壳组装页面，共享原语不能反向导入业务组件。手机入口可达的服务和平台代码只能依赖下层能力，不能依赖 Vue、Pinia、Vant 和界面组件。

`npm run architecture:build-size` 按 Vite 清单递归统计入口静态脚本，再统计整个 `assets` 的 JavaScript。入口上限为 240,000 字节，总上限为 1,450,000 字节。`--mobile` 对 Android 的 `out/mobile` 执行相同检查。PWA 离线预缓存包含异步脚本，首次渲染执行量与离线下载量分别看待。

### 入口、按需加载与原生存储

`vite.config.js` 用清单保留 HTML 预载和按需页面的样式。`share-page-text.mjs` 在 Rollup 输出阶段按模块合并重复字符串，沿用 `vue/compiler-sfc` 的语法树遍历和位置编辑。`platform/runtime.js` 只向原生包提供安全存储入口，`personalProvider` 与 `communitySession` 仍分别管理个人连接和社区会话。浏览器凭证沿用原来的本机选项。离线应用缓存和 Android 私有文件分属原有平台实现。

### 读到的位置与地点

`readingPositions.pieces` 只交出已读区间。`readingAtlas.localLines` 识别方向、行程和规则，`readingNames` 标记重名出处。连续分块传递至多 112 个字符与引语状态。遇到缺口清空前文。行动者词尾的「刚」可能属于人名，`bookWorld` 只在当前可见的称呼中有唯一依据时关联行程，不把推断写回分块缓存。`bookWorld` 合入读者校正，再按当前范围投影地图、同段提及和行程。这些投影不写入正式世界档案。

`ReadingMap` 沿用 `world/public/Atlas` 的触摸、缩放和选择。`placeIndex` 只认有出处的直接方位。`scenePassages` 把同一句中写明的行程与 `worldGraph` 中同段提及的原文分开展示。总览用最近 16 条方位和 16 条行程补充候选名，查人和地点时从对应记录补充。`useClueTrail` 在面板内保存每一步的中心、筛选和滚动位置，查证时不改停读点。

`studyTarget` 提供协议版本、请求目标与连续翻章判定。普通阅读不加载 `readingStudy` 的请求代码。`knownPeople` 只从本次之前读者已确认的记录组装名册，另按本次已读范围排除明确重名和依赖说话人的称呼。共享别名的卡片统一取舍，不能因为读者排除一张卡就认定另一个人。`groundedDelta` 在写入前也会核对本次原文中的重名提示。

`studyPlan` 先扣掉已经处理的区间。手动选节只在已有预览内切分，重新估算并核对发送原文。随读只接收已经连续读完的这一章。已手工读到某一页时，按最近一次完整整理的终点确认新增范围。跳过的片段和长章余文留在手动入口。`reserve` 和 `settle` 继续由书籍事务记录实际请求和回执。

## 稿件内助手

写作首页从私稿库读取上次的光标位置。编辑器和底栏共用同一选区，打开模型、引用或完整讨论时保留输入。助手建议经 Core 的 `validateAssistantChanges`、`trialRevision` 和原稿编辑事务采纳。普通问答没有写权限。

`useTrialSession.js` 按选中的模型分发本轮。个人配置走 `personalTurn.js` 和 `providerTransport.js`，网页直接请求，Android 走 `PinixModelConnection`。模型目录按账号与服务分开。密钥绑定账号、供应商、协议及目标地址，网页默认仅在本页内存中使用。读者主动确认个人设备后，`src/platform/network/browserSecret.js` 将不可导出的 AES-GCM 密钥和密文存入独立的 `pinix-credentials`，同源脚本仍可调用。忘记时清除持久凭证并使其他标签页失效。Android 使用 SecureStorage。社区请求继续走 `/trial` 和服务端配额。个人地址和密钥不进入社区请求。

两条路径共用 `community/authoringTurn.mjs`、`manuscriptPrompts.mjs` 与 `modelProtocol.mjs`。工具声明在 `community/bookTools.mjs`。经「查本书」授权，`bookLookup.js` 通过 Core 的工具循环在设备执行检索。上文只读到当前章，引文带原稿版本和位置。授权、密钥、检索索引与查书详情不写入私稿备份。

`bookLookup.js` 为一次提问创建一份引文表。首次请求只提供查前文和查设定两个入口，有工具回合后才提供按引文编号读原段的入口。授权后模型也可能不调用工具，此时在回答处显示「未查书」。`find_in_book` 把当前批次未查过的词交给 `discussion.js`，在同一书与分支的获准章节内一次扫描。相同修订、同一段落和区间复用 `R1` 等编号。命中表按词返回编号，摘录只发一次，长段按需经 `read_excerpt` 补全。手机保留逐词的起止位置。同段不同词共用引文编号，点某个词旁的编号会选中那个词。模型只能看到编号与引文。`lookup_world` 沿用选段的可见性。读取后和提交回答前复核原稿版本。停用、换书或结束本轮会释放引文表。

客户端和社区代理使用同一工具协议。最后一次请求按协议关闭工具选择，见 [OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) 与 [Anthropic 工具定义](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools)。开启查书的社区对话首轮至少留两次调用，个人接口由作者在模型设置中选择。

## 私人画页与公开插页

| 数据 | 所有者与读写路径 |
| --- | --- |
| 两格私稿 | `src/community/studio/art/ComicDesk.vue` 共用 `useComicPage.js`。`comicDrafts.js` 通过 Core 的 `createComicPageCodec` 校验页和格，`privateLibrary.editComic` 在本书私稿事务内检查版本并提交。切格改变 `cursor.panelId`，换序保留格的 ID。书可以没有章节。 |
| 出处与原图 | 每格的 `links` 保留条目、原段和图片引用。选中的图、裁切与对白属于格。图片按指纹复用，归已有的图片存储。`privateArchive.js` 在包含画页时写出第 4 版，本机读取仍支持第 1 至 3 版。 |
| 分镜和单格试画 | `ShotPicker.vue` 经过当前文本模型和 Core 的分镜解析，只在确认两个镜头时建页。`PanelSketch.vue` 沿用 `useVisualJobs`，按账号、书、页和格定位结果，作者选择候选后才改变当前画面。 |
| 单格对照 | 编辑与整页使用相同的 2∶1 横幅。`sceneSketch.js` 按作者选定的上、中、下取景缩图。任务按图片指纹和取景区分参考，原件不裁。当前画面的回执只在组件里关联截图，重开不把新取景与旧回答拼在一起。 |
| 试读画页 | `community/sampleArt.mjs` 提供画面与文字，`community/content.mjs` 记录两格的段号。`community/content.mjs` 在对应发布版的原插画和人物可见时返回 `sampleComic`。人物、地图、图册和事件引用同页，`ComicStrips.vue` 按格显示，打开原句沿用书内段号。 |

## 停笔与阅读定位

`studio/Library.vue` 按作品展示最近打开的章节。`manuscriptIndex.orderedBooks` 保留书内章序，`writingExcerpt` 从已存光标附近截取原文。`ChapterList.vue` 将停笔段落放在目录上方，点「继续写」由 `useManuscript.js` 恢复光标。速记从独立标签进入，路由历史中的书号仅用于返回所选作品。`useWritingPosition` 在当前会话内分别记住每本书的目录和速记的滚动位置。切换标签不改正文和速记归属。点速记加号时，支持视图过渡且允许动效的设备从加号中心展开同一个速记路由。

`reading/public/ReadingDisplay.vue` 将排版变更交给应用设置或当前本机书。`readingLine.js` 在字体变化前后按原文字符定位，略过段评按钮。在线章节使用段落内位置，本机 TXT 延续按文本范围回读的规则，查原句与设置排版均不另开一章。

## 读者偏好与定制短篇

`community/server/reading.mjs` 用当前可见的卡片打分。`community/readingTaste.mjs` 在服务端与离线端共用，只对仍可见的版本取交集。`src/community/reading/public/readingChannels.js` 决定推荐位与世界去重，关注按更新时间排列。书架按实际打开时间或书名排序，世界目录按编辑顺序与书名排序。

| 动作 | 归属 | 生效范围 |
| --- | --- | --- |
| 到达章末 | `POST /progress` | 原有阅读进度与解锁。读者选择分享体验后才携带汇总样本 |
| 有效阅读、多看、少看、撤销 | `POST /preferences` 的 `taste` | 登录用户按当前版本写 `readers.preferences.trail`，阅读信号还需已有章节进度。游客和离线样章分别存在本标签页 |
| 点生成 | `reading/Tonight.vue` → `useTrialSession.js` | 服务模型走 `POST /trial` 的独立 `storyTrial`，个人模型走 `personalTurn.js`。两者都用 `manuscriptPrompts.mjs`。没有作品、引用、对话或工具参数 |
| 点保存 | `deviceBooks.js` → `DeviceReader.vue` | 篇名、生成标识、模型、正文属于本机阅读库。每段只写一个换行。导入文件原有段落不变 |

`community/server/readingSignals.mjs` 归并有效阅读信号，同一标签取最强信号。`community/readingPicks.mjs` 的 `arrangeIssue` 与 `turnIssue` 同时服务联网和离线列表。先按用户偏好、编辑顺序和发布日期排序，随后让首次出现的作品、作者和题材优先。同世界接续、读完的篇目和降权作品依次靠后。前四篇过于集中时给未偏好的新题材或非示例作品留一席。编辑样本中的整篇生成稿可用于定向验收，退出默认目录。读者的真实发布不按示例规则处理。`turnIssue` 按作品 ID 去重并一起返回主推和书目。`IssueCover.vue` 负责批内滑动和轮播，`FrontIssue.vue` 的「换一批」递增批次。候选足够时主推三本，批内换页不改变下方排序。主推、选书和搜索直接按章节路由打开，构建不再注入外站链接目录。课堂包可选的 `jackets.json` 按版本、书名和作者为缺图的外部样书提供封面，不替换作者已有封面。`FrontIssue.vue` 在续读与导入之间只显示一个入口，后者等待本机书架返回空结果。

## 世界入口与回访

`src/community/shell/main.js` 将世界目录 `/worlds`、作品 `/world/:id/:object?`、同人圈 `/fandom/:name`、私人世界 `/worlds/private/:privateId` 交给 `ReadingMoments.vue`。目录与搜索「世界」共用 `WorldEntry.vue`。`Search.vue` 负责六种搜索对象与作品筛选。

- `worldChoice.js` 将私人设定的目标写进路径与 `entry` 查询参数。目录与档案共用 `useArchiveRange.js`，按阅读身份、临时模式、作品与版本取回看范围。切换范围时取消上一请求，限定章节返回前不展示完整投影。`useReaderPictures.js` 将章末点击位置存到当次浏览历史。回到原句用锚点，继续阅读单独使用停读段。
- `WorldThreads.vue` 和 `Comments.vue` 直接展示来源帖的回复。圈子切换不复制帖子。`topicVisits.js` 按阅读身份在本机存最多 60 个版本的章节、回复位置与最后回复时间。临时阅读跳过这份记录。服务端先裁切帖子和回复，客户端再从可见内容里恢复位置。
- `POST /api/community/topics/withdraw` 用当前作者和作品版本核对请求。迁移 `013-topic-withdrawal.sql` 添加 `works.withdrawn_at`。作者撤回后，作品、相关圈子、媒体与引用分支都遵守撤回状态。版务申诉不能恢复作者主动撤回的讨论。
- 构建时将离线样章制成带内容指纹的 gzip 数据文件，与应用一起预缓存。`src/community/shell/runtime/offlineEditions.js` 仅在读取试读内容时解压，公开作品和离线样章分别经服务端目录和 `community/sampleProjection.mjs` 裁切。

`community/content.mjs` 的 `readerArchive` 先限制版本与已读范围，再加入双方都可见且已揭示的关系。`src/services/community/worldGraph.js` 只连接可见 ID，保留方向及同一对对象的多条证据。`knownBy` 仅用于知情判断。多人关系保留一个共同结点。事件单独入图。引文以篇章和段号定位，找不到双方共同证据时只打开章节。

`worldDirectory.js` 生成地理、群像、纪事、博物四组数据。`castGraph` 从可见图中只取端点均为人物的原边，保留原方向和每条证据，随后再取一度邻居。档案近景支持纵滑，完整图独立保存视野。`world/public/Atlas.vue` 与 `RelationGraph.vue` 通过 `worldCamera.js` 共用平移与缩放。视图只在当前阅读范围记住位置、焦点与证据序号。回到较早章节重新投影，不复用上一范围的文字或关系。`studio/world/PrivateAtlas.vue` 写入私有原图指纹和地点坐标。地图、地点、关系各自需作者勾选，发布预览与读者端走同一可见性函数。

## 公开作品的阅读范围

`community/content.mjs` 的 `chapterWindow` 取指定版本的实际已读集合，与当前章、用户回看范围、分支原文位置等适用上限求交。先确定可见章节，再交给 Core 的 `archiveAt` 和 `visiblePictures`。跳过的章节仍然不可见。读到第几章和当前停在哪一行是两类记录。

| 场景 | 范围与数据出口 |
| --- | --- |
| 世界首页 | `community/server/catalog.mjs` 按版本返回已读资料。选择回看范围时，`GET /api/community/archive/:id?version=…&chapter=…` 只返回该章为止的已读资料，未知章或未读章不能作为上限。传入 `include=works` 时作品摘要、讨论及数量沿用当前上限，更多菜单和角色卡导出同样受限。 |
| 正文与分支 | `originWindow` 约束原作资料。正文的图另按当前作品已读章节和本章裁切。离线样章走 `community/sampler.mjs`，共用 `chapterWindow`。 |
| 关联与回读 | `community/readingReferences.mjs` 从已可见的资料反查地点、人物、事件和知情人。`WorldScene.vue` 共用这份结果。图按放置位置区分，章级来源只给章链接。带段号的来源可以定点回看，`peek=1` 期间不改停读位置。 |

`Atlas.vue` 只读已公开的底图和坐标。地点标签移开时点位不动。放大以视野内的选中点为锚，`atlasLabels.js` 优先排列当前地点和相关地点，合并后再多让出 5 像素才拆开。地图与图册在当前页面中保留视野和选择，作品、版本及可见范围变化时重算，未向作品写入界面状态。

## 本机阅读

`#/shelf` 展示设备书架和主动加入的作品。账号沿用 `save` 记录，访客和离线选读按来源分开保存在本机。普通打开正文只记录本机访问时间、版本与章节，回看原句不写访问记录。`#/shelf?tab=浏览记录` 按访问、设备打开时间和有效进度排序。单纯打开不会写完成进度，不触发推荐学习，也不解锁档案。清空账号阅读记录会清除该账号的访问时间，保留主动加入的书。

独立的 `#/local-read/:book` 不请求社区章节，也不写入社区阅读记录。应用直接启动时恢复上次本机页面。显式链接和 Android 写作快捷方式优先。

| 边界 | 读写职责 |
| --- | --- |
| `src/platform/storage/readingFiles.js` | 通过 `idb` 打开的 IndexedDB 库 `pinix-reading`（原生版本 20）。书目、指纹、停读位置、书签和排版在 `books`。分块目录在 `texts`，浏览器在同一行存文件 Blob，Android 仅在 `Directory.Data/reading/<id>.txt` 保存一份原件。提交时一并登记书目与目录。 |
| `src/services/reading/textIndex.js`、`deviceBooks.js` | 固定批次读原字节，按顺序合并各批 SHA-256 摘要计算内容指纹。去掉开头 BOM，换行统一为 LF。偏移按 UTF-16 计数。换编码后按前后文重定位，无法唯一匹配时先征得确认。 |
| `src/community/reading/useBookWindow.js` | 用正文行偏移和可视位置读相邻块。滚动合并保存，主动跳读立即保存。阅读位置与写作光标分别维护。 |
| `src/services/reading/readingPositions.js`、`readingClues.js` | 按可见片段复用分词与出现位置。`bookWorld.js` 聚合同一对人物的多处原句。回看、跳读和撤销后依据本轮区间重新投影。 |
| `src/services/reading/readingStudy.js`、`worldDelta.js` | 问书沿用 `reading_evidence`。整理连接须验证 `world_delta` v2。工具和严格 JSON 共用同一份字段约束。名册只含已确认、已读、允许发送的条目。 |
| `src/services/reading/worldEvidence.js`、`worldRecords.js` | 原句编号仅在单次请求内有效。复用 Core 分句，按原词、动作参与人、状态和方向核对，用本机位置回查出处。原有 `studies` 事务按通过的范围记进度，存档仍为 v1。协议版本只用于模型能力与随读授权。 |
| `src/services/reading/worldRecords.js`、`readingFiles.studies` | 按书和账号分别存摘句、变化、已处理区间与人工决定。揭晓位置、引文和名册依据都可见时才能显示或带入下一轮。问答只在当次会话保留。 |
| `src/community/reading/StudyPanel.vue`、`WorldChanges.vue`、`BookWorld.vue` | 预览将发的片段、名册和消耗，显示原句，处理别名合并、分开与撤销。书内整理和作者公开档案独立。[结构和验证](plan/pinix-reading-world-eval-20261226.md) |
| `ReadingNote.vue`、`ReadingOrigin.vue` | 作者保存时才创建速记。想法是速记正文，书名、章节、位置和可选摘录在 `readingOrigin`。速记备份可带走来源，设备副本和阅读进度不打包。 |

## 本机写作

`src/community/shell/main.js` 按需加载 `#/writing`。写作页无需等待社区会话。正文和速记分别使用 `#/writing/:bookId/:chapterId`、`#/writing/notes/:noteId`。`pinix.lastWritingRoute` 记录可恢复的本机页面，具体停笔位置从私稿库读取。

章节的 `pinix-chapter` 按换行显示真实段落。输入、粘贴、标点、选区、撤销和原位助手共用一份纯文本和 UTF-16 偏移。排版不写入空格或额外换行。输入法确认前由浏览器保留组合文本，确认后才交给 `useProseInput` 的历史与保存路径。速记继续使用 `textarea`。

投稿由 `#/write` 进入 `studio/submission/Submission.vue`，`useSubmission.js` 按服务和账号区分草稿。

| 边界 | 读写职责 |
| --- | --- |
| `src/community/studio/Library.vue`、`Manuscript.vue` | 列表从摘要读取书、章、速记。打开后仅读当前项。输入法组合完成后提交，切章、返回和进入后台主动保存。 |
| `src/community/studio/editor/useManuscriptHistory.js` | 每篇私稿单独使用 VueUse `useManualRefHistory`。普通输入、确认的整次组词、标点、速记插入和试改分别提交。记录只在编辑期间驻留内存，含改动前后的选区和滚动位置。回退时由 `useManuscript` 恢复已保存的段落身份和来源，再走原有保存事务。 |
| `src/services/writing/privateLibrary.js` | 为 Core 的书、章和速记服务提供同一事务。章节带 `expectedRevision`。冲突时允许把当前文字另存为速记。章序保存在作品上，单纯改稿不重写作品和邻章。 |
| `src/services/writing/manuscriptText.js` | 用编辑前的选区、相邻段落和 jsdiff 对齐文本。保留可确定的段落、单元和场景身份。失去位置的关联留在 `editorDocument.meta.detachedReferences`，速记来源留在章节 `noteOrigins`。 |
| `src/platform/storage/writingStorage.js` | IndexedDB 库 `pinix-writing`（原生版本 30）的 `items` 和 `heads` 同事务写入。正文修订号与存储序号 `seq` 独立，移动光标只增加后者。删除保留带序号的删除记录。 |
| `src/platform/storage/nativeWritingFiles.js` | Android 在私有目录 `writing/` 按项写临时文件，改名后清除旧版。启动比较文件名中的序号和数据库摘要，只恢复较新的项。数据库与恢复文件都写完才确认保存。 |
| `privatePictures.js`、`privateArchive.js` | 图片按 SHA-256 去重，最后一个引用移除时回收。Android 原件只在 `Directory.Data`，PWA 只在 `photos` 表存 Blob。ZIP 清单 `pinix-writing.json` 按内容选用 v1（私稿）、v2（含设定）、v3（含插图位置）。原件为 `images/<SHA-256>`，恢复前核对长度和指纹。 |
| `chapterPictures.js`、`useReleaseImages.js` | 章节附件的 `placements` 按原句与相邻段指纹定位。节点 ID 只提示改后段落，作者确认后刷新。发布时在脱敏后的段落重建锚点、转换章节和档案 ID，使用 Core 的 `archiveAt` 和 `visiblePictures` 计算各阅读进度的插图。 |
| `src/platform/storage/writingLedger.js` | 原生版本 20 加入 Core 账本表。升级时一次补齐书章摘要，保留原记录版本和停笔位置。设定、见闻和场景在同一事务提交。Android 将该书账本随设定文件恢复，ZIP 按书和所属分支收录 v24 账本，排除全局偏好和对话回执。 |
| `manuscriptWorld.js`、`worldPassages.js`、`worldEvidence.js` | 用作品和世界书 ID 定位设定，装配 Core 世界书动作。按单元、段落身份、原句指纹和分支核对出处。人物所知通过 Core 见闻重放和当前稿件位置共同裁剪。改场景时间用更正事件保留原始见闻。 |
| `selectedEvidence.js`、`useManuscriptTrial.js` | 发送、回复、采用三次核对身份与已选依据。允许阅读旧选段的回复。发送与采用还需当前版本、原句、原选区全部匹配。 |
| `ManuscriptDock.vue`、`useManuscriptDock.js` | 原稿与提问框可交替编辑。底栏分别跟踪当前选区和请求时的稿件快照。收到旧回复时可对照，采用前重新核对版本、选区与材料，通过后走 `applyTrial`，写入当前篇的撤销记录。 |
| `CreativeTools.vue`、`Discussion.vue`、`useTrialSession.js` | 写作页从当前作品最近一章进入底栏助手。无章节时独立提问，选中回复后才创建速记。章节与速记沿用当前编辑器的选区和撤销。投稿与私稿复用会话请求，服务端按 `kind` 检查来源和授权。 |
| `useWritingModels.js`、`AssistantModels.vue` | 读取服务端可选项。本机按服务和账号记住模型编号、模型名和常用项。附图只改变本次路由。 |
| `community/server/writingModels.mjs`、`assistantTurn.mjs` | 服务端解析模型编号并核对模型名。讨论使用 Pinax Core 写作回合，输入限于本次选取的材料及有界历史。文字模型用请求级配置，图文问答复用视觉服务。 |
| `shared/pinaxCompletionStream.js` | 网关和手机读取同一事件格式。增量用于预览，收到与全文一致的完成回执后才保存。收起稿件工具栏保留请求。停止、切稿、换账号或退出独立对话会中止请求。 |
| `discussion.js`、`writingStorage.js` | 本机按书检索及按版本重读引文。原生版本 30 的 `discussions` 按服务、账号和目标隔离，每处留最近 20 轮。追加时比较上轮 ID，删稿时同事务清理。对话不进私稿 ZIP、原生恢复文件或跨端接力。 |

私稿在设备或浏览器站点内共享，切换社区账号不迁移、不上传。旧作品键、旧工作区 ZIP、同账号待传投稿由作者确认导入。当前数据与旧工作区并行保留，回退旧包前先将私稿 ZIP 存到应用外。

`studio/editor/useProseInput.js` 在正文与投稿共用输入法组合、成对标点与撤销分组。`src/services/community/submissionBuffer.js` 固定发出时的草稿版本，回执只确认这次提交的内容。`manuscriptWorld.js` 用 Core 的世界书快照和条目命令。`worldEvidence.js` 直接读取事实陈述，写入前按需加载 `statementWriter.js`，再进入私稿事务。Core 的 `createFactAdoption` 与完整账本共用证据、命令回执、采纳及故事时间规则。

### 一句速记与一份私人档案

章内 `ChapterNotes.vue` 将新速记写到当前书下。归档只设置速记的 `ideaBookId`。插入经编辑器历史写入正文，参考图需要勾选。`useDiscussion.js` 暂存按账号与稿件区分的未发问题，不保存附件或旧选区。

`privateLibrary.js` 的 `editWorld` 在同一个本机事务里创建书、世界书及可选的新条目。尚无正文时，`PrivateWorld.vue` 可以读写档案，写作列表和电脑接力不列出这本书。写第一章时按书的当前修订追加。场景、见闻及原文证据仍需真实章节。

`manuscriptWorld.js` 在条目的 `metadata.pinixNote` 记下速记 ID 和修订号。重新打开时从本机找原速记，原文或设定可独立编辑。`privateArchive.js` 允许具有完整世界书绑定的零章作品恢复，仍检查所有已声明章节是否齐全。

## 私稿接力

两端共用 `shared/privateRelay.js` 的收发状态、`shared/relayText.js` 的正文投影与三方比较、`RelayPanel.vue` 的核对流程。手机由 `src/services/writing/phoneRelay.js` 适配写作库，电脑由 `src/services/community/desktopRelay.js` 适配工作区。目录顺序、文件路径和本机 ID 只在所属设备解析。

设备按服务、账号和书保存共同版本、在途变更和接收意图。先持久化要写的目标，再按本机修订写入并读回，最后逐章确认。中断后按同一 ID 和已落盘内容恢复。手机接力记录按项恢复，便携 ZIP 不含设备绑定和重试请求。

`community/server/privateRelay.mjs` 只接收授权账号发来的白名单字段。009 的两张表保存归属、次序、摘要与回执。`privateFiles.mjs` 按数据库隔离私稿目录。关闭时先撤销访问，清理文件与回执后才返回成功。仅保留阻止旧设备重新打开此绑定的标识。服务重启会回收过期和未提交的文件。

图文接力共用 `shared/relayPictures.js`。发送端对所选原件计算 SHA-256，按绑定预留容量，只上传服务缺少的文件。012 的 `private_originals` 记录指纹、大小、类型、就绪状态与暂存期限。原件和章节载荷写入私稿目录，图片位置和图注随章节保存。预览按需生成 WebP，须使用接收账号的会话。

接收端按最终正文用 Core 的 `pictureIndex` 匹配原句。手机通过 `src/services/writing/phoneRelayPictures.js` 复用本机原件，桌面通过 `src/services/community/desktopRelayPictures.js` 写入本书素材库。两端重新打开原件和排版记录，比对正文、图注、位置和全部指纹后发送回执。旧客户端不能接收带图章节。

## 社区运行边界

推荐、探索、阅读与发布共用 Core 的公开版本和段落定位。阅读器使用 Marked 逐句识别行内强调，再在文字片段中标记已解锁的人物。正文、图注和链接文字交给 Vue 文本节点，保留原文供段评和接读核对。移动构建目标为 ES2020。

| 入口 | 可见范围 |
| --- | --- |
| `shared/publicConnections.js`、`PublicationLinks.vue` | 手机和桌面共用显式选择。人物、关系、主题、标签有各自的公开章节。公开人物编号和书内对象编号独立。 |
| `community/server/discovery.mjs`、`community/content.mjs` | 010 迁移保留各版关系参与者和情节原点。聚合、搜索、接读与消息使用同一读者投影。阅读进度清空时重新计算。 |
| `src/community/studio/publish/PublishChapters.vue` | 读取选章和公开简介，私图在确认前只使用本机 URL。上传、发布和读取回执按登录账号隔离。 |
| `src/community/reading/Reading.vue`、`readingChannels.js` | 读取 `home` 的推荐分、关注、书签和版本，按频道组织可见作品。写作、登录和进度继续由各自的服务负责。 |
| `community/content.mjs`、`readingMoments.js` | `readerArchive` 只给已显示的段落附加可见插图的缩略图与位置。离线试读和服务端走同一裁切。跨版本接续需要服务确认的新段落。 |
| `src/community/shell/ui/Sheet.vue`、`usePageViewport.js` | 随文助手与稿件共享键盘可视区。先处理当前工具的返回，再由稿件决定是否保存并退出。 |
| `src/community/reading/public/readingStudy.js` | 试读者开启后按当前设备和资料范围累计数字。临时阅读、暂停学习时停记。与可选的服务端阅读汇总分开。 |

| 入口 | 所有权和数据流 |
| --- | --- |
| `prototype/reading/main.js` | N0 单文件试读。构建时由 `issue.js` 选取公开样篇和本地接续片段。浏览器用 `pinix.reading.sample.v1` 存储字号、主题、收藏和停读段落。独立入口无登录、数据库、接口请求和 Service Worker。 |
| `src/community/shell/main.js` | Vue 路由、F 版样式、PWA 或 Capacitor 生命周期。页面和原生壳共用一套业务入口。 |
| `shell/runtime/session.js`、`studio/submission/useSubmission.js`、`useDraftReferences.js` | 会话按服务隔离。服务确认版本后更新草稿，冲突时可另存。选择视角只缩小参考范围。 |
| `src/platform/network/communitySession.js`、`community/server/auth.mjs` | 同源 PWA 使用 Better Auth 的 HttpOnly Cookie 和当前账号校验。Android 的令牌按社区地址存入系统密钥保护的存储。跨域网页预览的会话限于当前标签页。 |
| `community/server/index.mjs` | Express 在 `/api/community` 挂载路由与身份识别。Better Auth 管理登录，PostgreSQL 持有用户公开资料、授权和作品。 |
| `publish.mjs`、`catalog.mjs`、`reading.mjs` | 作品指向最新版本。每个版本绑定原作和直接父版本，正文按章节保存。精确到引句的锚点随版本冻结。按读者、原作进度与分支起点投影。 |
| `community/fandoms.mjs`、`src/community/world/public/fandomDirectory.js` | 圈名、别名、分类及作品列表。一个版本可属于多个圈。圈内列表从读者可见的作品投影，故事版本、作者及授权仍按作品管理。 |
| `writing.mjs`、`media.mjs` | 私有草稿和候选隔离。服务端组装已授权试读材料，个人密钥只交给当次上游。图像规范化后存储，投影下发有期限的文件链接。 |
| `visualInputs.mjs`、`sceneVisual.mjs`、`visualJobs.mjs`、`visualModels.mjs` | 投稿任务按草稿版本取材。私稿走选段请求，按原句、场景摘要和版本复核。两者共用图文模型、额度、来源授权和请求去重。私稿候选采用到本机，显式选图发布才生成公共素材。 |
| `Reader.vue`、`ReadingBar.vue`、`useReaderPictures.js`、`Atlas.vue` | 正文和大图读取相同的可见次序。纯图页检查必要画面与页尾。地图只接收已公开的地点和底图。 |
| `social.mjs`、`governance.mjs` | 关系、列表、评论、通知、审核、申诉、可选阅读观察。观察样本不参与推荐权重。 |
| `adoption.mjs`、`exchange.mjs` | 桌面选择授权条目后写入作品，社区收到回执再通知作者。导出按最新权限和阅读范围裁切。 |
| `@pinax/core/contracts/communityPublication`、`communityPictures`、`communityTavern` | 共享公开字段、身份揭示、署名清单、单作品交换和角色卡契约。桌面发起端自行读取本机作品，社区拿不到文件夹权限。 |

数据库入口见 `community/server/database.mjs`。001 建立读者、版本、正文、草稿和社区关系，002 增加设定采纳记录，003 增加自愿提供的阅读样本，004 增加图片尺寸与缩略图，005 增加私人图文任务与分项额度，006 增加草稿写入标识、内容指纹和停读位置，007 记录插画位置并索引段评，008 登记同人圈的名称写法，009–012 覆盖私人接力、发现、私人视觉资料和图文接力，013 记录作者撤回。浏览器缓存只预存应用静态资源与独立样章。社区请求走网络。草稿按服务和账号保留本地修改，服务确认相应写入后才清除待同步状态。章节完成和停读位置独立保存。作者可见性、临时阅读和正常阅读记录分开处理。

示例短篇在 `community/fanSamples.mjs`，`community/sampler.mjs` 为独立插画记录对应短篇和版本。封面、底图、插画在 `community/sampleArt.mjs` 登记。网页与 Android 优先使用包内文件。尚未包含新样图的客户端可以从 `/api/community/files/:asset` 读取登记的公开样图。用户作品仍使用签名图址与版本可见性校验。PWA 更新会在预缓存完成后接管后续请求，已打开的编辑页面保留在原处。

以下记录共享写作工作区及原生平台能力。生产路由清单以 `src/community/shell/main.js` 为准。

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
| Android 宿主 | `android/`, `capacitor.config.json` | 加载 `out/mobile` 同步的本地资源，未配置远程 `server.url` |
| provider 服务 | `server/` | 共享 Key 和 provider 代理留服务端；移动 bundle 不引用 Node/Electron 实现 |

2026-11-06：Core0.11.0提供双槽快照状态机、版本/恢复仓储及冻结任务逻辑；本机平台文件只装配Filesystem、目录和排除键。设备确认按发起时编辑/章节更新状态，晚到成功不清新恢复稿，失败或异常保留输入。Android同步已验，APK与真机未验。

2026-11-06 Core0.12.0接续：worldStore只绑定共享state/getters/actions与平台端口；记忆候选、历史outbox与事实/知情账本共享Core。Dexie仍由平台创建，历史读取统一用已存在的v4账本装载器。移动localmirror能力为关闭，JSON原生快照和恢复路径继续使用；未迁移作者数据到另一套数据库。

## 持久化决策 ADR-M001（旧工作区）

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
- Android 的私稿、TXT 和输入对照报告通过 `PinixDocuments` 调用[系统文件选择器](https://developer.android.com/training/data-storage/shared/documents-files)另存，操作完成或取消后删除临时文件。社区卡片保留系统分享。Web 使用 Blob 下载。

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
