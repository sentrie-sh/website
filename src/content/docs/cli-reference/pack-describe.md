---
title: "sentrie pack describe"
description: "Report what a pack requires, declares and exports, as text or JSON."
---

When you want to know what is in a pack without reading its source, you use `sentrie pack describe`. It reports what the pack requires, what each policy expects, and which decisions it exports. Use it to review a pack someone else wrote, or as input to a tool that needs a pack's structure.

It loads the pack and runs the same checks as [sentrie validate](/cli-reference/validate), but evaluates no rule and compiles no TypeScript module.

Here is the basic syntax:

```bash
sentrie pack describe [ --pack-location <PATH> ] [ --format text|json ] [ --skip-engine-check ]
```

`pack describe` reports the whole pack. It takes no target.

## Configuration & Arguments

| Argument | Type | Required | What it does |
| :------- | :--- | :------- | :----------- |
| `--pack-location` | path | No | Directory containing the policy pack. Default: `.`. |
| `--format` | string | No | `text` for a readable summary, or `json` for a document with a published schema. Default: `text`. |
| `--skip-engine-check` | bool | No | Do not check the pack's `[engine]` version constraint against this binary. Default: `false`. See [`[engine]`](/structure-of-a-policy-pack/packfile#engine-optional). |

**Returns:** Exit 0 with the report on stdout. An invalid pack exits non-zero, with the error on stderr and nothing on stdout. Warnings also go to stderr, so stdout holds only the report.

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
- **Edge case:** The text format escapes control characters, so a pack you do not trust cannot send escape sequences to your terminal or fake a line of the report. In JSON, decode the strings and escape them yourself before printing them.
- **Edge case:** The text format is for reading and its layout may change. Use `--format json` in scripts. `metadata` and the summary counts appear only in JSON.
- **Edge case:** `sentrie pack` without a subcommand is an error.
