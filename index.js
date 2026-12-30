/**
 * Host half of Plugin Overview.
 *
 * Serves the read-only inventory behind the「插件总览」tab of the Plugins page:
 * every bundle that is currently present is classified by where it comes from
 * (external install, shipped with DSH, or built locally), checked against the
 * running DSH version using the same rules as DSH's own compatibility preflight,
 * and can be asked for newer registry versions through the profile's plugin
 * manager. Nothing here installs, removes or reconfigures a plugin.
 */
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

export const inject = ['webServer']

/** Same-origin route prefix serving `GET /data` and `POST /check`. */
export const ROUTE_PREFIX = '/x-plugin-overview'

/** The three automatic groups, in display order. */
export const GROUP_IDS = Object.freeze(['external', 'bundled', 'local'])

/** DSH peer specs whose `workspace:` form means "the running DSH version". */
const WORKSPACE_RANGES = new Set(['workspace:^', 'workspace:~', 'workspace:*'])
const ARCHIVE_RE = /\.(?:tgz|tar\.gz|tar|zip)$/i
const PACKAGE_NAME_RE = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i
const MAX_BODY_BYTES = 64 * 1024
const MAX_CHECK_NAMES = 500
const CHECK_CONCURRENCY = 4
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Pick the text a locale-less consumer can read; the Client resolves its own locale. */
function plainText(value) {
  if (typeof value === 'string') return value
  if (isObject(value)) {
    if (typeof value.en === 'string') return value.en
    const first = Object.values(value).find(item => typeof item === 'string')
    if (typeof first === 'string') return first
  }
  return ''
}

/** Remove URL user information before a source spec is shown in the page. */
function sanitizeSource(source) {
  return source.replace(/\/\/[^/?#@]+@/g, '//')
}

/**
 * Describe where a bundle came from without touching the network.
 * `link` covers both `link:` dependencies and plain local directory paths.
 * @param {object} bundle a BundleInfo record.
 * @returns {{kind: 'shipped'|'runtime'|'link'|'archive'|'git'|'registry'|'unknown', label: string}}
 */
export function sourceFacts(bundle) {
  if (bundle.availability === 'installation') return { kind: 'shipped', label: '' }
  const raw = typeof bundle.source === 'string' ? bundle.source.trim() : ''
  if (raw !== '') {
    const source = sanitizeSource(raw)
    if (source.startsWith('link:')) return { kind: 'link', label: source.slice(5) }
    if (source.startsWith('file:')) {
      const target = source.slice(5)
      return ARCHIVE_RE.test(target) ? { kind: 'archive', label: target } : { kind: 'link', label: target }
    }
    if (/^(?:\.{1,2}[\\/]|[\\/]|[A-Za-z]:[\\/])/.test(source)) return { kind: 'link', label: source }
    if (/^(?:git\+|git:|github:|gitlab:|bitbucket:|https?:\/\/)/i.test(source)) return { kind: 'git', label: source }
    return { kind: 'registry', label: source }
  }
  if (bundle.availability === 'profile' && bundle.enabled === true && bundle.installed !== true) {
    return { kind: 'runtime', label: '' }
  }
  if (typeof bundle.name === 'string' && bundle.name.startsWith('@local/')) return { kind: 'link', label: '' }
  return { kind: 'unknown', label: '' }
}

/**
 * Decide which automatic group a bundle belongs to.
 *
 * - `bundled`: shipped by the DSH installation, or contributed by the DSH runtime itself.
 * - `external`: installed into the profile from outside (npm registry, Git, tarball).
 * - `local`: installed from a local directory (`link:` or a path), i.e. user-built.
 *
 * Bundles that are only offered by an on-demand catalog and are not installed are omitted.
 * @param {object} bundle a BundleInfo record.
 * @returns {'external'|'bundled'|'local'|null}
 */
export function classifyBundle(bundle) {
  if (bundle.availability === 'installation') return 'bundled'
  if (bundle.availability === 'missing' && bundle.installed !== true && bundle.enabled !== true) return null
  if (bundle.installed === true) {
    const { kind } = sourceFacts(bundle)
    if (kind === 'link') return 'local'
    if (kind === 'unknown' && typeof bundle.name === 'string' && bundle.name.startsWith('@local/')) return 'local'
    return 'external'
  }
  // Selected in the profile without being a profile dependency (for example the
  // Desktop host bundle): it is part of the DSH runtime rather than an install.
  if (bundle.enabled === true || bundle.availability === 'profile') return 'bundled'
  return null
}

function satisfies(semver, runtimeVersion, range) {
  return typeof range === 'string' && range.trim() !== '' && semver.satisfies(runtimeVersion, range, { includePrerelease: true })
}

/**
 * Evaluate a package manifest against the running DSH version with the same rules as
 * DSH's compatibility preflight: an own `engines.dsh` range decides alone; otherwise
 * every `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` peer must accept the runtime.
 * @param {unknown} manifest parsed package.json, or undefined when it could not be read.
 * @param {string} runtimeVersion running DSH version.
 * @param {Record<string, readonly string[]>} exemptions saved exact-version exemptions.
 * @param {object|undefined} semver a semver implementation (satisfies with includePrerelease).
 * @returns {{status: 'compatible'|'incompatible'|'exempted'|'unknown', runtimeVersion: string, requirements: Record<string,string>|null, declared: string|null, reason: string|null}}
 */
export function evaluateCompat(manifest, runtimeVersion, exemptions = {}, semver = undefined) {
  /** @type {{status: 'unknown', runtimeVersion: string, requirements: null, declared: null, reason: string}} */
  const unknown = reason => ({ status: 'unknown', runtimeVersion: typeof runtimeVersion === 'string' ? runtimeVersion : '', requirements: null, declared: null, reason })
  if (semver === undefined || typeof semver.satisfies !== 'function') return unknown('semver-unavailable')
  if (typeof runtimeVersion !== 'string' || semver.valid(runtimeVersion) === null) return unknown('runtime-version-invalid')
  if (!isObject(manifest)) return unknown('manifest-unreadable')

  try {
    const engines = Object.hasOwn(manifest, 'engines') ? manifest.engines : undefined
    if (engines !== undefined && !isObject(engines)) return unknown('manifest-invalid')

    let declared = null
    let requirements = {}

    if (engines !== undefined && Object.hasOwn(engines, 'dsh')) {
      const range = engines.dsh
      if (typeof range !== 'string') return unknown('manifest-invalid')
      declared = range
      if (!satisfies(semver, runtimeVersion, range)) requirements = { 'engines.dsh': range }
    } else if (Object.hasOwn(manifest, 'peerDependencies')) {
      const peers = manifest.peerDependencies
      if (!isObject(peers)) return unknown('manifest-invalid')
      const declaredParts = []
      for (const [name, range] of Object.entries(peers)) {
        if (typeof range !== 'string') return unknown('manifest-invalid')
        if (name !== '@deepseek-ai/dsh' && !name.startsWith('@deepseek-ai/dsh-')) continue
        declaredParts.push(`${name} ${range}`)
        const requirement = WORKSPACE_RANGES.has(range) ? runtimeVersion : range
        if (!satisfies(semver, runtimeVersion, requirement)) requirements[name] = range
      }
      declared = declaredParts.length > 0 ? declaredParts.join(', ') : null
    }

    if (Object.keys(requirements).length === 0) {
      return { status: 'compatible', runtimeVersion, requirements: null, declared, reason: null }
    }

    const name = typeof manifest.name === 'string' ? manifest.name : ''
    const version = typeof manifest.version === 'string' ? manifest.version : ''
    const key = `${name}@${version}`
    const accepted = Object.hasOwn(exemptions, key) && Array.isArray(exemptions[key]) && exemptions[key].includes(runtimeVersion)
    return {
      status: accepted ? 'exempted' : 'incompatible',
      runtimeVersion,
      requirements,
      declared,
      reason: null,
    }
  } catch {
    return unknown('manifest-invalid')
  }
}

/** Locate the directories a profile and its DSH installation live in. */
export function installPaths(ctx) {
  const profile = ctx.get('profileContext')
  let dshDir = ''
  if (profile !== undefined && typeof profile.installAnchor === 'string' && profile.installAnchor !== '') {
    dshDir = dirname(profile.installAnchor)
  }
  if (dshDir === '' && typeof process.env.DSH_INSTALL_DIR === 'string') dshDir = process.env.DSH_INSTALL_DIR
  let profileDir = ''
  if (profile !== undefined && typeof profile.dir === 'string' && profile.dir !== '') profileDir = profile.dir
  if (profileDir === '') {
    profileDir = process.env.DSH_PROFILE_DIR || join(process.env.DSH_HOME || join(process.env.USERPROFILE || '', '.dsh'), 'profiles', process.env.DSH_PROFILE || 'default')
  }
  return {
    profile,
    profileDir,
    dshDir,
    installNodeModules: dshDir === '' ? '' : join(dshDir, '..', '..'),
  }
}

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return undefined
  }
}

async function resolveRuntimeVersion(profile, dshDir) {
  if (profile !== undefined && typeof profile.runtimeVersion === 'string' && profile.runtimeVersion !== '') return profile.runtimeVersion
  if (dshDir !== '') {
    const manifest = await readJson(join(dshDir, 'package.json'))
    if (isObject(manifest) && typeof manifest.version === 'string') return manifest.version
  }
  return ''
}

let cachedSemver

/**
 * Load the semver implementation DSH itself ships for its compatibility checks.
 * Tries the installation anchor first, then the installation directory and the
 * plugin's own resolution path. Returns undefined when none can be loaded.
 */
export function loadSemver(profile, dshDir) {
  if (cachedSemver !== undefined) return cachedSemver
  const bases = []
  if (profile !== undefined && typeof profile.installAnchor === 'string' && profile.installAnchor !== '') bases.push(profile.installAnchor)
  if (dshDir !== '') bases.push(join(dshDir, 'package.json'))
  bases.push(import.meta.url)
  for (const base of bases) {
    try {
      const require = createRequire(base)
      const candidate = require('semver')
      if (candidate !== null && typeof candidate === 'object' && typeof candidate.satisfies === 'function' && typeof candidate.valid === 'function') {
        cachedSemver = candidate
        return cachedSemver
      }
    } catch {
      // Try the next anchor.
    }
  }
  return undefined
}

/**
 * Read the package manifest of one bundle from the location the Host reports as
 * readable. Package names come from the manager and are validated before being
 * joined into a path.
 */
export async function readBundleManifest(bundle, profileDir, installNodeModules) {
  if (typeof bundle.name !== 'string' || bundle.name.length > 214 || !PACKAGE_NAME_RE.test(bundle.name)) return undefined
  const segments = bundle.name.split('/')
  const candidates = []
  if (bundle.availability === 'installation') {
    if (installNodeModules !== '') candidates.push(join(installNodeModules, ...segments, 'package.json'))
    if (profileDir !== '') candidates.push(join(profileDir, 'node_modules', ...segments, 'package.json'))
  } else {
    if (profileDir !== '') candidates.push(join(profileDir, 'node_modules', ...segments, 'package.json'))
    if (installNodeModules !== '') candidates.push(join(installNodeModules, ...segments, 'package.json'))
  }
  for (const file of candidates) {
    const manifest = await readJson(file)
    if (manifest !== undefined) return manifest
  }
  return undefined
}

function compareItems(a, b) {
  const ga = GROUP_IDS.indexOf(a.group)
  const gb = GROUP_IDS.indexOf(b.group)
  if (ga !== gb) return ga - gb
  if (a.enabled !== b.enabled) return a.enabled ? -1 : 1
  const ta = plainText(a.title).toLocaleLowerCase()
  const tb = plainText(b.title).toLocaleLowerCase()
  if (ta !== tb) return ta < tb ? -1 : 1
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
}

function exemptionsOf(manager) {
  try {
    const raw = manager.listVersionExemptions()
    if (isObject(raw) && isObject(raw.exemptions)) return raw.exemptions
  } catch {
    // An unavailable exemption list leaves every requirement as declared.
  }
  return {}
}

/**
 * Build the whole inventory the tab renders.
 * @param {object} ctx the Host plugin context.
 */
export async function buildInventory(ctx) {
  const manager = ctx.get('pluginManager')
  if (manager === undefined) throw new Error('Plugin management is unavailable in this DSH profile.')
  const bundles = await manager.listBundles()
  const { profile, profileDir, dshDir, installNodeModules } = installPaths(ctx)
  const runtimeVersion = await resolveRuntimeVersion(profile, dshDir)
  const semver = loadSemver(profile, dshDir)
  const exemptions = exemptionsOf(manager)

  const items = []
  for (const bundle of bundles) {
    const group = classifyBundle(bundle)
    if (group === null) continue
    const manifest = await readBundleManifest(bundle, profileDir, installNodeModules)
    const manifestVersion = isObject(manifest) && typeof manifest.version === 'string' ? manifest.version : null
    items.push({
      name: bundle.name,
      title: bundle.meta?.title ?? bundle.name,
      description: bundle.meta?.description ?? bundle.description ?? '',
      icon: typeof bundle.meta?.icon === 'string' ? bundle.meta.icon : null,
      version: typeof bundle.version === 'string' ? bundle.version : manifestVersion,
      enabled: bundle.enabled === true,
      group,
      official: bundle.official === true,
      availability: bundle.availability,
      source: sourceFacts(bundle),
      updateKind: bundle.update === 'registry' || bundle.update === 'git' ? bundle.update : null,
      removable: bundle.removable === true,
      rows: Array.isArray(bundle.rows) ? bundle.rows.length : 0,
      error: typeof bundle.error?.code === 'string' ? bundle.error.code : null,
      compatibility: evaluateCompat(manifest, runtimeVersion, exemptions, semver),
    })
  }
  items.sort(compareItems)

  const counts = { external: 0, bundled: 0, local: 0 }
  for (const item of items) counts[item.group] += 1
  return {
    ok: true,
    runtimeVersion,
    generatedAt: Date.now(),
    total: items.length,
    enabled: items.filter(item => item.enabled).length,
    checkable: items.filter(item => item.updateKind === 'registry').length,
    counts,
    items,
  }
}

function skippedReason(bundle, facts) {
  if (bundle.update === 'git') return 'git'
  if (facts.kind === 'link') return 'local'
  if (facts.kind === 'archive') return 'archive'
  if (facts.kind === 'shipped' || facts.kind === 'runtime') return 'bundled'
  return 'unavailable'
}

function summarizeVersionList(list) {
  const versions = (Array.isArray(list.versions) ? list.versions : []).map(version => ({
    version: version.version,
    publishedAt: typeof version.publishedAt === 'string' ? version.publishedAt : null,
    tags: Array.isArray(version.tags) ? version.tags : [],
    prerelease: version.prerelease === true,
    deprecated: typeof version.deprecated === 'string' ? version.deprecated : null,
    bundle: version.bundle === true,
    incompatible: version.incompatible !== undefined,
  }))
  // The same candidate rule the Plugin Manager uses: newest that declares a
  // bundle, accepts the running DSH version, and is neither deprecated nor a prerelease.
  const candidate = versions.find(version => version.bundle && !version.incompatible && version.deprecated === null && !version.prerelease)
  return {
    registry: list.registry ?? null,
    candidate: candidate === undefined ? null : candidate.version,
    latest: versions[0] ?? null,
    versions,
    omitted: typeof list.omitted === 'number' ? list.omitted : 0,
  }
}

async function mapLimit(items, limit, run) {
  const queue = [...items]
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    for (;;) {
      const item = queue.shift()
      if (item === undefined) return
      await run(item)
    }
  })
  await Promise.all(workers)
}

/**
 * Ask the Host plugin manager for newer registry versions of installed bundles.
 * @param {object} ctx the Host plugin context.
 * @param {readonly string[]|undefined} names exact package names to check, or undefined for every registry-installed bundle.
 */
export async function checkUpdates(ctx, names) {
  const manager = ctx.get('pluginManager')
  if (manager === undefined) throw new Error('Plugin management is unavailable in this DSH profile.')
  const bundles = await manager.listBundles()
  const installed = bundles.filter(bundle => bundle.installed === true && bundle.availability !== 'missing')
  const results = {}
  const checkedAt = Date.now()

  const requested = names === undefined
    ? null
    : new Set(names.filter(name => typeof name === 'string' && !UNSAFE_KEYS.has(name)).slice(0, MAX_CHECK_NAMES))
  if (requested !== null) {
    const known = new Set(installed.map(bundle => bundle.name))
    for (const name of requested) {
      if (!known.has(name)) results[name] = { status: 'skipped', reason: 'not-installed', checkedAt }
    }
  }
  const pool = requested === null ? installed : installed.filter(bundle => requested.has(bundle.name))

  await mapLimit(pool, CHECK_CONCURRENCY, async (bundle) => {
    const facts = sourceFacts(bundle)
    const base = {
      installed: typeof bundle.version === 'string' ? bundle.version : null,
      checkedAt,
    }
    if (bundle.update !== 'registry') {
      results[bundle.name] = { ...base, status: 'skipped', reason: skippedReason(bundle, facts) }
      return
    }
    try {
      const list = await manager.listVersions(bundle.name, {})
      if (list === null || typeof list !== 'object' || list.status !== 'listed') {
        results[bundle.name] = {
          ...base,
          status: 'refused',
          reason: typeof list?.problem === 'string' ? list.problem : 'unknown',
          detail: typeof list?.reason === 'string' ? list.reason : '',
        }
        return
      }
      results[bundle.name] = { ...base, status: 'listed', ...summarizeVersionList(list) }
    } catch (error) {
      results[bundle.name] = {
        ...base,
        status: 'error',
        reason: 'request-failed',
        detail: error instanceof Error ? error.message : String(error),
      }
    }
  })

  return { ok: true, checkedAt, results }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readBody(req) {
  return await new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let rejected = false
    req.on('data', (chunk) => {
      if (rejected) return
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        rejected = true
        chunks.length = 0
        reject(Object.assign(new Error('Request body is too large.'), { statusCode: 413 }))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!rejected) resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', (error) => { if (!rejected) reject(error) })
  })
}

async function handleRequest(ctx, req, res) {
  const url = new URL(req.url || '/', 'http://dsh.local')
  const subpath = url.pathname.startsWith(ROUTE_PREFIX) ? url.pathname.slice(ROUTE_PREFIX.length) : url.pathname

  if (subpath === '/data') {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('allow', 'GET, HEAD')
      sendJson(res, 405, { ok: false, error: 'Method not allowed' })
      return
    }
    const inventory = await buildInventory(ctx)
    if (req.method === 'HEAD') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end()
      return
    }
    sendJson(res, 200, inventory)
    return
  }

  if (subpath === '/check') {
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST')
      sendJson(res, 405, { ok: false, error: 'Method not allowed' })
      return
    }
    let input = {}
    const raw = await readBody(req)
    if (raw.trim() !== '') {
      try {
        input = JSON.parse(raw)
      } catch {
        sendJson(res, 400, { ok: false, error: 'Invalid JSON body' })
        return
      }
    }
    if (!isObject(input)) {
      sendJson(res, 400, { ok: false, error: 'Request body must be a JSON object' })
      return
    }
    let names
    if (input.names !== undefined) {
      if (!Array.isArray(input.names) || input.names.length > MAX_CHECK_NAMES || input.names.some(name => typeof name !== 'string')) {
        sendJson(res, 400, { ok: false, error: 'names must be an array of at most 500 package names' })
        return
      }
      names = input.names
    }
    const result = await checkUpdates(ctx, names)
    sendJson(res, 200, result)
    return
  }

  sendJson(res, 404, { ok: false, error: 'Not found' })
}

/**
 * Install the same-origin inventory and update-check routes.
 * @param {object} ctx the Host plugin context.
 */
export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: ROUTE_PREFIX,
    handler: (req, res) => {
      handleRequest(ctx, req, res).catch((error) => {
        const status = typeof error?.statusCode === 'number' ? error.statusCode : 500
        const message = error instanceof Error ? error.message : String(error)
        try {
          if (!res.headersSent) sendJson(res, status, { ok: false, error: message })
          else if (!res.writableEnded) res.end()
        } catch {
          // The browser connection already closed.
        }
      })
    },
  }), 'plugin-overview:routes')
}

export const __test = { GROUP_IDS, ROUTE_PREFIX, classifyBundle, evaluateCompat, loadSemver, plainText, readBundleManifest, sanitizeSource, sourceFacts }
