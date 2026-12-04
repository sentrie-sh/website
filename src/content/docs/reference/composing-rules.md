---
title: Composing Rules
description: "Building a decision from named check rules: ordered findings with stable ids, an explicit override, and findings attached to the decision."
---

A [rule](/reference/rules)'s result comes only from its own declaration: its `when`, its `default` and its body. To build a decision from several independent checks, give each check its own named rule and combine them, by name, in the rule that decides. Someone reading that rule sees every route to its decision.

:::caution[Breaking change]
The `contribute` statement was removed before the first release. A pack that still uses it fails to load with a parse error at the `contribute` line, such as `unexpected token 'Ident'`. Rewrite each contribution as a named rule and refer to it from the rule it used to add to, as shown below. `contribute` is no longer a reserved word, so it can be used as an ordinary name.
:::

## A worked example

This policy denies access to a disabled account or to a user outside the EU, lets an admin through anyway, and reports every denial finding with a stable id:

```sentrie
namespace com/example/access

-- One denial finding: a stable check id and the reason a caller can show.
shape Finding {
  id: string
  reason: string
}

policy checks {
  fact user: document

  -- Denies on a flag, so a missing `disabled` adds no finding.
  rule account_disabled: boolean = default false when user.disabled == true { yield true }

  -- Needs positive evidence, so it fails closed: a missing `region` is not allowed.
  rule region_allowed: boolean = default false when user.region == "eu" { yield true }

  -- A missing `admin` grants no override.
  rule admin_override: boolean = default false when user.admin == true { yield true }

  -- One finding per failing check, in this fixed order.
  rule findings: list[Finding] = {
    let checks = [
      {"id": "account_disabled", "reason": "Account is disabled", "failed": account_disabled},
      {"id": "region_not_allowed", "reason": "Region is not allowed", "failed": not region_allowed}
    ]
    yield collect(filter(checks, (c) => { yield c.failed }), (c) => { yield {"id": c.id, "reason": c.reason} })
  }

  -- The override is named here, next to the findings it overrides.
  rule allow: boolean = admin_override or count(findings) == 0

  -- The findings travel with the decision, so a caller still sees them
  -- when the admin override grants access.
  export decision of allow
    attach findings as findings
}
```

## How it fits together

- **One rule per check.** Each check is a `boolean` rule written as `default false when <condition> { yield true }`. It is `true` only when the condition holds; when the condition is `false`, `unknown` or reads a missing field, the rule falls back to its `default`, `false`. A check is never `unknown`, so `allow` is never `unknown` either.
- **Findings in a fixed order.** `findings` lists every check in a list literal, keeps the failing ones with [`filter`](/reference/built-in-functions) and reshapes each into a `Finding` with `collect`. The order of the list literal is the order of the findings, whatever order the rules are evaluated in.
- **Stable ids.** Each finding pairs an `id` that callers and audits can match on with a `reason` whose wording can change without breaking them.
- **The override is in the decision.** `allow` is `admin_override or count(findings) == 0`, so the one way past a finding is written in `allow` itself.
- **Findings are attached.** `attach findings as findings` puts the list next to the decision. When the override grants access, the caller still sees why access would otherwise have been denied.

## Results

Executing `com/example/access/checks/allow` with each set of facts:

| Facts | `allow` | `findings` attachment |
|-------|---------|-----------------------|
| `{ "user": { "disabled": false, "region": "eu" } }` | `true` | `[]` |
| `{ "user": { "disabled": true, "region": "us", "admin": false } }` | `false` | `account_disabled`, `region_not_allowed` |
| `{ "user": { "disabled": true, "region": "us", "admin": true } }` | `true` | `account_disabled`, `region_not_allowed` |
| `{ "user": { "disabled": true, "region": "eu" } }` | `false` | `account_disabled` |
| `{ "user": {} }` | `false` | `region_not_allowed` |

With the admin override, `sentrie exec --output json` reports the decision and both findings (`trace` removed):

```json
{
  "policy": "checks",
  "namespace": "com/example/access",
  "rule": "allow",
  "decision": { "state": "true", "value": true },
  "attachments": {
    "findings": [
      { "id": "account_disabled", "reason": "Account is disabled" },
      { "id": "region_not_allowed", "reason": "Region is not allowed" }
    ]
  }
}
```

## Missing evidence

Decide for each check what a missing value means, and write it into the check:

- A check that denies on a flag, like `account_disabled`, fires only when the flag is `true`. A missing `disabled` adds no finding.
- A check that needs positive evidence, like `region_allowed`, fails closed. A missing `region` is not `"eu"`, so it produces `region_not_allowed` and `allow` is `false`.
- An override grants nothing without evidence. A missing `admin` leaves `admin_override` `false`, and so does a value that is not the boolean `true`, such as the string `"true"`: `{ "user": { "disabled": true, "region": "eu", "admin": "true" } }` gives `false` with `account_disabled`.

## Rewriting a contribution

A list rule that took contributions:

```text
rule deny: list[string] = []
contribute deny when user.disabled { yield "user disabled" }
contribute deny when user.region != "eu" { yield "region not allowed" }

rule allow: boolean = count(deny) == 0
contribute allow when user.admin { yield true }
```

becomes one named rule per check, combined where the decision is made, as in the [worked example](#a-worked-example). Name the override in `allow`, and decide how each check treats missing data: `when user.region != "eu"` does not hold when `region` is missing, so that `deny` rule let a user with no region through.
