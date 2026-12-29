---
title: Common Errors
description: The most frequent Sentrie errors, why they happen, and how to fix them.
---

This page lists common errors you may encounter when authoring or running Sentrie policies, along with likely causes and suggested fixes.

## Language and pack errors

| Error / symptom | When it happens | How to fix | See also |
| :-------------- | :-------------- | :--------- | :------- |
| Parse error (unexpected token, invalid syntax) | While loading `*.sentrie` files (CLI or server startup) | Check for missing `namespace`, unmatched braces, or misplaced keywords; compare against the examples in the reference pages. | [Namespaces](/reference/namespaces), [Policies](/reference/policies), [Rules](/reference/rules) |
| Unknown namespace/policy/rule | `sentrie exec` / HTTP `/decision/...` target does not match an exported rule | Verify the namespace, policy, and rule names in your files and commands; ensure the rule is exported with `export decision of ...`. | [CLI: exec](/cli-reference/exec), [Running as a Service](/deployment-operations/running-as-service), [Exporting & Importing Rules](/reference/exporting-and-importing-rules) |
| Rule or `let` references itself / identifier not found | `sentrie validate` (or any command that loads the pack) reports `references itself` for `rule r = r`, or `identifier 'x' not found` for a name that is not a parameter, `let`, fact, data, rule or derive in scope | Remove the self-reference or break the cycle; fix the typo or declare the missing `fact` or `let`. For a `use` alias or builtin used as a value, follow the hint and call it as `alias.fn(...)` or `fn(...)`. | [CLI: validate](/cli-reference/validate), [Rules](/reference/rules), [Let](/reference/let) |
| Pack file (`sentrie.pack.toml`) error | Pack cannot be loaded; invalid or missing schema/pack section | Ensure `[schema]` and `[pack]` sections exist, `schema.version = 1`, and `pack.name`/`pack.version` are valid. | [`sentrie.pack.toml`](/structure-of-a-policy-pack/packfile) |
| `pack requires sentrie <constraint>, running <version>` | `sentrie exec`, `serve`, `validate` or `bench` loads a pack whose `[engine] sentrie` constraint the running binary does not satisfy. Comparison is strict semver: a prerelease sorts before its release, so `0.0.5-rc1` does not satisfy `>=0.0.5` but does satisfy `>=0.0.4` | Install a Sentrie version that satisfies the constraint, or widen the constraint in `sentrie.pack.toml`. To load the pack anyway, pass `--skip-engine-check`. | [`[engine]`](/structure-of-a-policy-pack/packfile#engine-optional), [CLI: validate](/cli-reference/validate) |
| `builtin "count": not granted by the runfile` (or `module`, `local module`) | `sentrie exec`, `serve` or `bench` runs a pack that uses something the runfile does not grant. Without a runfile, nothing is granted | Add it under `[capabilities]` in the runfile named by `--run` or `SENTRIE_RUN`. While developing, pass `--dev-capabilities` | [Capabilities](/reference/capabilities) |

## Facts, types, and constraints

| Error / symptom | When it happens | How to fix | See also |
| :-------------- | :-------------- | :--------- | :------- |
| Missing required fact / `ErrRequiredFact` | Evaluation runs without providing all required facts | Add the missing fact to `--facts`, `--fact-file`, or the HTTP request body; or make the fact optional (`fact name?`) if it is truly optional. | [Facts](/reference/facts), [CLI: exec](/cli-reference/exec) |
| Type mismatch for fact | Fact value does not match its declared type or shape | Check the JSON structure and field names; ensure it matches the shape and field contracts (`field?` for optional, `T?` for nullable) defined in the policy. | [Types and Values](/reference/types-and-values), [Shapes](/reference/shapes) |
| `list index must be an integer, got ...` | A list or record is indexed with a string, bool, null, list, dict or a fractional number such as `1.7` | Index with an integer (or a whole float like `2.0`); use dot or `["key"]` access for dicts. An out-of-range index is not an error, it is undefined. | [Types and Values](/reference/types-and-values#indexing-and-access) |
| `count expects a list, dict or string` | `count` is called on a number, bool, null or other non-collection | Pass a list, dict, set or string. `sentrie validate` reports it when the kind is known statically. | [`count`](/reference/built-in-functions#countvalue--number) |
| `+ cannot join a string with a list` (or `dict`) | `+` has a string on one side and a list or dict on the other | Convert or join the elements first. Strings join with numbers, bools and null, in either order. | [Arithmetic Operations](/reference/arithmetic-operations#string-concatenation) |
| Constraint validation failed | A value violates a constraint like `@min(0)` or `@uuid()` | Adjust the input value or change the constraint to match what you actually allow; avoid casting into constrained types unless the value really satisfies them. | [Constraints](/reference/constraints) |
| `invalid argument to constraint 'in': ... not a list` | A pack still writes membership as a list, `@in([1, 2])` or `@not_in([1, 2])`; reported by `sentrie validate` and `sentrie exec` before evaluation | Write each value as its own argument: `@in(1, 2)`, `@not_in("a", "b")`. | [Constraints](/reference/constraints#membership-in-and-not_in) |
| `a minus in a constraint argument must be followed by a number literal` | A constraint argument is `-x`, `-"a"` or `-(1)`; only a minus directly before a number literal is allowed | Use a number literal such as `@min(-5)`, or compute the bound elsewhere. | [Constraints](/reference/constraints#negative-arguments) |
| `@url` rejects a value that looks like a URL | The value has no scheme or host (`localhost:8080`, `/path`), or its scheme is not `http`/`https` and no scheme arguments were given | Include the scheme and host (`http://localhost:8080`), or list the schemes you accept, `@url("ftp", "ssh")`; scheme arguments replace the `http`/`https` default. | [Constraints](/reference/constraints#urls) |
| `@length` rejects a string of the expected length | Length counts Unicode code points, not bytes or grapheme clusters, so a letter plus a combining accent counts as two | Count code points, or normalize the input before it reaches the pack. | [Constraints](/reference/constraints#string-length) |

## Execution and HTTP service

| Error / symptom | When it happens | How to fix | See also |
| :-------------- | :-------------- | :--------- | :------- |
| HTTP 400 (Bad Request) | Malformed JSON, missing `facts` field, or invalid path | Validate the JSON body, ensure it has a top-level `"facts"` object, and double-check the `/decision/{namespace}/{policy}[/{rule}]` path. | [Running as a Service](/deployment-operations/running-as-service) |
| HTTP 404 (Not Found) | Namespace, policy, or rule path does not resolve | Confirm that the namespace/policy/rule exists and that the rule is exported; check for typos and casing differences. | [Running as a Service](/deployment-operations/running-as-service), [Exporting & Importing Rules](/reference/exporting-and-importing-rules) |
| HTTP 405 (Method Not Allowed) | Using GET/PUT/etc. against the decision endpoint | Use `POST` for `/decision/...` and `GET` for `/health`. | [Running as a Service](/deployment-operations/running-as-service) |
| HTTP 207 (Multi-Status) | A policy request in which at least one rule failed; the other rules are still returned | Look for the `error` object on each decision (`title`, `status`, `detail`), fix the failing rule or its facts, and rerun. Its decision is `unknown`. `sentrie exec` shows the same rules under `Errors:` and exits 1 with `<n> of <m> rules failed`. | [Serving Policies](/running-sentrie/serving-policies#when-a-rule-fails), [Rules](/reference/rules#when-a-rule-fails) |
| HTTP 500 (Internal Server Error) | Runtime failure during evaluation of a single-rule request (e.g. type or constraint error) | Inspect the error detail, then cross-check the relevant policy, facts, and constraints; run the same target via `sentrie exec`, and run `sentrie validate` to catch static problems in the pack. | [CLI: exec](/cli-reference/exec), [CLI: validate](/cli-reference/validate) |

## Permissions and environment

If your pack uses TypeScript modules that read files, call the network, or access environment variables, you may see permission-related failures:

- Environment variables always appearing unset.

This is usually caused by `env` in the pack permissions not listing the variable name. `fs_read` and `net` are not enforced yet, so they do not cause file or network failures; Sentrie warns on stderr if they are declared.

See **[Security and Permissions](/reference/security-and-permissions)** for how to configure `env` in `sentrie.pack.toml` and what is enforced.

