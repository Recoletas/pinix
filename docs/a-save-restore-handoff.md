# A 方向交接：保存、恢复与文件能力

更新：2026-12-14。范围：正文/设定/资料/备份在 Android 与 Web 的保存确认、失败处理与恢复。
本文是 A 方向当前事实与接口说明；`docs/STATUS.md` 仍由集成维护者写锁管理，未改动。

## 状态摘要

- 三个首批验收场景（输入路径）已在 Android 16（API 36）模拟器和 Redmi K70（Android 16）真机上通过。
- 候选采用失败路径已用本地 mock 和真实 DeepSeek（`deepseek-flash`，文本渠道）自动验证。
- 已修复三个缺陷：ZIP 备份不落盘、世界书保存无 durable 回执、备份遗漏 `worldbooks_index`；顺带修正 DeepSeek 默认模型名（`deepseek-v4-flash` 不存在）。
- 2026-12-14 补齐：高级世界书编辑器（条目/基础设定/分组/导入/维护候选）、地点目录、资料追加与移除、创建流程 JSON/基调确认均等待原生持久化回执并在失败时提示；Ghost 采用的陈旧提示已修复（关闭状态生图抽屉不再在隐藏 DOM 渲染告警）。真实 DeepSeek Ghost 复验 `alerts=[] adopted=true`。
- 未覆盖：媒体引用恢复（需 C 接口）。DeepSeek 兼容已修复：四项探测全绿，结构化设定与 Ghost 生成/采用均已在 UI 验证。
- 上游偶发不稳定（2026-12-14 复验）：`deepseek-flash` 探测首次文本/工具/往返三项失败、重试全绿；Ghost 偶发返回长度上限导致需要重试；结构化模式探测结果为 `native-json-schema`（旧记录为 `json-object`）。
- `verify:full` 在 WSL ext4 快照上 20/20 文件、200/200 用例、exit 0 通过；在 `/mnt/e` 上仍会因 9p/NTFS 超时。

## 已实现

1. 设定/角色/世界书保存接入 durable 回执
   - `src/pages/Authoring.vue` 的创建、更新、删除路径统一调用 `confirmSettingDurability`。
   - 实现在 `src/composables/useSettingDurability.js`：等待 `flushNativeStorageMirror()`；失败时提示一次（节流），成功后续失败可再次提示。
2. Android 工作区 ZIP 导出走原生文件通道
   - `src/platform/files/mobileDocumentFiles.js` 新增 `exportBinaryDocument`（base64 → Filesystem Cache → Share）。
   - `src/utils/download.js` 新增 `downloadBinaryFile`：原生走 Filesystem，Web 保持 Blob 下载。
   - `src/services/storage/workspaceBackupBundle.js` 的 `triggerZipDownload` 改为异步并在失败时抛错。
3. 备份完整性与旧包兼容
   - `src/utils/backupExport.js` 将 `worldbooks_index` 纳入备份键。
   - 恢复后调用 `repairWorldbookIndex`：索引缺失、过期或与本地世界书不一致时，从 `worldbook_wb_*` 重建，并修复失效的 `active_worldbook_id`。
4. DeepSeek 思考模式兼容
   - 探测：思考模型文本/工具预算提高到 256/512；指定函数名的 `tool_choice` 被上游拒绝时回退到 `auto`；回程请求显式要求 `PROBE_OK`。
   - 结构化：`json-object` 降级时把 schema 放进提示词，禁止额外字段；思考模型的结构化预算下限 4000。
   - 结果：`deepseek-flash` 与 `deepseek-v4-pro` 的文本/工具/往返/结构化四项探测全部通过（结构化模式 `json-object`）。
   - 叙事工具回合在请求未声明 `timeoutMs` 时会被当成 0ms，导致 Ghost/推演立即超时；`toolCallingProviderAdapter` 现在使用 120s 默认值。
5. 高级世界书编辑器、地点目录与资料来源的持久化确认（2026-12-14）
   - `src/composables/useSettingDurability.js` 抽出 `confirmSettingPersistence` 与 `settingDurabilityFailureMessage`，复用现有失败文案与 `flushNativeStorageMirror`。
   - `src/pages/WorldBookEditor.vue`：条目增删改、批量修改/删除、世界书基础设定创建/保存/删除、分组变更、维护候选采纳、SillyTavern 导入均在写入后等待原生回执；失败在页面顶部 `data-test="durability-notice"` 提示。
   - `src/components/worldbook/PlaceCatalog.vue`：地点保存/删除/采纳草稿等待回执，失败通过 `place-feedback` 提示。
   - `src/pages/WorldbookCreationWorkspace.vue`：资料追加、JSON 导入、基调创建确认在完成写入后等待回执；失败抛错并保留当前创建页，可重试。
   - `src/components/worldbook/WorldbookSourcesPanel.vue`：移除资料等待回执并提示失败。
6. Ghost 采用陈旧提示修复（2026-12-14）
   - `src/components/authoring/AuthoringIllustratorDrawer.vue` 的"来源已更新/正文或设定已更新…不能插入原章节"告警仅在生图抽屉打开（`open`）时渲染，关闭抽屉不再在隐藏 DOM 发出 `role="alert"`；真实 DeepSeek `ghost-adopt` 复验 `alerts=[] adopted=true`。

## 数据覆盖矩阵

| 数据 | 主要键/介质 | 双槽快照 | JSON 备份 | ZIP 备份 | 本轮验收 |
|---|---|---|---|---|---|
| 正文与章节 | `writing_books` (localStorage) | 是 | 是 | 是 | 设备通过 |
| 世界书条目 | `worldbook_wb_*` | 是 | 是 | 是 | 设备通过 |
| 世界书索引 | `worldbooks_index` | 是 | 是（已修复） | 是（已修复） | 设备通过 |
| 恢复稿 | `writing_recovery_drafts_v1` | 是 | 是 | 是 | 设备通过（存在性） |
| 参考资料引用 | 世界书 `sourceDocuments` + IndexedDB | 是（localStorage 部分） | 是 | ZIP 含 source archive | 导入与重开通过；跨设备恢复仅预览级验证 |
| 媒体资产 | `media_assets_v1`、`comic_pages_v1` | 否（排除） | 是（元数据） | ZIP 含 media 域，依赖本地原件 | 未验收 |
| 模型密钥 | `apiSettings` 等 | 否（排除） | 否 | 否 | 按设计排除 |

## 接口说明

### 给 B（移动写作与助手体验）

- 正文保存状态：`已保存 / Save failed`。失败时正文保留在编辑器，提供 `Retry saving` 与 `Export current text`；恢复稿键为 `writing_recovery_drafts_v1`。
- 设定/角色/世界书：保存失败时提示"已写入当前工作区，但设备持久化失败"；内容保留，后续写入或切后台会再次触发 flush。
- 不要自建第二套存储或状态；消费现有回执与恢复稿。

### 给 C（漫画与媒体）

- `media_assets_v1`、`comic_pages_v1` 不在双槽快照恢复范围，不能承诺原生事务级恢复。
- ZIP 备份包含 media 域，但清单会列出 `missingBinaryIds`；导出依赖本地原件。
- 引用恢复需要 C 提供 `binaryId ↔ 页面/镜头/分镜` 的映射；A 侧目前只验证了 JSON/ZIP 导出与分享通道。
- 原生导出统一为 Filesystem Cache + Share，不再使用 Blob 下载。

## 已知缺口

1. Ghost/结构化能力已具备：结构化设定 UI 用真实 DeepSeek 生成候选并落盘；Ghost/推演 UI 生成草稿，采用后正文增长并写入 `writing_books`。2026-12-14 修复：陈旧告警来自关闭状态下的生图抽屉隐藏 DOM（`AuthoringIllustratorDrawer.vue`），现仅在 `open` 时渲染；真实渠道 smoke 复验 `alerts=[] adopted=true`。
2. `verify:full` 在 `/mnt/e`（9p/NTFS）有 4 个 5s 超时；同一提交的源码快照放到 WSL ext4 后 20/20 文件、200/200 用例、exit 0 通过，确认是文件系统环境问题。
3. 修复前导出的备份缺 `worldbooks_index`；本次恢复会兜底重建，但其它新增键仍以最新备份为准。
4. 是否切换默认存储不在本轮范围。

## 验证记录

- `npm run mobile:check`：22/22
- `backupExport`：3/3；`authoringWorldbookBinding`：单独 24/24
- `npm run lint:delta`：0 error（2 条基线 warning）
- `vite build`、`architecture:build-size`、`architecture:check`、`git diff --check`、`docs:build`：全部 exit 0
- 设备（Android 16 模拟器）：两章 + 设定经切后台/强杀一致；只读快照注入 EACCES 后出现失败提示、重试不重复；新 ZIP 含索引；清空后恢复新/旧 ZIP 均可重新打开，旧包索引自动重建
- 真机（Redmi K70，Android 16）：两章 + 设定经切后台/强杀一致；只读快照编辑正文出现"保存失败/重试保存"，恢复后重试成功、重开仅一份；编辑设定出现"设备持久化失败"提示，恢复权限后 slot-b rev21 落盘；ZIP 导出 5594 字节、12 条目且含 `worldbooks_index`；恢复预览 12 项相同，确认后重开仍为 2 章。安装注意：MIUI 开启"USB 安装"和"USB 调试（安全设置）"后 `adb install` 仍报 `INSTALL_FAILED_USER_RESTRICTED`，使用 `adb push` 到 `/data/local/tmp` 后 `pm install -r -t` 成功
- 候选失败路径（mock 渠道，Web + Playwright，2026-11-28）：导入合成稿 → 选中正文 → 批注 → 改写候选 → 注入 `writing_books` 写失败 → 采用。结果：出现"保存失败"提示、候选保留，恢复后重试采用一次，刷新后替换文本仅出现一次（`RESULT failureVisible=true candidatePreserved=true replacementOccurrences=1`）
- 候选失败路径（真实 DeepSeek `deepseek-flash`，同一脚本）：同样出现失败提示、候选保留；恢复后重试保存成功（"已保存"），刷新后正文仍为模型生成的同一句、无重复。探测结果：该渠道文本可用，工具调用/结构化设定不可用
- `verify:full`：在 `/mnt/e` 上因 9p/NTFS 有 4 个 5s 超时；同一提交快照（`git archive` → WSL ext4，`npm ci`）上 `20/20 files / 200/200 tests / EXIT=0`，构建、架构、diff、文档全部通过
- DeepSeek 兼容（真实 key，patched server）：`deepseek-flash` 与 `deepseek-v4-pro` 均返回"文本可用；工具调用可用；工具结果往返可用；结构化设定可用（json-object）"；`agentContracts` 3/3
- 结构化设定 UI（真实 DeepSeek，Web + Playwright）：AI 补全生成候选"雾港灯塔·世界起源"（197 字），采用后写入 `worldbook_wb_*`，无页面错误
- Ghost/推演 UI（真实 DeepSeek，Web + Playwright）：修复 0ms 默认超时后，生成 271 字、9 段推演草稿；点击"采用编辑稿"后正文 51→623 字、`writing_books` 落盘 612 字。陈旧提示同时出现但未阻止插入，文案需修正
- 2026-12-14 复验（ext4）：`npm run verify:full` exit 0（20/20 文件、200/200 用例），`npm run mobile:check` 22/22；`npm run build:mobile`、`cap-sync`、`assembleDebug`（Gradle 8.14.3 本地缓存）均 exit 0
- 2026-12-14 设备（Android 16 模拟器，新 APK）：只读双槽下高级世界书编辑器保存条目出现 `data-test="durability-notice"`（"设定 is in the current workspace, but saving it to this device failed..."）；地点保存反馈同样提示；恢复权限后保存成功（"Place saved."）、提示清除，槽位 rev 28/29 写入
- 2026-12-14 真渠道 Ghost smoke（deepseek-flash + patched 后端）：`alerts=[] adopted=true`，草稿插入并落盘（51→279 字，stored 268）；第一次尝试因上游返回长度上限失败，重试通过
- 2026-12-14 真渠道能力探测：`deepseek-v4-pro` 四项全通过；`deepseek-flash` 第一次探测文本/工具/往返未通过、重试四项全通过；两者结构化模式均为 `native-json-schema`

## 变更文件

- `src/composables/useSettingDurability.js`（新增）
- `src/pages/Authoring.vue`
- `src/i18n/en.json`
- `src/components/worldbook/PlaceCatalog.vue`
- `src/components/worldbook/WorldbookSourcesPanel.vue`
- `src/pages/WorldBookEditor.vue`
- `src/pages/WorldbookCreationWorkspace.vue`
- `src/components/authoring/AuthoringIllustratorDrawer.vue`
- `src/__tests__/backupExport.test.js`
- `src/__tests__/uiControlContract.test.js`
- `src/platform/files/mobileDocumentFiles.js`
- `src/utils/download.js`
- `src/utils/backupExport.js`
- `src/services/storage/workspaceBackupBundle.js`
- `server/services/providers/narrativeCapabilityProbe.js`
- `server/services/providers/structuredOutputAdapter.js`
- `server/services/structuredGenerationRunner.js`
- `server/services/toolCallingProviderAdapter.js`