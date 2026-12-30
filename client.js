/**
 * Browser half of Plugin Overview.
 *
 * Contributes the「总览」tab to the Plugins page. Inventory, source grouping,
 * DSH compatibility and registry update checks all come from the Host route at
 * /x-plugin-overview; this module only renders and asks for a refresh.
 */
window.__ModuleLoader__.load({
  id: '@local/plugin-overview',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'pluginOverview'
    const ROUTE = '/x-plugin-overview'
    const GROUP_ORDER = ['external', 'bundled', 'local']

    const zh = {
      tabLabel: '总览',
      title: '插件总览',
      subtitle: '当前 DSH {version} · 共 {total} 个插件，已启用 {enabled} 个',
      refresh: '刷新',
      refreshing: '刷新中…',
      checkUpdates: '检查更新',
      checking: '检查中…',
      checkAllTitle: '检查 {count} 个可从注册表更新的插件',
      loading: '正在读取已安装的插件…',
      loadFailed: '无法读取插件列表',
      retry: '重试',
      requestFailed: '请求失败：{message}',
      searchPlaceholder: '搜索名称、包名或描述',
      searchLabel: '搜索插件',
      clearSearch: '清除搜索',
      group_external: '外源',
      group_bundled: 'dsh 自带',
      group_local: '用户自建',
      groupShort_external: '外',
      groupShort_bundled: 'DSH',
      groupShort_local: '自',
      groupHint_external: '从 npm、Git 或压缩包外部安装到当前 profile',
      groupHint_bundled: '随 DSH 安装包或桌面运行时提供',
      groupHint_local: '从本地目录链接安装的自建插件',
      countItems: '{count} 个',
      countFiltered: '{shown} / {total} 个',
      emptyGroup: '这个分类下暂时没有插件。',
      emptySearchGroup: '这个分类下没有匹配的插件。',
      emptySearch: '没有找到与「{query}」匹配的插件。',
      badgeEnabled: '已启用',
      badgeDisabled: '已停用',
      errorLine: '加载状态异常：{code}',
      details: '详情',
      detailsFor: '查看 {name} 的详情',
      sourceShipped: 'DSH 安装包',
      sourceRuntime: 'DSH 运行时提供',
      sourceRegistry: '注册表：{source}',
      sourceRegistryShort: '注册表安装',
      sourceLocalDir: '本地目录：{source}',
      sourceLocalShort: '本地自建',
      sourceArchive: '本地压缩包：{source}',
      sourceGit: 'Git：{source}',
      sourceUnknown: '来源未知',
      checkNamed: '检查 {name} 是否有新版本',
      compatOk: '兼容',
      compatBad: '不兼容',
      compatExempt: '不兼容 · 已豁免',
      compatUnknown: '兼容性未知',
      compatOkTitleDeclared: '与当前 DSH {runtime} 匹配，声明要求：{declared}',
      compatOkTitleUndeclared: '未声明 DSH 版本范围，按 DSH 兼容规则视为兼容',
      compatBadTitle: '与当前 DSH {runtime} 不匹配：{requirements}',
      compatBadDetail: '声明要求 {requirements}，当前 DSH {runtime} 不满足该要求。',
      compatExemptTitle: '声明要求 {requirements} 不满足当前 DSH {runtime}，但该版本已获豁免',
      compatExemptDetail: '声明要求 {requirements} 与当前 DSH {runtime} 不匹配，但该版本已获豁免。',
      compatUnknownTitle: '无法判断兼容性：{reason}',
      compatUnknownDetail: '无法判断兼容性：{reason}。',
      'compatReason_manifest-unreadable': '找不到插件包的 package.json',
      'compatReason_manifest-invalid': '插件包清单中的 DSH 版本要求格式无效',
      'compatReason_semver-unavailable': '无法加载版本比较组件 semver',
      'compatReason_runtime-version-invalid': '当前 DSH 版本号无效',
      'compatReason_unknown': '未知原因',
      updateCheck: '检查更新',
      updateChecking: '检查中…',
      updateCheckTitle: '点击检查这个插件在注册表是否有新版本',
      updateCheckingTitle: '正在询问注册表…',
      checkUpdateAgain: '重新检查',
      checkUpdateAgainTitle: '再次向注册表查询这个插件是否有新版本',
      updateBundled: '随 DSH 更新',
      updateBundledTitle: '随 DSH 安装包或运行时提供，不单独检查更新',
      updateLocal: '本地插件',
      updateLocalTitle: '本地自建插件没有注册表版本，不参与在线检查',
      updateArchive: '压缩包安装',
      updateArchiveTitle: '以本地压缩包安装的插件，不支持在线检查更新，请在详情页重新安装新版本',
      updateGit: 'Git 安装',
      updateGitTitle: 'Git 安装的插件请在「已安装」详情页中更新',
      updateUnavailable: '不支持在线检查',
      updateUnavailableTitle: '这个插件的安装来源不支持检查注册表新版本',
      updateLatest: '已是最新',
      updateLatestTitle: '已是最新的可安装版本',
      updateAvailable: '有新版本 v{version}',
      updateAvailableTitle: '有可安装的新版本 v{version}（当前 v{installed}），可在详情页更新',
      updateNewerIncompatible: 'v{version} 与当前 DSH 不兼容',
      updateNewerIncompatibleTitle: '注册表有更新版本 v{version}，但它与当前 DSH 不兼容，因此不作为可更新版本',
      updateNewerDeprecated: 'v{version} 已弃用',
      updateNewerDeprecatedTitle: '注册表有更新版本 v{version}，但已被标记为弃用',
      updateNewerNotBundle: 'v{version} 不是插件包',
      updateNewerNotBundleTitle: '注册表有更新版本 v{version}，但它未声明为 DSH 插件包',
      updateNewerPrerelease: '仅有预发布 v{version}',
      updateNewerPrereleaseTitle: '注册表只有预发布版本 v{version}，默认不作为更新',
      updateRefusedNotFound: '注册表未找到',
      updateRefusedNotFoundTitle: '注册表中找不到这个包',
      updateRefusedNetwork: '网络不可用',
      updateRefusedNetworkTitle: '无法连接注册表',
      updateRefusedNotUpdatable: '不支持在线检查',
      updateRefusedNotUpdatableTitle: '这个插件不是从注册表安装的',
      updateRefusedUnknown: '检查失败',
      updateRefusedUnknownTitle: '注册表查询失败',
      updateFailed: '检查失败',
      updateFailedTitle: '检查更新时出错',
      updateRegistryNote: '（安装源：{registry}）',
      updatesNoRegistry: '当前没有可从注册表检查更新的插件',
      updatesIdle: '{total} 个插件可从注册表检查更新，点击「检查更新」开始',
      updatesChecking: '正在检查 {total} 个插件…',
      updatesCheckingProgress: '正在检查：已检查 {checked}/{total}…',
      updatesCheckingCount: '正在检查 {count} 个插件…',
      updatesChecked: '已检查 {checked}/{total}',
      updatesFound: '发现 {count} 个新版本',
      updatesFailed: '{count} 个检查失败',
      updatesAllLatest: '全部已是最新',
    }

    const en = {
      tabLabel: 'Overview',
      title: 'Plugin overview',
      subtitle: 'DSH {version} · {total} plugins, {enabled} enabled',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      checkUpdates: 'Check for updates',
      checking: 'Checking…',
      checkAllTitle: 'Check {count} plugins that can be updated from a registry',
      loading: 'Reading installed plugins…',
      loadFailed: 'Could not read the plugin list',
      retry: 'Retry',
      requestFailed: 'Request failed: {message}',
      searchPlaceholder: 'Search by name, package or description',
      searchLabel: 'Search plugins',
      clearSearch: 'Clear search',
      group_external: 'External',
      group_bundled: 'Bundled with dsh',
      group_local: 'User-built',
      groupShort_external: 'EXT',
      groupShort_bundled: 'DSH',
      groupShort_local: 'LOCAL',
      groupHint_external: 'Installed into this profile from npm, Git or an archive',
      groupHint_bundled: 'Shipped with the DSH installation or desktop runtime',
      groupHint_local: 'Built locally and linked from a directory',
      countItems: '{count}',
      countFiltered: '{shown} / {total}',
      emptyGroup: 'No plugins in this group yet.',
      emptySearchGroup: 'No plugins in this group match.',
      emptySearch: 'No plugins match “{query}”.',
      badgeEnabled: 'Enabled',
      badgeDisabled: 'Disabled',
      errorLine: 'Loading problem: {code}',
      details: 'Details',
      detailsFor: 'Open details for {name}',
      sourceShipped: 'DSH installation',
      sourceRuntime: 'DSH runtime',
      sourceRegistry: 'Registry: {source}',
      sourceRegistryShort: 'Registry install',
      sourceLocalDir: 'Local directory: {source}',
      sourceLocalShort: 'Local build',
      sourceArchive: 'Local archive: {source}',
      sourceGit: 'Git: {source}',
      sourceUnknown: 'Unknown source',
      checkNamed: 'Check {name} for a newer version',
      compatOk: 'Compatible',
      compatBad: 'Incompatible',
      compatExempt: 'Incompatible · exempted',
      compatUnknown: 'Compatibility unknown',
      compatOkTitleDeclared: 'Compatible with DSH {runtime}; declared requirement: {declared}',
      compatOkTitleUndeclared: 'No DSH version range is declared; DSH treats it as compatible',
      compatBadTitle: 'Not compatible with DSH {runtime}: {requirements}',
      compatBadDetail: 'Declared requirement {requirements} is not satisfied by DSH {runtime}.',
      compatExemptTitle: 'Requirement {requirements} does not match DSH {runtime}, but this exact version is exempted',
      compatExemptDetail: 'Declared requirement {requirements} does not match DSH {runtime}, but this exact version is exempted.',
      compatUnknownTitle: 'Could not determine compatibility: {reason}',
      compatUnknownDetail: 'Compatibility could not be determined: {reason}.',
      'compatReason_manifest-unreadable': 'the package.json could not be found',
      'compatReason_manifest-invalid': 'the manifest has an invalid DSH version requirement',
      'compatReason_semver-unavailable': 'the semver implementation could not be loaded',
      'compatReason_runtime-version-invalid': 'the running DSH version is not valid semver',
      'compatReason_unknown': 'unknown reason',
      updateCheck: 'Check update',
      updateChecking: 'Checking…',
      updateCheckTitle: 'Check this plugin’s registry for a newer version',
      updateCheckingTitle: 'Asking the registry…',
      checkUpdateAgain: 'Check again',
      checkUpdateAgainTitle: 'Ask the registry again whether this plugin has a newer version',
      updateBundled: 'Follows DSH',
      updateBundledTitle: 'Shipped with the DSH installation or runtime; not checked on its own',
      updateLocal: 'Local plugin',
      updateLocalTitle: 'A local build has no registry version to check',
      updateArchive: 'Archive install',
      updateArchiveTitle: 'Installed from a local archive; online checks are unavailable, reinstall a newer archive from its details page',
      updateGit: 'Git install',
      updateGitTitle: 'Update Git-installed plugins from the Installed tab’s details page',
      updateUnavailable: 'No online check',
      updateUnavailableTitle: 'This install source has no registry version to check',
      updateLatest: 'Up to date',
      updateLatestTitle: 'Already the newest installable version',
      updateAvailable: 'New version v{version}',
      updateAvailableTitle: 'Installable version v{version} is available (installed v{installed}); update it from the details page',
      updateNewerIncompatible: 'v{version} is incompatible with this DSH',
      updateNewerIncompatibleTitle: 'The registry lists a newer v{version}, but it does not accept the running DSH and is not offered as an update',
      updateNewerDeprecated: 'v{version} is deprecated',
      updateNewerDeprecatedTitle: 'The registry lists a newer v{version}, but it is deprecated',
      updateNewerNotBundle: 'v{version} is not a plugin bundle',
      updateNewerNotBundleTitle: 'The registry lists a newer v{version}, but it does not declare a DSH bundle',
      updateNewerPrerelease: 'Only prerelease v{version}',
      updateNewerPrereleaseTitle: 'The registry only offers prerelease v{version}, which is not selected as an update by default',
      updateRefusedNotFound: 'Not on the registry',
      updateRefusedNotFoundTitle: 'The registry has no such package',
      updateRefusedNetwork: 'Registry unreachable',
      updateRefusedNetworkTitle: 'The registry could not be reached',
      updateRefusedNotUpdatable: 'No online check',
      updateRefusedNotUpdatableTitle: 'This plugin is not a registry-installed package',
      updateRefusedUnknown: 'Check failed',
      updateRefusedUnknownTitle: 'The registry query failed',
      updateFailed: 'Check failed',
      updateFailedTitle: 'Checking for updates failed',
      updateRegistryNote: ' (registry: {registry})',
      updatesNoRegistry: 'No installed plugin can be checked against a registry',
      updatesIdle: '{total} plugins can be checked on the registry; choose Check for updates to start',
      updatesChecking: 'Checking {total} plugins…',
      updatesCheckingProgress: 'Checking: {checked}/{total} done…',
      updatesCheckingCount: 'Checking {count} plugins…',
      updatesChecked: 'Checked {checked}/{total}',
      updatesFound: '{count} new versions found',
      updatesFailed: '{count} checks failed',
      updatesAllLatest: 'Everything is up to date',
    }

    const CSS = `
.po-root { width: 100%; min-width: 0; display: flex; flex-direction: column; gap: 14px; box-sizing: border-box; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; }
.po-root *, .po-root *::before, .po-root *::after { box-sizing: border-box; }
.po-hero { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px 24px; padding: 18px 20px; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 16px; background: var(--dsw-alias-bg-layer-1); }
.po-heroCopy { flex: 1 1 300px; min-width: 0; }
.po-title { margin: 0; font-size: 18px; line-height: 26px; font-weight: 600; letter-spacing: -0.01em; }
.po-subtitle { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.po-heroActions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.po-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; flex: none; height: 32px; margin: 0; padding: 0 12px; border: 0.5px solid transparent; border-radius: 9px; background: transparent; color: var(--dsw-alias-label-primary); font-family: inherit; font-size: 13px; line-height: 1; font-weight: 500; white-space: nowrap; cursor: pointer; transition: background-color 120ms ease, border-color 120ms ease, opacity 120ms ease; }
.po-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.po-btn:active:not(:disabled) { background: var(--dsw-alias-interactive-bg-active); }
.po-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.po-btn--outline { border-color: var(--dsw-alias-border-l2); }
.po-btn--primary { border-color: transparent; background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
.po-btn--primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); border-color: transparent; }
.po-btn--sm { height: 28px; padding: 0 10px; border-radius: 8px; font-size: 12px; }
.po-btn:focus-visible, .po-rowTitle:focus-visible, .po-groupToggle:focus-visible, .po-input:focus-visible, .po-clear:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.po-spinner { display: inline-block; width: 12px; height: 12px; flex: none; border: 1.5px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: po-spin 700ms linear infinite; }
@keyframes po-spin { to { transform: rotate(360deg); } }
.po-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.po-statCard { display: flex; align-items: flex-start; gap: 10px; min-width: 0; padding: 12px 14px; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
.po-groupMark { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 30px; height: 30px; border-radius: 9px; font-size: 11px; line-height: 1; font-weight: 600; letter-spacing: -0.01em; }
.po-groupMark--external { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.po-groupMark--bundled { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }
.po-groupMark--local { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); }
.po-statBody { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
.po-statLabelLine { display: flex; align-items: baseline; gap: 6px; }
.po-statLabel { font-size: 13px; font-weight: 600; }
.po-statValue { font-size: 13px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.po-statHint { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); }
.po-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.po-search { position: relative; flex: 1 1 240px; min-width: 180px; display: flex; align-items: center; }
.po-searchIcon { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--dsw-alias-label-tertiary); pointer-events: none; }
.po-input { width: 100%; height: 34px; margin: 0; padding: 0 10px 0 32px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 10px; background: transparent; color: inherit; font-family: inherit; font-size: 13px; line-height: 20px; outline: none; }
.po-search[data-has-query="true"] .po-input { padding-right: 58px; }
.po-input::placeholder { color: var(--dsw-alias-label-tertiary); }
.po-input:hover { background: var(--dsw-alias-interactive-bg-hover); }
.po-input:focus-visible { border-color: var(--dsw-alias-brand-primary); outline: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, transparent); outline-offset: 1px; }
.po-clear { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); height: 24px; padding: 0 7px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-tertiary); font: inherit; font-size: 11px; cursor: pointer; }
.po-clear:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
.po-updateSummary { flex: 1 1 auto; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px 10px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.po-updateSummary strong { color: var(--dsw-alias-label-primary); font-weight: 600; }
.po-banner { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.po-group { display: flex; flex-direction: column; gap: 8px; }
.po-groupHead { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; padding: 2px 2px 0; }
.po-groupToggle { display: inline-flex; align-items: center; gap: 8px; margin: 0; padding: 4px 6px 4px 4px; border: 0; border-radius: 9px; background: transparent; color: inherit; font: inherit; cursor: pointer; text-align: left; }
.po-groupToggle:hover { background: var(--dsw-alias-interactive-bg-hover); }
.po-groupName { font-size: 14px; line-height: 22px; font-weight: 600; }
.po-groupCount { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.po-chevron { width: 7px; height: 7px; margin-left: 2px; border-right: 1.5px solid var(--dsw-alias-label-tertiary); border-bottom: 1.5px solid var(--dsw-alias-label-tertiary); transform: rotate(45deg) translateY(-2px); transition: transform 120ms ease; }
.po-chevron[data-collapsed="true"] { transform: rotate(-45deg); }
.po-groupHint { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.po-list { list-style: none; display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; }
.po-row { border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); transition: background-color 120ms ease; }
.po-row:hover { background: var(--dsw-alias-bg-layer-2); }
.po-rowMain { display: flex; align-items: flex-start; gap: 10px; padding: 11px 12px; }
.po-icon { flex: none; width: 30px; height: 30px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); overflow: hidden; font-size: 12px; line-height: 1; font-weight: 600; }
.po-icon img { width: 24px; height: 24px; object-fit: contain; display: block; }
.po-rowInfo { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.po-rowTitleLine { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 7px; min-width: 0; }
.po-rowTitle { margin: 0; padding: 0; border: 0; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 20px; font-weight: 600; text-align: left; cursor: pointer; max-width: 100%; overflow-wrap: anywhere; }
.po-rowTitle:hover { text-decoration: underline; text-underline-offset: 2px; }
.po-version { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.po-rowMeta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 7px; min-width: 0; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); }
.po-pkgName { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.po-sep { opacity: 0.6; }
.po-source { min-width: 0; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.po-note { margin: 2px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.po-note--warn { color: var(--dsw-alias-state-warn-primary); }
.po-note--error { color: var(--dsw-alias-state-error-primary); }
.po-desc { margin: 1px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.po-errorLine { margin: 1px 0 0; color: var(--dsw-alias-state-error-primary); font-size: 11px; line-height: 16px; }
.po-rowActions { flex: none; display: flex; align-items: center; gap: 6px; padding-top: 1px; }
.po-badge { display: inline-flex; align-items: center; gap: 4px; flex: none; height: 20px; padding: 0 7px; border: 0.5px solid transparent; border-radius: 6px; font-family: inherit; font-size: 11px; line-height: 1; font-weight: 500; white-space: nowrap; letter-spacing: 0; }
.po-badge--ok { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 24%, transparent); }
.po-badge--warn { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 11%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 24%, transparent); }
.po-badge--error { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 24%, transparent); }
.po-badge--brand { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, transparent); }
.po-badge--idle { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 7%, transparent); border-color: var(--dsw-alias-border-l1); }
.po-state { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 48px 20px; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 16px; background: var(--dsw-alias-bg-layer-1); text-align: center; color: var(--dsw-alias-label-secondary); }
.po-stateTitle { margin: 0; font-size: 14px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.po-stateDetail { margin: 0; font-size: 12px; color: var(--dsw-alias-label-tertiary); max-width: 560px; overflow-wrap: anywhere; }
.po-stateSpinner { width: 18px; height: 18px; border-width: 2px; }
.po-empty { margin: 0; padding: 16px 14px; border: 0.5px dashed var(--dsw-alias-border-l2); border-radius: 12px; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; text-align: center; list-style: none; }
@media (max-width: 760px) { .po-stats { grid-template-columns: 1fr; } }
@media (max-width: 560px) { .po-rowMain { flex-wrap: wrap; } .po-rowActions { width: 100%; justify-content: flex-end; padding-top: 0; } }
@media (prefers-reduced-motion: reduce) { .po-spinner { animation: none; border-right-color: currentColor; opacity: 0.55; } .po-chevron, .po-row, .po-btn { transition-duration: 0.01ms; } }
`

    async function fetchInventory() {
      const response = await fetch(`${ROUTE}/data`, { method: 'GET', headers: { accept: 'application/json' } })
      let payload = null
      try { payload = await response.json() } catch { /* reported below */ }
      if (!response.ok || payload?.ok !== true || !Array.isArray(payload.items)) {
        throw new Error(payload?.error || `HTTP ${response.status}`)
      }
      return payload
    }

    async function fetchCheck(names) {
      const response = await fetch(`${ROUTE}/check`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(names === undefined ? {} : { names }),
      })
      let payload = null
      try { payload = await response.json() } catch { /* reported below */ }
      if (!response.ok || payload?.ok !== true || payload.results === null || typeof payload.results !== 'object') {
        throw new Error(payload?.error || `HTTP ${response.status}`)
      }
      return payload
    }

    function createOverview(ctx) {
      const t = ctx.locale.bind(NS)

      function resolveText(value) {
        if (value === null || value === undefined) return ''
        if (typeof value === 'string') return value
        try {
          const resolved = ctx.locale.resolveText(value)
          if (typeof resolved === 'string' && resolved.length > 0) return resolved
        } catch {
          // Fall through to a plain pick below.
        }
        if (typeof value === 'object') {
          if (typeof value.en === 'string') return value.en
          const first = Object.values(value).find(item => typeof item === 'string')
          if (typeof first === 'string') return first
        }
        return ''
      }

      function Spinner(props) {
        const extra = props && props.big ? ' po-stateSpinner' : ''
        return h('span', { className: `po-spinner${extra}`, 'aria-hidden': 'true' })
      }

      function BundleIcon(props) {
        const [failed, setFailed] = useState(false)
        const src = typeof props.src === 'string' && props.src.length > 0 ? props.src : null
        if (src !== null && !failed) {
          return h('span', { className: 'po-icon', 'aria-hidden': 'true' },
            h('img', { src, alt: '', width: 24, height: 24, onError: () => { setFailed(true) } }))
        }
        const label = (props.label || '?').trim()
        return h('span', { className: 'po-icon', 'aria-hidden': 'true' }, Array.from(label)[0] || '?')
      }

      function compatView(compat, tx) {
        const requirements = compat?.requirements
          ? Object.entries(compat.requirements).map(([name, range]) => `${name} ${range}`).join(', ')
          : ''
        const declared = typeof compat?.declared === 'string' && compat.declared.length > 0 ? compat.declared : null
        const runtime = compat?.runtimeVersion || '?'
        switch (compat?.status) {
          case 'compatible':
            return {
              tone: 'ok', text: tx('compatOk'),
              title: declared
                ? tx('compatOkTitleDeclared', { runtime, declared })
                : tx('compatOkTitleUndeclared'),
            }
          case 'incompatible':
            return { tone: 'error', text: tx('compatBad'), title: tx('compatBadTitle', { runtime, requirements }) }
          case 'exempted':
            return { tone: 'warn', text: tx('compatExempt'), title: tx('compatExemptTitle', { runtime, requirements }) }
          default: {
            const reason = tx(`compatReason_${compat?.reason ?? 'unknown'}`)
            return { tone: 'idle', text: tx('compatUnknown'), title: tx('compatUnknownTitle', { reason }) }
          }
        }
      }

      /** Visible explanation for a plugin that is not plainly compatible; null for a compatible one. */
      function compatDetail(compat, tx) {
        if (compat === null || compat === undefined || compat.status === 'compatible') return null
        const requirements = compat.requirements
          ? Object.entries(compat.requirements).map(([name, range]) => `${name} ${range}`).join(', ')
          : ''
        const runtime = compat.runtimeVersion || '?'
        if (compat.status === 'incompatible') return { tone: 'error', text: tx('compatBadDetail', { requirements, runtime }) }
        if (compat.status === 'exempted') return { tone: 'warn', text: tx('compatExemptDetail', { requirements, runtime }) }
        const reason = tx(`compatReason_${compat.reason ?? 'unknown'}`)
        return { tone: 'warn', text: tx('compatUnknownDetail', { reason }) }
      }

      function sourceText(item, tx) {
        const source = item.source ?? { kind: 'unknown', label: '' }
        switch (source.kind) {
          case 'shipped': return tx('sourceShipped')
          case 'runtime': return tx('sourceRuntime')
          case 'registry': return typeof source.label === 'string' && source.label.length > 0
            ? tx('sourceRegistry', { source: source.label })
            : tx('sourceRegistryShort')
          case 'link': return typeof source.label === 'string' && source.label.length > 0
            ? tx('sourceLocalDir', { source: source.label })
            : tx('sourceLocalShort')
          case 'archive': return tx('sourceArchive', { source: source.label ?? '' })
          case 'git': return tx('sourceGit', { source: source.label ?? '' })
          default: return tx('sourceUnknown')
        }
      }

      function updateView(item, check, tx) {
        if (item.updateKind !== 'registry') {
          if (item.updateKind === 'git') return { badge: { tone: 'idle', text: tx('updateGit'), title: tx('updateGitTitle') } }
          if (item.group === 'bundled' || item.source?.kind === 'shipped' || item.source?.kind === 'runtime') {
            return { badge: { tone: 'idle', text: tx('updateBundled'), title: tx('updateBundledTitle') } }
          }
          if (item.source?.kind === 'link') return { badge: { tone: 'idle', text: tx('updateLocal'), title: tx('updateLocalTitle') } }
          if (item.source?.kind === 'archive') return { badge: { tone: 'idle', text: tx('updateArchive'), title: tx('updateArchiveTitle') } }
          return { badge: { tone: 'idle', text: tx('updateUnavailable'), title: tx('updateUnavailableTitle') } }
        }
        if (check === undefined) {
          return { badge: null, actionLabel: tx('updateCheck'), actionTitle: tx('updateCheckTitle'), busy: false }
        }
        if (check.phase === 'checking') {
          return { badge: null, actionLabel: tx('updateChecking'), actionTitle: tx('updateCheckingTitle'), busy: true }
        }
        const result = check.result ?? { status: 'error', reason: 'request-failed' }
        const registryNote = typeof result.registry === 'string' && result.registry.length > 0
          ? tx('updateRegistryNote', { registry: result.registry }) : ''
        const actionLabel = tx('checkUpdateAgain')
        const actionTitle = tx('checkUpdateAgainTitle')
        if (result.status === 'listed') {
          if (typeof result.candidate === 'string' && result.candidate !== item.version) {
            return {
              badge: {
                tone: 'brand',
                text: tx('updateAvailable', { version: result.candidate }),
                title: `${tx('updateAvailableTitle', { version: result.candidate, installed: item.version ?? '?' })}${registryNote}`,
              },
              actionLabel, actionTitle, busy: false,
            }
          }
          const latest = result.latest
          if (latest !== null && latest !== undefined) {
            if (latest.incompatible === true) {
              return {
                badge: { tone: 'warn', text: tx('updateNewerIncompatible', { version: latest.version }), title: tx('updateNewerIncompatibleTitle', { version: latest.version }) },
                actionLabel, actionTitle, busy: false,
              }
            }
            if (typeof latest.deprecated === 'string') {
              return {
                badge: { tone: 'warn', text: tx('updateNewerDeprecated', { version: latest.version }), title: `${tx('updateNewerDeprecatedTitle', { version: latest.version })} ${latest.deprecated}` },
                actionLabel, actionTitle, busy: false,
              }
            }
            if (latest.bundle !== true) {
              return {
                badge: { tone: 'warn', text: tx('updateNewerNotBundle', { version: latest.version }), title: tx('updateNewerNotBundleTitle', { version: latest.version }) },
                actionLabel, actionTitle, busy: false,
              }
            }
            if (latest.prerelease === true) {
              return {
                badge: { tone: 'idle', text: tx('updateNewerPrerelease', { version: latest.version }), title: tx('updateNewerPrereleaseTitle', { version: latest.version }) },
                actionLabel, actionTitle, busy: false,
              }
            }
          }
          return { badge: { tone: 'ok', text: tx('updateLatest'), title: `${tx('updateLatestTitle')}${registryNote}` }, actionLabel, actionTitle, busy: false }
        }
        if (result.status === 'refused') {
          const keys = {
            'not-found': ['updateRefusedNotFound', 'updateRefusedNotFoundTitle'],
            network: ['updateRefusedNetwork', 'updateRefusedNetworkTitle'],
            'not-updatable': ['updateRefusedNotUpdatable', 'updateRefusedNotUpdatableTitle'],
            unknown: ['updateRefusedUnknown', 'updateRefusedUnknownTitle'],
          }
          const pair = keys[result.reason] ?? keys.unknown
          const detail = typeof result.detail === 'string' && result.detail.length > 0 ? ` ${result.detail}` : ''
          return { badge: { tone: 'error', text: tx(pair[0]), title: `${tx(pair[1])}${detail}` }, actionLabel, actionTitle, busy: false }
        }
        const detail = typeof result.detail === 'string' && result.detail.length > 0 ? ` ${result.detail}` : ''
        return { badge: { tone: 'error', text: tx('updateFailed'), title: `${tx('updateFailedTitle')}${detail}` }, actionLabel, actionTitle, busy: false }
      }

      function Overview(props) {
        const tx = typeof props.t === 'function' ? props.t : t
        const [phase, setPhase] = useState('loading')
        const [data, setData] = useState(null)
        const [loadError, setLoadError] = useState('')
        const [banner, setBanner] = useState(null)
        const [refreshing, setRefreshing] = useState(false)
        const [checks, setChecks] = useState({})
        const [checkingAll, setCheckingAll] = useState(false)
        const [query, setQuery] = useState('')
        const [collapsed, setCollapsed] = useState({})

        const alive = useRef(true)
        const seq = useRef(0)
        const epoch = useRef(0)
        const checksRef = useRef(checks)
        const checkAllRunning = useRef(false)
        checksRef.current = checks

        const load = useCallback(async (mode) => {
          const ticket = ++seq.current
          if (mode === 'initial') { setPhase('loading'); setLoadError('') }
          if (mode === 'refresh') { setRefreshing(true); setBanner(null) }
          try {
            const next = await fetchInventory()
            if (!alive.current || ticket !== seq.current) return
            epoch.current += 1
            setData(next)
            setPhase('ready')
            setChecks({})
            setBanner(null)
          } catch (error) {
            if (!alive.current || ticket !== seq.current) return
            const message = error instanceof Error ? error.message : String(error)
            if (mode === 'initial') { setPhase('error'); setLoadError(message) }
            else setBanner(message)
          } finally {
            if (alive.current && ticket === seq.current && mode === 'refresh') setRefreshing(false)
          }
        }, [])

        useEffect(() => {
          alive.current = true
          void load('initial')
          return () => { alive.current = false }
        }, [load])

        useEffect(() => {
          if (typeof props.subscribeHost !== 'function') return undefined
          return props.subscribeHost(() => { void load('silent') })
        }, [props.subscribeHost, load])

        const items = data?.items ?? []
        const runtimeVersion = data?.runtimeVersion ?? ''
        const registryItems = useMemo(() => items.filter(item => item.updateKind === 'registry'), [items])

        const checkAll = useCallback(async () => {
          if (checkAllRunning.current || registryItems.length === 0) return
          const names = registryItems.map(item => item.name)
          checkAllRunning.current = true
          setCheckingAll(true)
          setBanner(null)
          const myEpoch = epoch.current
          setChecks(current => {
            const next = { ...current }
            for (const name of names) next[name] = { phase: 'checking' }
            return next
          })
          const queue = [...names]
          // A few workers report each package as soon as its answer arrives, so the
          // summary and row badges fill in progressively on slow registries.
          const worker = async () => {
            for (;;) {
              const name = queue.shift()
              if (name === undefined) return
              try {
                const payload = await fetchCheck([name])
                if (!alive.current || epoch.current !== myEpoch) return
                const result = payload.results?.[name]
                setChecks(current => ({ ...current, [name]: { phase: 'done', result: result ?? { status: 'error', reason: 'request-failed', detail: 'missing result' } } }))
              } catch (error) {
                if (!alive.current || epoch.current !== myEpoch) return
                const message = error instanceof Error ? error.message : String(error)
                setChecks(current => ({ ...current, [name]: { phase: 'done', result: { status: 'error', reason: 'request-failed', detail: message } } }))
                setBanner(message)
              }
            }
          }
          try {
            await Promise.all(Array.from({ length: Math.min(4, names.length) }, worker))
          } finally {
            checkAllRunning.current = false
            if (alive.current) setCheckingAll(false)
          }
        }, [registryItems])

        const checkOne = useCallback(async (name) => {
          if (checksRef.current[name]?.phase === 'checking') return
          const myEpoch = epoch.current
          setBanner(null)
          setChecks(current => ({ ...current, [name]: { phase: 'checking' } }))
          try {
            const payload = await fetchCheck([name])
            if (!alive.current || epoch.current !== myEpoch) return
            const result = payload.results?.[name]
            setChecks(current => ({ ...current, [name]: { phase: 'done', result: result ?? { status: 'error', reason: 'request-failed', detail: 'missing result' } } }))
          } catch (error) {
            if (!alive.current || epoch.current !== myEpoch) return
            const message = error instanceof Error ? error.message : String(error)
            setChecks(current => ({ ...current, [name]: { phase: 'done', result: { status: 'error', reason: 'request-failed', detail: message } } }))
          }
        }, [])

        const updateSummary = useMemo(() => {
          let checked = 0
          let checking = 0
          let updatable = 0
          let failed = 0
          for (const item of registryItems) {
            const check = checks[item.name]
            if (check?.phase === 'checking') { checking += 1; continue }
            if (check?.phase !== 'done') continue
            checked += 1
            const result = check.result
            if (result?.status === 'listed') {
              if (typeof result.candidate === 'string' && result.candidate !== item.version) updatable += 1
            } else if (result?.status === 'refused' || result?.status === 'error') {
              failed += 1
            }
          }
          return { checked, checking, updatable, failed, total: registryItems.length }
        }, [registryItems, checks])

        const normalizedQuery = query.trim().toLocaleLowerCase()
        const matches = useCallback((item) => {
          if (normalizedQuery === '') return true
          const haystack = [
            resolveText(item.title), item.name, resolveText(item.description),
            item.version ?? '', sourceText(item, tx),
          ].join(' ').toLocaleLowerCase()
          return haystack.includes(normalizedQuery)
        }, [normalizedQuery, tx])

        const groups = GROUP_ORDER.map(id => {
          const all = items.filter(item => item.group === id)
          return { id, total: all.length, visible: normalizedQuery === '' ? all : all.filter(matches) }
        })
        const visibleTotal = groups.reduce((sum, group) => sum + group.visible.length, 0)
        const groupsToRender = normalizedQuery === '' ? groups : groups.filter(group => group.visible.length > 0)

        const toggleGroup = useCallback((id) => {
          setCollapsed(current => ({ ...current, [id]: current[id] !== true }))
        }, [])

        const style = h('style', { key: 'style', dangerouslySetInnerHTML: { __html: CSS } })

        if (phase === 'loading') {
          return h('div', { className: 'po-root', 'data-plugin-overview': '', 'aria-busy': 'true' },
            style,
            h('div', { className: 'po-state', role: 'status' },
              h(Spinner, { big: true }),
              h('p', { className: 'po-stateTitle' }, tx('loading'))))
        }

        if (phase === 'error' || data === null) {
          return h('div', { className: 'po-root', 'data-plugin-overview': '' },
            style,
            h('div', { className: 'po-state', role: 'alert' },
              h('p', { className: 'po-stateTitle' }, tx('loadFailed')),
              loadError.length > 0 ? h('p', { className: 'po-stateDetail' }, loadError) : null,
              h('button', { type: 'button', className: 'po-btn po-btn--primary', onClick: () => { void load('initial') } }, tx('retry'))))
        }

        const summaryNodes = []
        if (updateSummary.total === 0) {
          summaryNodes.push(h('span', { key: 'none' }, tx('updatesNoRegistry')))
        } else if (checkingAll) {
          summaryNodes.push(h('span', { key: 'checking' }, tx('updatesCheckingProgress', { checked: updateSummary.checked, total: updateSummary.total })))
        } else if (updateSummary.checking > 0) {
          if (updateSummary.checked > 0) {
            summaryNodes.push(h('span', { key: 'checked' }, tx('updatesChecked', { checked: updateSummary.checked, total: updateSummary.total })))
          }
          summaryNodes.push(h('span', { key: 'checking' }, tx('updatesCheckingCount', { count: updateSummary.checking })))
        } else if (updateSummary.checked === 0) {
          summaryNodes.push(h('span', { key: 'idle' }, tx('updatesIdle', { total: updateSummary.total })))
        } else {
          summaryNodes.push(h('span', { key: 'checked' }, tx('updatesChecked', { checked: updateSummary.checked, total: updateSummary.total })))
          if (updateSummary.updatable > 0) {
            summaryNodes.push(h('strong', { key: 'found' }, tx('updatesFound', { count: updateSummary.updatable })))
          } else if (updateSummary.checked === updateSummary.total && updateSummary.failed === 0) {
            summaryNodes.push(h('span', { key: 'latest' }, tx('updatesAllLatest')))
          }
          if (updateSummary.failed > 0) {
            summaryNodes.push(h('span', { key: 'failed' }, tx('updatesFailed', { count: updateSummary.failed })))
          }
        }

        const renderRow = (item) => {
          const title = resolveText(item.title) || item.name
          const description = resolveText(item.description)
          const compat = compatView(item.compatibility, tx)
          const compatNote = compatDetail(item.compatibility, tx)
          const update = updateView(item, checks[item.name], tx)
          const source = sourceText(item, tx)
          const open = () => { if (typeof props.openPackage === 'function') props.openPackage(item.name) }

          const updateNode = update.badge === null || update.badge === undefined
            ? null
            : h('span', { className: `po-badge po-badge--${update.badge.tone}`, title: update.badge.title }, update.badge.text)
          const checkButton = item.updateKind === 'registry'
            ? h('button', {
                type: 'button', className: 'po-btn po-btn--sm po-btn--outline',
                title: update.actionTitle,
                'aria-label': tx('checkNamed', { name: title }),
                disabled: update.busy === true,
                onClick: () => { void checkOne(item.name) },
              }, update.busy === true ? h(Spinner) : null, update.actionLabel)
            : null

          return h('li', { key: item.name, className: 'po-row', 'data-package': item.name, 'data-group': item.group },
            h('div', { className: 'po-rowMain' },
              h(BundleIcon, { key: item.icon ?? item.name, src: item.icon, label: title }),
              h('div', { className: 'po-rowInfo' },
                h('div', { className: 'po-rowTitleLine' },
                  h('button', { type: 'button', className: 'po-rowTitle', title: tx('detailsFor', { name: title }), onClick: open }, title),
                  item.version ? h('span', { className: 'po-version' }, `v${item.version}`) : null,
                  h('span', {
                    className: `po-badge po-badge--${item.enabled ? 'ok' : 'idle'}`,
                    title: item.enabled ? tx('badgeEnabled') : tx('badgeDisabled'),
                  }, item.enabled ? tx('badgeEnabled') : tx('badgeDisabled')),
                  updateNode),
                h('div', { className: 'po-rowMeta' },
                  h('code', { className: 'po-pkgName' }, item.name),
                  h('span', { className: 'po-sep', 'aria-hidden': 'true' }, '·'),
                  h('span', { className: 'po-badge po-badge--' + compat.tone, title: compat.title }, compat.text),
                  h('span', { className: 'po-sep', 'aria-hidden': 'true' }, '·'),
                  h('span', { className: 'po-source', title: source }, source)),
                compatNote === null ? null : h('p', { className: `po-note po-note--${compatNote.tone}`, role: 'note' }, compatNote.text),
                description.length > 0 ? h('p', { className: 'po-desc', title: description }, description) : null,
                item.error ? h('p', { className: 'po-errorLine' }, tx('errorLine', { code: item.error })) : null),
              h('div', { className: 'po-rowActions' },
                checkButton,
                h('button', { type: 'button', className: 'po-btn po-btn--sm po-btn--outline', 'aria-label': tx('detailsFor', { name: title }), onClick: open },
                  tx('details'), h('span', { 'aria-hidden': 'true' }, '→')))))
        }

        return h('div', { className: 'po-root', 'data-plugin-overview': '', 'aria-busy': refreshing || checkingAll ? 'true' : undefined },
          style,
          h('header', { className: 'po-hero' },
            h('div', { className: 'po-heroCopy' },
              h('h2', { className: 'po-title' }, tx('title')),
              h('p', { className: 'po-subtitle' }, tx('subtitle', {
                version: runtimeVersion || '—', total: String(data.total), enabled: String(data.enabled),
              }))),
            h('div', { className: 'po-heroActions' },
              h('button', {
                type: 'button', className: 'po-btn po-btn--outline', disabled: refreshing,
                onClick: () => { void load('refresh') },
              }, refreshing ? h(Spinner) : null, refreshing ? tx('refreshing') : tx('refresh')),
              h('button', {
                type: 'button', className: 'po-btn po-btn--primary',
                disabled: checkingAll || registryItems.length === 0,
                title: tx('checkAllTitle', { count: String(registryItems.length) }),
                onClick: () => { void checkAll() },
              }, checkingAll ? h(Spinner) : null, checkingAll ? tx('checking') : tx('checkUpdates')))),
          banner === null ? null : h('div', { className: 'po-banner', role: 'alert' }, tx('requestFailed', { message: banner })),

          h('div', { className: 'po-stats' },
            groups.map(group => h('div', { key: group.id, className: 'po-statCard', 'data-group': group.id },
              h('span', { className: `po-groupMark po-groupMark--${group.id}`, 'aria-hidden': 'true' }, tx(`groupShort_${group.id}`)),
              h('div', { className: 'po-statBody' },
                h('div', { className: 'po-statLabelLine' },
                  h('span', { className: 'po-statLabel' }, tx(`group_${group.id}`)),
                  h('span', { className: 'po-statValue' }, '· ', tx('countItems', { count: String(group.total) }))),
                h('span', { className: 'po-statHint' }, tx(`groupHint_${group.id}`)))))),

          h('div', { className: 'po-toolbar' },
            h('div', { className: 'po-search', 'data-has-query': query !== '' ? 'true' : undefined },
              h('svg', { className: 'po-searchIcon', width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': 'true' },
                h('circle', { cx: 6, cy: 6, r: 4.2, stroke: 'currentColor', strokeWidth: 1.3 }),
                h('path', { d: 'M9.2 9.2 12.2 12.2', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' })),
              h('input', {
                type: 'text', className: 'po-input', value: query, spellCheck: false,
                placeholder: tx('searchPlaceholder'), 'aria-label': tx('searchLabel'),
                onChange: event => { setQuery(event.target.value) },
              }),
              query !== ''
                ? h('button', { type: 'button', className: 'po-clear', onClick: () => { setQuery('') } }, tx('clearSearch'))
                : null),
            h('div', { className: 'po-updateSummary', role: 'status', 'aria-live': 'polite' }, summaryNodes)),

          normalizedQuery !== '' && visibleTotal === 0
            ? h('div', { className: 'po-empty', role: 'status' }, tx('emptySearch', { query: query.trim() }))
            : groupsToRender.map((group) => {
                const isCollapsed = collapsed[group.id] === true
                const bodyId = `po-group-${group.id}`
                return h('section', { key: group.id, className: 'po-group', 'data-group': group.id, 'aria-labelledby': `${bodyId}-title` },
                  h('div', { className: 'po-groupHead' },
                    h('button', {
                      type: 'button', id: `${bodyId}-title`, className: 'po-groupToggle',
                      'aria-expanded': !isCollapsed, 'aria-controls': bodyId,
                      onClick: () => { toggleGroup(group.id) },
                    },
                    h('span', { className: `po-groupMark po-groupMark--${group.id}`, 'aria-hidden': 'true' }, tx(`groupShort_${group.id}`)),
                    h('span', { className: 'po-groupName' }, tx(`group_${group.id}`)),
                    h('span', { className: 'po-groupCount' }, normalizedQuery === ''
                      ? tx('countItems', { count: String(group.total) })
                      : tx('countFiltered', { shown: String(group.visible.length), total: String(group.total) })),
                    h('span', { className: 'po-chevron', 'data-collapsed': isCollapsed ? 'true' : undefined, 'aria-hidden': 'true' })),
                    h('span', { className: 'po-groupHint' }, tx(`groupHint_${group.id}`))),
                  isCollapsed ? null : h('ul', { className: 'po-list', id: bodyId },
                    group.visible.length === 0
                      ? h('li', { className: 'po-empty' }, tx('emptyGroup'))
                      : group.visible.map(renderRow)))
              }))
      }

      return Overview
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'plugin-overview: dictionaries')
      const t = ctx.locale.bind(NS)
      const Overview = createOverview(ctx)

      // Let the open tab refresh when the profile's plugins change elsewhere.
      const listeners = new Set()
      const notifyHostChange = () => {
        for (const listener of [...listeners]) {
          try { listener() } catch { /* one listener failing must not stop the rest */ }
        }
      }
      ctx.effect(() => {
        const disposers = []
        try { disposers.push(ctx.remote.$on('plugin-manager/changed', notifyHostChange)) } catch { /* remote events unavailable */ }
        try { disposers.push(ctx.on('connection/reset', notifyHostChange)) } catch { /* connection events unavailable */ }
        return () => {
          for (const dispose of disposers) {
            try { dispose() } catch { /* already gone */ }
          }
        }
      }, 'plugin-overview: host invalidations')
      const subscribeHost = (listener) => {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      }

      ctx.slots.inject('plugins.tab', () => ctx.slots.register({
        name: 'plugins.tab',
        id: 'plugin-overview',
        order: -10,
        label: () => t('tabLabel'),
        locale: NS,
        inject: () => ({ subscribeHost }),
      }, Overview))
    }

    return {
      inject: ['slots', 'locale', 'remote'],
      apply,
    }
  },
})
