# 插件总览（Plugin overview）

在 DSH 的「插件」页新增一个**总览**标签：把当前 profile 里存在的所有插件列出来，自动按来源分成三类，并快捷检查新版本与当前 DSH 版本兼容性。

> 预览图不随仓库分发；安装后打开「插件 → 总览」即可看到实际界面。

## 使用

1. 打开侧栏的 **插件**，点标签栏里的 **总览**（在「已安装」之后、「发现」之前）。
2. 页面顶部显示当前 DSH 版本、插件总数和已启用数量；三张统计卡显示 **外源 / dsh 自带 / 用户自建** 的数量。
3. 每行显示：图标、名称、版本、启用状态、与当前 DSH 的兼容状态、更新类别/结果徽标、包名、来源和描述。不兼容、已豁免或无法判断时，行内会直接写出声明的版本要求/原因，而不是只放在悬停提示里。
4. 点行尾的 **详情** 或标题，会跳到「已安装」里对应插件的详情页，可在那里启用/停用/更新。
5. 点右上角 **检查更新** 会分批询问注册表，并随着每个插件返回结果实时更新摘要与行内徽标；注册表安装的插件行尾另有 **检查更新 / 重新检查** 按钮可单独检查。检查结果用非交互徽标展示（已是最新 / 有新版本 / 不兼容的新版本 / 失败原因），不会和操作按钮混淆。
6. 搜索框可按名称、包名、描述、来源过滤（没有匹配的分组自动隐藏）；点分组标题可折叠/展开分组。

## 自动分类规则

| 分类 | 判定 |
| --- | --- |
| **外源** | 当前 profile 通过外部来源安装的依赖：npm 注册表（`name@version`）、Git 地址、HTTP 地址或本地压缩包（`.tgz` 等）。 |
| **dsh 自带** | `availability === 'installation'` 的插件（随 DSH 安装包提供，含未启用的官方可选扩展），以及仅由 DSH 运行时/桌面端提供、未作为 profile 依赖安装的插件。 |
| **用户自建** | 以 `link:` 或本地目录路径安装的插件——通常是你自己写好并链接进来的工作区插件。 |

仅出现在按需目录、尚未安装的插件不会列出。分类完全由 `pluginManager.listBundles()` 的 `availability` / `installed` / `source` 信息推导，不需要任何手工配置。

## 兼容性判断

规则与 DSH 自身的兼容性预检一致（见 `@deepseek-ai/dsh-app-boot` 的 `evaluatePluginCompatibility`）：

- 若包清单声明了 `engines.dsh`，只按这一条判断；
- 否则检查所有 `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` 的 `peerDependencies`（`workspace:*` 等视为当前运行版本）；
- 版本比较使用 `semver.satisfies(runtime, range, { includePrerelease: true })`，`semver` 从 DSH 安装目录加载；
- 若读取了 profile 的精确版本豁免（`listVersionExemptions()`）且命中了不匹配的 `name@version`，显示为「不兼容 · 已豁免」；
- 读取不到包清单、清单格式无效或缺少 semver 时显示「兼容性未知」，并给出原因。

## 更新检查

- 只对可通过注册表更新的插件（`BundleInfo.update === 'registry'`）发起在线查询，Host 端调用 `pluginManager.listVersions(name, {})`。
- 可更新版本（candidate）的挑选规则与插件管理器一致：声明了 bundle、与当前 DSH 兼容、未弃用、非预发布的最新版本。
- 若注册表只有不兼容 / 已弃用 / 非插件包 / 预发布的新版本，会明确提示而不是当成可更新。
- 本地自建（`link:`）、压缩包安装、Git 安装、dsh 自带插件不做在线查询，行内标注「本地插件」「压缩包安装」「Git 安装」「随 DSH 更新」。
- 本插件只做检查；要真正更新，请点行内的「详情」到「已安装」页使用 DSH 自带的更新流程。

## 实现

- `index.js`（Host）：注册同源路由
  - `GET /x-plugin-overview/data` — 返回 `runtimeVersion`、统计与 `items`（含分组、来源、兼容性）。
  - `POST /x-plugin-overview/check` — 请求体 `{}` 检查全部可检查插件，或 `{ "names": ["包名"] }` 只检查指定插件。Host 端对注册表查询使用 4 路并发；页面批量检查时按插件逐个请求以呈现进度，并在刷新/宿主变更后忽略过期响应。
- `client.js`（Web）：以 `plugins.tab` 插槽贡献 `id: 'plugin-overview'` 的标签，不依赖任何 `@deepseek-ai/dsh-client-*` 运行时包，仅使用宿主主题令牌与自己的 React 组件。
- `cordis.patch.yml`：插入 `plugin-overview` 行。
- 无第三方运行时依赖；Host 动态加载 DSH 自带的 `semver`。

## 安装

把整个目录安装进 profile 即可（Plugins → 添加插件 → 本地目录），或由 `plugin_manager install_bundle` 传入本目录的绝对路径；也可传入本仓库的 Git 地址安装。

```text
package: @local/plugin-overview
patch row: plugin-overview
tab id: plugin-overview
```

## 测试

```bash
node --test test/host.test.mjs
```

测试是自包含的：只需要 Node.js，不依赖本机 DSH 安装或任何 profile 数据。

## 许可

[MIT](LICENSE)

## 边界

- 只读展示：不写 profile 配置、不安装/卸载/更新任何文件。
- 路由只返回当前 profile 的插件名称、版本、来源与兼容状态，仅通过 DSH 自身的 Web 服务提供给已连接的页面，不向外部服务发送任何数据（更新检查由 DSH 的插件管理器按你的配置访问 npm 注册表）。
