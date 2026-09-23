# Pinix 组员上手指南

从这里开始，先跑通本地写作，再选择是否配置 Android。仓库是 `Recoletas/pinix`；应用界面暂用 Pinax 名称，包名暂为 `dev.pinax.mobile`。上游 `Recoletas/Pinax` 只用于来源追踪。

当前证据以 [STATUS](./STATUS.md) 为准：Web 构建与 Android 同步已有验证；APK、Windows 原生构建和真机尚未验收。下文 Android 命令是按工程配置编写的操作步骤，不能视为设备通过记录。

## 1. 选择开发环境

| 环境 | 适合 | 工具放在哪里 |
|---|---|---|
| Windows PowerShell | Windows 组员、USB 真机调试 | Windows Git、Node、JDK、SDK；工程放 Windows 本地目录 |
| WSL / Linux Bash | 已有 Linux 开发环境、命令行构建 | Linux Git、Node、JDK、SDK；工程放 Linux 文件系统 |
| 只做 Web 预览 | UI、业务与合同开发 | Git、Node、npm 即可；Android 工具以后安装 |

Windows 与 WSL 使用独立 checkout 和 node_modules，不能把 Windows java.exe 填给 Linux JAVA_HOME。可以在 WSL 构建 APK 后复制给 Windows，用 Windows adb 安装；这是传递产物，不是混用构建依赖。Android Studio 可选，命令行工具也能构建；暂不需要全局 Gradle、Electron、iOS 或模型密钥。

## 2. 克隆并启动 Web

安装 [Git](https://git-scm.com/downloads) 与 [Node.js](https://nodejs.org/en/download)。项目使用 `.nvmrc` 的 Node 22.22.3，engines 为 `>=22.13.0 <23`，npm 10+。已有 nvm 的 Linux 组员可以在克隆后执行 `nvm install`、`nvm use`；Windows 使用 Node 安装包或自己的版本管理器，不必照抄 Bash 的 nvm 命令。

Windows 仓库包含 skill 符号链接：先开启系统开发者模式，再使用支持 symlink 的 Git for Windows。若公司策略不允许符号链接，使用 WSL checkout；不要删除 mobile:check 的链接检查。

以下 Git/npm 命令适用于 Bash 与 PowerShell（Windows 若 npm.ps1 被策略阻止，用 npm.cmd）：

```text
git clone -c core.symlinks=true https://github.com/Recoletas/pinix.git
cd pinix
git remote -v
node --version
npm --version
npm ci
npm run doctor
npm run dev
```

私有仓库需先获仓库访问权限；已配置 SSH 的成员也可用 `git@github.com:Recoletas/pinix.git`。新 clone 默认只有 origin，维护者电脑上的 pinax-upstream 不会随 clone 自动复制，不影响日常开发。不要克隆上游 Pinax 来交移动端任务。

安装成功后，doctor 应无错误；提示没有模型 Key、后端未启动可用于离线开发。浏览器打开 Vite 输出的 Local URL，通常是 `http://localhost:5173`，创作入口 `/authoring`。端口被占用时以终端实际输出为准。

第一次无需复制任何 .env。保持 dev 终端运行，另开终端执行其他命令；Ctrl+C 停止服务。

## 3. 第一次写作验收（无 Key）

1. 打开 `/authoring`，点击“新建书稿”（已有作品时可用书籍栏的＋）。
2. 书名填写“组员上手示例”，暂不绑定世界书，点击“创建并开始写”。系统自动创建第一章。
3. 在正文输入“雨停了，调查员来到旧港。”，追加第二段中文，观察保存状态。
4. 刷新页面，确认书名、章节和正文仍在；新建第二章并来回切换。
5. 打开顶栏“更多”（窄屏为“工具”）→“导入 TXT / Markdown”，导入自己创建的合成文本，确认能编辑。
6. 同一菜单点“导出当前章节”或“导出整本书”，打开下载文件核对文字；“备份与恢复”是另一个数据备份入口，不等于纯文本导出。完整功能见[用户手册](./user-manual/README.md)。

通过条件：能创建、输入、切章、刷新恢复、导入和导出。Web 结果只证明浏览器链路。遇到错误记录浏览器、页面、操作与脱敏报错，不上传真实书稿。

## 4. 安装 Android 工具

项目配置要求 JDK 21、SDK Platform 36，建议安装 Build Tools 36.0.0、Platform Tools；最低设备 API 24。JRE 8 不是 JDK 21。Gradle 使用仓库 Wrapper，版本见 `android/gradle/wrapper/gradle-wrapper.properties`。

### 方式 A：Android Studio

安装 [Android Studio](https://developer.android.com/studio)，在 SDK Manager 安装 Platform 36、Build Tools 36.0.0、Platform Tools、Android SDK Command-line Tools。确认用于命令行与 Gradle 的 JDK 为 21；不要仅因 IDE 能打开就假设 JAVA_HOME 已正确。

完成下文环境变量和 `mobile:sync` 后运行 `npx cap open android`，或在 IDE 打开仓库 `android/`。工程已存在，不再运行 `cap add android`。

### 方式 B：只装命令行工具

安装 [Temurin JDK 21](https://adoptium.net/temurin/releases/?version=21)，下载 [Android Command-line Tools](https://developer.android.com/studio#command-tools) 对应操作系统版本。将解压内容安排为以下结构，避免多套一层 cmdline-tools：

```text
你的SDK目录/
  cmdline-tools/
    latest/
      bin/sdkmanager       # Windows 为 sdkmanager.bat
      lib/
      source.properties
```

以下使用 SDK Command-line Tools 的 sdkmanager；[官方说明](https://developer.android.com/tools/sdkmanager) 已将其标为 deprecated 并指向新版 Android CLI，现有 sdkmanager 用法仍有文档。本指南选用与既有工程配套的 Command-line Tools 路径，不混写两个 CLI 的命令。

### Windows PowerShell 配置

把示例路径替换成实际 JDK/SDK 安装目录。变量只作用于当前终端；验证后可通过 Windows“环境变量”界面持久保存，重新打开终端确认。

```powershell
$env:JAVA_HOME = 'C:\DevTools\jdk-21'
$env:ANDROID_HOME = 'C:\DevTools\Android\Sdk'
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\cmdline-tools\latest\bin;$env:ANDROID_HOME\platform-tools;$env:Path"
java -version
javac -version
sdkmanager.bat --sdk_root="$env:ANDROID_HOME" "platform-tools" "platforms;android-36" "build-tools;36.0.0"
sdkmanager.bat --sdk_root="$env:ANDROID_HOME" --licenses
adb version
```

### Linux / WSL Bash 配置

安装 Linux 版 JDK 21 和 Linux 版 Command-line Tools，把下面两个路径换成自己的安装目录。验证后可将 export 行放进自己的 shell 配置；个人路径不提交。

```bash
export JAVA_HOME=/opt/jdk-21
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
java -version
javac -version
sdkmanager --sdk_root="$ANDROID_HOME" "platform-tools" "platforms;android-36" "build-tools;36.0.0"
sdkmanager --sdk_root="$ANDROID_HOME" --licenses
adb version
```

java 和 javac 都应报告 21；按提示阅读并接受所需 SDK 许可。首次安装/Gradle 构建要联网下载，npm 可用不代表 Google Maven/Gradle 下载也可用。如果仍设置旧 ANDROID_SDK_ROOT，使其与 ANDROID_HOME 一致或移除旧配置。

## 5. 同步并构建 APK

先在仓库根目录执行，两种系统相同；任一步失败先处理，不继续构建旧资源：

```text
npm run mobile:check
npm run mobile:sync
```

mobile:sync 已包含 mobile Web build，会把 dist 和插件同步到 Android。仅改 Vue 后直接运行 Gradle 会得到旧页面，因此每次更新前端都要重新 sync。

Linux / WSL：

```bash
cd android
./gradlew --version
./gradlew assembleDebug
cd ..
```

也可从根目录执行 `npm run mobile:android:debug` 一次完成 sync + Gradle；目前这个 npm 脚本使用 `./gradlew`，仅作为 Bash 入口。

Windows PowerShell：

```powershell
Push-Location android
.\gradlew.bat --version
.\gradlew.bat assembleDebug
Pop-Location
```

Gradle 输出应为 BUILD SUCCESSFUL，并实际存在 `android/app/build/outputs/apk/debug/app-debug.apk`。debug 构建使用本地调试签名，无需提前创建正式发布 keystore。不要提交 local.properties、SDK、APK、签名文件或环境配置。

## 6. 安装与真机首次验收

手机启用开发者选项和 USB 调试，数据线连接并在手机上确认调试授权。在能访问手机的系统终端执行：

```text
adb devices
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

设备状态应为 device；unauthorized 表示尚未授权。有多个设备时使用 `adb -s <设备序列号> install -r <APK路径>`，不要把实际序列号写进提交。

WSL 默认不等于已获得 Windows USB 设备。可把 APK 复制到 Windows 后用 Windows adb 安装，或按 [Microsoft USB 连接指南](https://learn.microsoft.com/en-us/windows/wsl/connect-usb) 配置 usbipd-win。两种方式任选其一；Linux 构建成功与 USB 连接成功分开判断。

在手机应用图标中打开（暂名 Pinax），重复第 3 节写作流程，再检查：中文组合输入、标点、撤销、长按选区、键盘遮挡、系统返回、前后台、断网编辑、分享导出。确认保存后，可用设置中的“强行停止”再重新打开验证恢复；任务页划走不保证进程一定退出。不要用清除数据或卸载模拟强杀。补充测试保存中强停时，单独记录未确认保存的输入是否恢复。

完整矩阵见[验证发布](./verification-and-release.md)。记录结果可复制[验收模板](./templates/android-acceptance.md)，使用合成稿和匿名设备标签。

## 7. 需要 AI 时才配置后端

`server/` 是独立 Express 服务，不会被打包为 Android 后台进程。浏览器开发代理默认为 127.0.0.1:3001。需要本地后端时另开终端运行 `npm run server`；模型配置见 `server/.env.example`，复制为 `server/.env` 后按说明配置并重启服务。模型密钥不要写入 VITE_ 变量。

手机必须使用可达的 Pinax 服务地址，向维护者领取测试 HTTPS 地址；它不是模型 provider 的 URL，也不是手机的 localhost。配置示例（二选一）：

```bash
VITE_PINAX_API_ORIGIN=https://your-api.example npm run mobile:sync
```

```powershell
$env:VITE_PINAX_API_ORIGIN = 'https://your-api.example'
npm run mobile:sync
```

示例域名不可直接使用。修改地址后重新构建并安装 APK。服务端还需接受实际 WebView Origin 的 CORS 请求，并保证 SSE/取消链路可达。`VITE_PINAX_ALLOW_CLEARTEXT=true` 只放开 JS 解析检查，并不自动打开 Android 网络安全/mixed content 限制；新人路径使用 HTTPS，调试 HTTP 由平台负责人单独配置。

## 8. 第一个任务和 PR

从[移动计划](./PLAN.md)选择一个切片，按[团队流程](./team-workflow.md)登记负责人和写入范围。完整命令、review 和交接要求在那里维护。建议首个任务是复现并记录一个真机问题，再修复，而非同时重写多个页面。

提交前运行 `npm run verify:full`；移动改动还需 mobile:check / mobile:sync，有工具链时构建 APK。自动浏览器 smoke 需要先安装 Playwright Chromium：`npx playwright install chromium`；Linux 缺系统库时由环境负责人安装 `npx playwright install --with-deps chromium` 所需依赖。

当前 CI 有 Web tests/build、Android sync、无 Key 浏览器 smoke，尚不自动产出 APK。不能把 Actions 绿色当作真机通过。发布签名、商店上架另见[验证发布](./verification-and-release.md)。

## 9. 卡住时先查这里

| 现象 | 检查 / 处理 |
|---|---|
| 仓库找不到 / Permission denied (publickey) | 确认是 pinix、成员权限与 GitHub SSH 配置；HTTPS clone 可替代 SSH |
| npm.ps1 无法加载 | 在 PowerShell 使用 npm.cmd；不必全局关闭执行策略 |
| npm ci 失败 / better-sqlite3 ABI 不匹配 | 切回 Node 22、在当前系统的 checkout 重新 npm ci；若需源码编译按 node-gyp 提示安装当前系统构建工具，勿复制另一系统 node_modules |
| mobile:check 的 skill 链接失败 | Windows 检查开发者模式和 Git symlink 支持；先备份未提交工作，再在新目录按第 2 节重新 clone |
| java 是 1.8 / javac 不存在 | PATH 命中旧 JRE；核对 JAVA_HOME/bin 优先级，Windows 用 Get-Command java，Bash 用 command -v java |
| sdkmanager 找不到 | 检查 cmdline-tools/latest/bin 结构与 PATH |
| SDK location not found / license not accepted | 检查 ANDROID_HOME，运行对应系统 sdkmanager --licenses |
| Gradle 下载超时 | 检查代理和仓库访问；配置自己的 Gradle/SDK 代理，不把账号代理配置提交，不关闭证书校验 |
| gradlew Permission denied | 在 Linux 检查执行位，必要时 chmod +x android/gradlew；Windows 使用 gradlew.bat |
| adb 没设备 / unauthorized | 检查数据线、手机授权、Windows 驱动；WSL 另查 USB 转发 |
| INSTALL_FAILED_UPDATE_INCOMPATIBLE | 常见于不同电脑 debug 签名不同；先导出合成测试数据，协调统一测试签名，勿直接卸载真实作品所在应用 |
| 手机 AI 失败但 Web 正常 | 检查编译时 API origin、HTTPS、CORS、服务端配置；离线编辑不应依赖 AI 可达 |
| 世界书草稿 origin/geography 测试偶发失败 | 已记录于 STATUS；保留首次失败日志并复核，不能通过删断言或无限重跑当作修复 |

仍无法解决时，提交：所在步骤、操作系统/终端、Node/JDK 版本、构建 SHA、命令与退出码、最小脱敏报错。UI 问题继续看[故障排查](./operations/troubleshooting.md)。
