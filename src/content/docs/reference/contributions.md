---
title: Contributions
description: "The contribute statement: adding to a list, boolean or trinary rule from several conditions, how contributions combine, where they are visible, and errors."
---

Most rules compute their result in one place. Sometimes a result is easier to build from several independent conditions, such as a list of reasons for a denial. The `contribute` statement adds to a [rule](/reference/rules) that was declared earlier in the same policy.

## Declaring a Contribution

```text
contribute <rule> (as <name>)? (when <expr>)? <block>
```

A `contribute` statement is a policy-level statement, like `rule` and `export`. It names a rule, has an optional [name](#naming-contributions) of its own, has an optional `when` predicate, and has a block that must `yield` the value to add. A contribution can appear anywhere after the rule it names.

```sentrie
namespace com/example/access

policy checks {
  fact user: document as user

  rule deny: list[string] = []
  contribute deny when user.disabled { yield "user disabled" }
  contribute deny when user.region != "eu" { yield "region not allowed" }
  contribute deny { yield user.suspension_reason }

  export decision of deny
}
```

Executing `com/example/access/checks` with these facts:

```json
{ "user": { "disabled": true, "region": "us", "suspension_reason": "fraud" } }
```

yields `["user disabled", "region not allowed", "fraud"]` with the state `true`. With these facts:

```json
{ "user": { "disabled": false, "region": "eu" } }
```

no contribution applies, so the rule yields `[]` with the state `false`.

## Which contributions apply

A contribution is skipped, and adds nothing, when:

- its `when` predicate is not [truthy](/reference/trinary), or
- its body yields an undefined value. In the example above, the third contribution is skipped for the second set of facts because `user.suspension_reason` is not set.

`when` is optional. A contribution without one always applies unless its body yields an undefined value.

Every contribution is evaluated, even after an earlier one has applied. Contributions are applied in the order they are declared in the policy, so the same facts always produce the same combined value.

## How contributions combine

How the rule's own value and its contributions are combined depends on the declared type. A rule that takes contributions must be declared as `list[T]`, `boolean`, or `trinary`. The `?` suffix is allowed, as in `list[string]?`.

| Declared type | Result |
|---------------|--------|
| `list[T]` | The rule's own list, followed by the value of each contribution that applies, in declaration order. |
| `boolean` or `trinary` | The rule's own value combined with each contribution that applies using [`or`](/reference/trinary), following three-valued logic. For a `boolean` rule, a contribution that yields `unknown` is an error; a rule whose own `when` fails, which has no `default`, and which gets no `true` contribution reports `unknown`. |

Each contribution yields a single element for a `list[T]` rule, not a list. The element is checked against `T`.

### Lists

A list rule starts from its own value when that value is a list. In every other case it starts from `[]`:

- the rule's `when` does not hold and the rule has no `default`,
- the rule's body yields an undefined value, or
- the rule's value is `null`, as in `rule tags: list[string]? = null`.

If the rule has a `default`, a `when` that does not hold starts the list from that `default`.

```sentrie
policy tags {
  fact user: document as user

  rule tags: list[string]? = null
  contribute tags when user.vip { yield "vip" }

  export decision of tags
}
```

With `{ "user": { "vip": false } }` this yields `[]`, and with `{ "user": { "vip": true } }` it yields `["vip"]`.

### Booleans and trinary values

The rule below starts at `false` and becomes `true` when any contribution applies:

```sentrie
policy checks {
  fact user: document as user

  rule allow: boolean = false
  contribute allow when user.admin { yield true }
  contribute allow when user.role is "owner" { yield true }

  export decision of allow
}
```

With `{ "user": { "admin": false, "role": "member" } }` the rule is `false`. With `{ "user": { "admin": true, "role": "member" } }` or `{ "user": { "admin": false, "role": "owner" } }` it is `true`.

:::caution
If a boolean rule's own `when` does not hold and the rule has no `default`, its own value is `unknown`, and `unknown or false` is still `unknown`. Give the rule a starting value, such as `rule allow: boolean = false`, when you want `false` as the starting point.
:::

## Where contributions are visible

Contributions are combined inside the rule, before anything else reads it. Other rules that refer to the rule, [attachments](/reference/exporting-and-importing-rules#exporting-with-attachments), exports, and policies that [import its decision](/reference/exporting-and-importing-rules) all see the combined value:

```sentrie
namespace com/example/access

policy checks {
  fact user: document as user

  rule deny: list[string] = []
  contribute deny when user.disabled { yield "user disabled" }
  contribute deny when user.region != "eu" { yield "region not allowed" }

  rule allow: boolean = count(deny) == 0
  contribute allow when user.admin { yield true }

  export decision of allow
    attach reasons as deny
}
```

| Facts | `allow` | `reasons` attachment |
|-------|---------|----------------------|
| `{ "user": { "disabled": true, "region": "us" } }` | `false` | `["user disabled", "region not allowed"]` |
| `{ "user": { "disabled": true, "region": "us", "admin": true } }` | `true` | `["user disabled", "region not allowed"]` |
| `{ "user": { "disabled": false, "region": "eu" } }` | `true` | `[]` |

A contribution can read facts, `let` values, and other rules, whether they are declared before or after it.

## Naming contributions

A contribution can be given a name with `as`, right after the rule it contributes to. The decision then reports, for each named contribution, whether it applied and, if it did, which part of the result it produced. A name identifies the check, so an audit can count how often `account_suspended` applied even when the suspension reason differs from user to user, or after someone inserts another check above it.

```sentrie
namespace com/example/access

policy checks {
  fact user: document as user

  rule deny: list[string] = []
  contribute deny as account_disabled when user.disabled { yield "Account disabled" }
  contribute deny as account_suspended { yield user.suspension_reason }

  export decision of deny
}
```

With `{ "user": { "disabled": true } }` the rule yields `["Account disabled"]`, and its output carries a `contributions` list next to `decision`:

```json
{
  "policy": "checks",
  "namespace": "com/example/access",
  "rule": "deny",
  "decision": { "state": "true", "value": ["Account disabled"] },
  "attachments": {},
  "contributions": [
    { "name": "account_disabled", "outcome": "applied", "valueIndex": 0 },
    { "name": "account_suspended", "outcome": "skipped_undefined" }
  ]
}
```

There is one entry per named contribution, in the order they are declared. `outcome` is one of:

| `outcome` | When | Extra field |
|-----------|------|-------------|
| `applied` | The `when` is missing or holds, and the body yields a value | `valueIndex` for a `list[T]` rule, `state` for a `boolean` or `trinary` rule |
| `skipped_when_false` | The `when` is `false` | None |
| `skipped_when_unknown` | The `when` is `unknown`, undefined or `null` | None |
| `skipped_undefined` | The `when` is missing or holds, but the body yields an undefined value | None |

- `valueIndex` is the zero-based position of the contribution's value in the final `decision.value` list. The rule's own elements and contributions without a name take positions too. It points at the exact element even when two contributions yield the same text.
- `state` is the value the contribution yielded, written like `decision.state`: `"true"`, `"false"` or `"unknown"`.

A `boolean` rule can be granted by several contributions at once, and the summary shows each one:

```sentrie
policy checks {
  fact user: document as user

  rule allow: boolean = false
  contribute allow as admin when user.admin { yield true }
  contribute allow as owner when user.role is "owner" { yield true }
  contribute allow as on_call when user.team == "support" { yield user.on_call }
  contribute allow as beta when user.beta { yield true }

  export decision of allow
}
```

With `{ "user": { "admin": true, "role": "owner", "team": "support", "on_call": false } }` the rule is `true`, and:

```json
"contributions": [
  { "name": "admin", "outcome": "applied", "state": "true" },
  { "name": "owner", "outcome": "applied", "state": "true" },
  { "name": "on_call", "outcome": "applied", "state": "false" },
  { "name": "beta", "outcome": "skipped_when_unknown" }
]
```

`on_call` applied but yielded `false`, so it did not grant anything. `beta` was skipped because `user.beta` is not set, which makes its `when` unknown. A `true` decision with no named `"true"` entry came from the rule's own value or from a contribution without a name.

Names follow these rules:

- A name is a single word. It can be a keyword, so `contribute deny as default when ...` is allowed.
- A name belongs to its rule. Two contributions to the same rule cannot share a name; contributions to different rules can.
- A name is only a label for the result. It cannot be used in an expression, and it can match the name of a `let`, rule or shape without conflict.
- Renaming a contribution changes its identity for anyone counting it; reordering contributions does not.

`contributions` is left out when the rule has no named contributions, and when the rule [fails](/reference/rules#when-a-rule-fails), even if some contributions had already applied. It appears in `sentrie exec --output json` and in the [`POST /decision`](/running-sentrie/serving-policies#decision-evaluation) response, but not in the table output, and a policy that [imports the decision](/reference/exporting-and-importing-rules) does not see it.

## Errors

A contribution is checked when the pack is validated. These are reported as index errors, with the location of the contribution:

| Situation | Message (core text) |
|-----------|---------------------|
| The rule is not declared, or is declared after the contribution | `cannot contribute to unknown rule 'deny' ...: rules must be declared with 'rule' before they take contributions` |
| The rule declares no type | `the rule declares no type, but only a rule declared as list[T], boolean or trinary takes contributions` |
| The rule declares another type | `the rule declares type number, but only a rule declared as list[T], boolean or trinary takes contributions` |
| The rule imports its decision from another policy | `the rule imports its decision from another policy` |
| A literal yield has the wrong type | `contribution to rule 'deny' ... yields a number, but the rule takes string` |
| The `when` or the body reads the rule itself | `contribution to rule 'deny' ... reads the rule itself` |
| Two contributions to the same rule have the same name | `duplicate contribution name 'disabled' on rule 'deny' at ...: already declared at ...` |

A contribution that reads its own rule is rejected because the rule's value depends on the contribution. Use a separate rule if you need to inspect the combined result, as `allow` does with `count(deny)` above.

Values that are not literals are checked when the rule is evaluated. If a contribution's value does not match the element type, for example `value 5 is not a string`, or if a contribution or the declared type of the rule produces any other error, the rule fails with that error and no decision is returned for it: the rule reports an [error](/reference/rules#when-a-rule-fails) and an unknown decision. It never reports the rule's own value or a partly combined list.

:::note
`contribute` is a reserved keyword. It cannot be used as a rule, fact, policy, shape or let name, or as the first segment of a namespace, but it can be a field name, so `user.contribute` reads the document field called `contribute`.
:::
