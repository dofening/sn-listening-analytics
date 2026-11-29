# S-N听歌数据分析

[English](README.en.md) · [版本下载](https://github.com/dofening/sn-listening-analytics/releases/tag/v1.2.0)

把 Spotify 播放历史 ZIP 拖进程序，就能看到音乐在你的日子里留下了什么。哪首歌隔了很久又回来？初听时比复听时更容易切歌吗？可以从图表一直看到具体日期、原始标记和样本数。Windows、Android 和单文件网页使用同一套分析引擎，界面可切换中文和英文。

![中文界面，使用合成演示数据](docs/preview-zh.png)

## 下载与使用

从 v1.2.0 下载适合设备的一个文件。三个版本都可离线分析。

| 平台 | 发行文件 | 如何打开 |
| --- | --- | --- |
| Windows x64 | `sn-listening-analytics-1.2.0-windows-x64.exe` | 双击运行。需要 .NET Framework 4.x 和 Microsoft Edge WebView2 Runtime。 |
| Android 8.0 及以上 | `sn-listening-analytics-1.2.0-android.apk` | 打开 APK，由系统确认安装。启动后通过系统文件选择器选取导出包。 |
| 桌面浏览器 | `sn-listening-analytics-1.2.0-offline.html` | 下载后用近期版本的 Chrome 或 Edge 打开。所有脚本、图标与词典均在文件内。 |

1. 可先浏览内置的虚构示例。准备好个人导出包后，点「导入数据」选择官方 ZIP，也可以一次选取多份播放历史 JSON。
2. 在报告顶部选择日期范围。桌面支持拖放，手机可以通过系统文件选择器导入。
3. 用语言按钮切换中英文。同一份导入记录可以直接重算，歌曲、艺人和专辑名称保持原文。

## 报告能回答什么

| 你的问题 | 去哪里看 |
| --- | --- |
| 音乐陪了我多久？ | 总览展示累计时长、活跃日、月度或每日趋势，也可按每部电影 2 小时、每次散步 30 分钟换算。 |
| 在什么时间、哪种设备上听得最多？ | 聆听节奏提供星期 × 小时热图和日历；深度洞察可查看设备时长、零时长操作，以及播放开始和结束原因。 |
| 我在找新歌，还是回到熟悉的歌？ | 按月查看首次出现的歌曲和艺人，比较初听与复听、随机开启与关闭时的跳过率。比较器可以并排看两个月，日记保留当天的播放顺序。 |
| 哪首歌、哪位艺人值得再听？ | 歌曲、艺人和专辑按时长排名。可查看某一项的收听历程、时段和回访记录。 |
| 我的听歌风格是什么？ | 风格页列出公开词典能匹配的艺人代表曲风、词典覆盖率和标题中的版本线索。趣味音乐 MBTI 显示四个字母各自采用的规则。 |
| 导出里到底有什么？ | 资料浏览器检查 ZIP 文件清单和字段，支持识别播放历史、收藏、歌单、搜索和关注的 JSON 或 CSV。能显示的内容取决于导出包实际提供的字段。 |

## 数字如何计算

- **有效播放**要求结束时间有效且播放时长大于零。零时长操作另行计数。跨文件匹配重复记录时，保留单个文件中原有的重复次数。播放日和小时按本机时区的结束时间归类。
- **歌曲排行**按歌名与艺人组合，独立的曲目 ID 统计有助于发现同名条目。音乐视频计入音乐时长，播客等内容另计入总时长。
- **发现与回访**以整个导入档案中的首次出现为起点，日期筛选会保留此前的首次记录。某歌曲第一次出现在档案里，并不能证明那是你第一次听它。
- **跳过率**的分母只包括有明确跳过标记的播放。随机、离线、隐身等字段各自显示覆盖率。设备类别和连接地区来自导出字段，地区只表示播放连接所报告的国家或地区代码。
- **会话**用结束时间减去播放时长估算开始时间。间隙超过 30 分钟才新开一段。累计播放时长与首末时间跨度分别计算，重叠播放可能让累计时长大于跨度。
- **曲风与音乐 MBTI**提供两种解读。词典将匹配艺人的时长均分给其 Wikidata P136 风格，未匹配部分留空。四字母音乐角色取自播放行为的游戏规则，没有心理测评效力。

## 隐私与兼容性

导入文件留在本机内存里处理，查看报告不需要账号。发行包使用虚构演示数据和内置公共曲风词典。分析引擎只保留需要的字段，归档浏览器对个人账号及支付等文件仅列文件信息。即使文件名或 JSON 中出现文本指令，也只作为数据处理。

支持常见单卷、未加密的 ZIP 和基础或扩展播放历史。ZIP 末尾缺失时，程序可能仍能恢复完整的记录文件，并验证大小和 CRC。可恢复的数据量取决于具体损坏位置。遇到 ZIP64、分卷或不支持的压缩方式，可以先解压再导入。旧版基础导出缺少设备或跳过标记时，界面会显示数据不足。

## 从源码构建

以下命令从仓库根目录运行。网页和测试需要近期版本的 Node.js。Windows 和 Android 的发行构建使用 Windows PowerShell 或 PowerShell 7，具体工具如下。

```powershell
New-Item -ItemType Directory -Force dist | Out-Null
node standalone.mjs dist/sn-listening-analytics-1.2.0-offline.html
node tests/engine.mjs
node tools/check-genres.mjs
node tools/check-journeys.mjs
```

**Windows。** 安装 .NET Framework 4.x 编译工具。将官方 `Microsoft.Web.WebView2` NuGet SDK 解压到相对目录 `.deps/webview2`，把该包根目录传给构建脚本。

```powershell
./windows/build.ps1 -SdkDir ./.deps/webview2 -Output ./dist/sn-listening-analytics-1.2.0-windows-x64.exe
```

**Android。** 安装 JDK 17、Android SDK Platform 35 和 Build-Tools 35.0.0，设置 `JAVA_HOME`、`ANDROID_HOME`。脚本会在当前 Windows 用户的证书存储中创建或复用自己的非导出签名证书，无需在命令里填写密钥口令。后续覆盖安装需沿用相同签名，自行构建的 APK 使用自己的证书。

```powershell
./android/build.ps1 -OutputApk ./dist/sn-listening-analytics-1.2.0-android.apk
```

主要代码在 [web](web)、[windows](windows) 和 [android](android)。[tools](tools) 包含词典构建器与校验脚本。

## 许可与署名

© 2026 dofen。原创代码、文档和公开版红色 S/N 波形图标采用 MIT 许可。pako、Microsoft WebView2 及随附通知沿用各自条款，Wikidata 结构化资料采用 CC0。Spotify 商标归其权利人所有。本项目为独立开发的软件，用户导入的个人档案不属于本仓库。[MIT 许可](LICENSE) · [开源声明](开源声明.md) · [版权声明](版权声明.txt) · [第三方许可](licenses)
