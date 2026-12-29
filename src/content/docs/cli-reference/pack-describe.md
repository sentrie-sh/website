---
title: "sentrie pack describe"
description: "Report what a pack, or one item in it, requires, declares and exports, as text or JSON."
---

When you want to know what is in a pack without reading its source, you use `sentrie pack describe`. It reports what the pack requires, what each policy expects, and which decisions it exports. Use it to review a pack someone else wrote, or as input to a tool that needs a pack's structure.

It loads the pack and runs the same checks as [sentrie validate](/cli-reference/validate), but evaluates no rule and compiles no TypeScript module.

Here is the basic syntax:

```bash
sentrie pack describe [ <FQN> ] [ --kind <KIND> ] [ --pack-location <PATH> ] [ --format text|json ] [ --skip-engine-check ]
```

Without an FQN it reports the whole pack. With one, it reports a single namespace, policy, rule, shape or derive.

## Configuration & Arguments

| Argument | Type | Required | What it does |
| :------- | :--- | :------- | :----------- |
| `<FQN>` | string | No | The item to describe, as in `namespace/policy/rule`. Default: the whole pack. |
| `--kind` | string | No | `namespace`, `policy`, `rule`, `shape` or `derive`. Needed only when the FQN names more than one item. |
| `--pack-location` | path | No | Directory containing the policy pack. Default: `.`. |
| `--format` | string | No | `text` for a readable summary, or `json` for a document with a published schema. Default: `text`. |
| `--skip-engine-check` | bool | No | Do not check the pack's `[engine]` version constraint against this binary. Default: `false`. See [`[engine]`](/structure-of-a-policy-pack/packfile#engine-optional). |

**Returns:** Exit 0 with the report on stdout. An invalid pack, or an FQN that names nothing, exits non-zero, with the error on stderr and nothing on stdout. Warnings also go to stderr, so stdout holds only the report.

---

## Examples in Action

### Describing a pack

This pack has one policy, which reads a role table from [pack data](/reference/pack-data):

```toml
# sentrie.pack.toml
[schema]
version = 1

[pack]
name = "document-access"
version = "1.2.0"
description = "Who may read and edit documents"
license = "Apache-2.0"

[engine]
sentrie = ">=0.0.5"

[permissions]
env = ["REGION"]
net = ["https://directory.example.com"]

[data]
roles = "data/roles.json"
```

```sentrie
-- documents.sentrie
namespace com/example/documents

shape User {
  id: string
  role: string
}

export shape User

policy access {
  title "Document access"

  fact user: User
  fact region?: string default "eu"
  data roles: dict[list[string]]

  rule known = roles[user.role] is defined
  rule can_read: boolean = default false when known {
    yield "read" in roles[user.role]
  }

  export decision of can_read
    attach role as user.role
}
```

```bash
sentrie pack describe
```

```text
document-access 1.2.0   engine >=0.0.5
description  Who may read and edit documents
license      Apache-2.0
permissions  env: REGION (enforced)
             net: https://directory.example.com (declared, not enforced)
data         roles (default data/roles.json)

com/example/documents
  shape User { id: string, role: string } (exported)
  policy access - Document access
    facts        region: string (optional, has default)
                 user: User (required)
    data         roles: dict[list[string]]
    rules        known
    exports      can_read: boolean attach role
```

`rules` lists only internal rules. Exported ones appear under `exports`, with their attachments.

### Describing one item

Pass an FQN to see a single item, what it is connected to, and its source:

```bash
sentrie pack describe com/example/documents/access/can_read
```

```text
rule com/example/documents/access/can_read (exported)
pack         document-access 1.2.0
location     documents.sentrie:19:3
type         boolean
attachments  role
reads        fact user: User (required)
             data roles: dict[list[string]]
             rule known

rule can_read: boolean = default false when known {
  yield "read" in roles[user.role]
}
```

`reads` lists the facts, data and rules of the policy that the rule reads, directly or through the policy's `let`s. It stops at rules: `known` is listed, but not what `known` reads.

### Finding what uses an item

Before you change or remove an item, look at `used by`. It lists every place in the pack that references the item:

```bash
sentrie pack describe com/example/documents/access/known
```

```text
rule com/example/documents/access/known
pack         document-access 1.2.0
location     documents.sentrie:18:3
reads        fact user: User (required)
             data roles: dict[list[string]]
used by      rule com/example/documents/access/can_read (documents.sentrie:19:47)

rule known = roles[user.role] is defined
```

For a policy or namespace, `used by` lists the references from outside it to something it holds. The row is left out when nothing in the pack references the item.

### When an FQN names nothing

The error shows how far it resolved and what is there:

```bash
sentrie pack describe com/example/documents/acess
```

```text
Error: namespace com/example/documents has no policy, shape, derive or child namespace named "acess"; it has:
  policies: access
  shapes: User
```

### Choosing between items with the same FQN

A shape and a rule in one policy can share an FQN, and so can a namespace and a rule. The command then exits non-zero and lists what the FQN names. Pass `--kind` to choose one:

```bash
sentrie pack describe com/example/documents/User --kind shape
```

### Reading the JSON document

Every decision a pack exports, using [jq](https://jqlang.org/):

```bash
sentrie pack describe --format json \
  | jq -r '.namespaces[].policies[].rules[] | select(.exported) | .fqn'
```

```text
com/example/documents/access/can_read
```

### Comparing two versions of a pack

The JSON is identical for the same pack on any machine, so a plain diff shows what changed between two versions:

```bash
sentrie pack describe --pack-location ./v1 --format json > v1.json
sentrie pack describe --pack-location ./v2 --format json > v2.json
diff v1.json v2.json
```

Items carry their line and column, so moving code also shows up in the diff.

---

## The JSON Document

The document follows a [JSON Schema](https://raw.githubusercontent.com/sentrie-sh/sentrie/main/cmd/pack_describe.schema.json), which lists every field.

| Field | Content |
| :---- | :------ |
| `describe_version` | Version of the document format, currently `1`. |
| `pack` | `name`, `version`, `description`, `license`, `repository` and `authors`. |
| `engine` | The `[engine]` version constraint, or `null`. |
| `permissions` | For `env`, `fs_read` and `net`: what the pack declares, and whether this release enforces it. |
| `metadata` | The packfile's `[metadata]` table. |
| `data` | Each data entry: the file that supplies it (`default`) and every place that reads it (`read_by`). |
| `summary` | Counts of namespaces, policies, rules, exported decisions, shapes, derives, facts and data entries. |
| `namespaces` | Each namespace with its files, shapes, derives and policies. A policy lists its facts, data, uses, shapes, derives, rules, imports and exports. |

### The document for one item

With an FQN, the document holds that item instead of the whole pack:

| Field | Content |
| :---- | :------ |
| `describe_version` | Version of the document format, currently `1`. |
| `pack` | The pack's `name` and `version`. |
| `kind`, `fqn` | What the item is, and its FQN. |
| `item` | The same entry the whole-pack document holds for the item. |
| `children` | For a namespace, the namespaces directly below it. `null` for any other kind. |
| `attachments` | For a rule, the names its export attaches, in source order. `null` for any other kind. |
| `reads` | For a rule, the `facts`, `data` and `rules` of its policy that it reads, each as the policy's own entry. `null` for any other kind. |
| `referenced_by` | Every place in the pack that references the item: the `kind` and `fqn` of the item it is written in, and its `location`. Empty when there is none. |

The item's source is in the text format only.

### What you can rely on

- **`describe_version` changes only for a breaking change.** New fields can appear without one, so ignore fields you do not know.
- **A missing value is `null`, not a missing key.** The exception is a shape: it has either `alias_of`, or `with`, `open` and `fields`.
- **Types are source text**, as [sentrie fmt](/cli-reference/fmt) prints them, constraints included.
- **Paths are relative to the pack root** and use forward slashes.
- **An FQN is not unique on its own.** A shape and a rule in one policy can share one, so identify an item by its kind and its `fqn` together.

---

## Good to Know

- **Constraint:** A permission with `enforced: false` gates nothing in this release. Do not present it as a guarantee. See [`[permissions]`](/structure-of-a-policy-pack/packfile#permissions-optional).
- **Constraint:** A pack whose `[engine]` constraint excludes the running binary is an error. Pass `--skip-engine-check` to describe it anyway.
- **Constraint:** Put `--skip-engine-check` after the FQN. Before it, the FQN is read as the flag's value, and the command exits with an error that says so.
- **Constraint:** `used by` and `referenced_by` cover this pack only. An exported item with no references may still be used from outside it: exporting is not counted as a reference.
- **Edge case:** A reference written in a fact, `let` or data declaration is listed under its policy, because those have no FQN of their own.
- **Edge case:** The text format escapes control characters, so a pack you do not trust cannot send escape sequences to your terminal or fake a line of the report. In JSON, decode the strings and escape them yourself before printing them.
- **Edge case:** The text format is for reading and its layout may change. Use `--format json` in scripts. `metadata` and the summary counts appear only in JSON.
- **Edge case:** `sentrie pack` without a subcommand is an error.
