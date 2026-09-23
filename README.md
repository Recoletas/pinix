# Pinix · Pinax Mobile

组员从 [上手指南](docs/getting-started.md) 开始：克隆 → Web 写作 → Windows/WSL Android 工具链 → APK → 真机验收 → 第一个 PR。其他资料见[文档导航](docs/README.md)。

Pinax Mobile 是从 [Pinax](https://github.com/Recoletas/Pinax) 独立出来的移动优先长篇创作工作台。它不是 AI 聊天套壳或桌面查看器：不登录、不配置模型时仍可组织作品、编辑正文与资料、保存、备份和导出；启用 AI 后沿用 Pinax 的上下文编译、工具授权、冻结会话、可编辑候选和作者确认采用链路。

当前工程代号和包名是开发占位：`Pinax` / `dev.pinax.mobile`。正式品牌、包名和商店身份尚未决定。

## 当前真实状态

- Web：可运行与构建；2026-09-23 `verify:full` 通过（20/20 文件、200/200 用例）。
- Android：Capacitor 8 宿主已生成，前端资源本地打包，App/Filesystem/Keyboard/Share/StatusBar 插件已同步。
- 移动适配：原生双槽恢复快照、正文保存/候选采用/备份恢复的 durable flush、集中 API origin、系统返回/前后台/键盘基础生命周期、原生分享导出已接入。
- 未验收：APK 构建和 Android 真机；当前维护环境未具备已验证的 JDK 21/SDK 工具链，Windows 已发现的 Java 8 JRE 不满足编译要求。中文 IME、系统强杀、长章性能和真实模型移动链仍待设备验证。
- iOS、账号同步、付费和商店发布未建立。实验性的地图、漫画、体验、协作等源码仍保留，但不等于移动端已完成产品化。

详见 [当前状态](docs/STATUS.md)、[架构](docs/architecture.md)、[复用台账](docs/reuse-ledger.md) 与 [验证发布](docs/verification-and-release.md)。

2026-09-23 已审阅同步 Pinax `6f96c92` 中适合移动端的写作审阅/续写、资料与记忆、完整工作区备份、英文界面和图片配置优化。最新构建/测试证据见 [STATUS](docs/STATUS.md)；同步不等于 APK 或真机验收。

## 环境

Android 开发使用 Vue + Capacitor。构建 Android 需 JDK 21、Android SDK 36 和仓库 Gradle Wrapper；无需完整 Android Studio，Android Studio 是可选的调试/模拟器入口。Windows 与 WSL 的 JDK、SDK 应在各自系统内配套使用，Java 8 JRE 不能满足当前 Java 21 编译配置。

已移除 Electron/Forge 打包依赖与旧 PM2/Nginx 一键部署配置。Web 预览、后端代理和共享业务内核保留；桌面数据迁移/兼容源码仍用于既有回归，不代表本仓库提供桌面安装包。

- Node `>=22.13.0 <23`（使用 `.nvmrc`）
- npm 10+
- Android 构建另需兼容 Capacitor 8 的 JDK 与 Android SDK；以 `android/variables.gradle` 和 Capacitor 官方文档为准

```bash
# 已安装 Node 22；Linux 使用 nvm 时可先执行 nvm install 和 nvm use
npm ci
npm run doctor
```

无模型 Key 可以启动并使用本地写作能力：

```bash
npm run dev
# 可选，在另一个终端启动 AI/provider 代理
npm run server
```

## Web 与 Android

```bash
# Web 生产构建
npm run build

# 移动资源构建与配置检查
npm run verify:mobile

# 将最新 Web 资源和插件同步到 android/
npm run mobile:sync

# Bash：已配置 JDK 21/Android SDK 后生成 debug APK
npm run mobile:android:debug
```

Windows PowerShell 在 `npm run mobile:sync` 成功后执行 `Push-Location android`、`.\gradlew.bat assembleDebug`、`Pop-Location`。环境变量和设备安装按[上手指南](docs/getting-started.md)对应系统小节执行。

预期 APK：`android/app/build/outputs/apk/debug/app-debug.apk`。构建成功并存在文件才记 APK 通过，安装后完成设备场景才记真机通过。

原生 App 不把远程网页作为入口。AI 服务地址通过构建环境配置：

```bash
VITE_PINAX_API_ORIGIN=https://your-api.example npm run mobile:sync
```

设备上的 `localhost` 是设备自身。使用 HTTPS；`VITE_PINAX_ALLOW_CLEARTEXT=true` 仅放开 JS 地址检查，不会自动放开 Android 原生网络限制，HTTP 调试需平台负责人另配。

## 验证

```bash
npm run verify:full
npm run ci:authoring-smoke
npm run eval:authoring-context-lifecycle
npm run smoke:narrative-stream
npm run smoke:narrative-recovery
npm run verify:mobile
```

后四项中涉及服务或真实 provider 的命令应按 [验证发布说明](docs/verification-and-release.md) 区分 fixture、服务联通和真实模型证据，不擅自使用密钥或消耗额度。

## 数据与隐私

浏览器模式沿用 Pinax 的本地数据 owner。Android 启动前从应用私有目录的校验双槽快照恢复，并在关键保存/采用后等待落盘。该基础层降低 WebView 存储被回收风险，但尚不能替代真机强杀、升级、磁盘满和完整媒体恢复验证。

备份默认排除模型密钥。不要在 issue、日志、截图、fixture 或提交中放私人稿件、Key、完整 localStorage、签名证书或真实账号。

## 协作与来源

本仓库以单一根提交保存移动端初始快照；源码来源基线为 Pinax `c70c3b4ae21ab4aa537227b73e2b20c2aa02824e`，来源与适配分类记录在复用台账中。`pinax-upstream` 只用于读取上游更新，Pinix 的推送远端为 `origin`。

开始贡献前阅读 [CONTRIBUTING.md](CONTRIBUTING.md)、[团队流程](docs/team-workflow.md) 和 `AGENTS.md`。当前许可证仍为仓库中的 PolyForm Noncommercial；本次没有改许可证。商业发布与团队新增贡献的授权需维护者另行确认。
