# 团队协作流程

## 第一次上手

1. 按[上手指南](./getting-started.md)克隆 Pinix、安装 Node 22 并完成无 Key 写作验收；需要 Android 时选对应系统工具链。
2. 阅读 `docs/STATUS.md`、`docs/architecture.md`、`docs/reuse-ledger.md` 和 `AGENTS.md`。
3. 从 `main` 建 `feat/<scope>-<task>` 或 `fix/<scope>-<task>`；在 STATUS 登记 owner、分支/worktree、写入文件、依赖和接口影响。
4. 先找到上游实现、数据 owner 和适用 skill，再写代码。无 Android SDK 也可完成 Web/合同切片，但不得标真机通过。

## 责任域与首批任务

| 责任 | 写入范围 | 首个可领取任务 | 验收 |
|---|---|---|---|
| 集成维护者 | 核心合同、lockfile、router、API、storage、Capacitor | 配置 SDK/签名占位，审查原生持久化接口 | 完整门禁+关键 owner review |
| 移动编辑 | writing editor、authoring 移动交互/CSS | 真机中文 IME/焦点回位，修一个实测问题 | 视频/截图+设备记录+回归 |
| 作品资料 | worldbook/outline/ideas 与往返 UI | 正文→改资料→返回选区并 durable 保存 | 真实点击旅程+错库保护 |
| AI 呈现 | context/reference/candidate/rehearsal UI | 手机候选审阅与本次参考，不新建 loop | harness 合同+迟到/取消 |
| 平台质量 | `src/platform`, Android, scripts, CI | debug APK、重启恢复、导入导出 | APK 路径+真机矩阵 |

人少可兼任，人多再拆；每人都提交实现、验证和交接，核心存储/harness 必须由维护者复核。

## Issue / PR / Commit

Issue 必须写：作者任务、范围与不做项、依赖、入口、读写数据、验收、负责人。一个 PR 是一个可运行切片，不把基线迁入、平台适配和多个 UI 重写压成不可审查提交。

Commit：`<type>(<scope>): <subject>`。Pinix 已经维护者授权以单根快照起步，上游来源由复用台账固定 SHA、许可和通知追踪；后续保留真实作者身份，不擅自强推或改写公共历史。

PR 必须说明：

- 作者问题与入口；复用路径和新增差异；
- 唯一数据 owner、临时/正式写入、协议/迁移影响；
- 实跑命令、退出码、截图/设备、未测范围；
- 回滚方式与已知限制；
- 合成数据且无私人正文、Key、dump、证书。

共享高冲突文件（lockfile、router、shared contract、API origin、storage、Capacitor config）先由维护者协调。新增依赖说明必要性、维护状态、Node/Android 兼容、许可和包体，不重复引入编辑器、状态库、AI SDK 或存储层。

## Review 与合并

作者先自查，另一成员/维护者 review；CI 不替代真机。合并后更新 STATUS/PLAN/LOG/复用表中的单一事实，关闭任务并同步 main。交接只写改了什么、入口、owner、如何测、限制和下一项，不粘贴完整 Agent 日志。

真实 GitHub 用户名未知，因此暂不提交虚假 CODEOWNERS。配置成员账号后再由维护者建立真实责任映射和远程分支保护。

## 从领任务到 PR

以下以已获写权限的成员为例；工作区有未提交改动时先处理自己的改动再切分支，不覆盖他人工作。

```text
git switch main
git pull --ff-only origin main
git switch -c fix/android-keyboard-overlap
```

在 STATUS 登记一条任务记录（多人同时改该文档时由集成维护者汇总），例如：

```text
owner：真实成员名；分支：fix/android-keyboard-overlap；worktree：当前 clone
范围：具体组件/样式路径；依赖：Android 测试设备
接口影响：无；验收：中文输入时正文可见、移动构建与设备复验
```

完成修改后执行 `npm run verify:full`；移动改动按验证指南补平台命令和设备结果。检查 `git diff --check`、`git diff`、`git status --short`，只暂存本任务文件：

```text
git add <本任务文件路径>
git commit -m "fix(writing): keep caret visible above Android keyboard"
git push -u origin fix/android-keyboard-overlap
```

尖括号内容是占位符，必须替换。打开 Pinix GitHub 页面创建目标分支为 main 的 PR，使用仓库 PR 模板，附[Android 验收记录](./templates/android-acceptance.md)。无写权限时先由维护者授予权限或协调 fork PR，不能推上游 Pinax。

维护者检查范围、验证和来源，完成 review 后合并；下一任务从最新 main 新建分支。遇冲突先沟通文件 owner，不用强推覆盖解决。阻塞时可发草稿 PR，明确未完成项。

## 组队启动待办（维护者）

- 将本地完成的文档/工具精简经过 review 后提交并发布；未推送内容对组员不可见。
- 添加真实成员账号，建立任务负责人及 review 对应关系。
- 依据实际 Actions 检查名称配置 main 保护；当前 CI 不构建 APK。
- 指定测试设备与合成稿、共享 HTTPS 测试服务（需要 AI 的任务才用）。
- 让一位新成员按指南跑一遍，提交操作系统、卡点和设备验收记录。
