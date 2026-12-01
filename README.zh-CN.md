<p align="center">
  <img src="docs/assets/brand/dashboard-collections-logo.svg" width="420" alt="Dashboard Collections" />
</p>
<p align="center"><strong>可组合的仪表盘，可复用的控件。</strong></p>
<p align="center"><a href="README.md">English</a> · 简体中文</p>
<p align="center"><a href="#快速开始">快速开始</a> · <a href="docs/README.md">文档</a> · <a href="LICENSE">MIT 许可证</a></p>

Dashboard Collections 为 Web 和 Tauri 中的 React 应用提供可编辑的仪表盘界面。数据访问、认证和持久化由宿主应用负责。

## Playground

![Dashboard Collections Playground 的运维仪表盘，页面标有“模拟数据”。](docs/assets/screenshots/playground-zh-CN.png)

运行中的 Web Playground 使用确定性的模拟读数，提供运维、活动和分析模板，并将工作区保存在浏览器本地。

## 功能

- 21 种可复用控件，支持卡片独立配置、四种响应式布局方案及键盘编辑。
- 可视化绑定编辑器，可从已登记的数据源选择实体和指标，并分别预览支持状态、授权状态和数据时效。
- Theme Studio 提供六套配色、浅色、深色与 OLED 模式，以及外观预设和动效配置。
- 提供英语和简体中文。可按需加载繁体中文和日语候选译文，仍待独立语言审校。
- 版本化仪表盘文档，支持 JSON 导入导出，并为宿主持久化提供修订检查。

## 快速开始

候选验收使用 Node.js 26.13.1 和 pnpm 11.25.0。框架声明支持 Node.js 22.12 或更高版本。

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

打开[本地 Playground](http://127.0.0.1:4174)。运行 `pnpm run storybook` 可在回环端口 6006 查看组件库。在仓库根目录运行 `pnpm run typecheck`、`pnpm test`、`pnpm run build` 和 `pnpm run test:e2e` 执行标准检查。

### 集成框架

使用已核验的 `@dashboard-collections/framework@0.3.0-rc.2` 候选 tarball，搭配 React 19 和 React DOM 19。候选按精确 tarball 交付，包元数据标记为私有。向 Registry 发布需要单独批准。

```tsx
import { useState } from 'react'
import { createDashboard, DashboardSurface } from '@dashboard-collections/framework'
import '@dashboard-collections/framework/styles.css'

export function Overview() {
  const [dashboard, setDashboard] = useState(() => createDashboard('overview', 'Overview', [
    { id: 'requests', type: 'metric', title: 'Requests', sourceRef: 'request-count' },
  ]))
  return <DashboardSurface dashboard={dashboard} onChange={setDashboard} />
}
```

通过 `dataBySource` 或 `dataByBinding` 传入规范化读数。编辑、导入和持久化共用同一文档策略。 [集成契约](docs/contracts.md)

## 工作方式

```mermaid
flowchart LR
  Host[宿主应用] --> Contracts[文档与类型化观测]
  Contracts --> Surface[React 仪表盘界面]
  Theme[外观与语言] --> Surface
  Surface --> Web[Web 宿主]
  Surface --> Tauri[Tauri 宿主]
```

宿主应用处理网络传输、授权、凭据和持久状态。框架呈现已授权的规范化观测。可选 Node 入口单独导出。

## 支持范围与安全

| 使用场景 | 仓库支持范围 |
| --- | --- |
| React 与 Web | 提供 ESM、TypeScript 类型声明和 CSS。Playground 是使用模拟数据的本地工作区。 |
| Windows x64 与 Tauri | 提供本地演示及未签名的当前用户 NSIS 构建。实际资格取决于目标和其 WebView2 Runtime。 |
| Playground 安装入口 | 限定作用域的可安装 Web 候选。离线访问显示不可用页面，且不使用 CacheStorage。 |

所有控件输入均经校验。秘密和凭据由宿主保管，框架接收类型化数据源 ID 与读数。导入限制目标地址与设置字段，缺失观测明确显示为不可用。 [文档与数据源安全](docs/contracts.md)

## 文档

- [文档入口](docs/README.md)
- [主题包与外观预设](docs/theme-packs.md)
- [语言包](docs/locales.md)
- [Windows 候选构建](docs/desktop-build.md)
- [品牌与双语术语](docs/terminology.md)

贡献请从独立分支及 PR 开始，并运行相关检查。公开夹具和截图使用模拟数据。第一方源码采用 [MIT 许可证](LICENSE)，依赖条款见[第三方声明](NOTICE.md)。
