# Bored Manager — Services module

Discover a fleet over SSH, install BoredAgent, deploy template-defined services, and collect daily telemetry over the agents' HTTP APIs.

This repository develops and packages the module independently of
[Bored Manager](https://github.com/FireStarsSoft/Bored-Manager).
See [the module guide](service-fleet/README.md) for requirements, pages and behaviour,
and [the current changelog](service-fleet/CHANGELOG.md) for changes.
Older releases are available on [GitHub Releases](https://github.com/FireStarsSoft/Bored-Manager-Services/releases).

## Install and update

Open **Settings → Modules** in Bored Manager. Enter
`FireStarsSoft/Bored-Manager-Services`, or use **From file** with
`service-fleet-<version>.zip` from GitHub Releases. Services is currently
unlisted in the app's official/catalog list; install it directly.
Review the installer's checks before applying.

The current [manifest](service-fleet/module.json) requires Bored Manager **0.5.0**
or newer. A fresh install is **disabled**; enable it on the same page.
Use **Check for updates**, then the installed module's **Update** button when
a newer release is offered.

## Development

Run commands from this repository's root. CI uses Node.js 20 and `npm ci`.

```sh
npm ci
npm run check
npm run pack
```

`npm run check` runs `sdk:check`, `typecheck`, `test`, `specs` and
`compile`, in that order. These scripts are also available individually.
`npm run pack` writes `dist/service-fleet-<version>.zip` and its `.sha256` file;
install the ZIP through **From file** to try it in an app.

| Path | Purpose |
|---|---|
| `service-fleet/` | Packaged module: manifest, TypeScript main code, JSON UI specs and module docs |
| `shared/` | App shared APIs used to typecheck and test the module |
| `vendor/` | App compiler and local host shims |
| `sdk.lock.json` | Pinned app ref and hashes of vendored files |
| `tests/` | Unit tests and module harness |
| `scripts/` | SDK sync, validation, compilation and packaging |
| `agent/` | Separately packaged Python BoredAgent; see [its guide](agent/README.md) and [API contract](agent/SPEC.md) |

### SDK updates

At installation, `@shared/*` imports resolve to the **app's** shared APIs.
The local copies let this repository check the module without an app checkout.
Do not edit files covered by `sdk.lock.json` directly: update the app, then
use `node scripts/sync-sdk.mjs --ref <tag>` and rerun `npm run check`.

- `npm run sdk:check`: offline hash check of the vendored files.
- `npm run sdk:sync`: download the pinned copies again.
- `npm run sdk:drift`: compare the pin with upstream `main` (network required).

The app's [module rules](https://github.com/FireStarsSoft/Bored-Manager/blob/main/docs/MODULE-RULESET.md),
[SDK guide](https://github.com/FireStarsSoft/Bored-Manager/blob/main/docs/MODULES.md)
and [repository guide](https://github.com/FireStarsSoft/Bored-Manager/blob/main/docs/MODULE-REPO.md)
define the shared contracts.

## Release procedure

1. Update `version` in `service-fleet/module.json` and add the matching changelog entry.
2. Run `npm run check` and `npm run pack`. Keep the module's README and changelog
   in the package; the packer and app installer warn when either is missing.
3. When ready to publish, tag `v<version>`. The release workflow checks the
   tag against the manifest, reruns validation and publishes the ZIP and hash.
   Attach exactly one module ZIP to that release.

Services is currently unlisted. Any future catalog entry must bind the released
version, download URL, published archive hash and verification date to the exact
archive. Repository ownership alone does not provide catalog verification.

BoredAgent has a separate `agent-v<version>` release workflow. Publish the agent
first, then pin its version and the **published tarball's** SHA-256 in
`service-fleet/main/agent/manifest.ts` before releasing the module.
Agent releases must keep `--latest=false`; the module installer uses the latest
module release. See [the agent release contract](agent/SPEC.md#releasing).

## Licence

Apache-2.0. See [LICENSE](LICENSE).
