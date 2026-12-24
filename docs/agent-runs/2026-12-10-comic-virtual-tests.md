# 漫画移动端虚拟测试记录

2026-12-10，`feat/comic-mobile-workbench`，基线`d4ab838`加当前工作区适配，未提交或推送。

Android模拟器实际安装debug APK，连续三轮隔离应用数据测试19/19通过。模型弹窗修正后，浏览器也重新连续三轮，每轮68项，总204/204通过。两种证据分别记录。

## 环境与产物

| 项目 | 实际值 |
|---|---|
| Android | Android15，API35，AOSP x86_64 |
| WebView | com.android.webview 124.0.6367.219 |
| Emulator | 37.3.10，WHPX实际检查通过，1536MB，最后复测4核 |
| 屏幕 | 1080×2340，density440；另测系统横屏 |
| 编译 | Microsoft JDK21.0.13.1、SDK Platform36、Gradle8.14.3 |
| 应用 | dev.pinax.mobile，普通debug APK |
| APK | android/app/build/outputs/apk/debug/app-debug.apk，11935229字节 |
| APK SHA256 | fd38a268923c3418db32c08e4439fb8eab3aa3849e363d0f898c30b99ae59bfa |

工具来自官方下载并核验归档校验值。本机工具路径不是仓库依赖，未修改系统虚拟化设置、权限、Core包或依赖锁。模拟器启动耗时不作为应用启动性能证据。

## 三轮Android结果

| 轮次 | 检查 | 结果 |
|---|---|---|
| 1 | 模型弹窗命中/44px/系统返回、原生桥、两格连续生成独立归属、后台与am force-stop后重开、返回关闭大图 | 6/6 |
| 2 | 弹窗/原生桥、401失败保留分镜、失败后继续生成、停止等待与刷新不重发 | 6/6 |
| 3 | 弹窗/原生桥、保存故障只补保存、真实软键盘隐藏底栏和输入可见、暗色横屏填满视口、无未捕获WebView异常 | 7/7 |

每轮先核对明确指定的测试AVD，才清空其中的应用数据并预置合成作品、素材和两格。不同颜色PNG及测试通道在外部脚本中生成/拦截，没有打入产品APK，没有真实模型调用。截图等待键盘、布局和原生绘制稳定；已查看模型弹窗、输入键盘、深浅主题与横屏截图。

## 发现并修正

旧WebView下，全局85%缩放使模型弹窗的元素几何与命中点不一致，自动触控命中了页脚；编辑、关闭等控件也偏小。现有`ImageModelPicker`改为消费主题owner的缩放值，手机补偿弹层缩放、保证44px按钮与16px表单，列表/配置在受限高度内滚动。接入已有原生返回事件，先关闭弹窗再导航。原生三轮均再次核对命中、尺寸和返回行为。

## 命令与回执

| 命令或入口 | 结果 |
|---|---|
| npm run verify:full（单线程） | exit0，20/20文件、200/200例，lint/Web/docs/架构/diff通过 |
| npm run verify:mobile | exit0，22/22与移动构建通过 |
| npm run mobile:sync | exit0，移动构建及5插件同步 |
| Gradle8.14.3 assembleDebug | exit0，244任务，修正后27执行/217缓存 |
| scripts/comics-browser-repeat-check.mjs | exit0，修正后3轮204/204 |
| scripts/comics-android-emulator-check.mjs | exit0，最后复测3轮19/19 |

浏览器证据在`tmp/comic-virtual-lab/browser-final/repeat-results.json`及分轮目录，Android证据在`tmp/comic-virtual-lab/android-final/results.json`、`device.json`与PNG截图。执行方式与清理测试数据的范围见`docs/verification-and-release.md`。设备已关闭释放资源，开发预览已恢复原端口。

## 尚未覆盖

- 媒体重开只证明该虚拟设备内WebView localStorage/IndexedDB工作区恢复，不证明A组原生媒体文件回执或清除应用数据后的恢复。
- 正文选段收素材、系统文件选择器、中文IME组合输入、物理真机、真实供应商质量另验。
- 本轮没有外发消息、调用付费模型、推送代码或部署。
