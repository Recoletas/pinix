# Pinax Mobile 状态

2026-11-06：Core 0.16.0（e56a0bc）已抽取体验/跑团业务：共享运行时状态与动作、完整回合事务、会话/分支恢复、检定/骰点/回执、场景/资源/同伴、主持步骤、观察器及触发流程。gameStore只绑定共享运行时，原服务路径转发或注入Host端口。状态容器、浏览器存储/去抖、Web Locks、安全随机源、模型通道与页面事件留Host；保留原ID、存储键和版本，不迁作者数据。本轮Web/Pinix verify:full均exit0（30文件290例 / 20文件200例），两端跑团315项与会话故障矩阵20项通过；Core85例、245模块Node独立导入、静态检查和隔离npm消费通过。两端真实浏览器验证离线生成/重试、冻结骰点、刷新恢复、失败分支隔离与取消落盘；Pinix mobile:check/build/sync通过。未做APK/真机或真实模型质量验收。本批体验/跑团已不再保留Host业务副本；SQLite派生目录应用接线仍未启用，属于后续平台工作。Next未改，未推送/部署或重启用户服务。

更新时间：2026-12-24

## 当前基线

- 2026-12-24 漫画移动端组合验证，Codex / feat/comic-mobile-core-052。在 d679ff9（Core 0.52）上保留 A 组工作，接入从正文选段到两格重开的流程。全量 20 文件 200 例、浏览器 85/85、移动检查 22/22、同步、调试构建和签名校验通过。Android 15 模拟器 28/28。模型用离线响应，物理设备、真实渠道及媒体文件回执待验。见[集成记录与界面对照](./agent-runs/2026-12-24-comic-052.md)。

- 2026-12-22 漫画单页改编、恢复与重试，Codex / `feat/comic-mobile-workbench`。手机可预览和挑选镜头、横滑切格、回到上次编辑位置，主库缺失的图片可尝试从可校验副本写回。浏览器 85/85，另验 10 页 50 格。Android 15 模拟器三轮 28/28，另从首页验证选段到两格重开。全量 20 文件 200 例、移动检查 22/22、同步、调试构建和签名校验通过。使用离线响应，调试包未配置实际文本服务。真实渠道、真机与 A 组文件回执待验。见[本轮记录](./agent-runs/2026-12-22-comic-resume.md)。

- 2026-12-15 漫画手机工作台，Codex / `feat/comic-mobile-workbench`。从正文选段到做漫画、新建两格、制作和重开已用合成书稿与离线渠道验证。最终调试包在 Android 15 独立模拟器三轮 24/24，保留测试数据另验 8/8，浏览器三轮 225/225。手机基础检查 22/22，全量复测 20 文件 200 例通过，构建与同步成功。修正跨段定位、素材范围、刷新选择与图片模型偏好。原 WebView 主库强停后仍可能缺图，新增可校验缓存和缺图重读。A 组文件回执、真实模型与物理设备尚待验证。见[调研和回归记录](./agent-runs/2026-12-15-comic-phone.md)。

- 2026-12-10 模拟器验收（Codex / `feat/comic-mobile-workbench`）：已准备JDK21/SDK36/模拟器并构建debug APK，实际安装到Android15/API35、WebView124。修正模型弹窗的手机缩放、44px触控及原生返回；原生三轮19/19 exit0，覆盖两格、后台/强停重开、未知结果、仅补保存、软键盘、深浅主题及横屏，截图已查看。`verify:full` exit0（20文件200例）；`verify:mobile`与`mobile:sync` exit0；APK构建exit0；修正后浏览器三轮204/204 exit0。模拟器已关闭，开发预览已恢复。夹具仅证明请求与WebView工作区恢复，A组原生媒体回执、中文IME组合态、物理真机与真实渠道仍未验。详见LOG与[测试记录](./agent-runs/2026-12-10-comic-virtual-tests.md)。

- 本轮继续优化已实施（Codex / `feat/comic-mobile-workbench`）：完成阶段状态一致、大图比较后显式选用、浏览器保存/失败重试、等待时长/停止等待及页面命名复制与序列排序。沿用Core媒体归档恢复与唯一数据owner，补齐切格重挂载后的请求状态、输入保护和晚返回归属。组合验证均exit0：`verify:full`（20文件200例，单线程，含lint/Web/docs/架构/diff）、漫画浏览器68/68、`verify:mobile`（检查22/22和移动构建）、`mobile:sync`（移动构建和5插件同步）；320/390、横屏及深浅主题已查看截图，用户体验待确认。原生媒体持久化仍依赖A组，真机/真实渠道仍未验；后续APK与模拟器结果见本轮验收。详见LOG。

- 2026-12-10 Codex：`feat/comic-mobile-workbench`，基线 `d4ab838`。根据用户反馈完成漫画手机UI重设计并评估：单行页头、底部页目录/整页预览/分格编辑、缩略图选格及画面/制作/文字/页面设置分区，整页点格直达编辑，版式工具显式展开。手机补偿全局缩放，实测44px触控；默认85%缩放的390px首屏可见输入、生成与当前图。组合验证均exit0：`verify:full` 20文件200例（2线程）、漫画浏览器50/50、`mobile:check` 22/22、`mobile:sync`含移动构建/5插件同步。新截图已检查深浅主题、320/390竖屏与844横屏，用户体验待用户确认。原Core/存储owner继续复用；真机、真实渠道及A组原生媒体保存联调仍未验；后续APK与模拟器结果见本轮验收。详见LOG。

- 本轮任务已实施：与 Web 相同的 `core:dev/restore/status/update` 命令已接，说明见[Core开发与更新](./engineering/core-development.md)。两端隔离工作流及Vite源码读取通过；实际Core0.16固定包更新/源码导入/恢复通过；本端verify:full exit0（20文件200例）、mobile:check 22/22、定向lint exit0。不改原生/业务存储，固定依赖仍0.16，未推送或重启服务。

- 仓库：`/home/recoletas/Pinax`
- 基线主线：`main`（Pinix 单根提交主线，不跟踪 Pinax 上游分支）
- 当前工作分支：`chore/android-trim-tooling`（与 `origin` 同步；PR 尚未创建/合并）
- 上游：`pinax-upstream` → `https://github.com/Recoletas/Pinax.git`
- 推送远端：`origin` → `git@github.com:Recoletas/pinix.git`
- 继承提交：`c70c3b4ae21ab4aa537227b73e2b20c2aa02824e`
- 当前写锁：集成维护者；本轮文档整理只改当前状态、计划、架构/复用/验证和团队入口，不改业务代码与平台合同
- 当前任务：集成维护者；上游优化同步、Android seam、桌面工具精简和文档收敛已提交为 `7d432b7` 并推送 `origin/chore/android-trim-tooling`；等待 PR review/合并。后续新工作从最新 `main` 单独开分支。
- 禁止：向 `pinax-upstream` push；改写 `origin`、部署、付费调用、换许可证或商店发布均需维护者明确处理
- 历史策略：按维护者决定，Pinix `main` 从单一根提交开始；上游来源通过固定 SHA、许可、通知和复用台账追踪

## 已实施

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

| 项目 | 状态 |
|---|---|
| 2026-09-23 `npm run verify:full` | 通过；20/20 文件、200/200 用例，Web 与文档构建、架构体积/结构门禁通过 |
| 2026-09-23 `mobile:check` / `mobile:sync` | 通过；22/22 检查，5 个原生插件同步 |
| 原生快照合同 | 通过；双槽最新 revision 恢复断言并入既有测试（Vitest） |
| 无 Key 作者 / 工作区备份 smoke | 通过；合成数据浏览器流程；不代表设备原生写盘 |
| 上下文/流式/恢复 fixture | 合同通过；context 6/6，SSE/tool/error 与 abort/late-result |
| UI 自动审计 | 历史记录：55 截图、0 console、0 scenario；20 个继承 a11y 告警未修 |
| APK build | 2026-12-10 Windows/JDK21/SDK36构建debug APK通过；SHA256见本轮模拟器测试记录 |
| Android 模拟器 | 2026-12-10 Android15/API35、WebView124，三轮19/19；不等于物理真机或原生媒体文件回执 |
| Android 真机、中文 IME、系统强杀 | 未测：无设备环境 |
| 真实模型移动链 | 未测：本轮未读取 Key、未调用付费渠道 |

## 最高风险

1. 双槽快照已接正文关键确认点，但世界书和所有旧调用者尚未逐一提升为显式异步提交回执；大体量二进制媒体与密钥配置有意排除，不能宣传完整原生事务或全量媒体恢复。
2. Capacitor WebView 对 Tiptap 的中文组合输入、长按、键盘和系统返回仍需真机验证。
3. API origin 已统一主要调用面，仍需在后续新增 endpoint 时由 `mobile-platform-workflow` 门禁防止回流相对地址。
4. 本机JDK21/SDK工具链与debug构建已验证，其他机器仍需按指南准备；正式品牌、签名和团队授权待落实，origin已关联Pinix。
5. UI audit 的既有告警：散文页五档宽度各 1 个裁切；漫画、结构化设定、地图空态五档宽度键盘不可达。它们不是本轮新增，但属于移动打磨待办。
6. 2026-09-16 全量验证首次出现世界书草稿切换断言失败（origin/geography），未改代码复跑通过；间歇原因待单独定位，详见 LOG。

## 下一步领取

- M1 编辑体验：真实 Android 中文 IME、长章、前后台和焦点回位，修至少一个实测问题。
- M2 资料联动：正文→人物/设定编辑→返回原选区；验证设定保存的 durable 状态。
- M3 AI 呈现：手机本次参考/来源/候选审阅与迟到结果，不另造 loop。
- M4 平台质量（下一优先）：debug APK与Android模拟器已验，下一步连接物理设备，按验收模板实测中文IME、前后台、强停、备份及原生媒体回执；逐级记录证据，不跳级宣称通过。
- M5 产品横评：作家助手、纯纯写作、Novelist 使用同一合成稿件记录步骤和失败。
