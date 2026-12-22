# Pinix 文档导航

从[阅读与创作](src/community.md)查看[离线私稿](src/community.md#在手机上写私稿)、导入和投稿。开发与设备验收见[运行与验证](community-development.md)。

界面预览　[写作页](screenshots/pinix-library-android.png) · [键盘展开](screenshots/pinix-writing-keyboard.png) · [社区](screenshots/pinix-community.png) · [试画](screenshots/pinix-illustration.png)

> Android 当前计划以 PLAN.md 为准，验证以 STATUS.md 为准。继承的上游计划与 agent run 只作背景，不能据此宣称 Android 通过。

## 按你的任务进入

| 你要做什么 | 从这里开始 |
| --- | --- |
| 第一次加入项目 | [上手指南](./getting-started.md) → [团队流程](./team-workflow.md) |
| 领取 Android/产品切片 | [当前计划](./PLAN.md) → [当前状态与证据](./STATUS.md) |
| 改业务或平台代码 | [架构](./architecture.md) → 对应仓库 skill → [验证发布](./verification-and-release.md) |
| 同步 Pinax 上游 | [复用台账](./reuse-ledger.md)；只同步审阅过的改动，不整树合并 |
| 发布/真机验收 | [验证发布](./verification-and-release.md) → [Android 验收模板](./templates/android-acceptance.md) |

## 参考文档

| 文档 | 用途 |
| --- | --- |
| [getting-started.md](./getting-started.md) | 新人第一入口：克隆、Web、Windows/WSL、APK、真机与排错 |
| [team-workflow.md](./team-workflow.md) / [贡献指南](../CONTRIBUTING.md) | 领取任务、分支、PR、review 与交接 |
| [PLAN.md](./PLAN.md) | 当前移动产品路线图与任务顺序 |
| [architecture.md](./architecture.md) / [reuse-ledger.md](./reuse-ledger.md) | 平台边界与来源 |
| [verification-and-release.md](./verification-and-release.md) / [验收模板](./templates/android-acceptance.md) | Android 验证与记录 |
| [STATUS.md](./STATUS.md) | 当前分支/任务、最近验证和下一步（短期事实） |
| [LOG.md](./LOG.md) | 按日期记录的重要行为变化和验证（过程历史） |
| [上游 UI/UX 与故事试演计划](./plan/authoring-ux-and-story-play-plan-20260905.md) | 继承背景；任务状态指原记录日期 |
| [src/code-map.md](./src/code-map.md) | 代码 owning surface，找行为负责人 |
| [src/known-issues.md](./src/known-issues.md) | 共享内核问题；移动风险看 STATUS |
| [src/test-status.md](./src/test-status.md) | 继承测试背景；当前移动结果看 STATUS/验证发布 |

## 其他入口

| 文档 | 用途 |
| --- | --- |
| [src/index.md](./src/index.md) | 当前事实层的维护规则 |
| [src/decisions/](./src/decisions/) | 已接受决策记录（ADR） |
| [src/rfcs/](./src/rfcs/) | 仍需评审或保留上下文的设计草案 |
| [user-manual/README.md](./user-manual/README.md) | 面向用户的说明书 |
| [content-review/border-kingdom-review.md](./content-review/border-kingdom-review.md) | 旗舰世界内容 review |
| [demo/border-kingdom-adventure.md](./demo/border-kingdom-adventure.md) | 边境王国 demo case：手测执行稿、小说样例、分镜节点 |
| [content-review/border-kingdom-ui-reference.md](./content-review/border-kingdom-ui-reference.md) | 入口 UI 参考与信息优先级约束 |
| [engineering/development-standards.md](./engineering/development-standards.md) | 开发与 UI 基线 |
| [engineering/agent-orchestration-workflow.md](./engineering/agent-orchestration-workflow.md) | Codex / Claude 分工、worker 看板、上下文保护和验收规则 |
| [engineering/visual-alignment-workflow.md](./engineering/visual-alignment-workflow.md) | direct 标注、视觉切片、截图评分和前端视觉对齐流程 |
| [operations/troubleshooting.md](./operations/troubleshooting.md) | 运维与故障定位 |

## 本地文档站

```bash
npm run docs:dev
npm run docs:build
```

VitePress 源码位于 [src/](./src/)，入口页是 [src/index.md](./src/index.md)。不要提交 `.vitepress/cache/` 或 `.vitepress/dist/` 生成产物。

根级上手指南/团队文件直接在 GitHub 或编辑器阅读，不自动成为 VitePress 页面；站点提供 GitHub 链接，需推送后才可访问。新人无需通读历史资料。

## 维护规则

- 移动优先级在 `PLAN.md` 维护；`plan/pinax-integrated-product-roadmap.md` 属于上游背景。
- 移动事实/风险回填 STATUS、架构与验证发布；共享内核资料继续在 `src/` 中维护。
- 用户手册只描述当前可用事实，不把未实现能力写成既成事实。
- `/authoring` 是当前创作入口；旧研究中的 `Writing.vue` 或旧工具名称只代表当时的实现，不用于推定当前owner。
- 历史规格与研究保留原始语境；失效的当前入口应修正，不为了清理而改写历史验收事实。一次性调试脚本写入被忽略的 `tmp/`，不要与正式Gate脚本混放。
