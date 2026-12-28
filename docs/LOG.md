# Pinax Mobile 日志
## 2026-12-28 · 原型检查文档 V1.1

[课程文档](specs/README.md)以移动分支 feat/reading-world-delta 的 a9dc40eb6fec 为实现基线。前景文档列出 8 项验收，设计规格追踪 16 个用例到 7 个模块，答辩指南附 37 题与现有实屏。演示数据未改动。

- 文档检查通过。三份材料共 52 页，均有 Word 与 PDF，核对 8 张图、23 个目录跳转、源码路径与正文分页。
- 在干净的代码副本中使用 Node.js 22.22.3 执行 npm ci、npm run build，均退出 0。通过 4173 静态预览运行隔离浏览器，依次验证两章导入、第二章断网修改、切章、刷新及 ZIP 跨浏览器配置恢复。未请求写入服务，未调用付费模型。
- node scripts/reading-world-eval.mjs --review 退出 0，复核归档结果。模型数字为已有实测，未计作本次新调用。npm run verify:full 退出 0，20 个文件 200 项通过，308 个模块 0 违规，Web、diff 与文档构建通过。原有两处 no-console 警告。

## 2026-12-28 · 本机阅读中的人物和地点

[人物、地点与原句](plan/pinix-reading-world-plan-20261224.md#reading-paths)　P25 至 P27 已接入。导入 TXT，点「世界 → 地点」查人、行程和方位。名字有歧义时可读原句，整理世界暂停使用重名名片。只读书时不加载整理请求代码。

- [行程核对](plan/pinix-reading-world-eval-20261226.md#journey-verbs)　「拟从」和「称从」不再产生假人名与路线，遇到「刚」可能属于姓名时结合已读上下文判断。重开书时，进度等正文定位后再显示。
- [《替补》实测](plan/pinix-reading-world-eval-20261226.md#flash-double)　两款 Flash 首次合计命中 6/12，同稿复测 12/12。本轮 8 次调用共 19,154 token。33 万字长稿只在本机查找。
- 关闭缓存后重开同一本 TXT，脚本 345,613 → 286,676 B，请求 12 → 16 次。Web 总脚本 1,432,784 B，Android USB 1,440,827 B。见[逐步测量](plan/pinix-reading-world-plan-20261224.md#reading-paths)。
- `npm run verify:full` 通过，20 个测试文件共 200 项。308 个移动模块边界检查与 39 个隔离联调场景通过。Android USB 调试包签名及 117 项资源比对通过。断网 Android 16 模拟器覆盖安装并强停重开，保留进度、书签和速记。

## 2026-12-28 · 本机书与写作

[从地点到原句](plan/pinix-reading-world-plan-20261224.md#reading-atlas)　P19 至 P24 已接入。导入 TXT 后可查看已读方位、地点提及、纪事与规则。长章可选节，随读不补发手动略过的内容。改稿可按处采用，速记、配图和画格能回到原文。换书和换开头沿用可见偏好。

- Web 入口 216,710 B，全部脚本 1,414,796 B。Android USB 入口 217,259 B，全部 1,422,043 B。按文件 gzip 后总字节略有上升。
- 逐处采用和手改均经既有原稿核对。手动取消的片段不会触发跨章补发。画格只用当前可见的原稿和关联。
- Web 20 个测试文件、200 项，304 个移动模块边界检查和 39 项独立联调通过。Android USB 调试包通过签名与 96 项资源比对，断网 Android 16 模拟器完成覆盖安装和强停重开。实体机尚未验证。[两章模型对照](plan/pinix-reading-world-eval-20261226.md#pier-rows)新增 8 次真实请求，计 26,812 token。

## 2026-12-27 · Pinix 手机读写与世界

[第 41 节](plan/pinix-reading-world-plan-20261224.md#reading-world-v2)　私人 TXT 的「整理世界」使用原句编号和角色原词。局部核对失败时只重选未处理原文，读者也可重选已读片段。关系图先开本次可见的连线。个人连接升级需要重新验证整理方式，书中更正、已合并称呼和进度保留。[两章复测与用量](plan/pinix-reading-world-eval-20261226.md#flash-rows)含 42 次请求，共 118,087 token。保留手动选段，未加自动拆章或重试。

[第 40 节](plan/pinix-reading-world-plan-20261224.md#mobile-pen)　移动仓 `feat/reading-world-delta` · [九页实屏](screenshots/pinix-pen-20261227.pdf)　按章号找章、速记搜全文，替换多处一次撤销。输入中打开助手后问题写进提问框。问书按已读区间检索，发送前可逐段勾选。「换一本」不写偏好。Web 200 项、隔离联调 39 项、Android 同步与调试构建、模拟器断网重开通过。[整章复测](plan/pinix-reading-world-eval-20261226.md#flash-chapter)另计 52,726 token。S6 仍须拆段评估。

[写作实屏](screenshots/pinix-writing-20261227.pdf)　单章突出章题和停笔句，长篇在目录中展开当前章。仅展示作者添加的章节参考图，无图时保留纯文字。离线重开时工具栏和底栏共用缓存中的图标。Android 16 模拟器用 178 字临时稿核对浅色、深色和光标复位。

[第 39 节](plan/pinix-reading-world-plan-20261224.md#mobile-finish-result) 已实施。写作合并重复的章节摘要，在线阅读与本机 TXT 共用排版面板。世界目录分开封面、人物和地点的去向，人物近景按章节显示直接来往。主推下方的续读与导入互斥，换组保留位置。沿用现有接口、数据结构和依赖。

[八页实屏](screenshots/pinix-phone-20261227.pdf)　Web 全量检查通过 200 项，隔离数据库通过 39 项场景。Android 调试包已在独立模拟器核对正文与助手并用、关系原句返回和排版滑杆。未进行真人试读或付费模型复测。

## 2026-12-26 · Pinix 长篇阅读与私人世界

[移动仓 `4f0cc45`](plan/pinix-reading-world-plan-20261224.md#long-result) 保留同一对人物的多处原句。问书与整理分别核对引文和变化，读者确认称呼后才带入名册。首页增加首次导书，关系图分开同段与有方向的来往。浏览器可按连接选择记住密钥。

[实测与逐次用量](plan/pinix-reading-world-eval-20261226.md)　两款 Flash 共 56 次、153,309 token，23 次截断。初版整理的 54 个检查项找回 13 项，继续保留建议态。私稿只做本机识别。Web、Android USB、隔离联调与 Android 16 模拟器通过。

## 2026-12-26 · 移动端存储依赖精简

[Step 0](plan/pinix-reading-world-plan-20261224.md#long-step-zero) 用 `idb` 操作原书库、手稿和 Core 账本，保留离线读写、同事务回滚、旧版互读及九个延迟入口。Web 与 Android USB 全部脚本分别减少 86,254 与 85,439 字节，原预算不变。

## 2026-12-26 · 长篇阅读与世界整理计划

以 `42fefa13de05` 为对照，补充[长篇识别与模型评测](plan/pinix-reading-world-plan-20261224.md#long-first)、[整理协议](plan/pinix-reading-world-plan-20261224.md#long-facts)和[实屏验收](plan/pinix-reading-world-plan-20261224.md#long-craft)。三篇样稿仅导入正文时存在称呼漏识别。100 章合成稿复现了人物对仅保留最后一处同段依据的问题。615 章样本复查了重复读取。未调用付费模型，未改应用行为。

[施工前复查](plan/pinix-reading-world-plan-20261224.md#long-step-zero)确认 Android 全部脚本 1,448,221 字节，87 个脚本未见同一模块 ID 跨包重复输出。已将双端瘦身置于首位，明确三组跨题材盲测、模型探针、跨章名册和可信浏览器免口令记忆。隔离 Chromium 仅验证了临时数据持久化与绑定，产品实现和手机验收待做。

移动工作树的隔离副本运行 `npm run verify:full` 与 `VITE_PINIX_USB=true npm run build:mobile`，退出码均为 0。20 个测试文件、200 项通过，lint 0 错误、2 条警告。两仓另查主计划的链接、表格及协议示例。三组自拟短句只用于定位职衔、译名与亲属称谓的识别问题。新功能、实际模型质量和实体机尚待验收。

## 2026-12-26 · 第一章的世界与书架操作

[第七页实屏](screenshots/pinix-private-world-20261226.pdf)　按已读片段选取反复出现的人名或地点及其原句，遇到人物同段出现时优先展示关系图。推荐首图为底部操作留空间。书籍管理和导入面板移出固定顶栏，保存键不再被底栏盖住。

## 2026-12-26 · 书架试读

等本机书架就绪后再挑试读作品。遇到架上已有的书名，原位换下一本，保持两个版本各自的正文与进度。

## 2026-12-26 · 在问书回答里找人物和经过

用原文位置排列纪事，复用已有的人物图查看同段提及。切到原句可逐处返回正文。当前问答不自动改动档案。[显示条件](plan/pinix-reading-world-plan-20261224.md#question-views)

## 2026-12-26 · 读过一篇之后

「阅读」的书封旁可以调整推荐。推荐理由与定制短篇共用同一份可见偏好。开头、写法要求可以分别更换，在生成前可编辑。试读统计要在本机主动开启，新增首章、反馈与短篇回读次数。[同组对照](plan/pinix-reading-world-plan-20261224.md#reading-choice-result)

## 2026-12-26 · 先看原文，再决定是否交给模型

个人连接只在点选时切换。问书与世界整理在本机书的「世界」打开。新增片段、工具回执和本机查词共享原句跳转。自动更新默认关闭，跨章后只处理前一章，未知用量暂停。见[按书复查](community-development.md#study-checks)。

## 2026-12-26 · 对读同一栋楼的两种叫法

- 「世界」可选本机书。读过的片段可以查原句、整理称呼和回读。写作助手按本轮查书出处做对读。作者可指定世界开场。三篇新稿进入选读，保留旧链接、进度与内容偏好。[同书复查](plan/pinix-reading-world-plan-20261224.md#private-reading-result)

## 2026-12-26 · 从世界回到原句

- [世界首页](plan/pinix-reading-world-plan-20261224.md#world-composition-result)随阅读范围选择地图、关系、纪事或画页。地点、人物和漫画格可连续回读，返回保留视野。修正试读样章中有关寄信人的过度推断，补齐第二章的三处出处。[复测记录](community-development.md#composition-checks)

- 阅读、世界、写作、书架使用贴底导航。四部[中文原著选本](classical-editions.md)配两张示意图、四件馆藏图版和三则对读。纯生成样文退出默认选读，原有进度与直接链接保留。
- 世界首页、档案和讨论共享当前版本与阅读范围。可拖动地图、切换人物关系焦点、回查事件、器物和画格。私稿也能建立关联、放置地点和决定何时公开。
- 投稿、手稿和速记共享输入历史。授权查书时同批词共用一次本机快照，引用按原段去重。个人接口和社区接口共享工具约定。
- [工程记录](community-development.md#world-results)包含双仓 38 组验证、Android 模拟器、本机模型试问与已知局限。网页全部 JavaScript 较基线减少 44,077 字节。

## 2026-12-25 · 书架、世界与下一篇

- 新书位用虚线加号，试读与书封并存。点「世界」回到目录。按作品、世界、同人圈、人物、关系和主题查找时共用一套搜索导航。章末先收束原作，再分开展示续写、插图与其他作品。
- 阅读页区分接读与发现。有效阅读、明确多看或少看均可影响后续推荐。点理由可调整，临时阅读不参与。定制短篇沿用随文助手的模型和用量，确认后生成，选择保留才写进设备书架。
- [实测](community-development.md#reading-results)覆盖 37 组联合验证、手机四种宽度、Android 模拟器与个人模型调用。[六页实屏](screenshots/pinix-reading-world-20261225.pdf)使用隔离样章和合成稿件。

## 2026-12-24 · 写作、随文助手和世界画页

- 写作页按实际字宽显示停笔句。章题与正文同列，底栏提问时可以继续改稿。私人档案把可选细节收到展开项。
- 私稿助手支持手填个人 API、常用模型、切换与流式中止。作者授权后可查本书前文和设定，沿引用跳到原句再回到选段。地图缩放改用 D3，保留按阅读进度可见的地点和地名避让。
- 本地 `feat/pinix-ink-comics` 由 `1de981a` 合入 `34cb29a`，合并点 `9d1ae0d`。从私人档案、速记或单幅插画建立两格，手排或从四个镜头选两格，原图随私稿备份。公开样章按已读范围展示漫画，第二格定位回第九段。
- 对照当前格时，选动作、视角或道具，可以补问。编辑、整页与发给模型的取景统一。用同一图的上下半幅核对，换库恢复后保留取景位置。
- [实屏对照](screenshots/pinix-writing-world-20261224.pdf) · [验证与录像](community-development.md#ink-results)　`npm run verify:full` 通过，20 文件 200 项。生产网页含按需加载 1,448,238 字节。隔离数据库与桌面联合验证 36 组通过，Android 同步与调试包构建通过。本机千问实际发起查书。两款 Flash 返回 402，实体机输入体验待验。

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
