---
title: Using TypeScript
description: Using TypeScript in a policy pack.
---

Sentrie has a built-in TypeScript compiler and runtime that allows you to use TypeScript in your policy packs. This enables you to write reusable utility functions, type definitions, and complex logic that can be shared across policies.

## Overview

TypeScript support in Sentrie allows you to:

- Import built-in libraries from `@sentrie/*` modules
- Create and import your own TypeScript modules from the policy pack
- Use TypeScript functions in your policies
- Leverage full TypeScript type checking and IntelliSense support

## Syntax

### Basic `use` Statement

The `use` statement allows you to import functions from TypeScript modules:

```sentrie
use { function1, function2 } from @sentrie/module
```

**Note:** Built-in `@sentrie/*` modules do not use quotes. Local TypeScript files use quotes for relative paths.

### Importing Built-in Libraries

Built-in libraries are prefixed with `@sentrie/`:

```sentrie
namespace com/example/auth

shape User {
  passwordHash: string
}

policy mypolicy {
  fact user: User
  fact passwordInput: string

  use { now } from @sentrie/time
  use { sha256 } from @sentrie/hash

  rule myrule = default false {
    let currentTime = time.now()
    let hash = sha256(passwordInput)
    yield hash == user.passwordHash
  }

  export decision of myrule
}
```

### Importing Local TypeScript Files

You can import TypeScript files from your policy pack using relative paths. These paths are automatically normalized to `@local` paths [as described below](#path-resolution):

```sentrie
namespace com/example/auth

shape User {
  birthDate: string
  email: string
}

policy mypolicy {
  fact user: User

  use { calculateAge } from "./utils.ts" as utils
  use { validateEmail } from "../helpers/validation.ts"

  rule myrule = default false {
    yield utils.calculateAge(user.birthDate) >= 18
      and utils.validateEmail(user.email)
  }

  export decision of myrule
}
```

### Complete Example

Here's a complete example showing various usage patterns:

```sentrie
namespace com/example/auth

shape User {
  passwordHash: string
  birthDate: string
  email: string
}

policy mypolicy {
  fact user: User
  fact passwordInput: string
  fact userAge: number

  use { md5, sha256 } from @sentrie/hash
  use { now } from @sentrie/time
  use { calculateAge, validateEmail } from "./utils.ts" as utils

  rule myrule = default false {
    yield
      sha256(passwordInput) == user.passwordHash
      and
      userAge == utils.calculateAge(user.birthDate)
      and
      utils.validateEmail(user.email)
  }

  export decision of myrule
}
```

## Path Resolution

### Relative Paths

Relative paths are resolved relative to the current file (`.sentrie` or `.ts`):

- `./file.ts` - Same directory as the policy file
- `../parent.ts` - Parent directory
- `./utils/helper.ts` - Subdirectory

#### Example

```typescript
import { now } from "./utils/time";

let currentTime = now();
```

```sentrie
namespace com/example/auth

policy mypolicy {
  use { now } from "./utils/time"
}
```

All relative paths are normalized to `@local` paths internally, ensuring consistent imports regardless of file location.

### `@local` Paths

The `@local` prefix indicates paths relative to the pack root. These paths are normalized from relative imports or can be used directly in policies and TypeScript files [as described above](#relative-paths):

- `@local/user/id` evaluates to `$PACKROOT/user/id.ts`
- `@local/utils/helper` evaluates to `$PACKROOT/utils/helper.ts`
- `@local/something` evaluates to `$PACKROOT/something.ts`

`@local/…` and `require("@local/…")` are confined to the pack root. Paths that resolve outside it - including `..` segments and symlinks that leave the pack - are rejected. Relative imports (`./`, `../`) use the same containment check.

### JavaScript `null` and `undefined`

A module function that returns `null`, `undefined`, or that falls off the end of the function without a `return` maps onto Sentrie null/undefined. Those values follow ordinary trinary rules (`is defined`, Elvis, and so on). They do not panic the evaluator.

### Built-in Modules

Built-in modules use the `@sentrie/*` prefix:

- `@sentrie/time` - Time and date utilities
- `@sentrie/crypto` - Cryptographic functions
- `@sentrie/hash` - Hash functions
- `@sentrie/encoding` - Encoding/decoding utilities
- [And more...](/reference/typescript_modules/)

See the [Built-in TypeScript Modules](/reference/typescript_modules/) documentation for a complete list.

## Module Aliasing

When importing from a module, you can optionally specify an alias using the `as` keyword:

```sentrie
use { now, parse } from @sentrie/time as time
use { md5 } from @sentrie/hash as crypto
```

If no alias is specified, the default alias is the last part of the module path. You can use an explicit alias to organize imports for both built-in and user-defined modules:

- `use { now } from @sentrie/time` → default alias is `time` → `time.now()`
- `use { now } from @sentrie/time as timeModule` → explicit alias → `timeModule.now()`
- `use { calculateAge } from "./utils.ts"` → default alias is `utils` → `utils.calculateAge()`
- `use { calculateAge } from "./utils.ts" as helpers` → explicit alias → `helpers.calculateAge()`

## Leverage your own TypeScript modules

You can create your own TypeScript modules in your policy pack. These modules:

1. **Must be in the pack directory** - TypeScript files must be within the policy pack root
2. **Can import other modules** - Including both built-in and local modules
3. **Use normalized paths** - Relative imports are automatically converted to `@local` paths

Example TypeScript file (`user.ts` in the pack root):

```typescript
import { something } from @local/something;

export function User() {
  return {
    something: something(),
    name: "John Doe",
    email: "john.doe@example.com",
    role: "admin",
    status: "active",
  };
}
```

> When this file is located at `$PACKROOT/user.ts`, the import `@local/something` evaluates to `$PACKROOT/something.ts`.
>
> The `import` can also be written as `import { something } from "./something.ts"`.

## Numbers Passed to TypeScript Modules

Sentrie numbers can be exact 64-bit integers, but a JavaScript number is a 64-bit float. It can hold an integer exactly only up to `Number.MAX_SAFE_INTEGER` (2^53-1, `9007199254740991`). Beyond that, neighbouring integers collapse into the same value, so two different IDs could look equal inside the module.

Sentrie does not let that happen silently. An integer whose magnitude is beyond `Number.MAX_SAFE_INTEGER` raises an error when it is passed to a TypeScript module, wherever it sits in the arguments: on its own, inside a list, or inside a dict or shape. `9007199254740992` (2^53) is already refused, because `9007199254740993` would round onto it.

```typescript
export function double(n: number): number {
  return n * 2;
}
```

```sentrie
use { double } from "./helpers.ts" as helpers

rule doubled = { yield helpers.double(id) }
```

With `id` set to `9007199254740991` the call returns `18014398509481982`. With `9007199254740993` (or `-9007199254740993`) it stops with:

```text
failed to call function 'helpers.double': integer 9007199254740993 is outside the JavaScript safe integer range and cannot cross into JavaScript without losing precision
```

A few things to keep in mind:

- **Passing a whole fact object** that contains a large ID to a module fails, even when the module never reads that field. Pass only the fields the module needs.
- **Floats cross unchanged.** Only integers outside the safe range are refused, so a value written as a float, such as `9007199254740993.0`, is passed as the float it is.
- **Compare large IDs in Sentrie**, not in TypeScript. Operators such as `==` and `>` are exact there, and the IDs never need to cross the boundary.
- **Keep IDs beyond 2^53 as strings** if a module has to handle them. Strings cross without any change.

See [Integers and Floats](/reference/types-and-values#integers-and-floats) for how Sentrie numbers behave.

## Objects From Facts and Data

Whoever writes facts or data also chooses the keys of the objects in them. So that a key such as `__proto__` cannot give an object properties it does not have, modules differ from plain JavaScript in two ways:

- **`__proto__` is a key like any other.** Reading or assigning `x.__proto__` does not touch the prototype. Use `Object.getPrototypeOf` and `Object.setPrototypeOf` instead. `{ __proto__: base }` in an object literal still works.
- **`Object.prototype` takes no new properties.** You can still add to other prototypes, such as `Array.prototype`.

When a module merges objects from outside, name the keys it needs instead of copying all of them. A deep merge that follows a key such as `constructor` can still change shared objects for the rest of the call.

## Built-in Libraries

Sentrie provides a comprehensive set of built-in TypeScript libraries for common operations:

- **[JavaScript Globals](/reference/typescript_modules/sentrie/js)** - JavaScript globals (Math, String, Number, Date, JSON, Array)
- **[Collection](/reference/typescript_modules/sentrie/collection)** - List and dict (object) manipulation utilities
- **[Crypto](/reference/typescript_modules/sentrie/crypto)** - Cryptographic functions (SHA-256)
- **[Encoding](/reference/typescript_modules/sentrie/encoding)** - Base64, Hex, and URL encoding/decoding
- **[Hash](/reference/typescript_modules/sentrie/hash)** - MD5, SHA-1, SHA-256, SHA-512, and HMAC
- **[JSON](/reference/typescript_modules/sentrie/json)** - JSON validation utility
- **[JWT](/reference/typescript_modules/sentrie/jwt)** - JSON Web Token decoding and verification
- **[Net](/reference/typescript_modules/sentrie/net)** - Network and IP address utilities
- **[Regex](/reference/typescript_modules/sentrie/regex)** - Regular expression pattern matching
- **[Semver](/reference/typescript_modules/sentrie/semver)** - Semantic version comparison and validation
- **[Time](/reference/typescript_modules/sentrie/time)** - Date and time manipulation
- **[URL](/reference/typescript_modules/sentrie/url)** - URL parsing and manipulation
- **[UUID](/reference/typescript_modules/sentrie/uuid)** - UUID generation (v4, v6, v7)

See the [Built-in TypeScript Modules index](/reference/typescript_modules/) for detailed documentation on each library.

## Best Practices

1. **Use descriptive aliases** - When importing multiple items from the same module, use a clear alias
2. **Organize your modules** - Keep related TypeScript files in organized directories
3. **Leverage built-in libraries** - Use `@sentrie/*` modules for common operations instead of reimplementing
4. **Type safety** - Take advantage of TypeScript's type checking for better error detection
5. **Module reuse** - Create reusable utility modules that can be shared across multiple policies
