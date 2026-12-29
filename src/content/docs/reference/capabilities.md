---
title: Capabilities
description: "Grant a policy pack the builtins, modules and environment variables it may use, in the [capabilities] table of the runfile."
---

A policy pack may use only what the person who runs Sentrie grants it: which builtins it may call, which `@sentrie/*` modules it may load, whether it may load its own TypeScript or JavaScript files, and which environment variables it may read. You write that grant in the `[capabilities]` table of the [runfile](/reference/runfile).

The two sides fit together like this:

- A pack's [`[permissions]`](/structure-of-a-policy-pack/packfile#permissions-optional) table in `sentrie.pack.toml` is what the pack **requests**.
- `[capabilities]` in `sentrie.run.toml` is what the operator **grants**.

**What is not written is not granted.** A missing key grants nothing of its kind, and a missing table or runfile grants nothing at all.

## Example

```toml
[capabilities]
builtins = ["all", "any", "count", "filter", "merge"]
modules = ["@sentrie/hash", "@sentrie/jwt", "@sentrie/net"]
env = ["TENANT"]
deterministic_js = true
```

A pack run with this file may call five builtins, load three builtin modules and read one environment variable. It may not load any TypeScript or JavaScript files of its own, and JavaScript sees a pinned clock and a seeded random source.

```bash
sentrie serve --pack-location ./policy-pack --run ./sentrie.run.toml
```

## Keys

| Key | Type | Meaning |
| :-- | :--- | :------ |
| `builtins` | list of strings | Builtins the pack may call, by name (`"count"`, `"now"`). |
| `modules` | list of strings | Builtin modules the pack may load, by full specifier (`"@sentrie/hash"`). |
| `local_modules` | boolean | Whether the pack may load its own TypeScript or JavaScript files (`"./path"` and `@local/...`). |
| `env` | list of strings | Environment variables pack code may read. The pack must also list them under `[permissions]`. |
| `deterministic_js` | boolean | Whether `Date` and `Math.random` in JavaScript are replaced by deterministic versions (see [Deterministic JavaScript](#deterministic-javascript)). |

Names are not checked against the builtins and modules your Sentrie version ships, so a runfile written for a newer version still loads, and a name this version does not know grants nothing.

## What is checked

After the pack is loaded and validated, and before anything is evaluated or served, every use in the pack is checked against the grant:

- **Builtins:** every builtin call, in rules, `let`s, fact defaults, export attachments and derives. A name that a `let`, a lambda parameter or a derive shadows is not a builtin call.
- **Builtin modules:** every `use ... from @sentrie/<name>`.
- **Local modules:** every `use ... from "./path"` and `use ... from @local/...` unless `local_modules` is `true`.
- **Imports inside TypeScript:** each `import` in the pack's own TypeScript is checked against `modules` and `local_modules`, following the pack's own imports. A `serve` with a denied import therefore refuses to start instead of failing the first request that reaches it.

Each denial names the source location, and the command exits with status `1`:

```text
Error: policy.sentrie:5:3-44: module "@sentrie/hash": not granted by the runfile
policy.sentrie:6:3-45: local module "./tenant.ts": not granted by the runfile
policy.sentrie:8:16-21: builtin "count": not granted by the runfile
grant it under [capabilities] in a runfile given with --run or SENTRIE_RUN; while developing, exec, serve and bench also take --dev-capabilities
```

The same grant is enforced again while evaluating, so a module loaded in a way the load-time check cannot see, such as a computed `require(...)`, is refused with the same `not granted by the runfile` error.

### Environment variables

Pack code reads a variable only when the pack lists it under `[permissions]` **and** the runfile lists it under `[capabilities]`. A variable that the pack asks for and the runfile leaves out is `undefined` in TypeScript. That is a warning, not an error:

```text
warning: the pack asks for environment variable "TENANT", which the runfile does not grant; it reads as undefined
```

## Nondeterministic sources

`sentrie validate` prints a warning for every nondeterministic source a pack uses, with or without a runfile. These are the `now` and `now_ms` builtins, `@sentrie/time.now`, `@sentrie/uuid.v4`, `v6` and `v7`, and `@sentrie/js.random`:

```text
warning: policy.sentrie:6:30-35: builtin "now" is nondeterministic: its result can differ between executions
```

To forbid them, leave them out of `builtins` and `modules`, and leave out `local_modules`, because a pack's own TypeScript can call `Date.now()` and `Math.random()` directly.

## Deterministic JavaScript

With `deterministic_js = true`, every JavaScript runtime gets these replacements before any module code runs:

- `Date.now()`, `new Date()` and `Date()` return the start time of the current evaluation, in milliseconds. Other forms, such as `new Date(0)`, `Date.parse` and `Date.UTC`, behave as usual.
- `Math.random()` draws from a pseudo-random sequence seeded from the evaluation's start time and the function being called.

Each module call can then be reproduced from its evaluation's start time. Only `Date` and `Math.random` are covered: `@sentrie/uuid` still returns fresh values, so leave it out of `modules` to forbid it.

## Moving from a capabilities file

:::caution[Breaking change]
Earlier versions read the grant from a JSON file given with `--capabilities`, and granted everything without one. The flag is gone: `--capabilities` now fails with `flag '--capabilities' is not defined for command 'serve'`.
:::

To convert a file:

1. Move the keys into `[capabilities]` in a `sentrie.run.toml`. The key names are the same. Drop `version`.
2. **Add every key you left out.** A missing key used to grant everything of its kind and now grants nothing. In particular, add `local_modules = true` if the pack has its own TypeScript.
3. Add `env` with the variables that pack code reads. The JSON file had no such key.
4. Replace `--capabilities <file>` with `--run <file>`.

Then run `sentrie validate --run ./sentrie.run.toml`. It lists everything the pack uses and the runfile does not grant.

If you ran Sentrie without a capabilities file, start from an empty `[capabilities]` table and add what `validate` lists.

## See Also

- [Runfile](/reference/runfile) - How Sentrie finds the runfile, and what happens without one

- [Security and Permissions](/reference/security-and-permissions) - What a pack requests in `[permissions]`
- [validate Command](/cli-reference/validate) - Check a pack against a runfile without running it
- [bench Command](/cli-reference/bench) - Measure a pack under a runfile
