---
title: "sentrie exec"
description: "Execute a policy or rule with facts; output decisions to stdout."
---

When you want to run a policy from the command line (to test a rule, debug a decision, or script a one-off check), you use `sentrie exec`. It loads a policy pack, runs the rule(s) you specify with the facts you supply, and prints the decision output. Perfect for local development and CI.

Here is the basic syntax:

```bash
sentrie exec <TARGET> [ --pack-location <PATH> ] [ --facts <JSON> ] [ --fact-file <PATH> ] [ --data-file <PATH> ] [ --output (table|json) ] [ --run <PATH> ] [ --dev-capabilities ] [ --skip-engine-check ]
```

**TARGET** is required: `namespace/policy` or `namespace/policy/rule`. The rest are optional: pack directory, inline facts, fact file, output format, and runfile.

## Configuration & Arguments

You can customize the run using the following options:

| Argument | Type | Required | What it does |
| :------- | :--- | :------- | :----------- |
| TARGET | string | Yes | `namespace/policy` (all exported rules) or `namespace/policy/rule` (single rule). Slashes separate namespace, policy, and optional rule. |
| `--pack-location` | path | No | Directory containing the policy pack. Default: `./`. |
| `--facts` | JSON string | No | Inline facts. Keys are the facts' declared names, not their `as` aliases. Merged over `--fact-file`; `--facts` wins. |
| `--fact-file` | path | No | Path to JSON file; top-level object gives facts. Loaded first; `--facts` is merged over it. |
| `--data-file` | path | No | JSON file with values for [data declarations](/reference/pack-data), by full name. Used instead of their defaults and sources. See [Supplying Data From a File](/reference/external-data#supplying-data-from-a-file). |
| `--output` | enum | No | `table` or `json`. Default: `table`. |
| `--run` | path | No | [Runfile](/reference/runfile) saying what the pack may use. Default: `SENTRIE_RUN`; without either, nothing is granted. |
| `--dev-capabilities` | bool | No | Let the pack use everything it asks for. For development only. Default: `false`. See [While developing](/reference/runfile#while-developing). |
| `--skip-engine-check` | bool | No | Do not check the pack's `[engine]` version constraint against this binary. Default: `false`. See [`[engine]`](/structure-of-a-policy-pack/packfile#engine-optional). |

**Returns:** Exit 0 on success; non-zero on error. Output goes to stdout: table (human-readable) or JSON array of decision objects (namespace, policyName, ruleName, decision.state, decision.value, attachments). The `Error:` line goes to stderr. When a rule of a policy fails, `exec` still prints every rule (a failed rule has an `error` object in JSON and a line under `Errors:` in the table) and then exits 1 with `Error: <n> of <m> rules failed`.

---

## Examples in Action

### Running a single rule or all rules with inline facts

You are testing one rule or the whole policy and your facts are small enough to pass on the command line.

```bash
sentrie exec com/example/user_management/user_access/allow_user --facts '{"user":{"role":"user","status":"active"}}'
```

```bash
sentrie exec com/example/user_management/user_access --facts '{"user":{"role":"admin","status":"active"}}'
```

### Overriding a fact file from the command line and getting JSON

You have a base fact file but want to override a few keys (e.g. role) for a quick test and pipe the result to another tool.

```bash
sentrie exec com/example/user_management/user_access \
  --fact-file ./base-facts.json \
  --facts '{"user":{"role":"admin"}}' \
  --output json
```

### Merging a fact file and inline facts

Facts are merged deeply. With `base-facts.json`:

```json
{"user": {"id": "1", "role": "user"}, "level": 5}
```

this command keeps `user.id` and `level` from the file and takes `user.role` from the command line:

```bash
sentrie exec docs/facts/access --fact-file ./base-facts.json --facts '{"user":{"role":"admin"}}'
```

A list is not merged: `--facts '{"tags":["b"]}'` over a file with `"tags":["a"]` gives `["b"]`.

### Trying a policy with other data

The pack reads its data from a service, and you want to see a decision for data of your own, or run without the service. Put the values in a file, by the full name of each declaration:

```json
{"com/example/flags/flags": {"beta": true}}
```

```bash
sentrie exec com/example/flags/beta --data-file ./data.json --facts '{"user":"ann"}'
```

### Running from a different pack directory and piping JSON

Your policy pack lives in another directory and you want JSON output for scripting.

```bash
sentrie exec com/example/auth/access/allow --pack-location ./policy-pack --facts '{"user":{"role":"admin"}}' --output json
```

### Passing large integer IDs in facts

Integers that fit in 64 bits are read exactly, in `--facts` and in `--fact-file`, so a large ID keeps every digit.

```bash
sentrie exec docs/ids/accounts/echo \
  --facts '{"id": 9007199254740993, "other": 9007199254740992}'
```

### Saying what the pack may use

A pack may call only the builtins, and load only the modules, that a [runfile](/reference/runfile) grants. Name the runfile with `--run`:

```bash
sentrie exec com/example/auth/access/allow --run ./sentrie.run.toml \
  --facts '{"user":{"role":"admin"}}'
```

If the pack uses anything the runfile does not grant, nothing is evaluated and `exec` exits 1 with an error naming the source location:

```text
Error: policy.sentrie:8:16-21: builtin "count": not granted by the runfile
grant it under [capabilities] in a runfile given with --run or SENTRIE_RUN; while developing, exec, serve and bench also take --dev-capabilities
```

While you are still writing the pack, `--dev-capabilities` lets it use everything it asks for:

```bash
sentrie exec com/example/auth/access/allow --dev-capabilities \
  --facts '{"user":{"role":"admin"}}'
```

---

## Good to Know

Before you rely on this in scripts or CI, keep a few boundaries in mind:

- **Constraint:** Required facts must be present (in `--facts` and/or `--fact-file`). Optional facts may be omitted if they have defaults. Keys must be the declared fact names: for `fact user: User as u`, pass `user`, not `u` (a change from earlier versions, which keyed facts by alias). Types must satisfy declared shapes; a wrongly typed fact fails the run before any rule is evaluated. Facts from `--fact-file` are loaded first and `--facts` is **deep-merged** over them: objects are merged key by key, `--facts` wins on a conflict, and lists and other values are replaced whole. Table output lists namespace, policy, rules, values, attachments; JSON is an array of decision objects. Decision states are `true`, `false` or `unknown` in JSON, shown as `True`, `False` or `Unknown` in the table.
- **Constraint:** The pack's `[engine]` version constraint is checked against the running binary before anything runs. A mismatch is an error ending `(use --skip-engine-check to load it anyway)`; a dev or unversioned build passes with a warning. See [`[engine]`](/structure-of-a-policy-pack/packfile#engine-optional).
- **Edge case:** Invalid or missing TARGET (unknown namespace/policy/rule) → error; rule must be exported. Missing required fact → evaluation error. A wrongly typed `with` fact that an import passes to another policy fails `exec` with the same error as a wrongly typed caller fact (`imported policy ns/target: fact 'n': value x is not a number: invalid invocation`), with no per-rule output, and so does a required `with` fact the import leaves out (`imported policy ns/target: required fact not found: n`). Other failures inside the imported rule stay per-rule errors. A rule that fails while the policy runs does not stop the others: all rules are printed, then the command exits 1 with `<n> of <m> rules failed` (see [Executing Policies](/running-sentrie/executing-policies#when-a-rule-fails)). The order of the rules in the output is not guaranteed. Invalid JSON in `--facts` or `--fact-file` → error, and so is everything that [a request must not contain](/running-sentrie/serving-policies#decision-evaluation), such as a key that occurs twice in one of them. `--fact-file` path must exist and be readable. Pack directory must contain loadable `*.sentrie`. For the full HTTP API, see [Running as a Service](/deployment-operations/running-as-service).
- **Lambdas in output:** A lambda nested in a rule's value, an attachment or the trace is encoded as `{"kind":"callable"}` in JSON output and printed as `<callable>` in the table. A rule whose whole value is a lambda is that rule's error (`rule <path>: a rule's value cannot be a callable`): `exec` prints it and exits 1, also when you run the whole policy. Any other failure to encode `--output json` is reported as an error and exits non-zero. See [Lambdas in decision output](/reference#lambdas-in-decision-output).
- **Large integers:** Integers that fit in 64 bits are read exactly, so a large ID keeps every digit. A number outside the float range, such as `1e400`, fails with `facts: number 1e400 is out of range` (`fact file: ...` for `--fact-file`). See [Large Integers in Facts](/reference/arithmetic-operations#large-integers-in-facts).
