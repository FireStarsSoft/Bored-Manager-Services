# Services

Discover machines over SSH, install BoredAgent, and manage template-defined
Docker containers or systemd services through each agent's HTTP API. The
module collects daily bandwidth, uptime and incident records from those agents.

## Install and requirements

Install **Services** from **Settings → Modules** by entering
`FireStarsSoft/Bored-Manager-Services`, or use **From file** with
`service-fleet-<version>.zip` from
[GitHub Releases](https://github.com/FireStarsSoft/Bored-Manager-Services/releases).
Services is currently unlisted in the official/catalog list.
It requires Bored Manager **0.5.0** or newer and is disabled on a fresh install.

The connected machine acts as a **jump host**. It needs `ssh`, `xargs`,
`base64`, `mktemp` and `curl`; password-based SSH also needs `sshpass`.
Without `timeout`, the overall sweep timeout still applies but an individual
unresponsive SSH request can occupy its worker for the whole batch.
The **Module settings** page reports readiness before a sweep.

Each managed machine needs a reachable agent API and an agent token.
Agent installation has its own preflight requirements; see
[the BoredAgent guide](https://github.com/FireStarsSoft/Bored-Manager-Services/blob/main/agent/README.md).

**Upgrading from 1.x:** 2.0 replaces the SSH-only systemd fleet design.
Address rules carry over; the former watched-unit controls and installer do
not. Install agents and deploy services from templates for the new workflow.

## Pages

| Page | Purpose |
|---|---|
| Fleet | Health wall, summaries and public-address groups |
| Machines | Discovered machines, agent readiness, installation and removal |
| Services | Installed instances and lifecycle actions |
| Templates | Shipped and imported service definitions; deployment checks |
| Reports | Daily bandwidth, uptime and incidents |
| Jobs | Cancellable fleet work and per-machine results |
| Module settings | Target rules, credentials, behaviour and readiness |

The Overview offers **Agent fleet** and **Fleet status wall** widgets.

## Discovery and transport

The SSH probe reads hostname, distribution, agent-unit presence and Docker
availability. After installation, agent reads and actions use HTTP requests
made by `curl` on the jump host.

SSH passwords are supplied through stdin and private files rather than
literal command arguments. Agent bearer tokens use private `curl --config`
files. Fan-out output is bounded. SSH results are framed by address; HTTP results
by **request index**, because a batch may ask the same address more than one
question. Cancellation uses an abort signal. HTTP requests always have a time
limit; SSH requests have one when the jump host has `timeout`.

An unanswered address inside a range remains a candidate and has no card.
A response proving presence, an explicit single-address rule, or a previously
earned card keeps it in the roster. A known machine that stops answering
remains visible.

| Colour | Meaning |
|---|---|
| Green | Agent ready and requested services running |
| Amber | Missing/outdated agent, refused token or degraded service |
| Red | Unreachable machine, failed service or reported internet outage |
| Grey | Not checked yet |

## Templates

Six definitions ship in [`templates/`](templates/): Honeygain, Pawns.app and
PacketStream containers, a native Pawns.app systemd service, and two generic
examples. Export, edit and import a shipped template under the same id to
override it in the user library.

The module checks a template before deployment; the agent validates it again
before storing it. Operations use a fixed vocabulary and argv arrays.
Each `{{field}}` expansion stays one argument. Downloads require a SHA-256;
write paths must be literal and within the allowed directories.
A `script` operation can run a shell and therefore requires
`"privileged": true`. Review those templates before deployment.
See the [agent contract](https://github.com/FireStarsSoft/Bored-Manager-Services/blob/main/agent/SPEC.md#templates)
for the validator rules.

## Reports and polling

Agents normally sample service telemetry once a minute and keep daily rows
for 400 days. The module requests rows newer than its last stored row, so it
can backfill a collection gap while the agent still has the records.

Container bandwidth uses Docker counters. Host-native service bandwidth uses
TCP socket counters and is a **lower bound**: short-lived connections between
samples and UDP are missed. Agent responses mark those rows `partial`; fleet
reports label their fidelity `floor`. An `agent_gap` incident records missing
measurement time, which counts as neither uptime nor downtime.

The fast `service-fleet` interval refreshes page data from memory. Its slow
interval runs discovery sweeps; **Manual only** leaves them to explicit
refreshes. Telemetry collection has a separate interval in module rules.

## Credentials and data

Services currently stores SSH/sudo passwords in module settings and agent
tokens in per-host data **without encryption**. It does not use the app's
encrypted module secret API. Prefer SSH keys and protect the app's data
directory and backups.

Deployed platform credentials live on each agent in
`/var/lib/boredagent/credentials.json`, mode `0600`. The agent filters API
responses and masks logs; HTTP transport itself is unencrypted. Restrict the
agent API to the management network. See the agent guide for configuration.

## Source map

| Path | Purpose |
|---|---|
| `main/index.ts` | Activation and method registration |
| `main/fanout.ts`, `main/agentfan.ts` | SSH and HTTP fan-out |
| `main/hostprobe.ts`, `main/sweep.ts`, `main/roster.ts` | Discovery and fleet state |
| `main/agent/` | Agent release pin, detection, install and removal |
| `main/templates/`, `templates/` | Validation, library, deployment and shipped definitions |
| `main/telemetry/` | Collection and report queries |
| `main/actions.ts`, `main/jobs.ts` | Instance actions and fleet jobs |
| `main/config.ts`, `main/store.ts` | Shared configuration and per-host state |
| `ui/pages/`, `ui/widgets/` | App-rendered JSON UI specs |
