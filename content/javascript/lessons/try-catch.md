---
title: try, catch and finally
description: How to catch errors without hiding them, why catching everything is dangerous, and the two cases where try does nothing at all.
kind: lesson
track: javascript
block: E · Errors and async
order: 30
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: try runs code that may throw and catch handles the failure. JavaScript has no typed catch clauses, so you catch everything and then check what you caught — and try cannot catch an error thrown later from a callback or an unawaited promise.
faq:
  - question: Why can I not catch a specific error type?
    answer: Because JavaScript has one catch clause for everything. Check inside it — with instanceof, or by looking at error.code — and rethrow what you did not mean to handle.
  - question: Why did my try not catch the error from setTimeout?
    answer: Because the callback runs later, long after the try block finished. Put the try inside the callback, or use promises and await, which do propagate.
  - question: Do I need the error parameter?
    answer: No — catch { } without a binding is valid when you genuinely do not need the error. It is still better to log something than to swallow it silently.
  - question: Does finally run if I return inside try?
    answer: Yes. It runs on every exit path, which makes it the right place for cleanup that must not be skipped.
---

:::syntax
```javascript
try {
  ...
} catch (error) {
  ...
} finally {
  ...            // always, on every way out
}
```
:::

:::warning
There is only **one** `catch` — JavaScript has no typed catch clauses. You catch
everything and then check what you caught.
:::

**What `try` cannot see**

| Thrown from | Caught? |
| --- | --- |
| The `try` block itself | Yes |
| A callback registered inside it, firing later | **No** |
| An async function called without `await` | **No** |

## The shape

```javascript
const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch (error) {
    return { error: error.message };
  }
};

console.log(parse('{"a":1}'));
console.log(parse("not json"));
```

```output
{ a: 1 }
{ error: `Unexpected token 'o', "not json" is not valid JSON` }
```

## There is only one catch — so check inside it

```javascript
class ValidationError extends Error {}

const handle = (thrower) => {
  try {
    thrower();
  } catch (error) {
    if (error instanceof ValidationError) return `validation: ${error.message}`;
    if (error instanceof TypeError) return `type: ${error.message}`;
    throw error;                       // not mine — pass it on
  }
};

console.log(handle(() => { throw new ValidationError("bad field"); }));
console.log(handle(() => null.x));

try {
  handle(() => { throw new RangeError("out of range"); });
} catch (error) {
  console.log("rethrown:", error.constructor.name);
}
```

```output
validation: bad field
type: Cannot read properties of null (reading 'x')
rethrown: RangeError
```

The rethrow matters. Catching everything and returning a default is how a typo
becomes a silently wrong answer.

## Why it works — and the two cases try cannot see

A `try` block guards the code that runs **inside it, now**. A callback that
runs later is not inside it:

```javascript
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let caught = "nothing";
try {
  setTimeout(() => {
    try {
      throw new Error("thrown later");
    } catch (inner) {
      caught = `inner catch got: ${inner.message}`;
    }
  }, 0);
} catch (outer) {
  caught = "outer catch — this never happens";
}

await sleep(10);
console.log(caught);
```

```output
inner catch got: thrown later
```

The outer `try` had already finished by the time the callback ran. The guard
has to be where the code actually executes.

The same applies to a promise you do not await:

```javascript
const failing = async () => {
  throw new Error("async failure");
};

let result = "none";
try {
  failing();                           // not awaited: the try finishes first
} catch (error) {
  result = "caught synchronously";
}
console.log("after un-awaited call:", result);

try {
  await failing();                     // awaited: now it propagates
} catch (error) {
  result = `caught: ${error.message}`;
}
console.log(result);
```

```output
after un-awaited call: none
caught: async failure
/path/to/example.mjs:2
  throw new Error("async failure");
        ^

Error: async failure
    at failing (/path/to/example.mjs:2:9)
    at /path/to/example.mjs:7:3
```

Read the last part carefully: after both lines printed, the **first**
rejection — the one nobody awaited — arrived with no handler and brought the
process down. An unhandled rejection terminates Node and is reported as an
error in a browser console.

So `await` does two things at once: it connects the failure to your `catch`,
and it stops the rejection escaping to become an unhandled one.

## finally

```javascript
const withCleanup = (shouldThrow) => {
  try {
    if (shouldThrow) throw new Error("failed");
    return "ok";
  } catch (error) {
    return `handled: ${error.message}`;
  } finally {
    console.log("cleanup ran");
  }
};

console.log(withCleanup(false));
console.log(withCleanup(true));
```

```output
cleanup ran
ok
cleanup ran
handled: failed
```

`finally` runs on every path, including after a `return`. Use it for releasing
something — a lock, a loading flag, a timer.

## Narrow the try block

```javascript
const data = { rows: [1, 2] };

// Too wide: a bug in the processing is reported as a parse failure
try {
  const parsed = JSON.parse('{"rows":[1,2]}');
  const total = parsed.rows.reduce((a, b) => a + b, 0);
  console.log("wide:", total);
} catch (error) {
  console.log("wide: could not parse", error.message);
}

// Narrow: only the risky line is guarded
let parsed;
try {
  parsed = JSON.parse('{"rows":[1,2]}');
} catch (error) {
  parsed = { rows: [] };
}
console.log("narrow:", parsed.rows.reduce((a, b) => a + b, 0));
```

```output
wide: 3
narrow: 3
```

Both print 3 today. The difference appears the day the `reduce` has a bug: the
wide version reports it as "could not parse", sending you to the wrong place.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Catching and returning a default without checking | Hides typos and programming errors | Check what you caught, rethrow the rest |
| `catch (e) {}` with an empty body | Deletes the evidence | Log it, or rethrow |
| A `try` around a callback registration | It guards the registration, not the callback | Put the `try` inside the callback |
| An async call without `await` inside `try` | The rejection escapes the block | `await` it |

## Practice

```javascript
const run = () => {
  try {
    return "from try";
  } finally {
    return "from finally";
  }
};
console.log(run());
```

<details><summary>Answer</summary>

`from finally`. A `return` in `finally` overrides the one in `try` — which is
why returning from `finally` is considered a mistake: it can silently discard
both a value and an exception.

</details>

:::keypoints
- One `catch` for everything — so check `error instanceof ...` inside it.
- Rethrow what you did not mean to handle; silence hides real bugs.
- `try` guards only the code inside it, not callbacks it registers.
- An unawaited async call throws outside the block entirely.
- `finally` always runs, even after a `return`.
:::
