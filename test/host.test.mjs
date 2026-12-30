import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkUpdates, classifyBundle, evaluateCompat, readBundleManifest, sourceFacts } from '../index.js'

test('classifyBundle separates external, bundled and user-built plugins', () => {
  assert.equal(classifyBundle({ name: 'x', availability: 'installation', installed: false, enabled: false }), 'bundled')
  assert.equal(classifyBundle({ name: 'x', availability: 'profile', installed: true, enabled: true, source: 'link:/local/my-plugin' }), 'local')
  assert.equal(classifyBundle({ name: 'x', availability: 'profile', installed: true, enabled: true, source: 'file:/local/my-plugin' }), 'local')
  assert.equal(classifyBundle({ name: 'x', availability: 'profile', installed: true, enabled: true, source: 'some-plugin@1.2.3' }), 'external')
  assert.equal(classifyBundle({ name: 'x', availability: 'profile', installed: true, enabled: true, source: 'git+https://example.com/a/b.git' }), 'external')
  assert.equal(classifyBundle({ name: 'x', availability: 'profile', installed: true, enabled: true, source: 'file:/cache/pkg-1.0.0.tgz' }), 'external')
  assert.equal(classifyBundle({ name: 'x', availability: 'missing', installed: false, enabled: false }), null)
  assert.equal(classifyBundle({ name: 'runtime-provided', availability: 'profile', installed: false, enabled: true }), 'bundled')
})

test('sourceFacts hides URL credentials and recognizes sources', () => {
  assert.deepEqual(sourceFacts({ availability: 'installation' }), { kind: 'shipped', label: '' })
  assert.deepEqual(sourceFacts({ availability: 'profile', installed: true, source: 'link:/local/plugin' }), { kind: 'link', label: '/local/plugin' })
  assert.deepEqual(sourceFacts({ availability: 'profile', installed: true, source: 'file:/cache/a.tgz' }), { kind: 'archive', label: '/cache/a.tgz' })
  assert.deepEqual(sourceFacts({ availability: 'profile', installed: true, source: 'git+https://user:secret@example.com/a.git' }), { kind: 'git', label: 'git+https://example.com/a.git' })
  assert.deepEqual(sourceFacts({ availability: 'profile', installed: true, source: 'pkg@1.0.0' }), { kind: 'registry', label: 'pkg@1.0.0' })
  assert.deepEqual(sourceFacts({ availability: 'profile', installed: false, enabled: true }), { kind: 'runtime', label: '' })
})

test('evaluateCompat follows engines.dsh first, then DSH peers, and honors exemptions', () => {
  const fake = {
    valid: value => (/^\d+\.\d+\.\d+/.test(value) ? value : null),
    satisfies: (version, range) => range === version || range === `^${version}` || range === '>=0.1.0 <0.5.0',
  }
  const runtime = '0.4.0-rc.1'
  assert.equal(evaluateCompat({ engines: { dsh: '^0.4.0-rc.1' } }, runtime, {}, fake).status, 'compatible')
  assert.equal(evaluateCompat({ engines: { dsh: '>=0.1.0 <0.5.0' }, peerDependencies: { '@deepseek-ai/dsh': '^9.0.0' } }, runtime, {}, fake).status, 'compatible')
  const bad = evaluateCompat({ name: 'a', version: '1.0.0', engines: { dsh: '^0.3.0' } }, runtime, {}, fake)
  assert.equal(bad.status, 'incompatible')
  assert.deepEqual(bad.requirements, { 'engines.dsh': '^0.3.0' })
  assert.equal(bad.declared, '^0.3.0')
  assert.equal(evaluateCompat({ name: 'a', version: '1.0.0', engines: { dsh: '^0.3.0' } }, runtime, { 'a@1.0.0': [runtime] }, fake).status, 'exempted')
  const viaPeer = evaluateCompat({ name: 'b', version: '1.0.0', peerDependencies: { '@deepseek-ai/dsh': '^9.0.0', '@deepseek-ai/cordis': '^9.0.0' } }, runtime, {}, fake)
  assert.equal(viaPeer.status, 'incompatible')
  assert.deepEqual(viaPeer.requirements, { '@deepseek-ai/dsh': '^9.0.0' })
  assert.equal(evaluateCompat({ name: 'c', version: '1.0.0', peerDependencies: { '@deepseek-ai/dsh': 'workspace:^' } }, runtime, {}, fake).status, 'compatible')
  assert.equal(evaluateCompat(undefined, runtime, {}, fake).status, 'unknown')
  assert.equal(evaluateCompat({ engines: { dsh: '^0.3.0' } }, runtime, {}, undefined).status, 'unknown')
})

test('readBundleManifest reads a profile package directory and rejects unsafe names', async () => {
  const root = await mkdtemp(join(tmpdir(), 'plugin-overview-'))
  try {
    const pkgDir = join(root, 'node_modules', '@demo', 'linked-plugin')
    await mkdir(pkgDir, { recursive: true })
    await writeFile(join(pkgDir, 'package.json'), JSON.stringify({ name: '@demo/linked-plugin', version: '2.3.4' }))
    const manifest = await readBundleManifest({ name: '@demo/linked-plugin', availability: 'profile' }, root, '')
    assert.equal(manifest?.version, '2.3.4')
    assert.equal(await readBundleManifest({ name: '../escape', availability: 'profile' }, root, ''), undefined)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('checkUpdates summarizes listed versions and skips local installs', async () => {
  const bundles = [
    { name: 'demo-registry', version: '1.0.0', installed: true, enabled: true, availability: 'profile', update: 'registry', source: 'demo-registry@1.0.0' },
    { name: '@demo/local-plugin', version: '1.0.0', installed: true, enabled: true, availability: 'profile', source: 'link:/local/local-plugin' },
  ]
  const manager = {
    listBundles: async () => bundles,
    listVersions: async (name) => name === 'demo-registry'
      ? {
          status: 'listed', installed: '1.0.0', registry: 'https://registry.example', attempts: [], omitted: 0,
          versions: [
            { version: '1.2.0', bundle: true, prerelease: false, tags: ['latest'] },
            { version: '1.1.0', bundle: true, prerelease: true, tags: [] },
          ],
        }
      : { status: 'refused', problem: 'not-updatable', reason: 'not a registry package', attempts: [] },
  }
  const ctx = { get: key => (key === 'pluginManager' ? manager : undefined) }
  const result = await checkUpdates(ctx, ['demo-registry', '@demo/local-plugin'])
  assert.equal(result.results['demo-registry'].status, 'listed')
  assert.equal(result.results['demo-registry'].candidate, '1.2.0')
  assert.equal(result.results['demo-registry'].latest.version, '1.2.0')
  assert.equal(result.results['@demo/local-plugin'].status, 'skipped')
  assert.equal(result.results['@demo/local-plugin'].reason, 'local')
})
