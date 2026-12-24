# Pinax Mobile 日志

## 2026-12-24 · 写作首页与随文助手

- 写作页按实际字宽显示停笔句。章题与正文同列，底栏提问时可以继续改稿。私人档案把可选细节收到展开项。
- 私稿助手支持手填个人 API、常用模型、切换与流式中止。作者授权后可查本书前文和设定，沿引用跳到原句再回到选段。地图缩放改用 D3，保留按阅读进度可见的地点和地名避让。
- `npm run verify:full` 通过，20 个文件、200 个用例，网页脚本含按需加载共 1,393,464 字节。隔离移动端浏览器流程通过。个人接口的双协议和查书跳转用固定响应核对。本机 Qwen2.5 1.5B 实际调用查书工具，两款 Flash 本次返回 HTTP 402。实体机键盘和付费模型的生成效果仍待验证。

## 2026-12-24 · 世界、原稿和私人档案

- 从[世界首页](screenshots/pinix-world-20261224.pdf)查一部书、一个圈子或自己的档案。地图围绕选中地点放大，插图和帖子各自回到原句。「常去」只列在读作品及常用圈子，搜索支持别名。
- 章题下方按内容留白，工具贴底。助手可直接提问，章内速记可先预览再插入。独立创建私人世界、收录速记及恢复零章备份见[使用说明](src/community.md#private-world)。
- 圈子共用原帖和回复，支持精华筛选、只看楼主和作者撤回。服务启动应用迁移 013。回看指定章节时，角色卡导出、作品标签和讨论也遵守进度。见[联合验证](community-development.md#world-check)。

在移动仓 `feat/fandom-community` 的工作树上验证，基点 `d679ff9139f4`。联调用的 Pinax 主仓基点 `f2ddd2ee5af1`。以下命令均返回 0。

| 命令 | 范围 |
| --- | --- |
| `npm run verify:full` | 20 个文件、200 个用例，构建、文档、差异检查和架构通过。生产代码无循环依赖。两处存量 console 警告。 |
| `npm --prefix community run verify -- --browser --desktop ../pinax` | 36 组隔离联调。含移动 9 组、发布 4 组、桌面 1 组、接力 4 组和服务 18 组。 |
| `npm run verify:mobile`、`VITE_PINIX_USB=true npm run mobile:sync` | 移动配置、WebView 资源和 Android 同步。 |
| 在 android 下执行 `./gradlew --offline -Pkotlin.compiler.execution.strategy=in-process :app:assembleDebug` 及 `apksigner verify` | 调试包 v2 签名有效，SHA-256 为 `898c6e16237488d35722062c49504d9da1beaaccdb1a0d08e1a7704482120440`。 |

本机 5182 迁移 012 → 013，切换前后分别核对 26 部作品、7 个账号、3 条阅读进度、0 条停读位置、0 条草稿和 0 条评论。未向公网发布。浏览器复查三档画框时修正状态栏遮盖书名的问题。

## 2026-12-24 · 手机预览和读写界面

- 电脑浏览器通过 `/phone.html#/` 打开同站点的 Pinix。切换机身尺寸和明暗时保留当前页面。网页版与安装包共用读写界面，安装包直接进入应用。
- 阅读题图延伸至顶栏，首次进入世界可以翻看公开作品画廊。无图书籍按书名排版。章首使用本章已有的私密参考图，滚过标题后顶栏显示章名。参考图沿用本机原件。
- Android 16 上外接键盘模式可能把输入法标成可见且高度为零，此时为系统导航栏留出实际占用的高度。切回软键盘不重复占位。
- [阅读与写作对照](screenshots/pinix-phone-20261224.pdf)使用公开试读数据和隔离样稿。浏览器回归覆盖手机尺寸、夜间显示和未读画廊。桌面接力检查分别核对章序与章名。

## 2026-12-24 · 从文字查世界

- 阅读、世界、写作、书架四个入口共用纸墨色和图标。书架右上角直接导入本机书。写作页能从停笔处接着写，键盘上沿提供成对引号、标点和助手。
- 阅读中的地图可以直接平移、缩放、按地点看事件与图册。图下原句回到对应版本与段落。世界页可切换回看范围，服务器和离线试读按各自实际已读章节收窄资料。
- 修复安卓选词后撤销退到半截拼音、原稿撤销误删助手问题。原稿与速记各自记录确认的文字、选区和位置。
- [界面实测](screenshots/pinix-ink-20261224.pdf)与[回归步骤](community-development.md#ink-check)。更新客户端及同仓社区服务，无新增数据迁移。

## 2026-12-23 · 本机阅读和稿件内助手

- 书架「＋」导入可离线阅读的 TXT，写作导入仍创建可编辑稿件。选文可以记想法并回到原书。书架文件由独立设备库管理，无服务迁移。
- 修复章节和速记中点回原稿、打字都会收起助手的问题。等待回复时可继续写，回复抵达时保留光标和手动滚动位置。切换引用保留未发问题，旧建议不能覆盖改后的文字。切账号或切稿会隔离会话。
- 20 文件 200 项、联合验证 34 组、Android 16 模拟器覆盖安装及本机文字模型试用见[验证记录](community-development.md#本机阅读与稿件内助手)。实体机系统拼音与五人试用待安排。

## 2026-12-23 · 全屏助手与阅读探索

- [全屏助手](screenshots/pinix-assistant-selection.png)保留当前选段。返回时先退出引用、模型或改写，再回原稿。软键盘上方显示发送区。只有采用修改才会改变正文。
- [推荐](screenshots/pinix-selection.png)可以从停读处接着读。关注仅列订阅更新。探索中，[此刻](screenshots/pinix-moment.png)按已读章节展示原句、可见插图和档案，「世界」连接作品地图、人物和同人圈，「书库」支持按作者、体裁及标签筛选。
- 联合验证通过 33 组。Android 16 模拟器检查系统返回和软键盘，网页实测本地千问引用选段。正式试读仍需观察读者能否自主从此刻回原文。

## 2026-12-23 · 写作助手与试画

- 输入框可切换[常用模型](screenshots/pinix-assistant-models.png)，「＋」提供写作方法、前文、设定与图片。讨论复用 Pinax 写作回合。切换模型仍可接着聊，停止的半段回答不进入历史。
- 本机两款千问经 Pinax 运行器分别核对模型回执。Android 16 模拟器覆盖安装后恢复问答，换模型续聊，核对[软键盘上的两行输入](screenshots/pinix-assistant-keyboard.png)。实体手机输入和相册授权仍待验证。
- 手机与桌面联合验证通过 33 组，覆盖跨模型续聊、额度共用、已下线的选项和未授权的原作。
- [长按 Pinix 图标](screenshots/pinix-android-shortcuts.png)或用网页快捷方式直接进入助手与试画。快捷入口只打开面板，不用上次读写的稿件发送请求。
- 写作页常驻「助手」「试画」。速记和章节常驻「助手」「配图」。既能从空白页讨论，也能[引用前文或图片](src/community.md#和助手讨论)。试画结果可以继续追问、另存或放到段后。
- 投稿编辑器把讨论和私人试读放在「助手」中。两项都检查原作授权。新版前端需要提供 `writing-assistant` 能力的配套社区服务。

## 2026-12-23 · 手机输入与中断恢复

- 修复未选定的拼音在收键盘、开工具或切后台时替换原文的问题。新一轮选词中仍可保存上一轮已经确认的文字和对应光标。速记和章节共用这个处理。
- [中文输入对照包](community-development.md#中文输入对照)里的 Tiptap 使用正文标点字体，单独滚动正文。撤销、重做保留在顶栏。

## 2026-12-23 · 接读、选章发布与私稿图文

- 从[阅读页](src/community.md#第一次打开)选故事，经原句前往接续作品，返回时保留停读位置。作者从本机作品选择章节、档案、配图和人物关系，按读者进度预览后再发布。
- [段后插图](src/community.md#把图放在一句话后面)按原句重定位。可选一段试画、看图对照和试写。带图备份收录原件、排版和图注，排除接力绑定与重试请求。
- [电脑接力](src/community.md#带上本章的图)默认发送文字。勾选原件后传送缺图，接收时可保留本机排版。服务按顺序应用 010 至 012。见[双端验证](community-development.md#私稿接力)。

## 2026-12-22 · 私稿接力 · feat/private-relay

- 可将电脑末章接到本机，离线写完后勾选修订与续章交回。接收前列出冲突段落，接收后可继续写。中断重试复用变更编号。
- 新增 009 迁移。作者的待收稿件分开存储，接收、过期或关闭后移除载荷。见[双端验证](community-development.md#私稿接力)。

## 2026-12-22 · 本书设定与选段助手 · feat/mobile-world-writing

- 章节底栏增加「设定」「助手」。人物、地点、组织、事件、物品和规则可按原句或别名定位。设定按作品保存，人物所知受分支、故事时间和原句约束，支持在本段另开场景。
- 本机先对照已确认事实，作者选好依据再请模型核对。试写在光标处插入，微调只替换选段，采用前复核版本，采用后可以一步撤销。
- 写作库升级到 v2。验证了旧 APK 带稿覆盖安装、飞行模式清空测试索引与稿件库后的原生恢复、旧版 ZIP 和全新浏览器导入。使用本机小模型核对原句、试写和撤销，详细结果见[场景与选段](community-development.md#场景与选段)。

## 2026-12-22 · 随身写作 · feat/offline-writing-p0

- 底部新增「写作」。可离线记灵感、归入作品、分章写作、插入速记、撤销、重做和从停笔处继续。投稿仍从「书架 → 草稿」打开。
- 本机私稿按项写入，Android 逐项生成恢复文件，参考图按内容共用原件。支持 TXT、Markdown、旧工作区 ZIP 和私稿备份。Android 导出私稿由作者选择保存位置。
- 普通包采用文本框。中文输入对照包单独安装，使用相同的合成稿比较文本框和现有 Tiptap 编辑器。实体机验收待做。

## 2026-12-22 · 提前隐藏未揭示的角色标签 · fix/community-visible-tags-20261222

- 《米花町的猫头鹰不送死信》未读时搜「赫敏」不命中，搜「江户川柯南」仍能找到。读过对应章节才公开，清空进度后重新隐藏。保留样篇原标签。
- 复用 Core 的档案可见范围。阅读服务和离线样篇从可见档案生成标签和人物列表，推荐、关注消息、屏蔽、偏好学习与授权导出同步采用该范围。分支沿用原作版本和分支起点限制。
- 已验证移动构建、APK 签名与本机隔离库联调。未更改数据库结构或部署服务。

## 2026-12-20 · N0 夜读 · feat/fandom-community

- [策展首页](screenshots/pinix-night-home.png)从织补店橱窗开场，[末段插画](screenshots/pinix-night-ending.png)承接女巫的提问。另两组为储物间来信与回信、冬城试读的两章和分支。插图与文字来源见[复用台账](reuse-ledger.md#夜读原型-n0)。
- `npm run verify:reading` 退出 0。Chromium 断网阅读三组、关图返回、书架续读和公开搜索通过。聚焦顶栏时曾把第 19 段错记成第 14 段，改用正文段落定位后复核了同一句原文。Web 另查 320、390、768、844 横屏、900 和 1392 像素，覆盖亮暗主题与 24 像素字号。
- 在隔离副本中运行 `npm run verify:full`，退出 0，20 个文件、200 个用例通过，构建、差异检查和文档通过。保留 2 条既有控制台警告。配置 22/22，USB 调试配置同步、Gradle 离线 Debug 构建与签名验证通过。原型只生成本地 HTML，未改运行中的服务或设备安装包。[试读与复验方法](community-development.md#夜读原型-n0)。

## 2026-12-20 · 多 IP 与创作者工作台

- 「世界 → 同人圈」收录 12 个示例圈、14 篇同人短篇和 2 幅插画。支持别名、新建圈子、跨圈投稿、按角色查找、关注与屏蔽。连载和分支保留作品级署名与授权。
- 书架显示停读原句，跨设备续读、清空和草稿断线恢复按账号分开。作者的可见范围和实际阅读记录分开计算。修订后仍可定位唯一的原句，换图后保留旧版来源。
- 支持从原句、人物、地点和插画起笔。F 版按章节查段评与分支，复核授权后可收为参考，另有设定采纳。[使用说明](src/community.md) · [验证命令](community-development.md#验证)

## 2026-12-17 · 段后插图与私人试画

- 桌面与手机共用 Core `0.52.2-pinix.5`。改稿后按原句和邻段定位。纯图页在必要画面加载并读到结尾后计入进度，放大预览与正文顺序一致。
- [《一封退信》阅读页](screenshots/pinix-reader.png)的段后插图在旧版客户端、更新后的 PWA 及离线样章中共用公开素材。打开原句时在页边标记位置，尽量保留完整前文。标题滚出屏幕后，顶栏保留章名。中文引号按相邻标点调整字距。
- 插图可关联档案、延后揭示，读者可从图进入地点，再回到原段。地图合并相邻标记，展开后直接列出附近地点。导出时只收录本次获准的图片与关联。
- 配图面板新增「对照原文」「试画」，试读支持参考图和视角人物。私人任务独立计量，断开连接后可从草稿查看结果。发布只带上作者采用的内容。
- 实测见 [Android 私人候选](screenshots/pinix-illustration.png)。[服务配置](community-development.md) 说明图文模型、绘图接口与额度。社区服务端和 Android 使用隔离作品验证。

## 2026-12-17 · Pinix 世界与二创

- 阅读、世界、书架共用 F 版字体、主题与控件。接入 Android 设备返回、离线样章、段评抽屉和按章解锁的地图。
- PWA 的同源登录使用 HttpOnly Cookie，跨标签页切换账号会阻止旧页写入。Android 通过 Keystore 保存社区会话，退出后删除。网页和 Android 构建目录分离。
- 游客从段落起笔，登录后接续选中的原句。同一标签页可恢复已保存草稿的章节和选区。试读支持填入空行，面板只显示实际可用的额度。
- 新增 PostgreSQL 社区服务与 Better Auth。版本、章节锚点、署名、分支和当前授权独立核对。坐标须同时满足底图与地点揭示条件。
- 视角、改变前提、番外和自由创作支持私人试读、修订和采用。支持 Pinax 单作品包、角色卡及世界书交换。运行方法见[开发说明](community-development.md)。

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
