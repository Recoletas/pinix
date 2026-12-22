# Pinix

![发现、世界档案与夜间阅读](docs/screenshots/pinix-community.png)

在手机上读小说，查看随章节解锁的人物和地图，从原文的某一段开始写自己的版本。作品可以在 Pinax 桌面端选章发布，也能按授权导回独立的作品文件夹。

[阅读与创作](docs/src/community.md) · [环境与验证](docs/community-development.md) · [架构](docs/architecture.md) · [当前状态](docs/STATUS.md) · [复用台账](docs/reuse-ledger.md)

## 本地启动

准备 Node 22.13+、npm 10 和 PostgreSQL 15。首次运行需安装两组依赖。下面的命令在仓库根目录执行。

```bash
npm ci
npm ci --prefix community
cp -n community/.env.example community/.env
```

在 `community/.env` 填写数据库连接和随机生成的 `BETTER_AUTH_SECRET`。数据库必须存在，服务会在首次使用时建立表。参见[本地建库与开发配置](docs/community-development.md)。

```bash
npm run community:seed
npm run build
npm run community:start
```

打开 [本机社区](http://127.0.0.1:5182/)。示例数据只需安装一次。使用已有社区时可跳过示例。开发界面另开终端运行 `npm run dev`，默认通过 5191 代理本机社区。

## Android

需要 JDK 21、Android SDK 36 和 Gradle 8.14.3。应用 ID 为 `dev.pinix.mobile`。未配置服务时可离线试读。调试设备连接本机社区见[设备与构建](docs/community-development.md#android)。

```bash
npm run verify:mobile
npm run mobile:sync
cd android
./gradlew :app:assembleDebug
```

调试包位于 `android/app/build/outputs/apk/debug/app-debug.apk`。

## 开发与验证

- `src/community/` 负责阅读、世界、创作与账户界面。设计基础取自 Pinax F 版，配色和字体映射见 [样式来源](docs/reuse-ledger.md)。
- `community/server/` 负责登录、权限、发布、阅读投影、草稿、治理与文件交换。模型密钥只在服务端配置。
- `npm run verify:full` 覆盖前端测试、差异检查、生产包与文档构建。独立数据库和成品浏览器场景用 `npm run community:browser`。
- Pinix 复用 [Pinax](https://github.com/Recoletas/Pinax) 的共享模块及平台能力。提交来源、许可证与维护边界见[台账](docs/reuse-ledger.md)及 [团队流程](docs/team-workflow.md)。
