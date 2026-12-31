---
title: "Sentrie CLI"
description: "Command-line reference: sub-commands, global options, and exit codes."
---

The Sentrie CLI runs policy evaluations, initializes packs, serves the HTTP API, and validates policy packs.

## Sub-Commands

| Command | Description |
| :--- | :--- |
| [sentrie exec](/cli-reference/exec) | Execute a policy or rule with facts. |
| [sentrie bench](/cli-reference/bench) | Measure how long a policy or rule takes to evaluate. |
| [sentrie init](/cli-reference/init) | Create a new policy pack in the current directory. |
| [sentrie serve](/cli-reference/serve) | Start the HTTP server for policy evaluation. |
| [sentrie validate](/cli-reference/validate) | Validate pack structure, syntax, and types. |

## Global Options

Every command has `--help`. `--version` belongs to `sentrie` itself:

| Option | Description | Default |
| :--- | :--- | :--- |
| `--help` | Show help for the command. | None |
| `--version` | Show the Sentrie version: `sentrie --version`. | None |

The log level is set with [environment variables](#environment-variables), not with an option.

## Exit Codes

| Value | Description |
| :--- | :--- |
| `0` | Success. |
| Non-zero | Failure (e.g. parse error, missing fact, invalid target, port in use). |

For `exec` and `validate`, exit 0 when evaluation or validation succeeds; non-zero on error. For `serve`, the process runs until SIGINT/SIGTERM; non-zero on startup failure (e.g. port in use, pack load error).

### `exec`

Execute a policy or rule from a policy pack.

See the [exec command documentation](/cli-reference/exec) for details.

### `bench`

Measure how long it takes to evaluate a policy or rule.

#### Syntax

```bash
sentrie bench <FQN> [OPTIONS]
```

#### Options

| Option            | Type   | Default | Description                                                     |
| ----------------- | ------ | ------- | --------------------------------------------------------------- |
| `--pack-location` | string | `.`     | Directory containing policy files                               |
| `--facts`         | string | `{}`    | Facts to evaluate the target with                               |
| `--fact-file`     | string | -       | JSON file to load facts from                                    |
| `--benchtime`     | string | `1s`    | Measure for a duration (`1s`) or an exact count (`200x`)        |
| `--count`         | int    | `1`     | Repeat the measurement this many times, one line per run        |
| `--eval-timeout`  | string | `10s`   | Deadline for evaluating one decision; `0` disables it           |
| `--capabilities`  | string | -       | Capabilities file limiting builtins and modules                 |
| `--skip-engine-check` | bool | `false` | Do not check the pack's `[engine]` version constraint against this binary |

#### Examples

```bash
sentrie bench user_management/user_access/allow_admin \
  --facts '{"user":{"role":"admin","status":"active"}}' \
  --benchtime 200x --count 3
```

See the [bench command documentation](/cli-reference/bench) for details.

### `init`

Initialize a new policy pack.

See the [init command documentation](/cli-reference/init) for details.

### `fmt`

Format `.sentrie` files in one canonical style.

See the [fmt command documentation](/cli-reference/fmt) for details.

### `serve`

Start the Sentrie HTTP server to evaluate policies.

#### Syntax

```bash
sentrie serve [OPTIONS]
```

#### Options

| Option            | Type     | Default     | Description                       |
| ----------------- | -------- | ----------- | --------------------------------- |
| `--http-port`     | int      | `7529`      | Port to listen on                 |
| `--pack-location` | string   | `./`        | Directory containing policy files |
| `--http-listen`   | []string | `["local"]` | Address(es) to listen on          |
| `--http-max-body-bytes` | int | `1048576` | Largest request body to accept, in bytes; `0` disables the limit |
| `--eval-timeout` | string | `10s` | Deadline for evaluating one decision; `0` disables it, unless `--eval-max-timeout` is set |
| `--eval-max-timeout` | string | same as `--eval-timeout` | Longest deadline a request may ask for with the `Sentrie-Timeout` header |
| `--capabilities` | string | - | Capabilities file limiting builtins and modules |
| `--skip-engine-check` | bool | `false` | Do not check the pack's `[engine]` version constraint against this binary |

#### Examples

```bash
# Start server on default port
sentrie serve

# Start server on custom port
sentrie serve --http-port 8080

# Start server with custom pack location
sentrie serve --pack-location /path/to/policies

# Start server on specific addresses of this machine
sentrie serve --http-listen 127.0.0.1 --http-listen 192.168.1.100

# Start server with debug logging
SENTRIE_LOG_LEVEL=DEBUG sentrie serve
```

#### Environment Variables

All commands respect these environment variables:

| Variable            | Description                                                        | Default |
| ------------------- | ------------------------------------------------------------------ | ------- |
| `SENTRIE_LOG_LEVEL` | Log level: `DEBUG`, `INFO`, `WARN` or `ERROR`                      | `INFO`  |
| `SENTRIE_DEBUG`     | Enables debug logging when it is set, whatever its value           | not set |

Log lines are written to stdout. Do not turn on debug logging when another program reads the output of `exec` or `bench`.

#### Server Behavior

When you start the server, it will:

1. Load the policy pack from the specified location
2. Parse and validate all `.sentrie` files
3. Create an index of policies and rules
4. Start the HTTP server on the specified port

#### Pack Loading

The server looks for policy files in the specified directory:

- **Policy files**: `*.sentrie` - Sentrie policy files
- **Pack file**: `sentrie.pack.toml` - Pack metadata (required, here or in a directory above)
- **JavaScript modules**: `*.js` - JavaScript modules for `use` statements

#### Error Handling

If the server encounters errors during startup:

- **Policy parsing errors**: Server will not start, errors are logged
- **Pack loading errors**: Server will not start, errors are logged
- **Port binding errors**: Server will not start, error is logged
- **Errors of a request**: Server continues running, the error is in the response

#### Graceful Shutdown

The server supports graceful shutdown:

- **SIGINT** (Ctrl+C): Graceful shutdown
- **SIGTERM**: Graceful shutdown
- **SIGKILL**: Immediate shutdown

### `validate`

Validate a policy pack's structure, syntax, and type correctness.

#### Syntax

```bash
sentrie validate [OPTIONS]
```

#### Options

| Option            | Type   | Default | Description                       |
| ----------------- | ------ | ------- | --------------------------------- |
| `--pack-location` | string | `./`    | Directory containing policy files |
| `--capabilities`  | string | -       | Capabilities file limiting builtins and modules |
| `--skip-engine-check` | bool | `false` | Do not check the pack's `[engine]` version constraint against this binary |

#### Examples

```bash
# Validate the pack in the current directory
sentrie validate

# Validate from a specific location
sentrie validate --pack-location ./policies
```

See the [validate command documentation](/cli-reference/validate) for details.

## HTTP API

When the server is running, it provides a REST API for policy evaluation.

### Base URL

```
http://localhost:7529
```

### Endpoints

#### Decision Execution

**POST** `/decision/{target...}`

Execute a policy or rule. The `{target...}` path parameter contains the full path to the namespace, policy, and optionally the rule.

##### Path Format

- `/decision/{namespace}/{policy}/{rule}` - Execute a specific rule
- `/decision/{namespace}/{policy}` - Execute all exported rules in a policy

The path is resolved to extract:

- `namespace`: The namespace (all segments except the last two)
- `policy`: The policy name (second to last segment)
- `rule`: The rule name (last segment, optional)

##### Request Body

The request body must be a JSON object with a `facts` field:

```json
{
  "facts": {
    "user": {
      "id": "user123",
      "role": "admin"
    },
    "resource": {
      "id": "resource456",
      "owner": "user123"
    }
  }
}
```

##### Response

The response is a JSON object containing an array of decisions:

```json
{
  "decisions": [
    {
      "policy": "user",
      "namespace": "com/example/auth",
      "rule": "isAdmin",
      "decision": {
        "state": "true",
        "value": true
      },
      "attachments": {
        "role": "admin"
      },
      "trace": { ... }
    }
  ]
}
```

Success is HTTP **200** with `decisions` only. A request for a whole policy in which at least one rule failed is **207 Multi-Status**: it has the same body, and each failed rule carries an `error` object. See [When a Rule Fails](/running-sentrie/serving-policies#when-a-rule-fails). Other failures use RFC 9457 Problem Details (see below), not a 200 body with an `error` string.

##### Query Parameters

Query parameters are parsed as run configuration (currently parsed but not used in execution).

##### Error Responses

Errors are returned using RFC 9457 Problem Details format with `Content-Type: application/problem+json`:

**400 Bad Request** - malformed JSON, missing path, or a caller-side evaluation problem (for example a missing required fact):

```json
{
  "type": "https://sentrie.sh/problems/400",
  "title": "Invalid JSON",
  "status": 400,
  "detail": "The request body could not be parsed as valid JSON",
  "instance": "request-id-12345"
}
```

**413 Request Entity Too Large** - the body is larger than `--http-max-body-bytes` (1 MiB by default). See [Request Body Too Large](/cli-reference/serve#request-body-too-large).

**500 Internal Server Error** - evaluation failed for an internal reason. Same Problem Details shape with `"status": 500`.

**503 Service Unavailable** - the evaluation took longer than its deadline (on a single-rule request). Same Problem Details shape with `"status": 503`.

**404 Not Found**

```json
{
  "type": "https://sentrie.sh/problems/404",
  "title": "Invalid Path",
  "status": 404,
  "detail": "policy: com/example/auth/user: not found",
  "instance": "request-id-12345"
}
```

**405 Method Not Allowed**

```json
{
  "type": "https://sentrie.sh/problems/405",
  "title": "Method Not Allowed",
  "status": 405,
  "detail": "Only POST requests are supported for this endpoint",
  "instance": "request-id-12345"
}
```

### Example Requests

#### Simple Authorization

```bash
curl -X POST "http://localhost:7529/decision/com/example/auth/user/allow" \
  -H "Content-Type: application/json" \
  -d '{
    "facts": {
      "user": {"id": "user123", "role": "admin"}
    }
  }'
```

#### Resource Access Control

```bash
curl -X POST "http://localhost:7529/decision/com/example/resources/document/canRead" \
  -H "Content-Type: application/json" \
  -d '{
    "facts": {
      "user": {"id": "user123", "role": "user"},
      "document": {"id": "doc456", "owner": "user123"}
    }
  }'
```

#### Complex Policy with Attachments

```bash
curl -X POST "http://localhost:7529/decision/com/example/billing/pricing/calculatePrice" \
  -H "Content-Type: application/json" \
  -d '{
    "facts": {
      "user": {"id": "user123", "isPremium": true},
      "product": {"id": "prod789", "price": 100.0}
    }
  }'
```

## Configuration

### Pack Configuration

Create a `sentrie.pack.toml` file in your pack directory:

```toml
[schema]
version = 1

[pack]
name = "my-policy-pack"
version = "1.0.0"
description = "My policy pack"
license = "MIT"
repository = "https://github.com/myorg/my-policy-pack"

[pack.authors]
"John Doe" = "john@example.com"

[engine]
sentrie = ">=0.0.5"

[permissions]
fs_read = ["/etc/passwd"]
net = ["http://example.com"]

[metadata]
"custom" = "value"
```

Only `[schema]` and `[pack]` are required. See [`sentrie.pack.toml`](/structure-of-a-policy-pack/packfile) for every setting.

### Environment Configuration

Set the log level with an environment variable. The port and everything else are options of `serve`:

```bash
export SENTRIE_LOG_LEVEL=WARN
sentrie serve --http-port 8080
```

## Troubleshooting

### Common Issues

#### Port Already in Use

```bash
# Error: port 7529 is already in use
# Solution: Use a different port
sentrie serve --http-port 8080
```

#### Policy Not Found

```bash
# Error: policy: com/example/auth/user: not found
# Solution: Check namespace and policy names
# Make sure the policy file exists and is valid
```

#### Invalid Policy Syntax

```bash
# Error: Policy parsing failed
# Solution: Check the policy file syntax
# The error names the file, line and column
```

#### Pack Loading Failed

```bash
# Error: Pack loading failed
# Solution: Check the pack directory exists
# Verify sentrie.pack.toml is valid
```

### Debug Mode

Enable debug mode for detailed logging:

```bash
SENTRIE_LOG_LEVEL=DEBUG sentrie serve
```

This will show:

- How each policy file is parsed
- The addresses and endpoints of the server
- The path of each decision request

Errors of a request are in its response, not in the log. The exception is a decision that cannot be written as JSON: the log says why. A connection that breaks while the answer is sent can be logged too.

### Performance Tuning

#### Memory Usage

The server uses memory for:

- Policy index
- JavaScript VM pools
- Call memoization cache
- Module bindings

Monitor memory usage and adjust cache sizes if needed.

#### Concurrent Requests

The server handles concurrent requests efficiently:

- Each request gets its own execution context
- JavaScript VMs are pooled for reuse
- Policy evaluation is stateless

## Examples

### Complete Example

1. **Create a policy pack**:

```bash
mkdir my-policy-pack
cd my-policy-pack
```

2. **Create a policy file**:

```sentrie
-- auth.sentrie
namespace com/example/auth

policy user {
  fact user: document

  rule allow = default false when user.role == "admin" {
    yield true
  }

  export decision of allow
}
```

3. **Create a pack file**:

```toml
# sentrie.pack.toml
[schema]
version = 1

[pack]
name = "my-policy-pack"
version = "1.0.0"
description = "My policy pack"
```

4. **Start the server**:

```bash
sentrie serve --pack-location . --http-port 8080
```

5. **Test the policy**:

```bash
curl -X POST "http://localhost:8080/decision/com/example/auth/user/allow" \
  -H "Content-Type: application/json" \
  -d '{
    "facts": {
      "user": {"role": "admin"}
    }
  }'
```

### Production Deployment

For production deployment:

1. **Use a reverse proxy** (nginx, Apache)
2. **Enable HTTPS** with SSL certificates
3. **Set up monitoring** and logging
4. **Configure load balancing** for high availability
5. **Use environment variables** for configuration
6. **Set up health checks** for the API (`/health` for liveness, `/health/deep` for readiness)

### Docker Deployment

```dockerfile
FROM alpine:3.20
ARG SENTRIE_VERSION=0.0.5
ARG TARGETARCH
RUN apk --no-cache add ca-certificates curl \
 && curl -fsSL "https://github.com/sentrie-sh/sentrie/releases/download/v${SENTRIE_VERSION}/sentrie_${SENTRIE_VERSION}_linux_${TARGETARCH}.tar.gz" \
    | tar -xz -C /usr/local/bin sentrie
WORKDIR /app
COPY policies ./policies
EXPOSE 7529
CMD ["sentrie", "serve", "--pack-location", "./policies", "--http-listen", "0.0.0.0"]
```

The image downloads the Linux release of Sentrie for the build platform's architecture (`amd64` or `arm64`) and copies in the pack from `./policies`. `--http-listen 0.0.0.0` makes the server reachable from outside the container, since it listens only on localhost by default.

## Best Practices

### 1. Use Descriptive Names

```bash
# Good
sentrie serve --pack-location ./production-policies

# Bad
sentrie serve --pack-location ./p
```

### 2. Organize Policies

```
policies/
├── auth/
│   ├── user.sentrie
│   └── admin.sentrie
├── billing/
│   └── pricing.sentrie
└── sentrie.pack.toml
```

### 3. Use Environment Variables

```bash
# production.sh
export SENTRIE_LOG_LEVEL=WARN
sentrie serve --pack-location ./policies --http-port 8080
```

### 4. Monitor Performance

Measure how long a policy or rule takes with [`sentrie bench`](/cli-reference/bench).

### 5. Handle Errors Gracefully

```bash
# Check exit codes
if ! sentrie serve; then
  echo "Failed to start server"
  exit 1
fi
```
