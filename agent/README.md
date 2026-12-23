# BoredAgent

BoredAgent runs template-defined Docker containers or native systemd services,
monitors internet reachability and public IPv4, and stores daily bandwidth,
uptime and incident records. The [Services module](https://github.com/FireStarsSoft/Bored-Manager-Services/blob/main/service-fleet/README.md)
manages multiple agents through their HTTP APIs.

## Install

The supplied installer targets Debian-family Linux on amd64 or arm64 with
systemd. The Python package requires **Python 3.12 or newer**. From an extracted
agent release or the source `agent/` directory:

```sh
sudo bash install/agent-install.sh
```

The installer checks prerequisites before installing packages, creating the
service user, copying the app, creating its virtual environment and enabling
the service. The result block reports service/HTTP health and prints the token
on its first creation. Upgrades preserve the existing token and config.

The default API listens on **0.0.0.0:8741**. Keep the token from
`/etc/boredagent/token` private and restrict access to the management network.
The API uses plain HTTP; it has no built-in TLS.

```sh
sudo bash install/agent-install.sh --uninstall
sudo bash install/agent-install.sh --purge
```

Uninstall removes the agent. Purge also removes its configuration,
credentials and telemetry. Neither removes the containers or systemd units
that the agent managed.

## CLI

The CLI uses the running daemon's HTTP API. `serve` runs the daemon;
`token show` reads the local token.

```sh
boredagent status
boredagent net
boredagent stats
boredagent stats --days 30
boredagent events --days 7
boredagent logs honeygain -f
boredagent validate pawns
```

Download or export a template, then import it and provide its required fields:

```sh
boredagent templates import /path/to/honeygain.container.json
boredagent install honeygain --interactive
```

Six examples are in the repository's
[template library](https://github.com/FireStarsSoft/Bored-Manager-Services/tree/main/service-fleet/templates).
Templates declare `container` or `service` units, fields, actions and validation.
The validator restricts operations, requires hashes for downloads, limits write
paths and preserves each substituted field as one argv element.
A `script` operation explicitly runs a shell and requires
`"privileged": true`. Review a template before importing it.

## API

`GET /v1/health` is public. Other HTTP endpoints require the token,
normally as `Authorization: Bearer <token>`; WebSocket authentication uses `?token=`.
The [API contract](https://github.com/FireStarsSoft/Bored-Manager-Services/blob/main/agent/SPEC.md#api)
lists routes, errors and streaming behaviour.

Use a private curl config file or another client that can load the bearer token
without embedding it in shell history. The CLI reads the local token file by
default and also supports `--token-file`.

## Measurements

- **Reachability:** separate ping and public-address loops rotate through their
  configured pools. The default delay between probes is one second, plus probe
  runtime. A majority of the recent ping window makes the connection online;
  an entirely failed window makes it offline. Initial readings do not emit a
  link transition incident.
- **Public IPv4:** DNS sources rotate; failures retain the last known address.
  A rate-limited HTTP fallback is also available.
- **Bandwidth:** containers use sampled Docker counters. Host-native units use
  TCP socket counters for their cgroup's processes. Those figures miss UDP
  and connections that open and close between samples, so rows carry
  `partial: true` and are labelled as a lower bound.
- **Uptime:** missing measurement time becomes an `agent_gap` incident and is
  excluded from both uptime and downtime.

Telemetry defaults to one sample per minute, seven days of raw samples,
and 400 days of events and daily rows. Day boundaries default to UTC;
`telemetry.day_offset_min` changes the offset.

## Configuration and credentials

The installer creates `/etc/boredagent/config.toml` from
[`config/config.example.toml`](config/config.example.toml) and preserves it
on later installs. Missing keys use code defaults.
Environment overrides are `BOREDAGENT_CONFIG`, `BOREDAGENT_BIND`,
`BOREDAGENT_PORT` and `BOREDAGENT_TOKEN`.

The shipped systemd unit runs as `boredagent`, with Docker-group access and
`CAP_NET_ADMIN CAP_DAC_READ_SEARCH`. Docker and native service actions still
depend on the permissions and tools available on that machine.

Platform credentials are stored **unencrypted** in
`/var/lib/boredagent/credentials.json`, mode `0600`. API responses filter
credential values and raw container `Env`/`Cmd`; log lines are always
redacted. CORS defaults to `["*"]`; narrow it in the config
when the manager's origin is known.

## Development

From the source `agent/` directory:

```sh
python3 -m venv .venv
.venv/bin/pip install -e '.[dev]'
.venv/bin/python -m pytest
.venv/bin/python -m boredagent serve --host 127.0.0.1 --port 8742
```

The unit tests use fake Docker clients and temporary state. They verify local
agent behaviour; they do not establish successful deployment on every target.
Packaging and release instructions are in the
[agent contract](https://github.com/FireStarsSoft/Bored-Manager-Services/blob/main/agent/SPEC.md#releasing).
