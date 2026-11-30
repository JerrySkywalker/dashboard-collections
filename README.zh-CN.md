# Dashboard Collections

[English](README.md)

Dashboard Collections 是供 Web 与 Tauri 应用使用的可组合 React 看板框架和控件库。每张卡片有独立实例标识，各布局方案可保存自己的位置、大小和可见性。Playground 提供模拟数据、编辑模式、控件库、三种看板模板、双语界面和 JSON 导入导出。

## 本地开发

使用 Node 22.12 或更高版本与 pnpm 11.25。在仓库根目录运行下列命令。

```text
pnpm install --frozen-lockfile
pnpm run dev
pnpm run typecheck
pnpm test
pnpm run build
pnpm run storybook
pnpm run build:desktop
```

Playground 和 Storybook 分别在回环端口 4174 和 6006 运行。公共包构建输出 ESM、类型声明和样式。Windows 桌面构建使用同一套模拟 UI，并生成 NSIS 安装候选。可以通过 `CARGO_TARGET_DIR` 指定构建产物目录。

`DashboardSurface` 接收布局文档、更新回调和规范化数据源观测。应用可以订阅可见卡片引用，持久化按修订号处理冲突。详见[公共契约与集成](docs/contracts.md)。

Dashboard Collections 自有源码采用 [MIT 许可证](LICENSE)。第三方依赖与单独授权的资产适用各自条款。正式发行须单独批准。参阅[第三方声明](NOTICE.md)。
