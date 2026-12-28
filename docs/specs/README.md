# Pinix · 移动原型检查

[运行手机交互演示](../../README.md#交互演示)　从读书、查看人物和地图，到写作、速记、助手和漫画。以下文档按各自标明的版本保留。

2026-12-28　V1.1　[对应的实现版本](https://github.com/Recoletas/pinix/tree/a9dc40eb6fec95c7525c9bc26369fb8c6fc6c152)

| 材料 | 用途 | 下载 |
| --- | --- | --- |
| [原型检查与答辩指南](Pinix-原型检查与答辩指南.pdf) | 16 页。现场操作、37 道问答、实屏与独立复现 | [Word](Pinix-原型检查与答辩指南.docx) |
| [前景与范围文档](Pinix-前景与范围文档.pdf) | 6 页。用户需求、范围、优先级与验收条件 | [Word](Pinix-前景与范围文档.docx) |
| [设计规格说明文档](Pinix-设计规格说明文档.pdf) | 30 页。16 个用例、7 个模块、8 张图与 8 组验收 | [Word](Pinix-设计规格说明文档.docx) |

## 随机提问前

每人先看指南第 3、4、15 页。轮流选一个功能，解释它解决谁的问题、在哪个界面操作、数据存在哪里、出错后怎么判断。第 16 页给出在个人电脑复现本机功能的步骤。指南和设计规格的第 2 页都有可点击的目录，页码以 PDF 为准。

| 问到什么 | 设计规格 | 可打开的代码 |
| --- | --- | --- |
| 界面分层与路由 | 5–8 页 | [应用壳](../../src/community/shell/main.js#L36) |
| 连续输入、冲突、恢复 | 13、17、27 页 | [保存队列](../../src/community/studio/editor/useManuscript.js#L145) · [修订校验](../../src/services/writing/privateLibrary.js#L326) · [备份预检](../../src/services/writing/privateArchive.js#L211) |
| 设定和助手 | 14–16 页 | [本书绑定](../../src/services/writing/privateLibrary.js#L275) · [查书工具](../../src/services/writing/bookLookup.js) |
| 已读范围、方位与证据 | 18–19 页 | [选段](../../src/services/reading/readingStudy.js#L64) · [地点](../../src/services/reading/readingAtlas.js#L122) · [核对](../../src/services/reading/worldDelta.js#L131) |
| 推荐、画页、接力 | 20–21 页 | [推荐](../../community/readingTaste.mjs#L90) · [画页](../../src/community/studio/art/ComicDesk.vue) · [接力](../../community/server/privateRelay.mjs) |
| 版本、评论与外键 | 22–25 页 | [设备库](../../src/platform/storage/writingStorage.js) · [社区表](../../community/server/001-community.sql) · [位置表](../../community/server/006-m8-continuity.sql) |
| 测试和局限 | 29–30 页 | [本机写作复核](../../community/scripts/offlineWriting.mjs) · [阅读实测](../plan/pinix-reading-world-eval-20261226.md#flash-double) |

## 图源

逻辑架构用 [Graphviz](figures/architecture.dot) 排版。其余图使用 [PlantUML](figures/model.puml) 和同目录的 [样式](figures/ink.puml)。重绘时保持文件相对位置，使用支持中文的字体。源码里用例图编号对应 UC，ER 图仅展开主要外键。
