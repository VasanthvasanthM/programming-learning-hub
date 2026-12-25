---
title: Throwing errors
description: How to throw something useful in JavaScript, why a custom Error class beats a thrown string, and what the cause option is actually for.
kind: lesson
track: javascript
block: E · Errors and async
order: 31
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Throw an Error object, never a string — only an Error carries a stack trace. Subclass Error when callers need to catch your failures specifically, and use the cause option to keep the original failure attached.
faq:
  - question: Why not throw a string?
    answer: Because a thrown string has no stack trace, no name and no message property, so every handler has to special-case it. Always throw an Error or a subclass.
  - question: How do I make a custom error type?
    answer: class MyError extends Error, and set this.name in the constructor. Then callers can use instanceof, which is the JavaScript equivalent of catching a specific type.
  - question: What is the cause option for?
    answer: new Error("high level", { cause: original }) keeps the underlying failure attached, so a log can show both your message and the real one underneath.
  - question: Should I return null or throw?
    answer: Throw when the caller has a bug or cannot continue. Return null for an expected absence, such as a search that found nothing — and document which you chose.
---

:::warning
Throw an `Error` object, **never** a string. Only an `Error` carries a stack
trace and a name, and the stack is most of what makes a failure diagnosable.
:::

| Need | Write |
| --- | --- |
| A general failure | `throw new Error("message")` |
| Callers must catch yours specifically | A subclass of `Error` |
| Keep the original failure attached | `new Error("msg", { cause: error })` |
| Rethrow unchanged | `throw error;` |

## Throw an Error, not a string

```javascript
const throwString = () => { throw "something went wrong"; };
const throwError = () => { throw new Error("something went wrong"); };

for (const fn of [throwString, throwError]) {
  try {
    fn();
  } catch (error) {
    console.log(typeof error, error instanceof Error, Boolean(error.stack));
  }
}
```

```output
string false false
object true true
```

The string has no stack, no `name` and no `message`. Every handler downstream
then has to guess what it was given.

## Useful messages

```javascript
const setAge = (years) => {
  if (typeof years !== "number") {
    throw new TypeError(`years must be a number, got ${typeof years}`);
  }
  if (!Number.isInteger(years) || years < 0) {
    throw new RangeError(`years must be a non-negative integer, got ${years}`);
  }
  return years;
};

console.log(setAge(30));

for (const bad of ["30", -1, 1.5]) {
  try {
    setAge(bad);
  } catch (error) {
    console.log(`${error.name}: ${error.message}`);
  }
}
```

```output
30
TypeError: years must be a number, got string
RangeError: years must be a non-negative integer, got -1
RangeError: years must be a non-negative integer, got 1.5
```

Each message says what was expected **and what arrived**. "Invalid input" costs
the reader a debugging session.

## Custom error classes

```javascript
class ConfigError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "ConfigError";
  }
}

const load = (config) => {
  if (!config.host) throw new ConfigError("missing required key: host");
  return config.host;
};

console.log(load({ host: "db.local" }));

try {
  load({});
} catch (error) {
  console.log(error.name, "|", error.message);
  console.log(error instanceof ConfigError, error instanceof Error);
}
```

```output
db.local
ConfigError | missing required key: host
true true
```

Setting `this.name` matters: without it the name is inherited as `"Error"` and
your logs lose the distinction.

## Why it works — errors are objects that capture a stack

```javascript
const inner = () => { throw new Error("deep failure"); };
const outer = () => inner();

try {
  outer();
} catch (error) {
  const frames = error.stack.split("\n").slice(1, 4).map((line) => line.trim().split(" ")[1]);
  console.log(error.message);
  console.log(frames);
}
```

```output
deep failure
[
  'inner',
  'outer',
  '/path/to/example.mjs:5:3'
]
```

The stack is captured **where the Error is created**, not where it is thrown or
caught — which is why creating an error early and throwing it later gives a
misleading trace.

## Keeping the cause

```javascript
class ConfigError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "ConfigError";
  }
}

const loadPort = (raw) => {
  try {
    const port = Number(raw);
    if (Number.isNaN(port)) throw new TypeError(`not a number: ${raw}`);
    return port;
  } catch (error) {
    throw new ConfigError(`bad port in config: ${JSON.stringify(raw)}`, { cause: error });
  }
};

try {
  loadPort("abc");
} catch (error) {
  console.log(error.name + ":", error.message);
  console.log("caused by:", error.cause.name + ":", error.cause.message);
}
```

```output
ConfigError: bad port in config: "abc"
caused by: TypeError: not a number: abc
```

The caller gets your meaningful message, and the original is still attached for
the log.

## Rethrowing

```javascript
const process = (value) => {
  try {
    if (value === 0) throw new RangeError("value must not be zero");
    return 10 / value;
  } catch (error) {
    console.log("logging:", error.message);
    throw error;                     // same object, same stack
  }
};

try {
  process(0);
} catch (error) {
  console.log("caller saw:", error.name);
}
```

```output
logging: value must not be zero
caller saw: RangeError
```

Rethrowing the same object preserves the original stack. Wrapping it in a new
`Error` without `cause` loses it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Throwing a string | No stack, no name, nothing to inspect | `throw new Error(...)` |
| A message with no values | "Invalid input" names nothing | Include the offending value |
| Forgetting `this.name` in a subclass | Logs show `Error` instead of your class | Set it in the constructor |
| Returning `undefined` for a failure | It travels and fails somewhere else | Throw at the point of the problem |

## Practice

```javascript
class NotFound extends Error {
  constructor(what) {
    super(`${what} not found`);
    this.name = "NotFound";
  }
}

const find = (items, name) => {
  const found = items.find((i) => i === name);
  if (!found) throw new NotFound(name);
  return found;
};

try {
  find(["a"], "b");
} catch (error) {
  console.log(error instanceof NotFound, error instanceof Error, error.message);
}
```

<details><summary>Answer</summary>

`true true b not found`. The subclass is both its own type and an `Error`, so
a caller can handle it specifically while a generic handler still recognises
it.

</details>

:::keypoints
- Only an `Error` object carries a stack trace — never throw a string.
- Put the offending value in the message; "invalid input" helps nobody.
- Subclass `Error` when callers need to catch your failures specifically, and set `name`.
- `{ cause: error }` keeps the original failure attached to the new one.
- A bare `throw error;` rethrows with the stack intact.
:::
