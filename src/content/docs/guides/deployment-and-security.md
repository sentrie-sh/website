---
title: Deployment and Security
description: "Running Sentrie safely in production: HTTP service, network exposure, and pack permissions."
---

Sentrie is a deterministic policy engine that evaluates rules and returns decisions. In production you typically run it as a separate service and call it over HTTP or from automation. This guide covers security-focused aspects of that setup.

## Serving Sentrie in production

Use `sentrie serve` to start the HTTP API:

```bash
sentrie serve --pack-location /etc/sentrie/policies --run /etc/sentrie/sentrie.run.toml --http-listen 0.0.0.0 --http-port 8080
```

Key points:

- A pack may use only the builtins, modules and environment variables that the [runfile](/reference/runfile) grants. Keep the runfile outside the pack, and never use `--dev-capabilities` in production.
- Sentrie serves plain HTTP; terminate TLS in a reverse proxy (e.g. nginx, Envoy) or API gateway.
- Add authentication and authorization at the proxy/gateway layer before requests reach Sentrie.
- Restrict which networks can reach the Sentrie service (firewalls, security groups, service mesh).
- Request bodies are limited to 1 MiB by default and a larger one gets `413`. Raise or lower the limit with `--http-max-body-bytes <bytes>`; `0` removes it, which you should only do behind a proxy that enforces its own limit.

See:

- [CLI: `sentrie serve`](/cli-reference/serve)
- [Running as a Service](/deployment-operations/running-as-service)

## Pack permissions (`fs_read`, `net`, `env`)

Policy packs declare permissions in `sentrie.pack.toml`:

```toml
[permissions]
fs_read = ["./data/**"]
net     = ["https://api.example.com"]
env     = ["APP_ENV", "API_KEY"]
```

:::caution
Only `env` is enforced in this release. `fs_read` and `net` are validated and then ignored: they do not stop a pack from reading files or reaching the network, and Sentrie prints a warning to stderr when either is non-empty. Do not treat them as a sandbox.
:::

Recommendations:

- **Confine the process at the OS level**: Because `fs_read` and `net` gate nothing, restrict file and network access with a container, a read-only filesystem and egress rules.
- **Only run packs you trust**: Review a pack and its TypeScript modules before deploying it.
- **Grant only what the pack needs**: List just the builtins, modules and environment variables it uses under [`[capabilities]`](/reference/capabilities) in the runfile. A variable reaches pack code only when the pack asks for it and the runfile grants it.
- **Review permissions for each release**: Treat permission changes like code changes and review them in PRs.
- **Keep secrets in env, not facts**: Let Sentrie read secrets from permitted environment variables instead of embedding them in facts.

See: [Security and Permissions](/reference/security-and-permissions)

## Hardening the HTTP surface

Combine Sentrie with your existing platform primitives:

- **TLS and mTLS**: Terminate HTTPS at a reverse proxy; optionally enforce mTLS between callers and the proxy.
- **AuthN/AuthZ for callers**: Require auth tokens for access to the Sentrie endpoint and restrict which services can call which decisions.
- **Request size**: Sentrie caps request bodies itself (`--http-max-body-bytes`, 1 MiB by default). Set a matching or smaller limit at the proxy so oversized requests are rejected before they reach Sentrie.
- **Rate limiting and quotas**: Apply rate limits and timeouts at the proxy; treat Sentrie like any other critical backend.
- **Observability**: Export logs and metrics (through your wrapper or sidecar) so you can monitor error rates and latency.

Because evaluation is deterministic and side-effect free, you can safely replay requests in non-production environments for debugging and audits.

