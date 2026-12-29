---
title: "Runfile"
description: "The sentrie.run.toml runfile: how a deployment runs a policy pack, how Sentrie finds it, and what happens without one."
---

A runfile, `sentrie.run.toml`, describes how a deployment runs a policy pack. The two files answer different questions:

- The [packfile](/structure-of-a-policy-pack/packfile), `sentrie.pack.toml`, says what the pack contains and what it **asks for**. The pack's author writes it.
- The runfile says what the pack **may use** and where its data comes from. Whoever runs Sentrie writes it.

```toml
[capabilities]
builtins = ["count", "filter"]
modules = ["@sentrie/hash"]
local_modules = false
env = ["TENANT"]
```

| Table | What it sets |
| :---- | :----------- |
| `[capabilities]` | What the pack may use. See [Capabilities](/reference/capabilities). |
| `[port.<name>]`, `[bind.<name>]` | Where data from outside the pack comes from. See [External Data](/reference/external-data). |

:::caution[Breaking change]
Sentrie used to let a pack use everything unless you passed a JSON file with `--capabilities`. That flag and the JSON file are gone, and a pack may now use only what a runfile grants. See [Moving from a capabilities file](/reference/capabilities#moving-from-a-capabilities-file).
:::

## Naming the runfile

[`exec`](/cli-reference/exec), [`serve`](/cli-reference/serve), [`bench`](/cli-reference/bench) and [`validate`](/cli-reference/validate) read the runfile that you name:

```bash
# With a flag
sentrie serve --pack-location ./policy-pack --run ./deploy/sentrie.run.toml

# With an environment variable
export SENTRIE_RUN=./deploy/sentrie.run.toml
sentrie serve --pack-location ./policy-pack
```

- `--run` wins over `SENTRIE_RUN`. An empty or repeated `--run` is an error, so an unset variable in a script cannot drop the runfile unnoticed.
- There is one runfile. Sentrie does not merge several.
- Sentrie never looks for a runfile by itself, not even in the pack directory. A pack that ships one does not grant itself anything.

Keep the runfile with your deployment configuration, not in the pack.

## Without a runfile

| Command | What it does |
| :------ | :----------- |
| `exec`, `serve`, `bench` | Grant nothing. A pack that calls no builtin and loads no module still runs. Any other pack fails to load. |
| `validate` | Checks the pack alone. With a runfile, it also checks that the pack stays within the grant. |

### While developing

`--dev-capabilities` on `exec`, `serve` and `bench` lets the pack use everything it asks for, so you can work on a pack before writing its runfile:

```bash
sentrie exec com/example/auth/access/allow --dev-capabilities --facts '{"user":{"role":"admin"}}'
```

Do not use it in production. It prints a warning, and the root of every decision's trace carries `"dev_capabilities": true` in its `meta`, so a decision made this way cannot pass for a production one.

- Put the flag after the target. The word after it is read as its value.
- It wins over the lists in a runfile given with it. `deterministic_js` in that runfile still applies.
- Pack code still reads only the environment variables that the pack lists under [`[permissions]`](/reference/security-and-permissions).

## Invalid runfiles

The command refuses to start on an unknown table or key, a key given twice, an empty name, or a module without the `@sentrie/` prefix. Names are case-sensitive:

```text
Error: runfile sentrie.run.toml: unknown table "Capabilities"; allowed: bind, capabilities, port
Error: runfile sentrie.run.toml: [capabilities]: unknown key "Builtins"; allowed: builtins, deterministic_js, env, local_modules, modules
Error: runfile sentrie.run.toml: [capabilities]: modules: "hash" must be a full specifier such as "@sentrie/hash"
```

## See Also

- [Capabilities](/reference/capabilities) - The keys of `[capabilities]` and what is checked
- [External Data](/reference/external-data) - Ports and binds
- [Security and Permissions](/reference/security-and-permissions) - What a pack asks for in `[permissions]`
