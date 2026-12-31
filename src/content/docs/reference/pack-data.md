---
title: Pack Data
description: "Reference data that policies read by name: data declarations, bundled defaults, exports, typing, readiness and errors."
---

[Facts](/reference/facts) arrive with each request. **Pack data** is the other kind of input: reference data that many requests share, such as a role table or an allowlist. A namespace declares it, and policies read it by name.

```sentrie
namespace com/example/access

shape Role {
  grants: list[string]
}

data roles: dict[Role] default "data/roles.json"
data allowlist: set[string] default "data/allowlist.json"

export data roles

derive can = (role: string, action: string): boolean => {
  yield action in data roles[role].grants
}

policy permissions {
  fact role: string
  fact action: string
  fact ip: string

  let roles = data roles

  rule known = roles[role] is defined
  rule granted = default false when known {
    yield can(role, action) and ip in data allowlist
  }

  export decision of known
  export decision of granted
}
```

`data/roles.json`:

```json
{
  "admin": { "grants": ["read", "write", "delete"] },
  "viewer": { "grants": ["read"] }
}
```

`data/allowlist.json`:

```json
["10.0.0.1"]
```

With `role` set to `"admin"`, `action` to `"delete"` and `ip` to `"10.0.0.1"`, `granted` is `true`.

:::caution[Changed]
Earlier versions listed data files in a `[data]` table in `sentrie.pack.toml` and declared them inside a policy. Both forms are now errors. See [Moving from the `[data]` table](#moving-from-the-data-table).
:::

## Declaring Data

```text
data <name> (':' <type>)? ('default' <file>)? ('max_age' <duration>)?
```

A declaration goes in a namespace, next to its shapes and policies. The clauses are optional, but they must come in this order.

| Part | Meaning |
| :--- | :------ |
| `<type>` | The value is checked against it. Without one, the value is used as it was read. |
| `default` | A JSON file in the pack that supplies the value. |
| `max_age` | How old a value from outside the pack may be, as a duration such as `"30m"` or `"1h30m"`. A `default` never goes stale. |

- The name shares the namespace with its policies, shapes, derives and child namespaces, so it must differ from all of them
- `data` and `max_age` still work as ordinary names, for example `fact data: string`

A `default` comes with the pack. To supply a value from outside it, see [External Data](/reference/external-data). The `default` is then the fallback.

### Default Files

- The path is relative to the pack root and must stay inside it. `..` and symbolic links that lead outside are rejected
- The file holds exactly one JSON document, in which no object has the same name twice, and is at most 16 MiB
- Integers that fit in 64 bits are read exactly, as they are [in facts](/reference/arithmetic-operations#large-integers-in-facts)
- Several declarations may name the same file

## Reading Data

`data <name>` is an expression. Use it in a rule, a `let`, an attachment, a fact default, a lambda or a [derive](/reference/derives/).

```sentrie
let roles = data roles
rule ok = action in data roles[role].grants
```

A bare name is looked up in the namespace it is written in, never in a parent namespace. In a derive, that is the derive's own namespace.

A `/` after the name continues the name when another name follows it. To divide by a name, use parentheses: `(data total) / n`.

### From Another Namespace

Export the declaration, then read it by its full name. `use` is not needed.

```sentrie
namespace com/example/billing

policy invoices {
  fact role: string

  let roles = data com/example/access/roles

  rule read = "read" in roles[role].grants

  export decision of read
}
```

## Typed Data

A default is checked once, when the pack is loaded, so a mismatch never surfaces in the middle of a decision. Shape names in the type belong to the declaring namespace, whoever reads the data. A JSON array declared as `set[T]` becomes a set.

The `let` that reads the data can have a type of its own:

```sentrie
let roles: dict[Role] = data roles
```

## Data Does Not Change During a Decision

A decision uses one version of the data from start to end. That covers every rule of the policy, the policies it imports and the derives it calls.

The root of a decision's trace lists what it read, in `meta.data`. The version of a default is the SHA-256 of its file:

```json
{
  "data": [
    {
      "name": "com/example/access/roles",
      "bind": "default",
      "version": "sha256:16475ff7a7b2f9191366b38543be08089fbe0a878ee403551043bc964a0cb6a1"
    }
  ]
}
```

Policies cannot change data, and a TypeScript module that receives it gets a copy.

## Data That Is Not Ready

A declaration without a `default` has no value until a [bind in the runfile](/reference/external-data) delivers one. Without either:

| Command | What happens |
| :------ | :----------- |
| `validate`, `pack describe` | Accept the pack. |
| `exec`, `bench` | Refuse to start, and name the declaration. |
| `serve` | Starts and prints a warning. [`/health/deep`](/running-sentrie/serving-policies#deep-health-check) answers `503` and names the declaration. |

On a running server, a rule that reads data which is not ready waits if that data is being loaded. If the load fails, or none is running, the rule fails. Its decision is `unknown`, and its error has status 503. Rules that do not read that data still answer.

The rule fails, instead of reading `unknown` as a value, so that missing data cannot allow a request. Otherwise `user not in data blocklist` would be `true` for everyone until the list arrived.

## Errors

A bare name reads a `let` or a fact, not data:

```text
Error: validation error: identifier 'roles' not found at access.sentrie:6:11-16: 'roles' is a data declaration; read it with 'data roles': index error
```

A name that is not declared, or not exported to the namespace that reads it:

```text
Error: validation error: data 'teams' not found at access.sentrie:6:16-21: index error
```

A default that does not match its type:

```text
Error: default "data/roles.json" of data 'com/example/access/roles' does not match its declared type: value map[admin:map[grants:[read write delete]] viewer:map[grants:[read]]] is not an array at access.sentrie:3:1-51 - expected array
```

A default file that cannot be used:

```text
Error: default "data/nope.json" of data 'roles' at access.sentrie:3:20-36: openat data/nope.json: no such file or directory
Error: default "../roles.json" of data 'roles' at access.sentrie:3:20-35: path escapes the pack root
Error: default "/etc/hosts" of data 'roles' at access.sentrie:3:20-32: path must be relative to the pack root
```

A declaration without a value, in `exec` or `bench`:

```text
Error: data 'com/example/access/flags' at access.sentrie:3:1-11 has no value: it declares no default, and no bind in a runfile feeds it
```

While testing, you can supply a value with [`--data-file`](/reference/external-data#supplying-data-from-a-file).

## Moving From the `[data]` Table

1. Delete the `[data]` table from `sentrie.pack.toml`.
2. For each entry, add a declaration to the namespace that uses it: `roles = "data/roles.json"` becomes `data roles default "data/roles.json"`. Move the type there too.
3. In each policy, replace `data roles` with `let roles = data roles`, and `data allowlist as ips` with `let ips = data allowlist`. Put these after the `use` statements.
4. A derive can now read data directly, so you no longer have to pass the value in.

A list or an argument list that has a name after `data` and no comma, such as `[data roles]`, used to be two elements. It is now one read. Write `[data, roles]`.
