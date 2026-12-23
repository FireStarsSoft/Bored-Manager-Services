import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { AGENT_SHA256, AGENT_VERSION } from '../../service-fleet/main/agent/manifest'
import { withTestTempDir } from '../helpers/temp-dir'

/**
 * The agent pin in `main/agent/manifest.ts` against the agent tree on disk.
 *
 * `AGENT_SHA256` is the hash of the *published* `.tar.gz`, and the gzip wrapper
 * depends on which zlib compressed it, so no local pack can reproduce it. What
 * a local pack does reproduce is the inner tar, member for member. So the pin
 * is checked in two links:
 *
 * 1. Recorded here, once, from the published asset: it was downloaded, its
 *    sha256 matched `AGENT_SHA256`, and it was unpacked to the member hashes
 *    below. Packing `git archive agent-v1.0.1` with `scripts/package-agent.mjs`
 *    gives the same inner tar, `PUBLISHED_INNER_TAR_SHA256`.
 * 2. Checked on every run: the real packer, run over today's `agent/`, has to
 *    produce exactly those members with exactly those bytes. When it does not,
 *    the failure names each file, which is the answer to "does the module
 *    install what this tree contains".
 *
 * Releasing a new agent means replacing the fixture together with the pin,
 * from the new published asset - never from a local pack.
 */

const repoRoot = process.cwd()

/** Pinned version the fixture below belongs to. */
const FIXTURE_VERSION = '1.0.1'

/** The `.tar.gz` the fixture was read from, as published. */
const FIXTURE_PUBLISHED_SHA256 = '0932d545e074a68de54b8a4b055ec0be7f3f5f26fc7ed767109c7bc7cf2a57c1'

/** sha256 of the published asset after gunzip; platform-independent. */
const PUBLISHED_INNER_TAR_SHA256 = '96fd3d2267179cb3fab0a56ffff15600e85bacd327a6a170171b76d3a557cee4'

/** Members of `boredagent-1.0.1.tar.gz` as published, without the root folder. */
const PUBLISHED_MEMBERS: Record<string, string> = {
  'README.md': '1b7c262c2821a561da99d986a3b45d2303f02248b5a3169dd08583e155887ba8',
  'boredagent/__init__.py': '73cb1c98416700c098f6810feb4a985c60015c64898488f54937e9f55e572a0e',
  'boredagent/__main__.py': 'a327e102b6c7e3e316ac4db00db550b491ea249747ae2a1bf781ae92e200dcd4',
  'boredagent/api/__init__.py': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  'boredagent/api/deps.py': '24535997d6652de48f3225234b4b951b99aeb28f69057e0a788de71e82791a70',
  'boredagent/api/routes_instances.py': 'bbeb272029dcfc28331727e5ea4937a530e469f5cf1b24f0516b88612b1de59b',
  'boredagent/api/routes_live.py': '01f39d8a7e97380673f5436350f589fb6d79cc6c670a529cc4a6bb6942f2a944',
  'boredagent/api/routes_net.py': 'dd859951988ca6403ff96704b6d7af8823ce325397691dba3aab4c52f9d55f96',
  'boredagent/api/routes_templates.py': '8a0839269cc4203a4918a8e78bd2d4c8731ef0f7b25bf5d3d9cade63ac8f8a9e',
  'boredagent/app.py': '51616c8dc8358ba7906a4a79d483584b47d0279d5b3cc4b1df142479ef0840dc',
  'boredagent/auth.py': '8d800c8f203098e1bb1e0c7cc87aa78b60548e121444f6d36ad4de117703580a',
  'boredagent/cli.py': '939b107780e8a861c9030b128694280976d1d80ad73bc34184038be2c7a60632',
  'boredagent/config.py': '97782d738fb771bcf4d973106d88a2f1fbb810754c2a8082235a64c813876bc1',
  'boredagent/dockerutil.py': '82f8c68a4f8f2c55eff9784bd7e0dd3710a6f61f33bdcaa9826b4627dc46ed1b',
  'boredagent/engine/__init__.py': 'c357609e9236678d50d517ab26d2021a95ea5e490d7b0721b2c63afec3ee2038',
  'boredagent/engine/instances.py': '6994e710fb420855c638c222b0752430d7ea40f01f9e7dd7ffcc7f0207b1100f',
  'boredagent/engine/ops.py': 'c5bb0562fd6b131106afa246dd79684166c355e22840b3261ea0ec8f6778a80a',
  'boredagent/net/__init__.py': 'c9c3978c48c4ac3202b0d7851df5d3b4f1ec55aa7b4a44a1d6f5c1ee2caeaf21',
  'boredagent/net/monitor.py': '1e4474d3eae9ad26be57c436ac14eb8dbddf0e082510a7ae9120b1db0ae2335c',
  'boredagent/net/probes.py': '7961811bab7f37de29b76a1310d43cea141e2ca66a8a869a23687d1ddedf6386',
  'boredagent/redact.py': 'a2a9327ec682ffeb1585eb286b664800cdbc2de0b9d295b51ca66eca50861448',
  'boredagent/store.py': 'e573a7602746032dce9b427937177484971940042bc9556b059b6cf8b82247ec',
  'boredagent/systemdutil.py': 'a78d5f1f8f0857959c78bdc2a079ed31579ebbfc733d94ed2c102af3d2794e35',
  'boredagent/telemetry/__init__.py': '5c6d5b0da11288bf58e2d659162d29b0745215cb964f432ff0aeb8c8c9ed6093',
  'boredagent/telemetry/bandwidth.py': '1f377bb1b5626992c0bb4f41738cb8b02e90b320b6f4b408f12e66ab108deb9c',
  'boredagent/telemetry/collector.py': '5800ba43ad8c26b1b59a302cd8f8191b40a339f4c2c3331b93165af7a26de46d',
  'boredagent/telemetry/store.py': 'cf46eb248101f1526356eae30b7b57a6f70b56973e891935ee46eed8fa5adddf',
  'boredagent/templates/__init__.py': '633364379f58eeb361bc29f4f5fd8490b1faeffc7ab9dcc601f635c80133dba7',
  'boredagent/templates/model.py': '1681e7859ca359d5a4e9a5a7ab1e89810efda46309e1fde72fc3402b729db716',
  'boredagent/templates/registry.py': '8e8cbc76bc4f9eb7ec01b198c8ba5b6c4f781ae502ed48a54dc23d2ae9ced283',
  'boredagent/templates/validate.py': '77f7a3b85a74898f9ca5fc4083513306c368e4e6f9c9f5f2b14e5d47e03ae7b0',
  'config/config.example.toml': 'b71afb93b8cbd5e9ce7526856aee327e1925f1548894902cdc6e4b9f9541f5d8',
  'install/agent-install.sh': 'ae900244f03756584ecdf3c8cc068fae03b24f8d290b3d43adee790ea1bf5943',
  'pyproject.toml': '78e67b5129020f41c86a3aff7889c0e93e3ff78ec9e32abd251e63d47a0bb84d',
  'requirements.txt': '162bf3bec0acb284ef98e85f5e1adfecc0e36c3f679493b59f00949096fabd37',
  'systemd/boredagent.service': '345c05756103a972aa6dbbcc1de5574f5c58142e89c0e0e8fde3f9dac6adcf20'
}

function sha256(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex')
}

/** Name -> sha256 of every regular file in a ustar archive. */
function tarMembers(tar: Buffer): Map<string, string> {
  const members = new Map<string, string>()
  let offset = 0
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512)
    if (header.every((byte) => byte === 0)) break
    const name = header.subarray(0, 100).toString('utf8').replace(/\0[\s\S]*$/, '')
    const size = Number.parseInt(header.subarray(124, 136).toString('ascii').replace(/\0[\s\S]*$/, '').trim(), 8)
    members.set(name, sha256(tar.subarray(offset + 512, offset + 512 + size)))
    offset += 512 + Math.ceil(size / 512) * 512
  }
  return members
}

function pyprojectVersion(): string | undefined {
  const raw = readFileSync(join(repoRoot, 'agent', 'pyproject.toml'), 'utf8')
  return /^version\s*=\s*"([^"]+)"/m.exec(raw)?.[1]
}

describe('agent pin against the agent tree', () => {
  it('pins the version agent/pyproject.toml declares, and the fixture belongs to that pin', () => {
    expect(pyprojectVersion()).toBe(AGENT_VERSION)
    expect(FIXTURE_VERSION).toBe(AGENT_VERSION)
    expect(FIXTURE_PUBLISHED_SHA256).toBe(AGENT_SHA256)
  })

  it('packs agent/ into exactly the members of the published, pinned release', async () => {
    await withTestTempDir((dir) => {
      execFileSync(process.execPath, [join(repoRoot, 'scripts', 'package-agent.mjs'), dir], {
        cwd: repoRoot,
        stdio: 'ignore',
        timeout: 60_000
      })
      const tar = gunzipSync(readFileSync(join(dir, `boredagent-${AGENT_VERSION}.tar.gz`)))
      const root = `boredagent-${AGENT_VERSION}/`
      const packed = tarMembers(tar)

      const differences: string[] = []
      for (const [name, hash] of packed) {
        const rel = name.startsWith(root) ? name.slice(root.length) : name
        const expected = PUBLISHED_MEMBERS[rel]
        if (!name.startsWith(root)) differences.push(`outside ${root}: ${name}`)
        else if (expected === undefined) differences.push(`not in release: ${rel}`)
        else if (expected !== hash) differences.push(`changed since release: ${rel}`)
      }
      for (const rel of Object.keys(PUBLISHED_MEMBERS)) {
        if (!packed.has(root + rel)) differences.push(`missing from tree: ${rel}`)
      }

      expect(differences.sort()).toEqual([])
      expect(sha256(tar)).toBe(PUBLISHED_INNER_TAR_SHA256)
    }, 'agent-pin')
  })
})
