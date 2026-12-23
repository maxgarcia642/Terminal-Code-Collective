# Self-hosted engines (Tier 2)

Batch execution for every language that does not run in the browser: the Java
collective, and anything uploaded in the custom tab that is not Python.

Python and the C++ collective do not need any of this. They run live in the
visitor's browser.

> **Status.** These files are syntax-checked, not deployed. The edge function
> that talks to them is covered by unit tests against mocked engines
> (`tests/unit/router.test.ts`), but no
> request in this repository has reached a real Piston or Judge0. Treat the
> first deployment as the test.

## What runs where

```
browser ──HTTPS──▶ Supabase edge function (code-executor)
                         │  X-TCC-Key: ENGINE_KEY
                         ▼
                   Caddy on your VPS ──▶ Piston   (primary, MIT)
                                     └─▶ Judge0   (fallback, GPL-3.0, separate service)
                                              └─ Postgres + Redis on an internal-only network
```

The edge function never runs code itself. Caddy refuses any request without
the shared key, so the engines answer the edge function and nobody else.

## Requirements

- One Linux VPS, 2 vCPU and 4 GB RAM is enough to start.
- Docker with the compose plugin.
- A hostname pointing at the VPS (Caddy fetches the TLS certificate).
- **Judge0 1.13.1 needs cgroup v1.** On current Ubuntu, add
  `systemd.unified_cgroup_hierarchy=0` to `GRUB_CMDLINE_LINUX` in
  `/etc/default/grub`, run `sudo update-grub`, and reboot. If you would rather
  not, delete the four `judge0-*` services: the router works with Piston alone.

## Set up

```bash
cd backend
cp .env.example .env                 # set ENGINES_HOST and ENGINE_KEY (openssl rand -hex 32)
cp judge0.conf.example judge0.conf   # replace every change-me
docker compose up -d
node ../scripts/install-runtimes.mjs --piston http://127.0.0.1:2000/api/v2
```

Then give the edge function its configuration and deploy it:

```bash
supabase secrets set \
  PISTON_URL=https://engines.example.com/piston/api/v2 \
  JUDGE0_URL=https://engines.example.com/judge0 \
  JUDGE0_TOKEN=<AUTHN_TOKEN from judge0.conf> \
  ENGINE_KEY=<same as .env> \
  ALLOWED_ORIGINS=https://your-site.vercel.app
supabase functions deploy code-executor
```

Finally, check that the site only claims what is installed:

```bash
npm run check-languages -- --runtimes https://<project>.supabase.co/functions/v1/code-executor/runtimes --anon-key <anon key>
```

## Limits that are enforced

| Limit | Where | Value |
|---|---|---|
| Output | Piston `PISTON_OUTPUT_MAX_SIZE`, Judge0 `max_file_size`, router `capOutput` | 256 KB |
| CPU / wall time | Piston run timeout, Judge0 `CPU_TIME_LIMIT` | 5 s default, 15 s max |
| Memory | both engines | 256 MB |
| Processes | Piston `PISTON_MAX_PROCESS_COUNT`, Judge0 `MAX_PROCESSES_AND_OR_THREADS` | 64 / 60 |
| Network from user code | `PISTON_DISABLE_NETWORKING`, `ENABLE_NETWORK=false` | off |
| Request body | Caddy `request_body` | 1 MB |
| Requests per address | edge function, per instance | 30 / minute |

The output cap is sized against a real incident, not a guess: the original C++
collective produced between 0.6 and 0.9 GB in five seconds when its input ran
out.

## Why Judge0 is fenced off

CVE-2024-29021 let a submission reach Judge0's own Postgres and escape the
sandbox. It is fixed in 1.13.1, and this setup also keeps Postgres and Redis on
a network with no route in or out, keeps callbacks and network access off, and
never exposes Judge0 except through Caddy with the key.

## Monitoring

Uptime Kuma listens on `127.0.0.1:3001`. Open it with
`ssh -L 3001:127.0.0.1:3001 your-vps` and add two HTTP monitors:
`http://piston:2000/api/v2/runtimes` and `http://judge0-server:2358/languages`.
The edge function's own view is at `/functions/v1/code-executor/health`.
