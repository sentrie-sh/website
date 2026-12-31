---
title: "Getting Started"
description: "Learn the basics of Sentrie and write your first policy."
---

Welcome to Sentrie! This guide will help you get up and running with Sentrie quickly.

## What is Sentrie?

Sentrie is a policy enforcement engine that allows you to define and evaluate authorization rules, access control policies, and business logic in a clear, type-safe language. It's designed to be:

- **Declarative**: Define what should happen, not how
- **Type-safe**: Catch errors at policy definition time
- **Performant**: Built for production workloads with caching and optimization
- **Extensible**: Integrate with JavaScript modules for complex logic

## Quick Start Guide

Follow these steps to get started with Sentrie:

1. **[Installation](/getting-started/installation/)** - Install Sentrie on your system
2. **[What is Policy as Code?](/getting-started/what-is-policy-as-code/)** - Understand the concepts behind Policy as Code
3. **[Writing your first Policy](/getting-started/writing-your-first-policy/)** - Create your first Sentrie policy
4. **[Running your Policy](/getting-started/running-your-policy/)** - Learn how to test and run your policies

## Your First Policy

Let's create a simple authorization policy to get familiar with Sentrie.

### 1. Create a Policy Pack

```bash
mkdir my-first-policy
cd my-first-policy
sentrie init my-first-policy
```

This creates `sentrie.pack.toml`, the file that makes the directory a policy pack.

### 2. Write Your First Policy

Create a file called `auth.sentrie`:

```sentrie
namespace com/example/auth

policy user {
  fact user: document

  rule allow = default false when user.role == "admin" {
    yield true
  }

  export decision of allow
}
```

This policy:

- Defines a namespace `com/example/auth`
- Creates a policy called `user`
- Declares the fact `user`, which each request has to supply
- Has a rule `allow` that returns `true` only for admin users
- Exports the `allow` decision for external evaluation

### 3. Start the Server

```bash
sentrie serve --pack-location .
```

The server now listens on port 7529. It prints nothing until it gets a request, so leave it running and open a second terminal.

### 4. Test Your Policy

Make a request to evaluate the policy:

```bash
curl -X POST "http://localhost:7529/decision/com/example/auth/user/allow" \
  -H "Content-Type: application/json" \
  -d '{"facts": {"user": {"role": "admin", "name": "alice"}}}'
```

Response:

```json
{
  "decisions": [
    {
      "policy": "user",
      "namespace": "com/example/auth",
      "rule": "allow",
      "decision": { "state": "true", "value": true },
      "attachments": {},
      "trace": { ... }
    }
  ]
}
```

The `trace` shows how Sentrie arrived at the decision. It is shortened here.

Try with a non-admin user:

```bash
curl -X POST "http://localhost:7529/decision/com/example/auth/user/allow" \
  -H "Content-Type: application/json" \
  -d '{"facts": {"user": {"role": "user", "name": "bob"}}}'
```

Response:

```json
{
  "decisions": [
    {
      "policy": "user",
      "namespace": "com/example/auth",
      "rule": "allow",
      "decision": { "state": "false", "value": false },
      "attachments": {},
      "trace": { ... }
    }
  ]
}
```

## Understanding the Basics

### Namespaces

Namespaces organize your policies hierarchically:

```sentrie
namespace com/example/auth
namespace com/example/billing
namespace com/example/analytics
```

### Policies

Policies contain rules and define the context for evaluation:

```sentrie
policy user {
  -- facts and rules go here
}
```

### Rules

Rules are the core of Sentrie policies. They have three parts:

1. **Name**: `rule allow`
2. **Default**: `default false` (what to return if the `when` condition is false)
3. **When**: `when user.role == "admin"` (condition that must be true)
4. **Body**: `{ yield true }` (what to return if the condition is true)

### Exports

Export rules to make them available for external evaluation:

```sentrie
export decision of allow
```

## Next Steps

Now that you have a basic understanding, explore:

- [Installation Guide](/getting-started/installation) - Detailed installation options
- [Writing Your First Policy](/getting-started/writing-your-first-policy) - Deep dive into policy creation
- [Policy Language Reference](/reference) - Complete language documentation
- [CLI Reference](/cli-reference) - Command-line interface documentation

## Common Patterns

### Simple Authorization

```sentrie
policy access {
  fact user: document

  rule allow = default false when user.role in ["admin", "editor"] {
    yield true
  }

  export decision of allow
}
```

### Resource-Based Access

```sentrie
policy resource {
  fact user: document
  fact resource: document

  rule canRead = default false when user.role == "admin" or resource.owner == user.id {
    yield true
  }

  rule canWrite = default false when user.role == "admin" {
    yield true
  }

  export decision of canRead
  export decision of canWrite
}
```

### Conditional Logic

```sentrie
policy pricing {
  fact user: document
  fact product: document

  rule calculatePrice = default 0 {
    let basePrice = product.price
    let discount = user.isPremium ? 0.1 : 0.05
    let finalPrice = basePrice * (1 - discount)

    yield finalPrice
  }

  export decision of calculatePrice
}
```

### Readable Transformation Chains

Use the pipeline operator when you want top-to-bottom transformation flow:

```sentrie
let normalized = input
  |> str.trim
  |> str.toLower
```

This is equivalent to nested calls such as `str.toLower(str.trim(input))`. See [Pipelining](/reference/pipelining), the [Policy Language Reference](/reference), and [Precedence](/reference/precedence) for full rules and constraints.

## Troubleshooting

For a catalog of common problems and fixes, see:

- [Troubleshooting Overview](/troubleshooting)
- [Common Errors](/troubleshooting/common-errors)

You can also:

**Invalid JSON**: Ensure your request body is valid JSON and matches the expected structure.

**Server won't start**: Check that port 7529 is available, or use `--http-port` to specify a different port.

### Getting Help

- Check the [Language Reference](/reference) for syntax help
- Look at the [CLI Reference](/cli-reference) for command options
- Visit our [GitHub repository](https://github.com/sentrie-sh/sentrie) for examples and issues
