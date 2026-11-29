# S-N 听歌数据分析 · Release handoff

## 当前版本 / Current release

v1.2.0。公开版 Windows、Android 和独立 HTML 共享 `web/` 中的界面和统计代码。公开发行图标的源文件是 `windows/make-icon.py`。可复现构建命令见 [README](README.md) 与 [English README](README.en.md)。

Edit the shared app in `web/`, then rebuild all three release assets. The Windows and Android hosts are in `windows/` and `android/`. Only the release attachments are intended for installation. The source tree contains synthetic fixtures and the public Wikidata genre snapshot.

## 验证与回退 / Verification and rollback

使用 Release 附带的 SHA256SUMS.txt 检查下载。源码校验命令为 `node tests/engine.mjs`、`node tools/check-genres.mjs` 和 `node tools/check-journeys.mjs`。选择旧版本时下载对应标签的制品，维护源码时保留既有标签。Android 真机系统安装与实际文件选择仍待设备端验收。

Use SHA256SUMS.txt from the release to verify downloads. Run the three checks above after changing the engine or catalog. Physical Android installation and document selection still require an on-device check.

## 工作记录（最新在下）

### 2026-11-29 北京时间 · dofen / Codex

用户要求「做好之后按之前的标准发GitHub一份」「请英文和中文」。准备本公开版本，三端共享双语界面，新绘透明红色 S/N 声波图标，附 MIT 和第三方许可。校验了合成资料的图表与筛选、两种语言、离线 HTML 导入、APK 签名和包内网页完整性。源码与生成物分开维护，发布过程仅使用演示数据截图。
