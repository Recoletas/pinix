# 验证与发布

社区版优先按[环境与验证](community-development.md)执行，结果见[当前状态](STATUS.md)。以下记录工作区的专项回归。

首次安装与逐条命令见[组员上手指南](./getting-started.md)，提交结果使用[Android 验收模板](./templates/android-acceptance.md)。本页维护验收标准与证据边界。

## 证据等级

每个结论只标一个实际等级：未测、已实施、合同通过、Web 通过、Android sync 通过、APK 构建通过、Android 真机通过、真实模型样本通过。后一级不由前一级自动推出。

## 本地命令

```bash
npm ci
npm run doctor
npm run verify:full
npm run ci:authoring-smoke
npm run eval:authoring-context-lifecycle
npm run smoke:narrative-stream
npm run smoke:narrative-recovery
npm run mobile:check
npm run build:mobile
npm run mobile:sync
npm run mobile:android:debug
```

- `verify:full`：20 文件/200 用例预算、lint delta、Web build、diff check、VitePress build。
- `ci:authoring-smoke`：无 Key 合成作品主路径和隐私边界。
- context/stream/recovery：先看脚本是否需要本地 server/provider；fixture 只证明合同。
- `mobile:check`：本地资源、配置、remote、Android 工程和 skill 链接。
- `build:mobile` / `mobile:sync`：证明 Web 资源可打包和 Android 工程可同步，不证明 APK 或设备行为。
- `mobile:android:debug`：Bash 入口，需 JDK 21/Android SDK；Windows PowerShell 在 mobile:sync 后进入 android 运行 `.\gradlew.bat assembleDebug`。产物应为 `android/app/build/outputs/apk/debug/app-debug.apk`。

当前 CI 检查 Web tests/build、mobile:check、Android sync 和无 Key 浏览器 smoke；没有 Gradle APK 构建任务，不会自动生成可下载 APK。CI 绿色不能代替本地完整门禁、APK 或真机证据。

## 本地与 CI 证据（2026-09-23）

本轮同步后组合验证：`npm run verify:full` exit 0（20/20 files、200/200 tests、lint、Web/docs build、架构体积/结构门禁、diff）；`npm run mobile:check` exit 0（22/22）；`npm run mobile:sync` exit 0（移动 Web build、5 个插件同步）；`npm run ci:authoring-smoke` 与 `npm run ci:workspace-backup-smoke` exit 0。备份 smoke 用合成数据验证 ZIP 导出/清空/恢复/刷新、幂等及 IndexedDB 故障补偿。浏览器合同不证明 Android Filesystem 插件真实落盘。

历史环境核查（2026-09-16）：WSL 的 `JAVA_HOME` 未设置且 PATH 无 `java`；Windows PATH 命中 Java `1.8.0_121` JRE，不满足 JDK 21 编译要求；当时检查的环境目录与默认 SDK 位置未发现可用 JDK 21 / Android SDK。该记录不是对之后环境变更的断言；组员应按自身系统重新检查。APK、真机、中文 IME、系统强杀和真实模型状态仍分别未验证。

无需完整 Android Studio 的路径：在同一操作系统安装 JDK 21、Android SDK Command-line Tools、Platform 36、对应 Build Tools 与 Platform Tools，配置 JAVA_HOME / ANDROID_HOME 后调用仓库 Gradle Wrapper。WSL 使用 Linux 工具链与 `./gradlew`；Windows 使用 Windows 工具链与 `gradlew.bat`，前端也应在对应 checkout 安装依赖后 build/sync，避免混用两套 node_modules 和 SDK 可执行文件。个人安装路径不要提交。

## 真机最小矩阵

### 漫画的重复虚拟测试

`scripts/comics-browser-repeat-check.mjs` 复用漫画浏览器 Gate，每轮创建隔离浏览器和合成书稿，默认连续三轮；设置 `BASE` 指向开发服务，已安装系统Chrome时可显式设置 `PLAYWRIGHT_CHANNEL=chrome`。结果写入 `OUT_DIR` 中的分轮目录和 `repeat-results.json`。其中 S1 至 S9 用合成响应覆盖单页分镜失败、停止等待、选择确认、两格连续生成、编辑位置恢复与窄屏操作。A8 检查缺图写回与并发写入。它只证明浏览器及手机视口合同，不计为 Android 模拟器或设备通过。

`scripts/comics-android-emulator-check.mjs` 连接已安装当前debug APK的独立Android虚拟设备。需显式设置 `COMIC_ANDROID_SERIAL`（`emulator-*`）、`COMIC_ANDROID_AVD`（实际测试AVD名），以及 `ANDROID_HOME` 或 `ADB`；脚本核对虚拟设备身份后，才清空该设备内 `dev.pinax.mobile` 的测试数据。不可对日常使用的数据实例运行。

Android脚本分三轮检查两格归属/后台/强停恢复/系统返回，失败及停止等待/未知结果，WebView媒体保存重试/键盘/横屏/暗色。测试从预置的一页两格开始，书稿、模型配置及图片均为合成夹具；网络只拦截测试域名，不调用真实模型。重开校验两格完整图片、解码尺寸、顺序和引用。额外只移除两张合成图的 IndexedDB 内容，强停重开检查 Android 缓存回读和主库字节，注入写回事务中断并重试，再模拟第一格缺少缓存索引，核对界面提示、重新读取、第二格内容和渠道请求计数。此测试不能证明 A 组原生媒体文件保存回执。截图等待WebView布局与原生绘制稳定后采集；每次建议使用新的输出目录。正文选段收素材、系统文件选择器、中文输入法组合态及真实设备另验。

| 场景 | 通过条件 |
|---|---|
| 无 Key/断网 | 作品、正文、资料、保存、备份/导出可用；AI 错误不拖垮输入 |
| 中文 IME | 组合输入不断字、不重复、不跳光标；AI 流不抢焦点 |
| 参照往返 | 查/改资料后回到原书、章、单元、选区和可解释滚动位置 |
| 切书/切章生成 | 迟到结果不写新目标；候选状态清楚 |
| 来源变化 | 采用前 revision 复核，旧候选不静默进入正文 |
| 范围授权 | 排除资料不能经工具旁路返回；未来参考不冒充已发生事实 |
| 保存失败/重复采用 | 明确未保存；重试不重复插入或副作用 |
| 前后台/强杀/升级 | 已确认保存恢复；待提交按恢复策略；迁移失败不覆盖旧数据 |
| 导入/恢复/导出 | ID/revision/结构兼容；媒体与来源是否包含说明准确 |
| 长篇性能 | 100章/约30万字合成书和长章记录冷启、切章、保存、首反馈 |
| 隐私 | 日志、截图、fixture、备份、诊断无 Key/非必要正文 |

记录设备型号、Android/WebView 版本、构建 SHA、方向、键盘、耗时与失败。缩小桌面浏览器不能代替真机。

## API 与真实模型

原生构建通过 `VITE_PINAX_API_ORIGIN=https://...` 注入 Pinax server 地址。正式只用 HTTPS；开发明文必须显式打开且不得进入发布配置。共享 Key 在 server，客户端日志/备份不回显。真实模型 smoke 需维护者授权、限定次数、使用合成稿并记录 provider/model/请求数；确定性 fixture 明确标注。

## 发布前门槛

1. 正式品牌、唯一包名、版本、图标；Android 签名和可重复升级安装。
2. 许可/第三方通知/团队新增贡献授权明确；当前 PolyForm Noncommercial 未改变。
3. 隐私说明与实际网络请求、第三方模型、权限、日志和训练政策一致。
4. Google Play 当时的 SDK、数据安全、内容、审核和支付规则重新核对；生成 APK 不等于可上架。
5. 若有账号，补项目授权、删除账号、同步冲突和服务端权限；若收费，不限制用户取回作品。
6. 演示用合成作品、失败降级、服务配置和手工验收清单。参赛材料分列既有 Pinax、本期新增和第三方；课程资格向老师/组委会确认。
7. iOS 只有在 macOS/Xcode 环境真实生成、签名和验证后建立状态；届时重新核对 Apple Review Guidelines。

当前 Android manifest 禁用系统自动备份，避免未经产品级加密/披露就把稿件和应用私有恢复快照带入云备份；未来若开放系统备份，必须先定义排除 Key、恢复兼容与用户说明。`*.jks`/`*.keystore` 被 Android `.gitignore` 明确排除。
