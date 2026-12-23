# 运行和验证 Pinix 社区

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
- [此刻](http://127.0.0.1:5182/#/worlds) 使用 `home` 已按进度裁切的档案、段落与接续关系。一次展示每部作品中的一处。先在《铅青时分》读完《一封退信》，点图核对段后插画，再从北桥回到原句。清空进度后同一处插图和引文应收起。
- 「世界」看作品地图、人物、关系、主题和同人圈。「书库」按原创、同人、完结、图画和命题查找。旧的同人和命题链接会跳到书库，关注链接会跳到阅读。

- `work_entities` 以版本内的槽位关联人物、关系与主题，`public_entities` 按圈子或原创世界分开同名人物。情节关联在 `plot_links`，原句随修订核对。选章预览的发布回执随公开版一起提交，重复请求按作者、请求标识和内容校验。
- `npm --prefix community run manage -- people` 查看公共人物编号。子命令 `alias <主名编号> <别名>` 登记别名，`merge <别名编号> <主名编号>` 合并已有同义项，`split <别名编号>` 拆开。合并时关注和屏蔽随主名，拆分后保留既有订阅。
- 用 `npm --prefix community run verify -- --journey=release` 在隔离库复验推荐、地图、此刻、回原句和修订发布。完整双端联调见下文。
- 经试读者同意后，进入[本机试读记录](http://127.0.0.1:5182/#/settings?study=1)，主动开启。记录首篇打开、到达章末、接读、从已关注关联进入后的自评、重读收藏与追更。追更按「已读前面某章后打开后续未读章」计。到达章末仅表示观察到章末，不能据此断定认真读完。社区评论、回复、收藏与创作者反馈另在工作台对照。结束并清除后不保留本机统计。与账号下的「分享阅读体验数据」分开。

## 本机阅读与稿件内助手

1. 联网启动一次 PWA 并等待应用缓存完毕。断网后从[书架](http://127.0.0.1:5182/#/shelf)导入 TXT，关闭页面后从根地址重开。核对首行、书签、单书排版和回读位置。书目、原文和阅读进度不应出现在社区请求中。
2. 分别打开章节、速记，点底栏「助手 → 问一句」。在未发问题与原稿之间交替输入，确认底栏、问题与原稿都保留。点「用本段」后核对引用和发送次数。让回复延迟，分别移动到相同的另一句、继续写字和切换账号。移动后须回到原句才允许采用，改字后只可读旧回复，切换账号后不得再看到旧回复。一次撤销应还原跨段替换。
3. 测试私稿 ZIP 和旧工作区 ZIP 各一次。移动 ZIP 读取器固定为 `unzipit` 2.0.0，校验依赖该版目录项的 `_rawEntry.crc32`。升级时核对损坏的未压缩项、JSZip DEFLATE 包和完整工作区 v3 的导入。备份不含阅读副本。

`community/scripts/offlineReading.mjs` 和 `offlineWriting.mjs` 随下方联合验证运行。脚本使用合成文本、独立账号和临时库。设备库 `pinix-reading` 与写作库各自独立。旧版看不到本机书。回退前保留源文件和私稿备份，书签无法通过私稿 ZIP 恢复。

**底栏编辑复核（2026-12-23）。** Android 16 模拟器覆盖安装后打开旧速记，输入问题，点正文中间补字，核对插入点、保存状态和问题框。系统返回依次收起软键盘、回到助手操作、收起底栏。另在章节里测试段中修改。使用系统英文键盘，中文样文通过 WebView 输入。浏览器用延迟回复核对正文焦点、光标位、原引用与新选段、手动上翻和横屏编辑。本轮未重测实体机拼音或真实模型。

**本机阅读与助手初版（`5efcb7d`）。** Android 16 模拟器 WebView 133.0.6943.137，飞行模式从系统文件框导入 6,028,853 字节、615 章的合成 TXT。私有文件与源文件摘要一致。跳至第 526 章，强停重启、查找、调字号、转屏、跳回、改书名和覆盖安装后，停读位置及书签仍能核对。Fcitx5 0.1.3 拼音候选确认后才写入提问框，键盘弹出时原稿约有十行可见。系统英文键盘也已检查。此处不计作实体机中文输入验收。

本机 Qwen2.5 1.5B 在网页和 Android 上完成过选段问答。对同一段对白的留宿问题曾给出相反判断，可由「引用」核对本轮材料。Android 另用实际返回的改写合并两段，核对第二处同句未动，再撤销还原。图片问答、停止和断网回归使用固定响应或可控网络，模型判断质量单列。

## 写作对话

本机可直接打开 [写作助手](http://127.0.0.1:5182/#/writing?tool=assistant) 和 [试画](http://127.0.0.1:5182/#/writing?tool=draw)。PWA 先更新离线资源，开着旧页时保存后重新打开即可，无需清除站点数据。快捷链接不接受稿件或提问参数，进入后清除 `tool`，关闭后再打开回到写作页。

写作首页可打开独立对话。章节、速记里点助手先替换底栏，点展开图标后才占满可视区。附图、选模型、查看引用后逐层返回。输入法弹起时检查发送按钮，回到正文时核对原选区。桌面浏览器可用返回键或 Escape。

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

1. 使用合成稿。飞行模式下记一句对白并选一张图，建书、写入第七章，查看第六章再回来。记下选区和最后一行，等「已存本机」后强停再打开。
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
