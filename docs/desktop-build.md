# Windows candidate build / Windows 候选构建

Use a Windows x64 build host with the pinned project dependencies, the Rust MSVC toolchain and the WebView2 prerequisites described by Tauri. Run commands from the checkout root. Keep the Cargo target and install evidence outside Git.

使用具备固定项目依赖、Rust MSVC 工具链和 Tauri 所需 WebView2 条件的 Windows x64 构建机。在源码根目录运行命令。Cargo 输出和安装证据保存在 Git 外。

```powershell
pnpm install --frozen-lockfile
pnpm run build:desktop
```

Tauri builds the local UI and a current-user NSIS installer. The checked-in `nsis/reproducible.nsh` hook is included before installer payloads. It suppresses build-time modification timestamps in the generated installer. Installation, file replacement, shortcut behavior, uninstallation and the WebView2 mode remain owned by Tauri's normal recipe.

Tauri 构建本地界面和当前用户 NSIS 安装器。在打包载荷之前，正常配方加载仓库中的 `nsis/reproducible.nsh`，避免将构建时文件修改时间写入安装器。安装、文件替换、快捷方式、卸载及 WebView2 模式沿用 Tauri 的原生配方。

Record the source revision, toolchain, complete EXE and installer SHA-256, and captured install and uninstall results. Test the official offline WebView2 Runtime separately on a qualified clean target. Signing and distribution each require approval.

记录源码版本、工具链、完整 EXE 与安装器 SHA-256，以及安装和卸载结果。在符合条件的干净目标上单独验证官方离线 WebView2 Runtime。签名与分发分别准入。

[Tauri installer guide](https://v2.tauri.app/distribute/windows-installer/) · [NSIS SetDateSave](https://nsis.sourceforge.io/Docs/Chapter4.html#setdatesave)
