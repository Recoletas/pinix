# Pinax Mobile 状态

2026-11-06：Core0.13.0（fc5fb44）已完成本轮约定的迁移前置本地实现：Next主入口与Web/Pinix运行器共用Pi原生会话装配，旧手写循环只保留兼容入口；媒体/图片历史/素材规则与二进制端口共享，浏览器与文件Host实际接入。三端同包，来源SHA与安装源码逐文件一致。Web verify:full exit0（30/290）、Pinix verify:full exit0（20/200）、Next verify:next exit0（820内核/238界面，含原生Pi脚本供应商及打包模块执行）；Core85例/162模块导入、静态检查、隔离npm消费通过。两端真实浏览器媒体IDB/PNG解码/FileReader/刷新/备份回填通过；Pinix移动构建/Android同步通过。未调用付费模型、未验APK/Android真机或真实供应商长期质量；未推送部署、未重启用户服务。临时5307/5308已停，隔离浏览器fixture随profile清理。本批不改写作提示词，不把平台差异伪装成相同能力。

更新时间：2026-09-23

## 当前基线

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
| APK build | 未测：WSL 无 Java；Windows PATH 为 Java 8 JRE；已检查位置未发现可用 JDK 21 / Android SDK |
| Android 真机、中文 IME、系统强杀 | 未测：无设备环境 |
| 真实模型移动链 | 未测：本轮未读取 Key、未调用付费渠道 |

## 最高风险

1. 双槽快照已接正文关键确认点，但世界书和所有旧调用者尚未逐一提升为显式异步提交回执；大体量二进制媒体与密钥配置有意排除，不能宣传完整原生事务或全量媒体恢复。
2. Capacitor WebView 对 Tiptap 的中文组合输入、长按、键盘和系统返回仍需真机验证。
3. API origin 已统一主要调用面，仍需在后续新增 endpoint 时由 `mobile-platform-workflow` 门禁防止回流相对地址。
4. Android 包名、品牌、JDK 21/SDK 工具链、签名和团队授权待落实；origin 已关联 Pinix。
5. UI audit 的既有告警：散文页五档宽度各 1 个裁切；漫画、结构化设定、地图空态五档宽度键盘不可达。它们不是本轮新增，但属于移动打磨待办。
6. 2026-09-16 全量验证首次出现世界书草稿切换断言失败（origin/geography），未改代码复跑通过；间歇原因待单独定位，详见 LOG。

## 下一步领取

- M1 编辑体验：真实 Android 中文 IME、长章、前后台和焦点回位，修至少一个实测问题。
- M2 资料联动：正文→人物/设定编辑→返回原选区；验证设定保存的 durable 状态。
- M3 AI 呈现：手机本次参考/来源/候选审阅与迟到结果，不另造 loop。
- M4 平台质量（下一优先）：在同一 OS 配好 JDK 21 + Android SDK 36 → 构建 debug APK → 安装一台设备 → 按验收模板测恢复、中文 IME、前后台及备份；逐级记录证据，不跳级宣称通过。
- M5 产品横评：作家助手、纯纯写作、Novelist 使用同一合成稿件记录步骤和失败。
