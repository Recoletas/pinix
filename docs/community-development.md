# 运行和验证 Pinix 社区

## 同组选读与定制 · 2026-12-26

[手机实屏](screenshots/pinix-reading-choice-20261226.pdf)　[同组对照](plan/pinix-reading-world-plan-20261224.md#reading-choice-result)

- 旧网页加书签后保持阅读器打开，切换新构建并断网重开，核对停读位置、书签和本机世界。书架「管理书籍」改名并保存，再导入相同内容的另一个文件，仍能回到原位置。
- 在空书架导入《明天的车票》TXT，刷新后检查「试读」已换上另一本。再从「阅读」读同名在线版，书架应保留两条不同来源的记录，分别能回到原进度。
- 用三个新会话打开《我爸回了条差评》。直接划到末尾时首推不变。经过中段并读到章末，正文可见 9 秒后，首推变为《飞升超重三两七钱》，理由为「第一人称」。关闭试读统计的第三个会话仍会调整顺序，未写试读计数。暂停学习和关闭本机试读统计是两个独立操作。
- 在 320、390 和 430 像素宽度检查多看、少看、撤销、暂停、恢复与换开头。Android 16 模拟器覆盖安装后，上一轮导入的 TXT 仍能打开。离线点「多看这类」，选择「第一人称」，换两次开头，展开选模再按系统返回，编辑的要求保留。
- 千问 1.5B 在旧版里把同一个摊位写成两个。比较三个构思后，改为由客户端保留所选开头，模型只写后文。完整复测用合成的面馆开头和第一人称要求，从手机 Web 经仅本机可用的临时转发到本机千问。选模和换题零请求，确认后一次调用，约 9 秒、441 tokens。书架重开后开头逐字相符，后半段偏离了两碗面的悬念。模型续写质量仍需独立评估。
- 要观察首次试用，在 `/#/settings?study=1` 手动开始。只在本设备按身份保留汇总次数，切换账号、临时阅读、暂停学习时检查隔离。清除统计后记录消失。日常推荐的阅读信号另由「推荐与隐私」管理。

<a id="study-checks"></a>

## 个人连接与按书授权 · 2026-12-26

[九页手机实屏](screenshots/pinix-study-20261226.pdf)　连接、任务、预算、原句、同段人物与系统返回。

第 6、7 页使用同一部 TXT 和受控工具回执。让三处出处逆序返回，另给未读引文和无效编号，检查有效三处按原文顺序出现。两个人名在同一句中可连线，只提到一人时撤图。重叠区间不排成两个事件。点查看原句、返回、切换人物，调用数不增加。320 暗色使用 Anthropic 兼容接口，390 亮色与 430 纯文字使用 OpenAI 兼容接口。

- 用隔离数据库跑 `npm --prefix community run verify -- --journey=mobile`。连接目录和响应在浏览器本地拦截，使用临时凭证。覆盖刷新目录、保留手填项、任务分工、更换地址和切换账号。无真实供应商费用。
- `community/scripts/offlineReading.mjs` 对照第一章原文。先手动整理，开启随读后读完本章，两次内容合在一起应逐字等于本章。到第二章再问「前几章用的是宅邸还是公馆？」。固定回答漏掉宅邸，本机仍应列出两种用词的出处。没有用量回执时随读暂停。
- 320 暗色与 390 亮色用两种协议的工具回执，430 亮色用纯文字回执。无效编号、跨章引文和未读人物被排除。长文加入两处间隔超过 10 万字符的词，以及未读缺口与未读末尾。两处均能定位，请求 4,998 字符，未包含缺口和结尾。
- Android 16 离线模拟器覆盖安装，进入书内新增无效域名的测试连接，检查发送预览后取消。开启随读再强制结束进程，重开后连接与安全存储凭证保留，自动授权关闭。未接入实体手机。
- 本机 Qwen2.5-1.5B-Instruct 用《明天的车票》的两章试读。首次漏答一种称呼。把本机命中的原词随同问题发送，复测回答第一章「公馆」、第二章「宅邸」，总用量 778 tokens。另一轮要求摘三句，仅两句通过逐字校验。普通模型的解释不可当作已核实的关系。真实调用只用本机服务。

<a id="private-checks"></a>

## 本机书、随文对读与作者开场 · 2026-12-26

[同书复查](plan/pinix-reading-world-plan-20261224.md#private-reading-result)　[手机实屏](screenshots/pinix-private-world-20261226.pdf)

- `community/serials.mjs` 里有三篇新稿。用本机独立库执行 `node --env-file=.env server/seed.mjs`，已存在的版本跳过。在线选本和离线选本按同一处原文标记出场。发布接口增加可选的 `opening`，沿用原有版本授权与可见范围。
- `readingFiles` 在同一书目事务里记录已读区间和人工整理。原文仍按块存放。重新解码时重新核对原文与位置。Android 调用已注册的 Filesystem 原生插件，浏览器沿用原先的 IndexedDB 存储。
- 在 community 目录对隔离库执行 `node scripts/verify.mjs --browser --desktop <桌面仓>`。核对发布、同版回读、大书跳章、离线查词与写作查书。工具回执来自受控测试，手机端显示与点击使用实际组件。
- 在断网 Android 16 模拟器内安装调试包，导入《明天的车票》并查两个称呼。第一章查不到「宅邸」。按系统返回键回线索，核对停读位置。未验收实体手机。

<a id="composition-checks"></a>

## 世界首页 · 2026-12-26

[十张实屏](screenshots/pinix-world-composition-20261226.pdf)　[复查路线](plan/pinix-reading-world-plan-20261224.md#world-composition-result)

移动仓 `feat/mobile-world-composition` 从 `4bb702be35f7` 开出。`community/sample.mjs` 按样章原句定位，线上试读投影与离线选本读取相同的出处。既有作品、发布格式、权限和数据库均无迁移。原页面忽略新增的阅读视图偏好。

| 验证 | 结果 |
| --- | --- |
| `npm run verify:full` | 20 文件、200 项通过，构建、差异检查和文档通过。两项既有控制台警告。266 个模块，零跨域违规，零生产循环 |
| `npm --prefix community run verify -- --browser --desktop ../pinax` | 临时 PostgreSQL 数据库和桌面临时作品，38 组通过。复用发行流程检查跨章选点、关系原句、返回、固定和缩小阅读范围 |
| 手机 Web | 320、390、430 像素与横屏，深浅模式、大字、减少动态效果、纯文字、图片请求失败与重试。离线样章从地图回读再返回，平移误差小于 0.5 CSS 像素 |
| `npm run mobile:check`、`npm run mobile:sync`、`:app:assembleDebug`、`apksigner verify` | 构建同步和验签通过。Web 首屏与全部社区脚本为 189,695 和 1,413,543 字节，Android 为 200,190 和 1,440,939 字节 |
| Android 16 模拟器 | 独立数据目录、断网启动。逐章阅读、点击关系原句、系统返回、固定后冷启、纪事与漫画定位通过。未测实体手机。本机构图无需模型，未做模型调用评估 |

本机试读端口 5187 使用同一份 Web 构建，独立保存示例进度。正常开发服务仍使用 5182。需在其他机器重走时，从离线试读打开《铅青时分》，读完前两章后进入世界。

<a id="world-results"></a>

## 世界、私稿与查书 · 2026-12-26

[十页手机实屏](screenshots/pinix-reading-world-20261226.pdf)　[操作路线](plan/pinix-reading-world-plan-20261224.md#world-result)　[选本与图版](classical-editions.md)　[代码入口](src/code-map.md)

从 `68acb4e` 建立 `feat/mobile-world-experience`。联调桌面取本机 Pinax F 工作树，使用隔离数据库和临时工程。试读库新增四部原著选段、三则对读。开发库更新前后分别比对 30 张表，原有 179 行的内容摘要完整保留，用户配置未改动。

| 复测入口 | 结果 |
| --- | --- |
| `npm run verify:full` | 20 文件、200 项通过。构建和文档通过，lint 零新增错误，两项既有警告。手机依赖检查走过 262 个模块，未发现越界或生产循环 |
| `npm run ci:authoring-smoke`、`npm run verify:reading` | 桌面写作回归、独立离线样刊均通过。旧工作台从单独的回归入口加载 |
| `npm --prefix community run verify -- --browser --desktop ../pinax` | 在已设置测试数据库连接的环境运行。38 组通过。覆盖读者范围、地图和关系、评论、断网重开、离线写作、桌面发布与双向接力。接口合约测试使用隔离模型响应 |
| `npm run verify:mobile`、`npm run mobile:android:debug` | 普通 Android 调试包构建通过，`apksigner verify` 通过。Android 16 模拟器、WebView 133 覆盖安装后重开速记，37 字与原稿一致。查阅地图、拖动并返回，缩放与中心一致 |
| 独立 Core `fda8e359` | 20 文件、178 项通过。另核对条目、画页往返和事实操作接口。移动端及独立服务固定 `0.52.2-pinix.7`。本轮未升级桌面依赖 |

### 脚本与视图

统计入口时，从 `.vite/manifest.json` 的 `index.html` 沿静态引用去重。全量计算 `assets` 下全部 JavaScript 文件。两个指标均为压缩传输前的构建文件大小。网页总量从 1,448,238 降至 1,404,161 字节。离线预缓存的下载量另计。

| 目标 | 入口 JS | 全部 JS | 总量余量 |
| --- | ---: | ---: | ---: |
| 网页 | 189,692 | 1,404,161 | 45,839 |
| Android | 200,087 | 1,431,463 | 18,537 |

`npm run architecture:build-size` 还检查 9 个延迟入口，含 `Atlas`、`RelationGraph`、`ProviderEditor` 和 `ComicDesk`。可用 `node scripts/architecture/community-build-size-check.mjs --mobile` 检查 Android 输出。总预算 1,450,000 字节。

在 320、390 和 430 像素宽度打开《桃花源记》，展开地图能看见下方选中的武陵溪。双指缩放并平移，回到作品首页再展开地图，取景不被小图覆盖。在《煮酒论英雄》选中「曹操 → 刘备」的第二条依据，点「原句」回〈小亭对坐〉。切换阅读范围后检查图上的关系与来源同时收回。纪事挂漫画格的演示使用独立测试稿。作者私人原稿未进入试读库。

### 本机模型实测

对虚构的《合欢公馆》在第三章提问。使用本机 Qwen2.5-1.5B-Instruct，未调用付费接口。第一章有陈嫂刷门牌和一句对白，第二章载有旧报称呼。勾选「查本书」，查询“公馆”和“宅邸”。查书工具一次收到两个词，两次模型请求完成问答。第一词命中三处，第二词命中其中一处，共发送三条不同摘录。点「宅邸」旁的 R1 回到第二章原段，选中「宅邸」。未选入的另一本同名书、后续章与内部编号均未送出。

同一组稿件在独立工具回放中报告输入 1,267、输出 87，共 1,354 tokens，缓存命中包含在输入里。首次请求只提供查词与查档案，产生引文编号后才提供读原段的工具。已勾选「查本书」时，本轮提问随附查证意图。这个要求不进作者的原话或下一次对话历史。

在同一份虚构稿上，以固定采样单独提七问。两种称呼、门口树种和门牌原文三题检索到对应段。问老宅在哪岸时，模型选了整句当前对白，错过第一章中的「北岸」。桂树、书房里的花、赵先生三个无原文依据的问题均调用了检索并返回空结果。界面区分「未查书」「未找到」和「查书失败」，允许手动查词。此组只检查具体行为。

在手机界面测试里，模型曾把「宅邸」安在第一章的对白上。实际出现「宅邸」的只有第二章。作者可以绕过模型的概括，按两个词各自的编号直接回查原文。同样的导航还在隔离用例中用「六分钟」和「分钟」核对。同一段只发送一次，点第二个词旁的 R1 只选中「分钟」。

模拟器中的键盘交互与组合事件检查不覆盖真实手机的第三方输入法。实体机复查和真人阅读偏好观察沿用[试用任务](plan/pinix-reading-world-plan-20261224.md#world-result)。

<a id="reading-results"></a>

## 从试读到下一篇 · 2026-12-25

[六页实屏](screenshots/pinix-reading-world-20261225.pdf)　[设计与判据](plan/pinix-reading-world-plan-20261224.md)　[读者操作](src/community.md)

在隔离库创建两个新账号，使用同一批试读作品。先记首屏，再从《本店不收成双的袜子》进入章末。一次只改变一个条件。

| 操作 | 观察 |
| --- | --- |
| 快速跳到底、在题图等待、从别处回看原句 | 三条路径均无新增阅读偏好。正文停留、经过中段并完成阅读，才记入该版本一次 |
| 打开《三个纳特》，返回，另一次点「回到原句」 | 返回保留离开位置，回原句定位第 4 段。320、390、430 和 740 × 360 横屏共 8 次比对，原入口的纵坐标差均为 0 CSS 像素 |
| 回阅读页，选择「少看这类」再撤销 | 新账号题图从《铅青时分》变为《白马来退房》，理由来自刚读过的织补店。少看后该项让位，撤销后恢复。未读账号保持原状 |
| 换定制开头、改要求、选模型 | 切换开头期间试读请求为 0。点生成才出现一次 `story`，请求只有类型、要求、模型与本次面板标识。关闭中止，保留后可以重开 |
| Android 16 · WebView 133 | 393 × 779。安装、进入世界、系统返回、系统键盘、强停恢复和覆盖安装。合成稿件含引号及换行共 418 字符，按全文比较一致。未测实体机中文输入法 |

### 本机短篇

参考 [Qwen2.5 1.5B 的生成配置](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct/raw/main/generation_config.json) 和 [Transformers 的采样说明](https://huggingface.co/docs/transformers/main/en/generation_strategies)，以项目原值为起点，对比两档温度。本机使用量化版 Qwen2.5 1.5B Instruct。前 70 次短调用比较引导语、样例复述和标题格式。最后 16 次将八个开头各跑两次，同一开头使用同一个种子，输出上限 740 tokens。

| 服务端短篇采样温度 | 正常停止 | 长度截断 | 观察 |
| --- | ---: | ---: | --- |
| 0.68 | 6 | 2 | 钥匙、影子两篇触顶，有一篇连续重复 |
| 0.82 | 8 | 0 | 湿脚印一篇只把要求拆成标题和正文 |

服务端仅调整 `story` 这一档。实际请求沿用 1,200 tokens 上限。长片段原样连续循环四次会停止，只有题名或复述输入时保留要求，不自动重试。用隔离响应分别核对流式循环、整段循环、原样复述，再正常生成和保存。在 390 宽的浏览器通过 Pinax 本机服务实际生成《遗失钥匙的夜晚》，335 tokens。正常结束只代表这次输出已完成，人物动机和结尾是否合理仍须读者评价。

### 两款 Flash 的个人接口

移动端 `personalTurn` 在隔离浏览器调用 MiniMax 中国站的 Anthropic 兼容入口。合成测试书只在本机。普通问答、一次查书加回答、收到首段即取消，各跑一次。下表为单次回执，不估算稳定延迟。

| 模型 | 普通问答首段 / 完成 | 问答 tokens（含缓存） | 查书到答完 | 查书 tokens（含缓存） |
| --- | ---: | ---: | ---: | ---: |
| MiniMax-M3.1-Flash | 1,408 / 1,624 ms | 334（128） | 2,675 ms | 1,734（832） |
| DeepSeek-Flash | 767 / 859 ms | 156（0） | 2,266 ms | 1,566（512） |

两者都从第九章查到第七、八章原句。共八个 HTTP 200 响应，四项完整回执共 3,790 tokens，另两次流式请求在首段后中止，未取得最终消耗。退出后会话密钥已清除。没有把个人额度设为社区模型，也未上传私人稿件。

<a id="ink-results"></a>

## 写作、助手与画页实测 · 2026-12-24

[模拟手机](http://127.0.0.1:5182/phone.html#/writing) · [同一稿件前后对照与 Android 实屏](screenshots/pinix-writing-world-20261224.pdf)

本机录像　[写作与速记](http://127.0.0.1:5184/pinix-ink-flow-20261224.webm) · [选句、查书、改稿与撤销](http://127.0.0.1:5184/pinix-ink-assistant-20261224.webm) · [从设定开画](http://127.0.0.1:5184/pinix-ink-note-20261224.webm) · [地图与画页](http://127.0.0.1:5184/pinix-ink-map-20261224.webm)。录像来自实际页面，助手录像用固定响应让原句、工具轨迹和撤销可以复现。文档随仓保存对照册，录像由本机 5184 提供。

| 环境 | 实测结果 |
| --- | --- |
| 生产构建 | `npm run verify:full` 通过 20 文件 200 项。无新增 lint 错误，保留 2 条告警。含按需页面的社区脚本 1,448,238 字节，上限 1,450,000。`community/` 下 `node --env-file=.env scripts/verify.mjs --browser --desktop "$PINAX_DIR"` 在隔离库通过 36 组。 |
| 浏览器 | 同稿比较题图开关，检查 320、390、430 宽、横向、大字、深色及减弱动态。底栏打开时可改正文，替换一次能撤销。断网从速记收为设定并在零章节时开画，换库恢复后对比两张图片原件、对白、当前格和原速记。地图双指缩放、拖动后进入漫画，退出视野一致。 |
| 接口 | 受控服务验证 OpenAI、Anthropic 两种协议、流式中止、目录 404 手填、401、402、429 和超时。撤销查书权限后停止后续调用。故意延迟试画回复，原图与新对白保留，迟到结果只作候选。 |
| 本机模型 | Qwen2.5 1.5B 在第九章发起一次 `find_in_book`，按出处列出第七、八章的「公馆」。两轮共 1,294 tokens，含缓存 534、输出 123。分镜试验能列四镜，出现过原文没有的动作，选用前需核对。 |
| 画格对照 | 同一张 `winter-bells.webp` 两格分别取上下半幅。用受控账号和任务回执，将手机选定的画面交给 `sceneMaterial`、`compareArt` 和本机 Qwen3 VL 2B。道具复核 414 tokens，视角复核 398 tokens。实际发出的像素与预览一致，不含未选择的对白和试画要求。上半幅回答把有棚顶的市场认作室内，需作者参照原句判断。结果只作对照。 |
| 付费模型 | 当日旧配置返回 HTTP 402。续费后的运行记录见[两个 Flash 的个人接口](#reading-results) |
| Android 16 模拟器 | 系统键盘弹出后视口从 779 降至 496，仍能切回正文。强停重开恢复画页第二格和对白。用隔离构建与临时 HTTPS 服务检查分片流、中止、证书拒绝和密钥重开。测试信任配置仅用于该临时包。常规 `verify:mobile`、Android 同步及调试构建单独通过。常规调试包验签后覆盖测试包，重开仍能读到第二格的对白与原章节。 |
| 本机服务 | 5182 更新前后迁移数、账号、会话、图片与任务数一致。核对网页与离线资源、公开样章的已读限制和第二格定位。实体手机中文输入与五人试用尚未执行。 |

## 个人模型与稿内查书

先用临时身份、虚构稿件与本机隔离服务验证。个人配置入口见[随文助手](src/community.md#和助手讨论)。社区服务只接收其登记的模型，私稿个人接口在客户端直连。网页需要供应商允许跨域。个人密钥不写入演示数据或测试报告。

核对第七章「公馆」、第九章「宅邸」和第十章同名反转。第九章开启「查本书」，问之前的称呼。打开出处应能看见第七章，不能查到第十章。检查返回后原选段、当前回答、改写对照和单次撤销。关闭授权后只发勾选的引用。切账号或修改地址后旧密钥不得用于新请求。

<a id="phone-preview"></a>

## 在电脑上用手机尺寸查看

本机服务在 5182 端口运行并提供网页构建后，打开[手机预览](http://127.0.0.1:5182/phone.html#/)或直接进入[写作](http://127.0.0.1:5182/phone.html#/writing)。开发服务器也提供同路径。登录信息、书架和稿件由画框内的应用管理。要看原来的数据，请使用相同的浏览器用户、主机名和端口。预览中的编辑会真实保存。

1. 顶栏切换阅读、世界、写作和书架。画框默认 390 × 844，支持 320 × 690、430 × 932、适应窗口和实际大小。明暗开关只调整本次预览。
2. 在速记中写两句，打开「助手」并输入问题。切换尺寸和明暗，点回正文补字。问题应保留，稿件应能重新打开。
3. 用未读账号进「世界」，检查选书、首页开篇和章节可见范围。三档画框在 40 px 状态栏下应能看清书名和切换箭头，向下滚动后栏目留在状态栏下方。读完《一封退信》再进「世界」，从北桥查到玻璃市场与插图。

[八个界面对照](screenshots/pinix-phone-20261224.pdf)来自浏览器中的公开试读和隔离样稿。画框模拟可用尺寸和安全区，中文输入法、系统返回与软键盘需在 Android 上另测。

### 键盘与底栏

Android 16 离线模拟器，WebView 133，三键导航。关闭「使用实体键盘时显示屏幕键盘」后冷启动，在章节中输入正文，再选择「助手」。从未启动过软键盘时，系统可以报告输入法可见但高度为零。1080 × 2340、440 dpi 下底部导航占用 132 个设备像素。修复后可见高度稳定在 779 CSS 像素，打开软键盘后为 496。输入问题、点回正文补字、收起助手，检查未发问题与正文能分别保留。此轮中文通过自动化输入，拼音候选需单独核对。

<a id="world-check"></a>

## 世界、写作与回访 · 2026-12-24

[手机画框](http://127.0.0.1:5182/phone.html#/worlds)　[实际界面](screenshots/pinix-world-20261224.pdf)　[使用步骤](src/community.md#从原句探索)

| 路径 | 本机核对 |
| --- | --- |
| 首页与档案 | 分别打开《蜡烛少了一根》《米花町的猫头鹰不送死信》《铅青时分》。首本直接读，第二本能查已公开资料，第三本读完第一章后能查地点。第六段插图和第七段考据的回读参数分别是 `p=5` 和 `p=6`。 |
| 范围与导出 | 两章已读再限到第一章，检查人物、别名、作品标签、讨论和导出角色卡。新增的后文身份「陆斐」不能从菜单或导出读到。两章进度保持不变。 |
| 找地点 | 在 320、390、430 宽的触摸视口点北桥，点放大后首次平移生效。选玻璃市场，打开相关插图，回原句再返回，地图位置相同。另用 20 个密集长地名和 0、1、2、12 张图核对清单、标签及返回位置。Android 16 断网时从北桥放大后首次拖动 60 CSS 像素，回到全图选玻璃市场，经插图返回第六段。 |
| 写作与助手 | 390 宽无图单行标题到正文行框 20 px，320 宽 16 px。390 × 442 的默认排版实测 9 行。速记保留原文，插入后一次撤销。改动原句后不能误用旧建议。 |
| 无章作品 | 断网记一句，收为私人地点，编辑来源，导出 ZIP 到空库恢复。第一章建立前能查地点和原速记，第一章建立后「设定」仍是同一条。 |
| 联动讨论 | 同一帖在两个圈子共用回复和回访位置。「只看楼主」筛回发帖人。非作者或旧版本撤回失败，作者确认撤回后，原帖、引用和回复都不能从两个圈子重新进入。 |

`npm --prefix community run verify -- --browser --desktop ../pinax` 使用隔离 PostgreSQL 和固定模型响应。启动本机服务时由 `community/server/database.mjs` 应用迁移 013，已有作品和评论原样保留。模拟器复查了 36 轮 WebView 组合输入共 504 个汉字、跨段删除、段首合并、撤销重做及成对引号。覆盖安装后保留了全部 596 个字符，光标在闭引号前的 595。此轮未用拼音候选模拟真人选字。实体机和五人试读仍待安排。

<a id="ink-check"></a>

## 从正文查世界与键盘输入 · 2026-12-24

[五页实测](screenshots/pinix-ink-20261224.pdf)使用《铅青时分》社区样章、本机测试书库及独立安卓模拟器。

1. 在全新试读会话分别测试未读、只读第一章、只读第二章、两章已读。按对象、事实、坐标、插图统计，顺序应为 `1/0/0/0`、`5/1/2/1`、`4/1/1/0`、`8/2/3/1`。样章与目录投影逐项一致。两章已读时打开李维德，再限到第一章，事实由两条减到一条，人物不再出现温斯顿。未知的截止章不能返回完整资料。
2. 读完第一章，点北桥，再点玻璃市场，查「停钟报时」和「地点插图」。插图能回到第六段，事件只有章节出处。浏览器中回看前后停读位置不变，正文里的资料面板关闭后，原段仍在同一高度。
3. 320、390、430 CSS 像素宽下，点放大后直接单指拖，横向移动约 64 像素。再试双指缩放、复位、点位密集、无坐标和断图重试。分别打开与关闭减弱动态，检查展开、反拖、返回和点透。无图样章走文字入口。再把字号调到 28，行距调到 2.4，按相同路径从「北桥」查看地点插图。三档宽度回到原句后，原句纵坐标与跳转前一致。保持大字号进入速记，在助手展开时继续输入正文。
4. Android 16 模拟器，WebView 133.0.6943.137，Fcitx5 Android 0.1.3 拼音，飞行模式。输入 36 行共 504 个汉字，计入标点和换行共 756 个字符。记录 216 次组合输入。逐字核对全文，强停重开检查光标是否仍在 756。另验成对引号、段首退格合并、跨三行删除及撤销、带着未发问题回正文编辑。覆盖安装后复查旧章和组词时点标点。另在助手输入问题，点回正文换行，用拼音输入「走吧」。第一次撤销仅去掉「走吧」，第二次再去掉换行。连续重做两次应还原原稿改动。每一步都应保留问题，稿中不得出现未确认的 `zou b`。同一模拟器断网点「北桥」，放大后首次拖动约 72 像素，复位后经「玻璃市场 → 停钟报时 → 地点插图」回到第六段，段首纵坐标前后都是 399。
5. 网页升级时，在原版速记中写两行并等到「已存本机」。同一地址切到新构建，等服务工作线程切换后继续写一行。当前编辑器保持打开。保存后断网刷新，应进入新构建，三行文字及光标仍在原处。在隔离的浏览器环境中已核对这条路径。
6. 网页与桌面桥用 `npm --prefix community run verify -- --browser --desktop ../pinax` 在隔离库验证，模型采用固定响应。模拟器结果不能代表实体机输入法和刷新率。下一步在实体机上复查以上手势及中文输入，再记录五人独立试用。

**待复核的输入差异**　一次快速连打在第 16 行把预期的「世界」打成了「季节」。那轮只记录了次数，无法确定输入法提交了哪个词。增加逐词比对后，36 行的 216 次上屏、正文与重开后的存稿全部相符。按原速度再试「你好，世界。」15 次也未复现。实体机复查只用测试稿，对照 `compositionend.data`、选区位置和最终正文。

## 夜读原型 N0

在仓库根目录安装依赖后运行 `npm run preview:reading`，访问 [夜读首页](http://127.0.0.1:5183/)。只需要离线页时运行 `npm run build:reading`，双击 `out/reading/index.html`。可整份复制到另一台电脑。收藏、阅读位置和主题保存在打开它的浏览器中，切换地址或换设备不会同步。

| 入口 | 从正文接着读 |
| --- | --- |
| [本店不收成双的袜子](http://127.0.0.1:5183/#/read/hogsmeade-mending) | 读到女巫进店，放大《三个纳特》，返回原位再读《手套上的两只耗子》。 |
| [致楼梯下的储物间](http://127.0.0.1:5183/#/read/owl-post) | 从哈利最后的提问读到《达力的回信》，看到玻璃弹子，再读《信封背面的地址》。 |
| [铅青时分](http://127.0.0.1:5183/#/read/winter) | 看《一封退信》第六段后的插图，从文末或目录进入《钟表街十七号》。两章取自冬城试读样本。 |

三条路线共 4,017 字，按正文去掉空白后计数，含标点、续写和短评，重复篇目只算一次，图注另计。首次试读只给首页，让读者自由挑选，想停就停。经同意后记录首次点开的篇目和耗时、第一处停顿、读到文末的人数、其中主动接读的人数及下一篇。读完后问「哪一句让你接着读，或决定停下？」区分放大配图和打开新作品。以上三条路径用于事后核对，事前不提示入口。

运行 `npm run verify:reading` 可用 Playwright Chromium 断网检查三条路径、关图返回和初始搜索。无需启动数据库、登录或配置模型。此原型不上传行为记录。

## 阅读、探索与选章发布

服务应用 `010-discovery.sql` 后，执行 `npm --prefix community run seed` 索引既有试读样本，补全四篇接读作品。仅在需要样篇的环境中执行。已有正文、互动和阅读进度保留。从 [5182 阅读](http://127.0.0.1:5182/#/) 开始。没有样篇时，「推荐」照常展示当前读者可读的已发布作品。

- 推荐读取社区排序，样篇编选仅参与同分排序。「接着读」跟随有效的停读段或下一未读章。关注按明确订阅去重，按更新时间显示。
- [世界](http://127.0.0.1:5182/phone.html#/worlds)打开目录。读完《一封退信》，选《铅青时分》，点图核对段后插画，再从北桥回到原句。清空进度后同一处插图和引文应收起。
- [搜索](http://127.0.0.1:5182/phone.html#/search)按作品、世界、同人圈、人物、关系、主题切换。「作品」下有原创、同人、完结、图画和命题。旧的同人和命题链接归入对应分类，关注仍在阅读页。

- `work_entities` 以版本内的槽位关联人物、关系与主题，`public_entities` 按圈子或原创世界分开同名人物。情节关联在 `plot_links`，原句随修订核对。选章预览的发布回执随公开版一起提交，重复请求按作者、请求标识和内容校验。
- `npm --prefix community run manage -- people` 查看公共人物编号。子命令 `alias <主名编号> <别名>` 登记别名，`merge <别名编号> <主名编号>` 合并已有同义项，`split <别名编号>` 拆开。合并时关注和屏蔽随主名，拆分后保留既有订阅。
- 用 `npm --prefix community run verify -- --journey=release` 在隔离库复验推荐、地图、世界首页、回原句和修订发布。完整双端联调见下文。
- 经试读者同意后，进入[本机试读记录](http://127.0.0.1:5182/#/settings?study=1)，主动开启。记录首篇打开、到达章末、接读、从已关注关联进入后的自评、重读收藏与追更。追更按「已读前面某章后打开后续未读章」计。到达章末仅表示观察到章末，不能据此断定认真读完。社区评论、回复、收藏与创作者反馈另在工作台对照。结束并清除后不保留本机统计。与账号下的「分享阅读体验数据」分开。

## 本机阅读与稿件内助手

1. 联网启动一次 PWA 并等待应用缓存完毕。断网后从[书架](http://127.0.0.1:5182/#/shelf)导入 TXT，关闭页面后从根地址重开。核对首行、书签、单书排版和回读位置。书目、原文和阅读进度不应出现在社区请求中。
2. 分别打开章节、速记，点底栏「助手」。在未发问题与原稿之间交替输入，确认底栏、问题与原稿都保留。点「用本段」后核对引用和发送次数。让回复延迟，分别移动到相同的另一句、继续写字和切换账号。移动后须回到原句才允许采用，改字后只可读旧回复，切换账号后不得再看到旧回复。一次撤销应还原跨段替换。
3. 测试私稿 ZIP 和旧工作区 ZIP 各一次。移动 ZIP 读取器固定为 `unzipit` 2.0.0，校验依赖该版目录项的 `_rawEntry.crc32`。升级时核对损坏的未压缩项、JSZip DEFLATE 包和完整工作区 v3 的导入。备份不含阅读副本。

`community/scripts/offlineReading.mjs` 和 `offlineWriting.mjs` 随下方联合验证运行。脚本使用合成文本、独立账号和临时库。设备库 `pinix-reading` 与写作库各自独立。旧版看不到本机书。回退前保留源文件和私稿备份，书签无法通过私稿 ZIP 恢复。

**底栏编辑复核（2026-12-23）。** Android 16 模拟器覆盖安装后打开旧速记，输入问题，点正文中间补字，核对插入点、保存状态和问题框。系统返回依次收起软键盘、回到助手操作、收起底栏。另在章节里测试段中修改。使用系统英文键盘，中文样文通过 WebView 输入。浏览器用延迟回复核对正文焦点、光标位、原引用与新选段、手动上翻和横屏编辑。本轮未重测实体机拼音或真实模型。

**本机阅读与助手初版（`5efcb7d`）。** Android 16 模拟器 WebView 133.0.6943.137，飞行模式从系统文件框导入 6,028,853 字节、615 章的合成 TXT。私有文件与源文件摘要一致。跳至第 526 章，强停重启、查找、调字号、转屏、跳回、改书名和覆盖安装后，停读位置及书签仍能核对。Fcitx5 0.1.3 拼音候选确认后才写入提问框，键盘弹出时原稿约有十行可见。系统英文键盘也已检查。此处不计作实体机中文输入验收。

本机 Qwen2.5 1.5B 在网页和 Android 上完成过选段问答。对同一段对白的留宿问题曾给出相反判断，可由「引用」核对本轮材料。Android 另用实际返回的改写合并两段，核对第二处同句未动，再撤销还原。图片问答、停止和断网回归使用固定响应或可控网络，模型判断质量单列。

## 写作对话

本机可直接打开 [写作助手](http://127.0.0.1:5182/#/writing?tool=assistant) 和 [试画](http://127.0.0.1:5182/#/writing?tool=draw)。PWA 先更新离线资源，开着旧页时保存后重新打开即可，无需清除站点数据。快捷链接不接受稿件或提问参数，进入后清除 `tool`，关闭后再打开回到写作页。

写作首页的助手优先回到在写的章节，无章节时可打开独立对话。章节、速记里点助手先替换底栏，点展开图标后才占满可视区。附图、选模型、查看引用后逐层返回。输入法弹起时检查发送按钮，回到正文时核对原选区。桌面浏览器可用返回键或 Escape。

Android 日常包首开时用 [ShortcutManager](https://developer.android.com/reference/android/content/pm/ShortcutManager) 在后台注册两个[动态快捷方式](https://developer.android.com/develop/ui/compose/system/shortcuts/managing-shortcuts)。显式目标为本应用已有的 MainActivity。Android 16 模拟器从[图标菜单](screenshots/pinix-android-shortcuts.png)实测冷启动试画和后台唤起助手。另在章节保存中触发试画，核对新增句子仍在，打开中的描述框保留未发送内容。对照包不注册。

客户端和服务配套更新。健康检查包括 `writing-assistant` 和 `assistant-models`。本机开发配置使用两款千问和一个试画模型。电脑提供推理，手机连接社区服务。Android 的 USB 调试包须先在「设置 → 社区连接」选择本机开发服务。

- `GET /api/community/writing-models` 给访客返回可选项、写作方法与图文能力。登录后 `GET /api/community/trial` 补充本账号当天的使用次数。
- 发送带 `modelId` 和 `model`，服务在计数前核对二者。失效返回 409，重新选择后再发送。各文字模型共用文字计数。附图使用看图计数。
- 文字讨论通过 Pinax 运行器时，`Accept: text/event-stream` 可收增量正文。收到完成回执才存入问答。停止后同一 `panelId` 可以替换尚未断开的请求。其他面板须等当前回复结束。

- `POST /api/community/trial` 的 `mode: ask` 接受本次问题、选段、勾选的上下文、另一条引文、至多六项依据、最近三轮问答和一张长边至多 1024 像素的 JPEG。带图时使用看图模型，不传个人密钥。服务只处理本轮请求。问答文字可能含有原文。
- 本机私稿用 `kind: manuscript`。投稿草稿用 `kind: draft`，保留原作策略校验。验收时用未允许 AI 的来源发起讨论，预期为 403。再用自写草稿提问，编辑回复并确认插入，重开后文字只出现一次。
- 联合验收的 `offlineWriting.mjs` 用固定模型响应检查图片请求、上下文勾选、重开追问和不重发附件。另用本机 Qwen2.5-1.5B-Instruct、Qwen3-VL-2B-Instruct 与 DreamShaper8-LCM 跑合成稿，未使用作者私稿。Android 16 模拟器覆盖安装后核对旧文字和会话，实测[软键盘下提问](screenshots/pinix-assistant-keyboard.png)和附图问答。附图通过 WebView 文件输入，未覆盖实体机相册。
- 例句「暮色没过栈桥，码头只剩一盏煤油灯。」的试画约 95 秒返回，画面多出一排灯。用“拿这张图问助手”追问颜色，再回到配图采用、重开章节。画面细节需要作者核对。

## 私稿图文助手

服务启动应用 `011-private-visual.sql`，健康检查包含 `scene-sketch`。以前的投稿任务仍由草稿外键管理。私稿图文任务按账号和章节摘要找回。使用当前社区的图像与视觉模型配置，关闭模型时仍能手动配图。

选段、勾选的上下文、外观和缩小到长边 1024 像素以内的参考图会发送给配置的服务。输入不写入任务表。服务端保留位置摘要、版本及结果，结果可能包含原文。运行中取消会停止本机等待、释放站内次数并清掉候选。外部服务的计费和数据保留取决于服务提供方。

`npm --prefix community run verify -- --journey=release` 会用临时库和固定响应测试选段、丢失响应后找回、跨账号隔离、对照、替换和撤销。单独用本机模型验证画面与文字质量。

## 私稿接力

服务启动时应用 `009-private-relay.sql`。为每个部署指定持久的 `PINIX_PRIVATE_DIR`，默认位于运行账号的 `~/.pinix/private`。目录要在静态资源、常规备份和公开索引之外。多进程运行须共享该目录及数据库。此版本由服务端处理明文，只供可信服务使用。公网运行前另核对 HTTPS、主机快照、日志及介质保留策略。

1. 网页与桌面联合验证执行 `npm run build` 和 `npm --prefix community run verify -- --browser --desktop /path/to/pinax`。接力单项使用 `--journey=relay --desktop /path/to/pinax`。脚本创建临时数据库与私稿目录。
2. [手机选章](screenshots/pinix-writing-relay.png)在 390 和 320 宽度检查。两种桌面工程分别验证外部改名或过期预览、同句冲突、暂时收不到回执、电脑也新增末章、断网关闭。第二次往返分别改开头和结尾，手机另改章名，最终对照原文件。
3. Windows F 版隔离实例发出带 BOM、全角缩进和 CRLF 的第七章。Android 16 模拟器接收后断开服务，改写、新建第八章、结束进程再打开。恢复服务后两章返回同一工程，目录和原文件均可读。
4. 另在临时 PostgreSQL 15 库待收时执行 `pg_dump`，关闭接力后将备份恢复到新库。库中没有正文、书名和章名。恢复的回执不能再读取已清除的稿件，旧设备向关闭的绑定重发返回 410。

图文接力还需要 `012-relay-pictures.sql`，健康检查返回 `relay-pictures`。每账号 100 MiB，包括已预留的原件。未提交的原件从预留起计 24 小时。提交后按章节回执或 30 天到期时间回收，同一绑定内共享的文件保留到最后一章接收或到期。关闭接力清理整个绑定。对外发布仍须单独选图和确认。

- `--journey=relay` 在两类桌面工程分别选三张图中的两张，打断第二张图的上传与下载。重开后只补缺图，正文未改时也能回传排版。隔离库另测越权、错误指纹、旧客户端、预留到期和多章共图。
- Windows F 版隔离工程接收手机的改稿、[两张图](screenshots/pinix-relay-photos.png)和一条图注。清空专用 Android 16 模拟器里的测试应用数据，重新连接后从电脑首次发送带图末章。手机只下载一次原件，SHA-256 与桌面相同，[第二段后的位置和图注](screenshots/pinix-relay-return.png)一致。关闭后临时库中接力原件、章节载荷及社区草稿均为零。

## 本地建库与开发配置

可使用已有 PostgreSQL 15 实例。新建隔离开发环境时，在仓库根目录执行以下命令。密码由本机生成，只写到未纳入 Git 的服务配置。已有配置的项目直接使用原文件。

```bash
npm ci
npm ci --prefix community
(
  set -eu
  umask 077
  test ! -e community/.env
  dbpass=$(openssl rand -hex 24)
  docker run --detach --name pinix-community-pg \
    --publish 127.0.0.1:55437:5432 --volume pinix-data:/var/lib/postgresql/data \
    -e POSTGRES_USER=pinix -e POSTGRES_DB=pinix -e POSTGRES_PASSWORD="$dbpass" postgres:15
  sed -e "s|pinix:replace@|pinix:$dbpass@|" \
      -e "s|replace-with-random-secret|$(openssl rand -hex 32)|" \
      community/.env.example > community/.env
)
docker exec pinix-community-pg pg_isready -U pinix -d pinix
```

数据库接受连接后运行 `npm run community:seed`、`npm run build`、`npm run community:start`。服务会在同一把迁移锁内执行 Better Auth 迁移和社区 SQL。重复安装示例不会重复创建作品。正式内测可使用空库，直接构建启动。

- 在已有测试库中运行 `npm run community:seed` 会按作品 ID 补入缺少的试读，包含 14 篇同人短篇和两幅关联插画。访问 `/#/worlds`、`/#/fandom/HP` 或 `/#/fandom/HP×柯南` 可核对圈子及联动投稿。
- PWA 和 HTTP 服务同源地址为 `http://127.0.0.1:5182/`。健康检查为 `GET /api/community/health`。PWA 读取 `dist/`，Android 资源单独构建到 `out/mobile/`，同步手机包时可以继续使用网页。
- 开发模式用 `npm run dev`，浏览器打开 `http://127.0.0.1:5191/`。代理目标由 `PINAX_DEV_BACKEND_ORIGIN` 指定。允许来源通过 `PINIX_ALLOWED_ORIGINS` 配置，包含 F 版的 `http://127.0.0.1:5180` 及 Android 的 `https://localhost`。服务默认监听回环地址。
- 同源网页使用 [Better Auth 的响应头](https://www.better-auth.com/docs/concepts/api)设置 HttpOnly Cookie。请求带上当前网页的账号标识，服务端核对身份。Android 和桌面使用独立令牌。Android 通过 [系统密钥库](https://developer.android.com/privacy-and-security/keystore)保护会话，切换社区会清除原地址的本机令牌。
- 开启邀请注册时设置 `PINIX_INVITE_CODE`，更改后重启服务。管理者先注册，再运行 `npm --prefix community run manage -- list` 查询 ID。用 `npm --prefix community run manage -- promote 用户ID` 指派审核员，`demote` 可撤回。
- `PINIX_BLOCKED_TERMS` 可提供逗号分隔的公开内容限制词。审核员只处理他人提交且不涉及自己的案件。管理页的回访人数按首次和最近的读到章末或发言相隔至少 24 小时统计，二创排除原作、转发、讨论、命题与已下架作品。
- 社区内容、图片和草稿保存在 PostgreSQL。日常备份应覆盖整个社区库。一份 `.pinax-work` 只包含获授权的单篇作品及其版本资料。

## 私人试读

使用 OpenAI 兼容的 Chat Completions 服务。在 `community/.env` 配置 `PINIX_API_URL` 为完整 HTTPS 接口地址、`PINIX_MODEL` 为模型 ID。开发时可通过回环地址连接本机模型。服务端额度需配置 `PINIX_API_KEY`。个人密钥只用于单次请求，`PINIX_ALLOW_BYOK=false` 可关闭个人密钥入口和转发。不要把密钥写入 Vite 环境。

[选择模型](screenshots/pinix-assistant-models.png)和[附图](screenshots/pinix-assistant-picture.png)的服务端配置由 `community/server/writingModels.mjs` 读取，样例在 `community/.env.example`。

| 变量 | 用途 |
| --- | --- |
| `PINIX_PINAX_ENDPOINT` | Pinax 运行器根地址，如本机的 `http://127.0.0.1:8451`。以 `/healthz` 核对单次选模能力。只请求 `/v1/pinax/complete` 和对应的流式接口。未配置时直接请求已指定的 OpenAI 兼容地址。 |
| `PINIX_MODEL_NAME`、`PINIX_VISION_MODEL_NAME`、`PINIX_IMAGE_MODEL_NAME` | 显示名。发往服务的模型 ID 仍取自对应的 `MODEL` 变量。 |
| `PINIX_VISION_AS_TEXT=true` | 图文服务同时支持文字时，将它加入纯文字列表。 |
| `PINIX_TEXT_PROFILES` | 附加模型的 JSON 数组。每项必填 `id`、`model`、`apiUrl`。可选 `name`、`provider`、`apiKeyEnv`、`personal` 和 `api`。协议默认 `openai-completions`，`anthropic-messages` 需要运行器。 |

附加项的 `apiKeyEnv` 指向服务端环境变量，例如 `PINIX_LOCAL_API_KEY`。设 `personal: false` 关闭此模型的个人密钥。所有发布的服务端额度都可被有权限的社区账号使用。不要在这里配置私人付费凭据。桌面助手的 API 配置、Codex 和 Antigravity 会话不会同步进社区。

默认每账号每天 3 次服务端额度、共 20 次请求，同一账号同时只处理一份试读。用 `PINIX_FREE_TRIALS` 和 `PINIX_DAILY_TRIALS` 调整。关闭自带密钥时，面板只显示当前能用的服务端额度。请求在发往模型前计入额度。模型调用失败时保留原文。没有配置模型时手写、阅读和发布仍可用。

### 看图与试画

在 `community/.env` 分别配置图文和绘图服务。改好后重启社区 API。图文试读和试画由社区统一提供，用户自己的试读密钥只用于纯文字请求。设备包不包含模型、上游密钥和服务端数据库。开发时可使用 `localhost` 或 `127.0.0.1` 上的 HTTP 地址，远程模型使用 HTTPS。

| 功能 | 配置和验证 |
| --- | --- |
| 看图对照、带图试读 | `PINIX_VISION_API_URL` 填完整的 Chat Completions 地址，配置 `PINIX_VISION_MODEL` 与 `PINIX_VISION_API_KEY`。端点需接受带 base64 JPEG 的 `image_url`。两项共用 `PINIX_DAILY_VISION`，默认每人每天 6 次。 |
| 文字试画 | 配置 `PINIX_IMAGE_API_URL`、`PINIX_IMAGE_MODEL`、`PINIX_IMAGE_API_KEY`。每次一张。`PINIX_DAILY_DRAWINGS` 默认每人每天 3 次。 |
| 参考图试画 | 经验证后设置 `PINIX_IMAGE_REFERENCE=true`。还需模型能力允许。单独开启文字试画时，界面不提供参考图入口。 |
| 英文作画提示 | `PINIX_IMAGE_ENGLISH_PROMPT=true` 时，图文服务先处理所选文字，图片只发给绘图服务。一次试画只计一次试画额度。 |

`PINIX_IMAGE_TYPE=sd_webui` 时填实例根地址。服务端按需追加 `/sdapi/v1/txt2img` 或 `/sdapi/v1/img2img`。常规请求使用 20 步，`PINIX_IMAGE_PRESET=lcm` 使用 LCM、6 步和 CFG 1.5。只有适配的模型使用此预设。

`PINIX_IMAGE_TYPE=openai_dalle` 时填 API 基址，例如以 `/v1` 结尾。需支持 `/images/generations`，参考图还需 `/images/edits` 接受 multipart PNG。响应读取 `data[0].b64_json`。本地实测覆盖前一种协议，后一种需在目标供应商上联调。

数据库自动执行 004、005。004 为新图片记录展示尺寸和缩略图。005 将候选保存在 `visual_jobs`，按私人草稿和账号读取，采用后图片进入 `images`。断网时请先从「私人候选」刷新。每名作者同时可运行一项图文任务，任务失败后退还社区额度。进程意外中断时，下次读取或提交会清理超过 7 分钟的未完成任务。外部供应商账单以其实际用量为准。

## Android

准备 JDK 21、SDK Platform 36 和 Android Build Tools，使用仓库 Gradle Wrapper。调试本机社区时先启动社区服务，连接一台已授权调试的 Android 设备，再执行以下命令。

```bash
VITE_PINIX_USB=true npm run mobile:sync
(cd android && ./gradlew :app:assembleDebug)
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:5182 tcp:5182
```

打开「书架 → 设置 → 社区连接 → 连接本机开发服务 · USB」。设备重连后可能需要重新执行端口映射。离线试读只展示内置示例。外部社区在设置里填 HTTPS 根地址，应用使用内置网页资源。

制作发布包前在不启用 USB 的环境重新同步，可按需设置 `VITE_PINAX_API_ORIGIN`。执行 `npm run mobile:sync` 后运行 `cd android && ./gradlew :app:assembleRelease`。当前产物为 `app/build/outputs/apk/release/app-release-unsigned.apk`，分发需要维护者签名。Kotlin 守护进程连接异常时可用 Gradle 参数 `-Pkotlin.compiler.execution.strategy=in-process`。

## 本机私稿

普通包在仓库根目录执行 `npm run mobile:android:debug`，产物为 `android/app/build/outputs/apk/debug/app-debug.apk`。无需开启 USB 社区服务。Web 在构建后打开 `/#/writing`，等 Service Worker 首次完成缓存，再关闭所有标签并断网重开。

1. 使用合成稿。飞行模式下记一句对白并选一张图，建书、写入第七章，查看第六章再回来。记下选区和最后一行，等「已保存」后强停再打开。
2. 在第七章附 5 MiB 图片，保存 20 次。检查应用私有目录中原件一份，其他章节文件保持原状。清空附件前后都核对正文。Android 系统返回依次关闭大图、附件页、章节。
3. 「写作 → … → 备份私稿和参考图」另存 ZIP，在独立的空白安装里导入。比对章序、正文、修订号、引用、光标与图片指纹。重复导入应提示已有。PWA 另用全新浏览器环境验证。

### 场景与选段

1. 选中人物名建卡，附私注、造型图和见闻。用第六、七、十章分别设时序 6、7、10。第七章的[人物所知](screenshots/pinix-writing-knowledge.png)可以跳回第六章见闻，不能透露第十章的事。将第七章改为时序 5，前一条也应隐藏。另验同名人物、另一作品和另一分支。
2. 先登记没有时间的见闻，再从第二段另起一场并给见闻补时序。第一段时间保持不变，后段见闻只计一次。覆盖安装和离线恢复后再点回原句。原图在 Android 私有目录仍只有一份。
3. 在已确认「阿禾有船票」的段落之后，选中「阿禾没有船票。」点[核对设定](screenshots/pinix-writing-check.png)。本机给出证据。勾选第一条事实再发给模型，检查请求只有选段、要求和勾选内容。服务拒绝选段之外的句子编号。试写期间切章、更改章节或取消，不应覆盖新稿。

本轮在 320/390 像素浏览器、Android 16 模拟器和隔离 PostgreSQL 上验证。用本机 Qwen2.5-1.5B-Instruct 实际核对船票例句，微调「仿佛似乎」并撤销，另验半句插入。模型偶尔保留重复词或给出不可靠的解释。固定答复用于自动化流程回归，不能代表写作质量。

## 中文输入对照

运行 `npm run mobile:ime`，安装 `android/app/build/outputs/apk/imeProbe/app-imeProbe.apk`。应用 ID 为 `dev.pinix.mobile.imeprobe`，与日常使用的 `dev.pinix.mobile` 分开存储。只使用合成稿，重置前先导出本轮事件。

| 操作 | 记录与判据 |
| --- | --- |
| 分别打开「文本框」和「Tiptap」 | 记录机型、系统、WebView、当前键盘及版本。两边第一章起始文字、场景和段落 ID 一致。 |
| 每种键盘各连打 500 字 | 测翻页选词、纠错、中英切换、成对引号及相邻标点。逐字比对，未确认拼音不进存档，确认前后光标和引号间距稳定。 |
| 段首退格、跨段删改、撤销、重做、切章、返回和重启 | 核对文字、选区、场景与修订。分别在组合期间和确认后退出，记录最后一次已确认的文字。 |
| 点「导出事件」 | JSON 包含 WebView、事件顺序、长度、位置和结构编号。正文与拼音不写入报告。重置后更换键盘重复。 |

至少覆盖一款系统拼音和一款第三方拼音，按[设备模板](templates/android-acceptance.md)分别记录。自动化组合事件和模拟器结果单列。

### 模拟器中文软键盘

2026-12-23 · Android 16 x86_64，WebView 133.0.6943.137，飞行模式。安装 [Fcitx5 Android 0.1.3](https://github.com/fcitx5-android/fcitx5-android/releases/tag/0.1.3)，使用拼音键盘。开启[应用内预编辑](https://fcitx5-android.github.io/faq/)后，通过 ADB 逐键点击屏幕键盘和候选栏，记录 WebView 的组合事件。分别核对屏幕文字、存档、段落编号和场景编号。

使用「早上好，你好，世界。晚上好，你好，世界。」重复 36 次，计 504 个汉字、216 个标点。该样本验证长时间选词和滚动。实体机另用自然段测试纠错、输入速度和不同厂商键盘。

| 操作 | 本轮结果 |
| --- | --- |
| 两个编辑器各连打 36 组 | 每边均核对 288 轮组合起止、720 个字符、段落与场景编号。正文滚动时顶栏可操作，Tiptap 在 320 像素宽的深色界面复核布局 |
| 文本框连打后强停、重开 | 1,461 个字符的样稿逐字相同，选区起止均为第 729 位。保留 WebView 滚动值的小数部分后，连续重开三次保持同一位置 |
| 日常包[纠错、选词](screenshots/pinix-writing-pinyin.png)、段首退格、选词时强停 | 退格改拼音并点第三个候选「船」，合并两段后撤销一次恢复段落编号。另选中 66 个字符，输入拼音未确认就强停，重开后选区、内容和修订号一致 |
| 光标与跨段选区各自输入拼音，依次试收键盘、点「更多」、退回系统桌面 | 八次中断后原文、选区和段落编号都相同，正文修订号未增加 |
| 先选「你好」，随即输入 `shijie`，不选词 | 存档只增加「你好」，可以撤销、重做。两种编辑器均试过 |
| 导出本轮事件 | 7,005 个事件，包含四章的结构摘要与光标位置。核对报告字段，未包含合成稿句子或输入的拼音 |

在这台 WebView 上，选词和回车会发起新的输入。收键盘有时直接用拼音结束组合，先于窗口和应用状态变化。对照 [Chromium 输入适配器](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/content/public/android/java/src/org/chromium/content/browser/input/ImeAdapterImpl.java#1473)，结合按键、预编辑更新和组合结束的顺序判定。测试时同时核对按回车主动保留的 `nihao` 和点选的「你好」。

## 验证

| 命令 | 覆盖范围 |
| --- | --- |
| `npm run verify:full` | 既有合同、lint、Vite、依赖边界、产物体积、文档 |
| `npm run community:verify` | 临时 PostgreSQL 库、邀请和身份、内容授权、版本与可见性、申诉、试读请求、交换文件 |
| `npm run community:browser` | 上述场景及生产构建的 Chromium 操作、亮暗色、地图标记、选段试读、草稿恢复、发布、离线冷启动 |
| `npm --prefix community run verify -- --desktop /path/to/pinax` | 使用本机另一份已安装依赖的 Pinax 源码，验证 F 版发布抽屉、进度解锁、采纳、单篇回流，核对正文、署名和图片字节 |
| `npm --prefix community run verify -- --browser --desktop /path/to/pinax` | 先构建网页。分别启动临时数据库跑手机、桌面、服务场景，覆盖双圈投稿、离线稿、跨设备续读与清空、原句与图片定位、撤销授权和参考回流 |
| `npm run verify:mobile` | 移动配置和 Capacitor 网页资源 |
| `npm run smoke:collaboration-transport` | 共享传输合同 |

社区验证使用有建库权限的本地测试角色。脚本创建随机命名的独立数据库，使用临时监听地址和固定模型响应，结束后只删除本次创建的库。首次浏览器验证先执行 `npx playwright install chromium`。跨端验证从所指定的可信 Pinax 仓库加载 `scripts/ci/pinix-exchange.mjs`，内存构建桌面组件，内核读写两份临时作品。设置 `PINIX_SCREENSHOTS` 为输出目录可保留截图。

真实设备回归时记录系统版本、键盘、连接方式和网络。优先核对首次安装、从后台恢复、跨日进度、图片选取、文件分享、长按与返回键。

<a id="winter-bells"></a>

### 《一封退信》两格漫画

图像为内置 image_gen 根据公开试读情节生成，文件为 `public/winter-bells.webp`。两格共用一幅 1254 × 1254 的画，以顶、底对齐分开展示。图中的钟面、服装和建筑仅用于插画。人物、事件和公开时点仍取自作品档案。原始提示词如下。

> Use case: illustration-story. Make one square, original hand-drawn two-panel sequential comic plate for a Chinese literary novella, no text at all. Edge to edge. Two HORIZONTAL wide cinematic panels STACKED vertically, exactly equal height 50/50, each 2:1. A straight very thin white horizontal gutter precisely at the midpoint. No outer border. Rich and masterful ink graphic novel printed on ivory stock, crisp contour brushwork, controlled solid darks, sparse deliberate crosshatching and white steam, selective flat desaturated blue-grey watercolor shadows, the only color accent warm ochre gaslight. Winter in a fictional 1890s European canal town, an arched wrought-iron and glass covered market on a snowy morning. A clear dramatic visual connection between shots. TOP HALF: medium close shot looking slightly down at a dark-haired young adult male courier in charcoal wool overcoat hurrying round a stone corner in the snow, suddenly startled, tender expressive face and eyes lowered towards the small square wooden mantel clock that has just rung IN HIS COAT. Both gloved hands cradle the base tightly, coat parted just enough to reveal the brass dial. A few radiating ink strokes. Sloping gaslit iron glass ribs and indistinct silhouettes of passersby recede behind him. BOTTOM HALF: reverse angle. Profile of a weathered elderly chestnut vendor at left in a cap, large lined face, whites of his eyes clearly visible, head raised, looks up and to the right, past sweeping plumes of white steam rising from the iron roasting pan, dark roasted chestnuts in bottom foreground, at a distant Gothic clocktower, its stationary pale round clock dial clearly visible high on the RIGHT above pitched snowy roofs. Bold change in direction and expression, tightly composed like two frames of quiet suspense. The two panel subjects stay inside their own half. No text, lettering, speech bubbles, captions, logos, watermarks, onomatopoeia, or ornamental borders.

### 2026.12.26 本机书构建记录

移动端 `npm run verify:full` 通过，20 个文件、200 条用例，网页社区 JS 1,424,042 B。隔离库与桌面联调共 38 项通过。Android 社区 JS 1,429,888 B，调试包签名通过。390 像素宽从 TXT 查到「宅邸」后回读，接口请求为零。
