---
title: "External Data"
description: "Load data from an HTTPS service or a git repository into a policy pack, or push it into a running server: ports, binds, staleness and what a decision does without data."
---

A pack [declares the data it needs](/reference/pack-data). The [runfile](/reference/runfile) says where that data comes from. Policies never fetch anything themselves, so the same pack can read a bundled file on your laptop and a live service in production.

The pack:

```sentrie
-- flags.sentrie
namespace com/example/flags

data flags: dict[boolean] max_age "30m"

policy beta {
  fact user: string

  let on = data flags

  rule allow = default false when on["beta"] { yield true }

  export decision of allow
}
```

The runfile:

```toml
# sentrie.run.toml
[port.config_api]
adapter = "https"
url = "https://config.internal/v1"
refresh = "5m"
timeout = "2s"
auth = { bearer = { env = "CONFIG_TOKEN" } }

[bind.flags]
port = "config_api"
path = "/flags?env=prod"
data = ["com/example/flags/flags"]
```

```bash
export CONFIG_TOKEN=...
sentrie serve --pack-location ./policy-pack --run ./sentrie.run.toml
```

Sentrie now loads `https://config.internal/v1/flags?env=prod` at startup and every five minutes after that, and `data flags` reads the result.

## Ports

A port is a connection to a source. You choose its name. This one loads data over HTTPS. Data can also come [from a git repository](#loading-from-git), or be [pushed](#pushing-data).

| Key | Required | Meaning |
| :-- | :------- | :------ |
| `adapter` | Yes | `"https"`. |
| `url` | Yes | The address of the source. It must start with `https://`. `http://` is accepted only for `localhost` and loopback addresses, for example for a sidecar. |
| `refresh` | Yes | The time between the starts of two loads. At least `"1s"`. |
| `timeout` | No | The limit on one load, from the request to the last byte. `"5s"` by default. |
| `auth` | No | `{ bearer = { env = "NAME" } }` sends the value of the environment variable `NAME` as a bearer token. |

The runfile names credentials and never holds them, so you can commit it. The variable does not need to be in `[capabilities] env`, which is only for what the pack's own code may read.

## Binds

A bind is one dataset on a port, and the declarations that it feeds. You choose its name too. It appears in traces and in `/health/deep`, so `default` and `data-file`, the names used there for values that no bind delivers, are not allowed.

| Key | Required | Meaning |
| :-- | :------- | :------ |
| `port` | Yes | The name of the port. |
| `path` | Yes | The path of the dataset under the port's `url`. It starts with `/` and can have a query. On a git port it names a file in the repository, and a bind on a push port has none. |
| `data` | Yes | The full names of the declarations to feed. |

One dataset can feed several declarations, and is loaded once. A declaration can be in only one bind.

## What the Source Must Return

- Status `200` and one JSON document of at most 16 MiB. A name that occurs twice in an object, or text that is not valid Unicode, is refused, [as in facts](/running-sentrie/serving-policies#decision-evaluation). Redirects are not followed, so give the final address.
- Preferably an `ETag`. Sentrie sends it back in `If-None-Match`, and a `304` confirms the data it already has.

Each declaration checks the document against its own type. If a declaration rejects it, that declaration keeps its last value and the others take the new one.

## While Data Is Loading

`serve` starts at once and loads in the background. A decision that needs data with no value yet, or with a value older than its `max_age`, waits:

| What happens | Result |
| :----------- | :----- |
| The load succeeds | The decision goes on with the new data. |
| The load fails | The rule fails with status `503`. |
| The [evaluation timeout](/cli-reference/serve) passes first | The rule fails with status `503`. |
| No load is running | The rule fails at once with status `503`. |

Rules that do not read that data answer right away. While a value is still fresh, decisions use it and never wait for a refresh.

After a failed load, Sentrie tries again after 1 second, then 2, 4 and so on, but never waits longer than `refresh` or five minutes.

:::caution[The default is the fallback]
If a declaration has both a `default` and a bind, `serve` answers from the default until a load has succeeded, however long the source is down. It does not replace a loaded value that is older than its `max_age`.

Leave the default out if the pack must not decide without the real data. An empty default for a deny list, for example, lets everyone through while the source is down.

`/health/deep` stays healthy on a default. The only sign there is `"bind": "default"`.
:::

`exec` and `bench` load every bind once and wait for all of them before they evaluate. Data that does not load has its `default`, and the command prints a warning. If it has none, the command fails. `bench` does not load again, so a run that lasts longer than a `max_age` fails.

`validate` checks ports and binds against the pack. It loads nothing, and the token does not have to be set.

## Loading From Git

A git port loads JSON files from a branch or tag of a repository:

```toml
[port.policy_data]
adapter = "git"
url = "https://github.com/acme/policy-data.git"
ref = "main"
refresh = "1m"
auth = { basic = { user = "x-access-token", password = { env = "POLICY_DATA_TOKEN" } } }

[bind.teams]
port = "policy_data"
path = "data/teams.json"
data = ["acme/authz/teams"]
```

`url`, `refresh` and the limits on the document are as for HTTPS. These keys differ:

| Key | Required | Meaning |
| :-- | :------- | :------ |
| `adapter` | Yes | `"git"`. |
| `ref` | Yes | The branch or tag to load. If the repository has both under that name, the load fails: write `refs/heads/<name>` or `refs/tags/<name>`. |
| `timeout` | No | The limit on one load. `"30s"` by default. |
| `auth` | No | A user name with a password, as above, or `{ bearer = { env = "NAME" } }`. GitHub and GitLab take a token as the password. Leave it out for a public repository. |

`path` is the path of the file from the top of the repository, without a leading `/`.

Every `refresh`, Sentrie asks which commit `ref` is at. It downloads the file only if the commit is a new one, and checks it against the commit's id. The commit is the version in traces and in `/health/deep`, so you can look up exactly which data a decision used.

Sentrie reads the repository itself, so you do not have to install git. It ignores the machine's own git settings, saved credentials and `.netrc`: only what the runfile says is sent.

- The source must speak version 2 of the git protocol over HTTPS, as GitHub and GitLab do.
- Redirects are not followed, so write the address in full. GitLab needs the `.git` at its end.
- Each bind loads on its own, so two files can come from different commits for a moment. Put values that must change together into one file.
- SSH addresses, submodules, symbolic links and files in Git LFS are not supported.

## Pushing Data

With a push port, your own services send data to a running `serve`:

```toml
[port.entitlements_feed]
adapter = "push"
auth = { bearer = { env = "FEED_TOKEN" } }
max_body = "10MB"

[bind.entitlements]
port = "entitlements_feed"
data = ["acme/authz/entitlements"]
```

| Key | Required | Meaning |
| :-- | :------- | :------ |
| `adapter` | Yes | `"push"`. |
| `auth` | Yes | The environment variable that holds the token writers must present. `serve` does not start if it is not set. |
| `max_body` | No | The largest request to accept, such as `"500KB"` or `"16MiB"`. `"16MiB"` by default. |

A writer first sends the whole dataset, addressed by the name of the bind:

```bash
curl -X PUT http://localhost:7530/data/entitlements \
  -H "Authorization: Bearer $FEED_TOKEN" \
  -d '{"ann": ["reports"], "bob": ["reports", "billing"]}'
```

```json
{"bind":"entitlements","version":"1"}
```

After that it can also change single keys:

| Request | Effect |
| :------ | :----- |
| `PUT /data/<bind>` | Replaces the dataset with the JSON document in the body. |
| `PATCH /data/<bind>` | Sets each top-level key of the JSON object in the body and keeps the others. `null` is a value; it does not remove a key. |
| `DELETE /data/<bind>/<key>` | Removes one top-level key. Write a `/` in the key as `%2F`. It succeeds if there is none. |

The next decision sees the change. A decision that is already running keeps the data it started with.

`version` counts the accepted writes of the bind. Traces and `/health/deep` show it.

`max_age` counts from the last accepted write of any key. It shows that the writer is alive, not that each key is recent, so send the whole dataset again from time to time.

### Where Writers Connect

`serve` takes writes on an address of its own, `localhost:7530` unless you set [`--data-listen` and `--data-port`](/cli-reference/serve#data-port-and-data-listen). It is separate from the decision API, so you can keep callers who only need decisions away from it. It opens only if a bind uses a push port.

It serves plain HTTP. Put a proxy with TLS in front of it before you open it to a network, or the token can be read on the way.

### When a Write Is Refused

A refused write changes nothing. The answer is a problem document that says why:

| Status | Reason |
| :----- | :----- |
| `400` | The body is not one JSON document, names a key twice, holds text that is not valid Unicode, or a `PATCH` is not an object. |
| `401` | The token is missing or wrong. |
| `404` | The port that the token belongs to has no such bind. |
| `409` | A `PATCH` or `DELETE` came before the first `PUT`, or the dataset is not an object. |
| `413` | The body is larger than `max_body`. |
| `422` | A declaration that the bind feeds rejects the data because of its type. No declaration takes it. |

### Before the First Push

Nothing is loading, so a rule that reads the data does not wait. It gets the `default`, or fails at once with status `503`.

`PATCH` is refused until the first `PUT`, so a rule never mistakes a key that has not been sent yet for one that does not exist.

:::note[Restarts and replicas]
`serve` keeps pushed data in memory only. After a restart, writers must send the whole dataset again. Until they do, a declaration with a `default` answers from it, and `/health/deep` is healthy.

With several replicas, each one needs every write. `/health/deep` answers `503` until data without a default has arrived, and a load balancer sends nothing to a server that is not ready. Writers must therefore reach each replica directly. In Kubernetes, use a headless Service with `publishNotReadyAddresses: true`.
:::

`exec` and `bench` cannot receive data. They use the default with a warning, or fail. Supply the data from a file instead.

## Supplying Data From a File

[`exec`](/cli-reference/exec) and [`bench`](/cli-reference/bench) can take data from a file, to test a policy, to repeat a decision, or to run without the source:

```bash
sentrie exec com/example/flags/beta --data-file ./data.json --facts '{"user":"ann"}'
```

`data.json` is an object whose keys are the full names of declarations:

```json
{
  "com/example/flags/flags": { "beta": true }
}
```

- The file wins over a `default` and over a bind. If it has all the data of a bind, that source is not contacted and its token is not needed.
- It works without a runfile.
- Each value must have the declared type. A name that the pack does not declare is an error.
- The values never go stale.
- Traces show the bind `data-file` and the SHA-256 of the file, so such a decision does not pass for one made with live data.

`serve` does not have this flag.

## Staleness

`max_age` belongs to the pack: it says how old a value its policies can accept. `refresh` belongs to the deployment. `max_age` counts from the start of the load that last delivered or confirmed the value.

Set `refresh` well below `max_age`, so that a few failed loads do not matter. `serve` and `validate` warn when it is not shorter:

```text
warning: data 'com/example/flags/flags' goes stale between two loads: its max_age is 30m0s and [port.config_api] refreshes every 1h0m0s
```

Without a `max_age`, the last good value is used for as long as the source is down.

## Seeing Which Data Was Used

The root of a decision's trace lists the bind and the version of everything the decision read. The version is the source's `ETag`, the commit for git, or the SHA-256 of the document when there is neither:

```json
{
  "data": [
    {
      "name": "com/example/flags/flags",
      "bind": "flags",
      "version": "\"f4ed9abd\""
    }
  ]
}
```

[`/health/deep`](/running-sentrie/serving-policies#deep-health-check) shows the same for each declaration, and answers `503` while one has no usable value.

The reason a load failed is in Sentrie's log. The decision's error says only that it failed, because the caller of the API sees it.

## Errors

```text
Error: runfile sentrie.run.toml: [port.config_api]: url: must start with https://; http:// is allowed only for localhost
Error: runfile sentrie.run.toml: [bind.flags]: port: there is no [port.config]
Error: [bind.flags]: data: the pack does not declare "com/example/flags/flag"
Error: [port.config_api]: auth: environment variable CONFIG_TOKEN is not set
Error: loading [bind.flags]: the source answered 401
Error: loading [bind.flags]: the source did not answer in full within the timeout of 2s
Error: loading [bind.teams]: the repository has no refs/heads/mian or refs/tags/mian
Error: loading [bind.teams]: commit 02e10867634d1cbdc2a4fb578ac839b81a314142 has no file "data/teams.json"
```

## See Also

- [Pack Data](/reference/pack-data) - Declaring data and reading it
- [Runfile](/reference/runfile) - Naming the runfile, and its other tables
