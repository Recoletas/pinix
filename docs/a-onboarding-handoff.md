# A 方向交接与上手手册

更新：2026-12-14。面向接手 A 方向（保存、恢复与文件能力）的成员。
目标：照本文操作，能启动项目、打开模拟器、连接真机、复跑验收，并继续开发。

## 0. 当前状态（先看这段）

- A 方向核心验收已完成：正文/设定保存恢复、切后台/强杀重开、失败重试不重复、JSON/ZIP 备份与恢复、旧备份索引兜底、候选改写失败路径、结构化设定、Ghost 生成/采用。2026-12-14 补齐：高级世界书编辑器/地点目录/资料来源保存接入 durable 回执；Ghost 采用的陈旧提示已修复（生图抽屉关闭时不再在隐藏 DOM 输出告警）。
- 已验证环境：WSL 里的 Android 16 模拟器（AVD `pinax_api36`）+ Redmi K70（Android 16）真机。
- `verify:full` 在 WSL ext4 副本上通过（20/20 文件、200/200 用例、exit 0）；在 `/mnt/e` 上会因 9p/NTFS 超时，见第 9 节。
- 代码在 `fix/a-workspace-zip-export` 分支。截至 2026-11-28 快照有 10 个提交，2026-12-14 又追加了高级编辑器/地点/资料持久化与 Ghost 提示修复（以 `git log` 为准），**尚未 push / 开 PR**。
- 后端改动需要重启 `npm run server` 才生效。

## 1. 机器与环境

| 项 | 路径/版本 |
|---|---|
| 仓库（Windows 可见） | `E:\pinax\pinix`，另外 `E:\pinax\Pinax`、`E:\pinax\pinax-core` |
| WSL 原生副本（跑测试用） | `/home/lx200/pinix-ext4` |
| Node / npm（WSL） | v22.23.1 / 10.9.8（仓库 `.nvmrc` 为 22.22.3） |
| JDK 21（Windows） | `E:\pinax\tools\jdk21` |
| Android SDK（Windows） | `E:\pinax\android-sdk`（platform-tools、platforms;android-36、build-tools;36.0.0、emulator、system-images;android-36;google_apis;x86_64） |
| 工具脚本 | `E:\pinax\tools\*.bat`、`*.mjs` |
| 模拟器 AVD | `pinax_api36`（Pixel 7，Android 16 / API 36，x86_64） |
| 测试 APK | `E:\pinax\pinix\android\app\build\outputs\apk\debug\app-debug.apk` |
| 手机 | Redmi K70（23113RKC6C），Android 16；测试应用 `dev.pinax.mobile` |

说明：
- WSL 不是 Android 运行环境；模拟器实际跑在 **Windows** 上，从 WSL 通过 `cmd.exe` 调用 Windows 的 `adb.exe` / `emulator.exe` 控制。
- 不要在 WSL 里另装 Android 模拟器（本机 `/dev/kvm` 不可用）。
- GitHub 已配置 SSH（`~/.ssh/github_ed25519`），`https://github.com/...` 会自动走 SSH。

## 2. 仓库与分支

```sh
cd /mnt/e/pinax/pinix
git branch --show-current   # fix/a-workspace-zip-export
git log --oneline -10
```

分支 A 方向提交（截至 2026-11-28 快照；2026-12-14 追加的提交见 `git log`）：

```
04c1013 docs(a-save-restore): record Ghost adoption behavior
3465ffa fix(providers): default narrative tool-turn timeout
0fbcfa6 fix(providers): support DeepSeek thinking-mode tools and structured output
4997229 docs(a-save-restore): record Redmi K70 device acceptance
11ca04a docs(a-save-restore): record ext4 verify-full pass
d676ef2 docs(a-save-restore): record real DeepSeek candidate smoke
9ad32da fix(text-model): correct DeepSeek default model and show capability details
fbe454b docs(a-save-restore): record mock candidate failure smoke
6e3ae73 fix(storage): export Android workspace ZIP and persist worldbook index
c85d07e fix(authoring): await durable persistence for story bible saves
```

WSL 测试副本与同步：

```sh
cd /home/lx200/pinix-ext4
git fetch /mnt/e/pinax/pinix fix/a-workspace-zip-export
git merge --ff-only FETCH_HEAD
```

## 3. 启动项目

### 3.1 依赖与环境自检

```sh
cd /mnt/e/pinax/pinix
npm ci
npm run doctor
```

`doctor` 会提示未配置模型 key、后端未启动，这些是预期状态，不影响写作/保存/备份。

### 3.2 两种前端启动方式

- **开发模式（Vite）**：`npm run dev` → `http://localhost:5173`
- **类生产模式（Express 同时托管 dist 和 API）**：`npm run server` → `http://localhost:3001`

`server` 会直接使用 `dist/`，前端改动后需要先 `npm run build`（开发调试建议用 `npm run dev`）。

### 3.3 AI 模型配置

- 客户端配置：应用内 `设置 → AI 配置 → 文本模型`。
- DeepSeek 正确模型：**`deepseek-flash`**（默认值已修正；`deepseek-v4-pro` 也可）。旧的 `deepseek-v4-flash` / `deepseek-v4.1-flash` 不存在。
- 服务器内置 MiniMax 才需要 `server/.env` 的 `MINIMAX_API_KEY`；客户端自带 key 的渠道不需要。
- 修改服务端代码后必须**重启** `npm run server`，客户端刷新页面。
- 密钥只放本地配置或 `server/.env`，不要提交、不要截图。

## 4. 打开模拟器并安装 APK

### 4.1 启动

在 Windows 资源管理器双击 `E:\pinax\tools\start-emulator.bat`，或在 WSL：

```sh
cmd.exe /c "E:\pinax\tools\start-emulator.bat"
cmd.exe /c "E:\pinax\android-sdk\emulator\emulator.exe -accel-check"   # 应显示 WHPX usable
cmd.exe /c "E:\pinax\android-sdk\platform-tools\adb.exe devices"       # 等待 emulator-5554 device
```

等待开机：

```sh
adb="E:\pinax\android-sdk\platform-tools\adb.exe"
cmd.exe /c "$adb shell getprop sys.boot_completed"   # 返回 1 即启动完成
```

AVD 已存在（`pinax_api36`）。若被删除，运行 `E:\pinax\tools\create-avd.bat`。

### 4.2 构建与安装

```sh
cd /mnt/e/pinax/pinix
npm run build:mobile
cmd.exe /c "E:\pinax\tools\cap-sync.bat"     # 用 Windows Node 跑 cap sync；npx 在 E: 上可能解析失败
cmd.exe /c "E:\pinax\tools\build-apk.bat"    # 产物：android/app/build/outputs/apk/debug/app-debug.apk

cmd.exe /c "E:\pinax\android-sdk\platform-tools\adb.exe install -r E:\pinax\pinix\android\app\build\outputs\apk\debug\app-debug.apk"
cmd.exe /c "E:\pinax\android-sdk\platform-tools\adb.exe shell am start -n dev.pinax.mobile/.MainActivity"
```

Gradle 下载：本机已缓存 8.14.3。若换机器且 `services.gradle.org` 不可达，可临时把 `android/gradle/wrapper/gradle-wrapper.properties` 的 `distributionUrl` 改为腾讯镜像 `https://mirrors.cloud.tencent.com/gradle/gradle-8.14.3-all.zip`，构建后还原，不要提交镜像改动。

## 5. 数据线连接真机

### 5.1 手机设置（Redmi/HyperOS）

1. 设置 → 我的设备 → 全部参数与信息 → 连点“OS 版本”7 次。
2. 设置 → 更多设置 → 开发者选项，打开：
   - **USB 调试**
   - **USB 调试（安全设置）**（修改权限/模拟点击需要）
   - **通过 USB 安装**
3. 插数据线（需支持数据传输），手机弹窗“允许 USB 调试”→ 勾选“一律允许”。
4. Windows 侧用 `adb devices` 确认：`一串序列号  device`；`unauthorized` 说明弹窗没点。

WSL 直接调用 Windows adb 即可，**不需要 usbipd**：

```sh
ADB="E:\pinax\android-sdk\platform-tools\adb.exe"
cmd.exe /c "$ADB devices -l"
cmd.exe /c "$ADB shell getprop ro.product.model"
```

### 5.2 MIUI 安装限制（已踩坑）

即使打开了“USB 安装”，`adb install` 仍可能报：

```
Failure [INSTALL_FAILED_USER_RESTRICTED: Install canceled by user]
```

可行方式：

```sh
ADB="E:\pinax\android-sdk\platform-tools\adb.exe"
cmd.exe /c "$ADB push E:\pinax\pinix\android\app\build\outputs\apk\debug\app-debug.apk /data/local/tmp/pinax.apk"
cmd.exe /c "$ADB shell pm install -r -t /data/local/tmp/pinax.apk"
```

也可把 APK 推到 `/sdcard/Download` 后在手机文件管理器里手动安装。

### 5.3 截图与卸载

```sh
cmd.exe /c "$ADB exec-out screencap -p > E:\pinax\tools\phone-shot.png"
cmd.exe /c "$ADB uninstall dev.pinax.mobile"   # 测试结束后可选
```

测试应用是独立沙箱，不读写其他应用数据；测试内容为合成稿。

## 6. 验收流程

### 6.1 基线：写两章 + 设定，切后台/强杀

1. 新建作品（或导入合成稿），写第一章。
2. 章节目录 → 新建章，写第二章。
3. 底部“设定”→ 新建一条设定，填写内容。
4. 按 Home 切后台（触发原生快照 flush）。
5. `adb shell am force-stop dev.pinax.mobile`，再启动应用。
6. 预期：两章正文与设定都在，字数一致。

### 6.2 失败注入：保存失败仍可恢复、重试不重复

```sh
ADB="E:\pinax\android-sdk\platform-tools\adb.exe"
# 让双槽快照文件只读，模拟原生写入失败
cmd.exe /c "$ADB shell run-as dev.pinax.mobile chmod 400 files/pinax-state-a.json files/pinax-state-b.json"
```

在应用里继续输入正文，预期：
- 顶部出现“保存失败”，横幅“正文保存失败，你的输入仍保留在稿面”，提供“重试保存/导出当前正文”；
- 恢复权限后点“重试保存”成功；
- 强杀重开后，新内容只出现一次。

```sh
cmd.exe /c "$ADB shell run-as dev.pinax.mobile chmod 600 files/pinax-state-a.json files/pinax-state-b.json"
```

设定/世界书路径同理：只读时编辑设定，会提示“设定已写入当前工作区，但设备持久化失败”；恢复权限后切后台触发 flush。

### 6.3 查看快照（双槽）

```sh
ADB="E:\pinax\android-sdk\platform-tools\adb.exe"
cmd.exe /c "$ADB shell run-as dev.pinax.mobile ls -l files"
cmd.exe /c "$ADB exec-out run-as dev.pinax.mobile cat files/pinax-state-a.json > E:\pinax\tools\slot-a.json"
```

快照是 `{payload, checksum}` 信封，`payload` 内有 `schemaVersion/revision/values`。两个槽 `a/b` 交替写，rev 较大的为最新。二进制文件请用 `exec-out` 拉取，`adb shell cat` 会破坏字节。

### 6.4 备份导出/恢复

- 应用：`备份与恢复` → `导出完整工作区（ZIP）`；原生走 Filesystem Cache + Share，文件在：

```sh
cmd.exe /c "$ADB shell run-as dev.pinax.mobile ls -lt cache/exports"
```

- ZIP 应包含 `local-storage.json`，其中应有 `writing_books` 与 `worldbooks_index`。
- 恢复：把 ZIP 推到 `/sdcard/Download`，应用内 `恢复备份` → 文件选择器 → 选择 ZIP → 确认导入。旧备份缺索引时，恢复逻辑会从 `worldbook_wb_*` 重建索引。

## 7. 自动化脚本（可选）

`E:\pinax\tools\` 下有一次性脚本（不在仓库内）：

| 脚本 | 用途 |
|---|---|
| `candidate-smoke.mjs` | Playwright 跑“候选失败→保留→重试”；默认 mock，`SMOKE_USE_MOCK=0` 时用真实模型 |
| `structured-smoke.mjs` | Playwright 跑“设定 AI 补全”结构化候选并验证落盘 |
| `ghost-adopt.mjs` | Playwright 跑“推演下一段→生成→采用” |
| `model_key.txt` | 本地测试 key（**不要提交**，用完删除） |

真实渠道示例：

```sh
cd /mnt/e/pinax/pinix
node /mnt/e/pinax/tools/structured-smoke.mjs
node /mnt/e/pinax/tools/ghost-adopt.mjs
```

Playwright 浏览器已装在 `~/.cache/ms-playwright`；重装可用 npmmirror：

```sh
PLAYWRIGHT_DOWNLOAD_HOST=https://registry.npmmirror.com/-/binary/playwright npx playwright install --only-shell chromium
```

## 8. 改了哪些文件（按功能）

| 文件 | 作用 | 提交 |
|---|---|---|
| `src/composables/useSettingDurability.js`（新增） | 设定/角色/世界书保存后等待原生 flush；失败提示节流 | c85d07e |
| `src/pages/Authoring.vue` | 创建/更新/删除设定、角色接入 durable 回执 | c85d07e |
| `src/i18n/en.json` | 新增持久化失败提示文案 | c85d07e |
| `src/platform/files/mobileDocumentFiles.js` | 新增 `exportBinaryDocument`，原生走 Filesystem Cache + Share | 6e3ae73 |
| `src/utils/download.js` | 新增 `downloadBinaryFile`（原生/Web 分流） | 6e3ae73 |
| `src/services/storage/workspaceBackupBundle.js` | ZIP 导出改为原生通道；恢复结果带索引修复状态 | 6e3ae73 |
| `src/utils/backupExport.js` | 备份纳入 `worldbooks_index`；恢复后 `repairWorldbookIndex` 重建/修复索引 | 6e3ae73 |
| `src/services/textProviderConfigStore.js` | DeepSeek 默认模型改为 `deepseek-flash` | 9ad32da |
| `src/components/text/TextModelPicker.vue` | 连通性成功时保留能力明细，不再只显示“连接成功” | 9ad32da |
| `docs/user-manual/07-settings.md` | 同步 DeepSeek 默认模型名 | 9ad32da |
| `server/services/providers/narrativeCapabilityProbe.js` | 思考模型文本/工具预算；拒绝指定 tool_choice 时回退 auto；回程要求 PROBE_OK | 0fbcfa6 |
| `server/services/providers/structuredOutputAdapter.js` | `json-object` 降级时把 schema 放进提示词 | 0fbcfa6 |
| `server/services/structuredGenerationRunner.js` | 思考模型结构化预算下限 4000 | 0fbcfa6 |
| `server/services/toolCallingProviderAdapter.js` | 叙事工具回合未声明超时时默认 120s（原为 0ms 立即超时） | 3465ffa |
| `src/pages/WorldBookEditor.vue` | 高级世界书编辑器写入后等待 durable 回执，失败页面顶部提示 | 2026-12-14 |
| `src/pages/WorldbookCreationWorkspace.vue` | 资料追加/JSON 导入/基调确认写入后等待回执，失败保留当前页可重试 | 2026-12-14 |
| `src/components/worldbook/PlaceCatalog.vue` | 地点保存/删除/采纳草稿等待回执，失败经 `place-feedback` 提示 | 2026-12-14 |
| `src/components/worldbook/WorldbookSourcesPanel.vue` | 移除资料等待回执并提示失败 | 2026-12-14 |
| `src/components/authoring/AuthoringIllustratorDrawer.vue` | 陈旧告警仅在生图抽屉 `open` 时渲染，修复 Ghost 采用时的误报 | 2026-12-14 |
| `src/__tests__/backupExport.test.js` | 并入 `confirmSettingPersistence` 失败文案与 `createSettingDurabilityConfirmer` 节流断言 | 2026-12-14 |
| `src/__tests__/uiControlContract.test.js` | 并入生图 stale 告警可见性门禁与高级编辑器 durability 断言 | 2026-12-14 |
| `docs/a-save-restore-handoff.md` | A 方向事实、接口与验证记录 | 多次 |

数据键（理解恢复行为用）：

- `writing_books`：作品与章节正文
- `worldbook_wb_*`：世界书条目；`worldbooks_index`：世界书索引
- `writing_recovery_drafts_v1`：恢复稿
- `text_model_configs` / 模型 key：secret-config，**不进备份、不进快照**
- 媒体 `media_assets_v1`、`comic_pages_v1`：**不在双槽快照恢复范围**

## 9. 已知问题与限制

1. **`verify:full` 在 `/mnt/e` 超时**：9p/NTFS 上 4 个组件测试 5s 超时；在 ext4 副本上 20/20、200/200、exit 0。跑完整验证请用 `~/pinix-ext4`。
2. **Ghost 采用提示不一致（已修复 2026-12-14）**：陈旧告警来自关闭状态生图抽屉的隐藏 DOM，现仅在抽屉打开时渲染；真实渠道 smoke 复验 `alerts=[] adopted=true`。Ghost 生成仍可能遇到上游返回长度上限，重试即可。
3. **DeepSeek 思考模式**：只支持 `tool_choice:"auto"`，强制指定函数名会 400；相关兼容已修，但改服务端后必须重启后端。
4. **MIUI 安装限制**：`adb install` 可能被拒，使用 `/data/local/tmp` + `pm install`。
5. **媒体引用恢复未覆盖**：需要 C 提供 `binaryId ↔ 页面/镜头/分镜` 映射。
6. **未 push / 未开 PR / STATUS 未更新**：STATUS 处于维护者写锁。
7. `model_key.txt` 与 `E:\pinax\tools\phone-*.png` 是本地测试产物，不要提交；截图中可能含个人界面，注意隐私。

## 10. 接手第一小时建议

1. `cd /mnt/e/pinax/pinix && git status` 确认分支与工作区。
2. `npm ci && npm run doctor`，启动 `npm run server`（3001）或 `npm run dev`（5173）。
3. 在 ext4 副本跑一次 `npm run verify:full`，确认基线绿色。
4. 启动模拟器，安装 APK，按第 6 节跑一遍基线 + 失败注入。
5. 需要真机时按第 5 节连接，使用 `/data/local/tmp` 安装。
6. 继续开发前先读 `docs/a-save-restore-handoff.md` 与 `docs/STATUS.md`（STATUS 写入需维护者解锁）。
7. 准备 push/PR 时先确认 fork 或 collaborator 权限，PR 会自动跑 CI。