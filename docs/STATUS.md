# Pinax Mobile 状态

更新时间 2026-12-28

## 当前基线

- **2026-12-28 · 交互演示 · 组合验证**　移动仓 `feat/reading-world-delta` 运行 `npm run demo`。从[演示首页](http://127.0.0.1:5196/demo.html)或[人物关系](http://127.0.0.1:5196/demo.html#graph)进入，8 节共 34 步。课堂机另用 `npm run demo -- --classroom --community` 启动[本机版](http://127.0.0.1:5191/demo.html)。课堂选书和图片只留本机。仓库提供操作引导、练习稿和查书实录。已在干净副本和课堂机浏览器分别走通 34 步，核对修改后的引文与复位保稿。

- **2026-12-28 · 手机端课堂选读和书架 · 组合验证**　[手机预览](http://127.0.0.1:5182/phone.html#/)主推支持横滑，换一批同时更新主推和书封。17 部文字作品、8 部漫画、5 幅插画在应用内打开。原站书目退出首页和搜索。[《诡秘之主》](http://127.0.0.1:5182/phone.html#/read/folio-lotm/ch1)前 20 章由本机文本导入。选读素材仅留本机，常规构建不含课堂选稿。[书架](http://127.0.0.1:5182/phone.html#/shelf)保留主动加入与本机导入，读过的书从「浏览记录」找回。
- **2026-12-28 · 手机写作 · 组合验证**　`pinix-long-reading` 的 `feat/reading-world-delta` 以 `da603e476940` 为基线。[章节](http://127.0.0.1:5182/phone.html#/writing)按恢复光标显示相邻正文。小说正文按段缩进，字距、段距只影响排版。[速记](http://127.0.0.1:5182/phone.html#/writing?tab=notes)独立双列，右下角加号打开速记编辑器。Android 16 模拟器验证冷启动、移动光标和加书重开，实体手机中文输入法仍待验证。

- **2026-12-28 · 原型检查 · 已实施**　[前景、设计与答辩指南](specs/README.md)对应 a9dc40eb6fec。指南第 16 页的本机启动方法已在独立代码副本验证。
- **2026-12-28 · 移动仓 `feat/reading-world-delta` · 组合验证**　[人物、地点与原句](plan/pinix-reading-world-plan-20261224.md#reading-paths)　P25 至 P27 已接入。导入 TXT，点「世界 → 地点」查人、行程和方位。名字有歧义时可读原句，整理世界暂停使用重名名片。只读书时不加载整理请求代码。重开书时底栏等正文定位后再显示进度。[行程核对](plan/pinix-reading-world-eval-20261226.md#journey-verbs)记录了仍未认出的四种写法。

  [模拟手机](http://127.0.0.1:5182/phone.html#/)　[样书《替补》](http://127.0.0.1:5184/%E6%9B%BF%E8%A1%A5.txt)　[六页实屏与数据](http://127.0.0.1:5184/pinix-paths-20261228.pdf)　[Android 调试包](http://127.0.0.1:5184/pinix-paths-20261228-debug.apk)

  [已接入的 P19 至 P24](plan/pinix-reading-world-plan-20261224.md#reading-atlas)　支持长章选节、逐处改稿和画格回原文。[《替补》实测](plan/pinix-reading-world-eval-20261226.md#flash-double)　两款 Flash 首次合计命中 6/12，同稿复测 12/12。本轮 8 次调用共 19,154 token。33 万字长稿只在本机查找。

- **2026-12-27 · [手机读写与世界](plan/pinix-reading-world-plan-20261224.md#mobile-pen) · 组合验证**　移动仓 `feat/reading-world-delta`。[手机预览](http://127.0.0.1:5182/phone.html#/)　[九页实屏](screenshots/pinix-pen-20261227.pdf)　[Android 调试包](http://127.0.0.1:5184/pinix-world-model-20261227-debug.apk)　写作按章号与速记原句检索，批量替换一次撤销。助手与正文可切换输入。问书可只发勾选片段。[整理世界 v2](plan/pinix-reading-world-plan-20261224.md#reading-world-v2)按原句核对建议。旧书记录保留，连接需重新验证。两款 Flash 在两章的[目标覆盖](plan/pinix-reading-world-eval-20261226.md#flash-rows)从 3/16 到 11/16，仍漏师父本名和师承。

- 2026-12-26 · [长篇与私人世界](plan/pinix-reading-world-plan-20261224.md#long-result)　移动仓 `feat/reading-world-delta` 从 `42fefa13de05` 到 `4f0cc45`。用[手机预览](http://127.0.0.1:5182/phone.html#/)导入 TXT，点人物核对原句。结构化整理需先验证个人连接。两款 Flash 56 次中 23 次截断，首轮整章整理 0/4，已完成[整章复测](plan/pinix-reading-world-eval-20261226.md#flash-chapter)。[实测](plan/pinix-reading-world-eval-20261226.md)　[七页实屏](screenshots/pinix-long-reading-20261226.pdf)　交付版 Web 与 Android USB 总脚本 1,412,278 和 1,400,196 字节。Android 16 模拟器通过，实体机与首次读者待验。

- 2026-12-26 · [移动构建](plan/pinix-reading-world-plan-20261224.md#long-step-zero)　Step 0 后 Web 和 Android USB 各剩 89,458 和 87,218 字节。两端共用原生 IndexedDB 库，沿用旧版表结构。

- 2026-12-26 · [第一章的世界](plan/pinix-reading-world-plan-20261224.md#private-reading-result)　从 `7f0883e` 继续，人物还未同段出现时可直接回看已读原句。Android 16 模拟器验证书架改名、打开原文和返回线索。


- 2026-12-26 · [问书构图](plan/pinix-reading-world-plan-20261224.md#question-views)　`feat/reading-private-world` 基于 `a597caa`。在「世界 → 问书」确认发送后，本机按核实到的原句排经过或显示同段人物。问答不写入世界档案。两种协议用固定工具回执验证，实际模型是否恰当选图仍需试读。[实屏第 6、7 页](screenshots/pinix-study-20261226.pdf)

- 2026-12-26 · [选读与定制](plan/pinix-reading-world-plan-20261224.md#reading-choice-result)　`feat/reading-private-world` 基于 `2e4f771`。同一组七篇作品对照了读完、多看、少看、暂停和撤销。定制只发送确认的文字，结果可私存。[手机实屏](screenshots/pinix-reading-choice-20261226.pdf)　首次读者试用和次日回访待验。定制题面见[双模型实测](plan/pinix-reading-world-eval-20261226.md#calls)。

- 2026-12-26 · [模型分工与按书确认](plan/pinix-reading-world-plan-20261224.md#personal-api-result)　`feat/reading-private-world` 基于 `05531ab`。设置管理个人连接与任务。阅读器只发送核对过的选段，回执与纪事在本机书库按身份保存。[验收路径](community-development.md#study-checks)

- 2026-12-26 · [本机书与随文对读](plan/pinix-reading-world-plan-20261224.md#private-reading-result)　`feat/reading-private-world` 从 `5552a797fd83` 开出。阅读、世界、写作共用原句回读，新增作者开场与三篇当代试读。已读范围与整理记录留在原书库。[验收路径](community-development.md#private-checks)　[手机实屏](screenshots/pinix-private-world-20261226.pdf)

- 2026-12-26 · [世界自动构图](plan/pinix-reading-world-plan-20261224.md#world-composition) · 组合验证　`feat/mobile-world-composition` 基于 `4bb702be35f7`。[手机试读](http://127.0.0.1:5187/phone.html#/world/winter)中点「温斯顿 → 原句」，返回两次回到钟表街。共用阅读范围、地图、关系图和画格，仅在本机记录按书固定的视图。网页、38 组联调和 Android 16 断网模拟器通过，见[复测](community-development.md#composition-checks)与[实屏](screenshots/pinix-world-composition-20261226.pdf)。私人 TXT 已读区间见[同书复查](plan/pinix-reading-world-plan-20261224.md#private-reading-result)。未做真机验收。

- 2026-12-26 · [随阅读展开的世界](plan/pinix-reading-world-plan-20261224.md#world-result)　`feat/mobile-world-experience` 从 `68acb4e` 开出。到[世界](http://127.0.0.1:5182/phone.html#/worlds)看《林教头风雪山神庙》的地图、《煮酒论英雄》的人物关系。四篇原著和三则对读见[选本](classical-editions.md)。作者私稿留在本机，未放入试读库。[十页实屏](screenshots/pinix-reading-world-20261226.pdf)　[验收记录](community-development.md#world-results)

- 2026-12-25 · [读完一本，接下来读什么](plan/pinix-reading-world-plan-20261224.md)　`feat/pinix-ink-comics`。搜索《本店不收成双的袜子》，章末接读后可原位返回。世界目录独立于上次阅读。推荐理由可调整，生成由读者确认。见[实屏](screenshots/pinix-reading-world-20261225.pdf)和[实测](community-development.md#reading-results)。

- 2026-12-24 · [手机写作](http://127.0.0.1:5182/phone.html#/writing) · [同稿实屏](screenshots/pinix-writing-world-20261224.pdf)　停笔句、章题、速记与键盘按同一份稿件复核。[随文助手](src/community.md#和助手讨论)可用个人 API。查书需作者开启，点出处能返回选段，替换后可直接撤销。

- 2026-12-24 · [世界、插画与画页](PLAN.md#comic-world)　`feat/pinix-ink-comics` 从已验证的 `1de981a` 合入 [PR #1](https://github.com/Recoletas/pinix/pull/1) 原提交 `34cb29a`，合并点 `9d1ae0d`。现有手机入口支持离线排两格、备份恢复、选镜和单格试画。公开样章从人物、地点或图册进入并回原段。`feat/fandom-community` 工作区同版，未改其分支指针。

- `feat/fandom-community` · [手机预览](http://127.0.0.1:5182/phone.html#/worlds)　[世界与随手写](screenshots/pinix-world-20261224.pdf)　读写四个入口共用纸墨界面。作品按章节查看档案、地图、图册和讨论。圈子复用原帖与回复，按阅读身份记住回访位置。本机 5182 已执行迁移 013，支持作者撤回。电脑预览和普通网页使用同站点的账号、书架和私稿。

- [私人档案](src/community.md#private-world)可在写首章前保存。速记可归入作品、插入正文或收为设定。原稿与助手提问框同时可用。手机接力仍走现有 Pinax 接口，无章档案不进接力。

- `fix/inline-editing` · [章节和速记底栏](src/community.md#和助手讨论)允许在原稿与问题框之间直接切换。回复不抢焦点，旧建议不能写进新位置。存稿走本机私稿库，模型与账号权限不变。[验证记录](community-development.md#本机阅读与稿件内助手)含网页和 Android 模拟器。实体机中文键盘与作者试用待验。

- `feat/device-reading` · [书架](screenshots/pinix-device-shelf.png)导入 TXT，进度、书签、排版归本机阅读库。选句存速记后可回读。[稿件内助手](screenshots/pinix-assistant-dock.png)沿用试写、模型权限与私稿事务。独立助手和展开讨论保留。见[读写手册](src/community.md)。
- 阅读分推荐和关注。世界先显示目录，作品、同人圈和私人世界可分别打开。搜索可按作品、世界、同人圈、人物、关系与主题查找。

- `feat/assistant-models` · [助手模型](screenshots/pinix-assistant-models.png)可在输入框或「书架 → … → 偏好与账号」切换。使用 Pinax Core 写作回合与常用项。需要社区能力 `assistant-models`。本机只启用本地模型，实测见[写作对话](community-development.md#写作对话)。

- `feat/writing-assistant` · [写作页](screenshots/pinix-writing-assistant.png)或[长按 Android 图标](screenshots/pinix-android-shortcuts.png)可直接打开助手或试画，速记和章节均有「助手」「配图」。[查前文、看图提问和存为速记](src/community.md#和助手讨论)可用。配套服务能力为 `writing-assistant`。

- `fix/writing-ime` · 修复速记、章节和对照页在取消中文选词时留下拼音或覆盖原选区的问题。停笔位置与已上屏文字仍由本机写作库持久化。见[模拟器输入结果](community-development.md#模拟器中文软键盘)。未更换日常输入控件。

- `feat/illustrated-relay` · 在[电脑接力](src/community.md#带上本章的图)逐张[勾选原图](screenshots/pinix-relay-photos.png)。Windows F 版和 Android 16 模拟器已核对[换机后排版](screenshots/pinix-relay-return.png)与文件指纹。两端配套更新，服务应用 012。见[验证与清理范围](community-development.md#私稿接力)。

- `feat/scene-sketch` · 手机私稿[图文助手](src/community.md#从原文试画)可从选段试画、看图对照和替换选段。服务应用 011。真实模型用合成段落验证[早市](screenshots/pinix-scene-market.webp)，Android 16 模拟器用固定回复验证改稿和撤销。

- `feat/private-illustration` · 在章节「参考图」中选择段落并[预览图文](screenshots/pinix-placement.png)。有段后插图的备份使用 v3。「选章发布」单独选图，按公开稿重定位，可在预览中切换读者进度。

- `feat/reader-continuity` · [选读](screenshots/pinix-selection.png)和[接读](screenshots/pinix-continuation.png)进入正式阅读页。探索可按人物、关系、主题找文。写作时从「更多 → [选章发布](screenshots/pinix-release.png)」核对[公开预览](screenshots/pinix-proof.png)。社区端需要 010，样篇库另执行 seed。

- `feat/private-relay` · [私稿接力](src/community.md#从电脑接着写)已跑通 Android 16 模拟器和 Windows F 版隔离工程。初次从电脑选择末章发出。服务需要 009 迁移，见[验证与清理范围](community-development.md#私稿接力)。

- `feat/mobile-world-writing` · P2、P3 可从「写作 → 打开章节 → 设定 / 助手」试用。作品绑定、设定与见闻由本机写作库管理，核对默认离线，试写仅发送作者确认的材料。见[用法](src/community.md#写到一个人时查设定)和[回归](community-development.md#场景与选段)。

- `feat/offline-writing-p0` · 从 `c53bb1d` 开始。P0 已通过本地联调，P1 先用文本框试写，中文输入法仍待实体机验收。日常包和输入对照包可分开安装，见[构建与实测](community-development.md)。

- P0 前的已验收工作区封存为本地分支 `baseline/pinix-pre-p0-20261222`，Pinix `39cf6e936745`，Pinax `fd7af06228cc`。移动写作从后续修复分支 `fix/community-visible-tags-20261222` 开始。两端原分支与暂存区保留。

- Pinix 社区开发树 `feat/fandom-community`，起点 `d679ff9139f441ed993bef45e4f6b6753dd8459f`。移动生产入口为 `src/community/shell/main.js`，PWA 与 Android 同用 Vue 页面。原写作回归入口只在开发环境下通过 `--mode authoring-smoke` 加载。
- 手机与社区服务固定 `@pinax/core 0.52.2-pinix.7`，独立 Core 提交 `fda8e359fed9113f62c25d86a392e5997dc0cc49`。服务依赖在 `community/` 独立安装。F 版依赖仍为 `0.52.2-pinix.5`。
- [试用手册](src/community.md) · [本地服务与构建](community-development.md) · [端侧与服务职责](architecture.md) · [上游来源](reuse-ledger.md)
- 本机开发树 `~/pinix-community`。社区 5182，文字试读 5197，图文理解 5198，试画 5199。仅监听回环地址。可用 `~/.local/share/pinix-dev/start-community.sh` 手动启动。Pinix 的 origin 独立，pinax-upstream 只作对照。

- 历史策略：按维护者决定，Pinix `main` 从单一根提交开始；上游来源通过固定 SHA、许可、通知和复用台账追踪

## 已实施

- [手机写作](screenshots/pinix-library-android.png) · [键盘展开](screenshots/pinix-writing-keyboard.png)。从「写作」免登录速记、分章写稿和管理私密参考图。按记录保存，备份带走原图。社区投稿仍从书架进入，待传修改须作者确认后才能转入本机私稿。
- 发现页与离线样篇按阅读进度过滤隐藏人物的名字、别名和后续身份。标签、搜索、推荐、关注消息和偏好学习共用可见范围。作者填写的标题与摘要保留原文。
- [N0 夜读](http://127.0.0.1:5183/) · [浅色首页](screenshots/pinix-night-home.png) · [深色文末](screenshots/pinix-night-ending.png)。三组故事独立试读。运行 `npm run build:reading` 后可离线打开 `out/reading/index.html`，常规社区与 Android 保持原入口。
- 选章发布、版本血缘、事实和配图可见性、段评与治理、世界档案、多级二创、私人试读与交换包。登录与发布数据落在 PostgreSQL。试读样章与用户稿件分开。
- M6–M16 已在本机启用。[同人圈界面](screenshots/pinix-fandom.png) · [本机试用](http://127.0.0.1:5182/#/worlds)。12 个预置圈、14 篇同人短篇与 2 幅插画。可从原句、人物、地点或插画起笔，按圈联动或单独发布，回 F 版查看段评、收入参考与采纳设定。
- PostgreSQL 006–008 已应用。核对原有 6 部作品与 3 条游客进度，重放示例新增 0 篇。迁移前的数据库与页面备份在 `~/.local/share/pinix-dev/before-fandom.A8T7hL/`。仅回退页面可保留数据库，整库还原会覆盖迁移后新增的作品与进度。
- 移除移动工作树中的 Electron 与四个停用页面。以下保留共享模块的既有工作记录。

- 从固定 Pinax 基线导入完整源码树后压为独立根提交，无 Git alternates；源仓库未修改。
- 继承业务源码、server/shared、测试、文档和 canonical skills；已移除 Electron 打包依赖及旧固定路径部署工具，保留有消费者的迁移/兼容模块。
- Capacitor 8 Android 宿主、本地资源构建、hash history 和五个原生插件。
- `src/platform/`：网络 origin、双槽原生持久化镜像、生命周期、分享导出。
- 正文自动保存与 Ghost 采用在成功提示/清候选前等待原生 durable flush；失败保留恢复稿或 pending adoption。
- `/api` 的 axios、流式 fetch、Mem0、研究、内置图片与视频网关统一经运行时 origin。
- 新仓库协作规范、三个移动 skills、文档和 CI 移动检查。
- 新人入口 `docs/getting-started.md`、Windows/WSL 分流安装构建说明、首个 PR 流程及 `docs/templates/android-acceptance.md` 验收模板；历史 Web 文档与移动端当前计划已明确区分。
- 2026-09-23：同步 Pinax 上游 `6f96c92` 中审阅通过的写作审阅/续写、资料来源与记忆、完整工作区备份、i18n、图像模型校验及运行时拆分；保留 Pinix Android 接缝。轻量与 ZIP 恢复现在等待原生快照写入回执。

## 验证状态

- 2026-12-28 · `npm run verify:full` 通过，20 个测试文件共 200 项。308 个移动模块边界检查与 39 个隔离联调场景通过。Android USB 调试包签名及 117 项资源比对通过。断网 Android 16 模拟器覆盖安装并强停重开，保留进度、书签和速记。 未实测实体机输入法。

- 2026-12-27 · [整理世界 v2](plan/pinix-reading-world-plan-20261224.md#reading-world-v2)　Web 20 文件、200 项。独立数据库与浏览器 39 项。Android 同步、调试包和 16 模拟器旧包升级、强停重开通过。两款 Flash 共 42 次真实工具请求，严格 JSON 只做本机回放与模拟联调。

| 项目 | 状态 |
|---|---|
| 2026-12-26 地图、关系、写作与查书 | [复测](community-development.md#world-results)　手机单测 200 项、Core 178 项、独立联调 38 组通过。Android 16 模拟器已装调试包复测。中文输入法仍待实体机。 |
| 2026-12-25 书架、世界、接读和短篇 | [回放结果](community-development.md#reading-results)　双仓隔离验证 37 组，导入冒烟与 Android 调试构建通过。两款 Flash 个人接口均跑通查书和流式中止。 |
| 2026-12-24 手机写作、助手与画页 | [结果与录像](community-development.md#ink-results)　20 文件 200 项和隔离双仓 36 组通过。Android 16 模拟器通过键盘、强停续画与隔离模型接口复测。本机千问查书成功，两个付费入口均返回 402。 |
| 2026-12-24 世界与随手写 | [本机记录](community-development.md#world-check)含 320、390、430 宽度，图回第六段、帖回第七段，零章恢复、助手与稿件交替输入、跨圈回访及作者撤回。20 文件 200 项、生产构建、文档与架构检查通过。移动 9 组、发布 4 组、桌面 1 组、接力 4 组及 API 18 组共 36 组隔离联调通过。Android 构建、签名、覆盖安装、断网开章与地图首拖通过。实机选词和五人试读待验。 |
| 2026-12-23 本机阅读与助手 | 20 文件 200 项、生产构建、34 组联合验证、Android 同步和调试包验签通过。模拟器飞行模式导入 615 章、强停重开与转屏回位，拼音选词、真实问答及跨段改写撤销见[实测](community-development.md#本机阅读与稿件内助手)。 |
| 2026-12-23 全屏与探索 | 20 文件 200 项、生产构建与 33 组联合验证通过。Android 同步及两个 APK 验签通过。Android 16 模拟器覆盖安装后验证[键盘避让](screenshots/pinix-assistant-keyboard.png)、逐层返回、此刻插图、世界地图及书库。网页用本机 Qwen2.5 1.5B 核对选段问答。待实体手机输入法与自主试读。 |
| 2026-12-23 写作对话 | 200 项单测、32 组联合验证通过。Android 16 模拟器覆盖安装后旧文和对话可读，已验证[带图提问和看图模型](community-development.md#写作对话)。[选段界面](screenshots/pinix-assistant-selection.png)另测深色、窄屏与软键盘。 |
| 2026-12-23 中文输入 | 200 项单测、32 组联合验证、Android 同步、两个 APK 构建及签名验证通过。Android 16 模拟器上用 Fcitx5 拼音检查[候选词](screenshots/pinix-writing-pinyin.png)、收键盘、切后台、撤销与强停恢复。实体机及其他输入法待测。 |
| 2026-12-23 图文接力 | 联合验证 32 组通过。覆盖 TXT 与内核工程、选图断传、清除回执、旧客户端和跨账号隔离。Windows F 隔离实例与 Android 16 模拟器往返后再以空白应用接收，原件、正文和图注复核通过。实体机中文输入仍待验证。 |
| 2026-12-22 阅读与发布 | Android 16 模拟器从接力版覆盖安装，7 条记录、2 份图片引用、进度与停读位置一致。断网接读《三个纳特》回到原句。手机及桌面隔离发布，标签按章揭示，丢回执重试只发布一版。真实读者观察未进行。 |
| 2026-12-22 本机写作 | `npm run verify:full` 20 文件 200 项通过。隔离 PostgreSQL 联调通过 8 组网页、1 组桌面桥和 13 组服务场景。已缓存 PWA 断网冷启动、写稿、重开及导出通过。 |
| Android 16 模拟器 | 飞行模式强停重开、清空模拟器中的写作库后按记录恢复、系统选图及 ZIP 导出后清空应用再导入通过。带 5 MiB 参考图连存 20 次，其他章节和原图均未重写。WebView 合成输入用于核对组合事件、选区和段落身份。 |
| 2026-12-22 P0 前置修复 | `npm run verify:full` 20 文件 200 项通过。隔离 PostgreSQL 联调通过 7 组网页、1 组桌面桥和 13 组服务场景。调试 APK 构建与签名通过，43 个网页资源逐个匹配。尚未在真机验收或上线。 |
| 2026-12-20 夜读 · Web 分线验证 | `npm run verify:reading` 退出 0。断网阅读三组样篇、按段续读、关闭大图与初始搜索通过。真人试读待验证。 |
| 2026-12-17 [《一封退信》第六段](screenshots/pinix-reader.png) | 5182 的新旧样图地址均返回 1536 像素宽原图。Windows Edge 旧缓存升级保留另一标签的草稿，断图重试不挪动正文。Android 16 模拟器放大后返回原位。两端 18 px 正文中句号和后引号合宽约 27.5 px。 |
| 2026-12-20 组合验证 | 本工作树 `feat/fandom-community` 基于 `d679ff9139`，桌面 `main` 基于 `f2ddd2ee5a`，含两端未提交改动。两仓 `npm run verify:full` 均退出 0，Pinix 20 文件 200 项，桌面 30 文件 290 项，存量 lint 警告分别 2、4 条。 |
| 2026-12-20 社区与桌面 | `npm --prefix community run verify -- --browser --desktop ../pinax` 退出 0。7 组网页、1 组跨端、13 组服务端场景通过。使用模拟桌面桥与固定模型响应，3 个隔离 PostgreSQL 库已清理。 |
| 2026-12-20 发布页面 | 320、390 像素、横屏及亮暗主题。旧网页更新期间保留打开的页面，刷新后同人圈可用，离线重开可读两幅插画。 |
| 2026-12-20 Android 构建 | `npm run verify:mobile`、`VITE_PINIX_USB=true npm run mobile:sync`、Android 目录下 `./gradlew --offline -Pkotlin.compiler.execution.strategy=in-process :app:assembleDebug` 和 `apksigner verify --verbose` 均退出 0。调试包为 `android/app/build/outputs/apk/debug/app-debug.apk`，使用 USB 回环，无新增系统权限。 |
| 2026-12-20 Android 16 模拟器 | 亮暗主题、离线插画与回到关联故事、USB 连接社区、联动查找和游客起稿登录提示通过。未测实体机。 |
| 2026-12-17 真实模型 | 本机 Qwen2.5-1.5B-Instruct，合成样章经 Android 调用。固定响应和密钥转发另在 HTTP 场景验证 |
| 2026-12-17 插图与图文任务 | 320、390 像素和横屏、亮暗色、图像失败与重试、同段换图、长条切页、地图选点、旧版撤权及下架图址。模拟服务核对调用次数、402 退款和断网取回。F 版验证从公开包导入、移动配图、重开、再发布和原稿绑定。 |
| 2026-12-17 Android 16 图文 | 系统相册、3 倍双指缩放、系统返回、模拟组合输入、切断 USB 端口后重试保存、导出与取消分享。首次选图曾遇连接失败，重试及后续选图通过。 |
| 2026-12-17 本机模型 | Qwen3-VL-2B 图文对照与视角试读，DreamShaper8-LCM 文字、参考图试画。[Android 试画](screenshots/pinix-illustration.png) 用时 68 秒，采用后重开在所选段。 |
| 2026-09-23 `npm run verify:full` | 通过；20/20 文件、200/200 用例，Web 与文档构建、架构体积/结构门禁通过 |
| 2026-09-23 `mobile:check` / `mobile:sync` | 通过；22/22 检查，5 个原生插件同步 |
| 原生快照合同 | 通过；双槽最新 revision 恢复断言并入既有测试（Vitest） |
| 无 Key 作者 / 工作区备份 smoke | 通过；合成数据浏览器流程；不代表设备原生写盘 |
| 上下文/流式/恢复 fixture | 合同通过；context 6/6，SSE/tool/error 与 abort/late-result |
| UI 自动审计 | 历史记录：55 截图、0 console、0 scenario；20 个继承 a11y 告警未修 |
| Android 实体机、中文输入法、系统回收 | 实体机待测。Android 16 模拟器注入 159 组组合输入，530 字逐字核对，合段、撤销与强制停止重开通过 |

## 最高风险

1. 私稿「已保存」仅在当前安装或浏览器有效，清除应用数据前先导出备份。社区草稿「本地已存」依赖原账号和设备，显示「已保存」后才能跨设备继续。两者分别验收。
2. 稿件中的文字与图片由作者选择公开。图片中已绘出的秘密无法按地点单独裁切，发布前需核对底图和题图。
3. 本机图文模型能分辨暖灯和天窗日光，追问燃料时有时把原文当成可见证据。试画保留建筑细节的能力有限。作者自行判断，结果不会写入世界档案。
4. 本机文本模型可能搜错词或归错说话人。查书记录按词关联实际出处，点编号回查原句。无匹配的回答不可作为已证实事实。

## 下一步领取

- [长篇复测](plan/pinix-reading-world-eval-20261226.md#flash-double)　下一步用独立的多题材样本人工标注人物与行程，再量误认和漏认。实体机核对弱网重开、中文输入与后台恢复。首次试读时观察读者能否区分「同段提及」和「行程」，并找到原句。 Web 脚本距总量上限余 17,216 B，Android USB 余 9,173 B。

- [读者试用](plan/pinix-reading-world-plan-20261224.md)　分别观察是否找到下一篇、是否能回原处、推荐原因是否可信，以及读者愿意留下哪些生成结果。
- [世界与画页](PLAN.md#comic-world)　试读画页已支持按格进入原文、看地点及返回。下一批补按话发布和跨端编辑。
- 按[试用任务](PLAN.md#world-writing)安排五人分别试用，记录找地点、解释人物知情范围和边问边写时第一次卡住的位置。
- P1 用实体机对比系统拼音和第三方拼音在文本框、Tiptap 上的连打、引号、合段、撤销和后台恢复。记录 WebView 与输入法版本，另验系统强停、相册和文件选择器。
- 邀请读者后，在同意的前提下记录首次选文、从结尾接读的选择和中途停读原因。自动化通过情况单独记录。
