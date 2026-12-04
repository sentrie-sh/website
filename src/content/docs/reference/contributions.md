---
title: Contributions
description: "The contribute statement: adding to a list, boolean or trinary rule from several conditions, how contributions combine, where they are visible, and errors."
---

Most rules compute their result in one place. Sometimes a result is easier to build from several independent conditions, such as a list of reasons for a denial. The `contribute` statement adds to a [rule](/reference/rules) that was declared earlier in the same policy.

## Declaring a Contribution

```text
contribute <rule> (when <expr>)? <block>
```

A `contribute` statement is a policy-level statement, like `rule` and `export`. It names a rule, has an optional `when` predicate, and has a block that must `yield` the value to add. A contribution can appear anywhere after the rule it names.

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

A contribution that reads its own rule is rejected because the rule's value depends on the contribution. Use a separate rule if you need to inspect the combined result, as `allow` does with `count(deny)` above.

Values that are not literals are checked when the rule is evaluated. If a contribution's value does not match the element type, for example `value 5 is not a string`, or if a contribution or the declared type of the rule produces any other error, the rule fails with that error and no decision is returned for it: the rule reports an [error](/reference/rules#when-a-rule-fails) and an unknown decision. It never reports the rule's own value or a partly combined list.

:::note
`contribute` is a reserved keyword. It cannot be used as a rule, fact, policy, shape or let name, or as the first segment of a namespace, but it can be a field name, so `user.contribute` reads the document field called `contribute`.
:::
