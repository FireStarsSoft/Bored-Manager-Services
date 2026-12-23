# BoredAgent contract

This document describes the current agent API, template validation and
persistence model. [README.md](README.md) covers installation and operation.
The implementation is in `boredagent/`; configuration defaults are in
`boredagent/config.py` and `config/config.example.toml`.

## Runtime and persistence

The package requires Python 3.12 or newer. The supplied installer targets
Debian-family Linux, amd64/arm64 and systemd.

| Item | Default |
|---|---|
| Service and CLI | `boredagent` |
| API bind | `0.0.0.0:8741` |
| Token | `/etc/boredagent/token`, `0640 root:boredagent` |
| Config | `/etc/boredagent/config.toml`, preserved on upgrade |
| State directory | `/var/lib/boredagent/` |
| Platform credentials | `credentials.json`, unencrypted, mode `0600` |
| Docker | SDK through `/var/run/docker.sock` |
| Service user | `boredagent`, Docker group |
| Ambient capabilities | `CAP_NET_ADMIN CAP_DAC_READ_SEARCH` |
| Transport | HTTP; no built-in TLS |

State documents are written to private temporary files, flushed and atomically
replaced. Templates and instance documents use mode `0640`; credentials and
telemetry files use `0600`.

## Templates

Schema version 1 supports `container` and `service` templates.
`boredagent/templates/validate.py` validates imports and the registry
revalidates stored templates when read. Error findings reject a document.
Exactly one unit must be primary; missing optional units may produce a
degraded state rather than failure.

| Rule | Behaviour |
|---|---|
| Fixed opcodes | `dockerRun`, `dockerRm`, `dockerStop`, `dockerPull`, `dockerRmi`, `download`, `writeFile`, `mkdir`, `chmod`, `systemctl`, `apt`, `run`, `script` |
| Arguments | Commands use argv arrays; substituting `{{field}}` keeps the value in one element |
| Downloads | Require a SHA-256; URL/hash may be literals or whole-field placeholders, with resolved hashes checked before download |
| Write paths | Literal paths within `/etc/systemd/system/`, `/opt/`, `/usr/local/bin/`, `/etc/boredagent-services/` or `/var/lib/boredagent-services/` |
| Shell scripts | `script` requires `"privileged": true` |

These schema checks restrict input. They do not grant the service user the
operating-system permissions needed by an operation; execution failures are
reported through the API.

## Network monitoring

Ping and public-IPv4 monitoring run in separate asynchronous loops. Each waits
the configured `net.interval_s` (default one second), runs one bounded probe,
and rotates to the next pool entry. Probe runtime adds to that interval.

The default ping pool has seven addresses across four operators.
A majority of the recent `offline_window` (default five samples) sets online;
an entirely failed window sets offline. Other windows retain the prior state.
Initial sampling emits no `link_up`/`link_down` transition.

Public-IP discovery rotates through configured DNS sources and can use a
rate-limited HTTP fallback. Failed reads keep the last known address.
The default in-memory history holds 300 samples per kind.

## Telemetry

Telemetry uses per-day JSONL files under `telemetry/`: `samples` (default
seven days), `events` and `daily` (both 400 days by default, sharing `daily_days`).
Daily boundaries use `day_offset_min`, default UTC.

Docker network-counter samples are differenced. A counter decrease starts a
new baseline. Native systemd-unit measurements aggregate TCP socket counters
for the unit's cgroup processes and retain contributions from observed sockets
after they close. They omit UDP and sockets absent from every sample, so their
rows carry `partial: true`.

Incidents include link transitions, public-address changes, latency episodes,
unit failures/restarts and `agent_gap`. A gap larger than the collector allows
counts as unknown measurement time, excluded from both uptime and downtime.

## API

HTTP endpoints except `GET /v1/health` require the token, normally as
`Authorization: Bearer <token>`; `?token=` is accepted when no bearer header is sent.
`/v1/ws/live` checks its token query parameter during the handshake.
Tokens are compared in constant time.

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/health` | Public agent identity/version |
| GET | `/v1/info` | Agent, Docker, systemd and monitoring information |
| GET | `/v1/templates`, `/v1/templates/{id}` | Template library and schemas |
| PUT, DELETE | `/v1/templates/{id}` | Import/update or remove a template |
| GET | `/v1/instances`, `/v1/instances/{id}` | Instances and current state |
| POST | `/v1/instances/{id}/install` | Install with a field-values object |
| POST | `/v1/instances/{id}/uninstall` | Remove managed units; `?forget=1` also deletes saved credentials |
| POST | `/v1/instances/{id}/{verb}` | `start`, `stop`, `restart`, `validate` |
| GET | `/v1/instances/{id}/logs`, `/logs/stream` | Snapshot logs or SSE follow |
| GET | `/v1/net/status`, `/v1/net/history` | Current connection state and recent samples |
| GET | `/v1/stats/current`, `/daily`, `/events` | Current telemetry, rollups and incidents |
| GET | `/v1/live/sse` | Periodic live frames |
| WS | `/v1/ws/live?token=...` | Live frames and optional log subscription |

The shortened log and stats paths in the table share the preceding prefix.
WebSocket log subscription:
`{"subscribe":["logs","template-id","unit-name"]}`.

Errors include 400 for an invalid action, 401 for missing/bad authentication,
404 for an unknown template or a unit not owned by it, 422 for invalid template
input or missing required install values, and 502 for execution failures.

Public template responses expose field schemas and credential presence,
not saved values. Container inspection filters raw `Env` and `Cmd`.
Log output always masks stored secrets and recognised credential patterns.
The `logs.redact` key is read from the config but currently has no effect.
CORS defaults to `*` without cookie credentials.

## Installer

`install/agent-install.sh` performs a read-only preflight, installation, then
a result block reporting service and HTTP health. Required preflight failures
stop installation before changes. Installation creates the service user,
copies the application, installs dependencies into a venv, writes first-install
config/token, installs the unit and CLI, enables the service and checks health.

The token is printed when first created. Later installs preserve it and the
config. `--uninstall` removes the agent; `--purge` also removes its config,
credentials and telemetry. Neither removes managed containers or units.

## Releasing

`agent/pyproject.toml` owns the agent version. From the repository root,
`npm run agent:test` runs the Python tests and `npm run agent:pack` creates
`dist/boredagent-<version>.tar.gz` and its hash. The packer includes runtime
files, README, requirements, installer, config and systemd unit; it excludes
tests, caches, virtual environments and this contract.

The inner tar uses sorted entries, fixed modes/owners and a fixed timestamp.
Gzip output can differ across zlib implementations, so the Services module's
`AGENT_SHA256` must be taken from the **published tarball**, not inferred from
a pack on another machine.

Tag `agent-v<version>`. The agent release workflow checks the tag, runs tests,
parses the installer and checks two packs before publication. It publishes with
`--latest=false`: the app's module installer uses the repository's latest
module release and expects one module ZIP there.

Publish the agent first, update `service-fleet/main/agent/manifest.ts` with its
version and published asset hash, then release the module using the
[repository procedure](../README.md#release-procedure).
