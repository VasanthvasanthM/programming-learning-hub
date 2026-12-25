---
title: switch
description: How switch compares, why a missing break falls through to the next case, and when an object lookup is the better answer.
kind: lesson
track: javascript
block: B · Control flow
order: 14
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: switch compares a value against each case with strict equality and runs from the first match onwards — so every case needs a break, or execution falls through into the next one.
faq:
  - question: Why does my switch run several cases?
    answer: Because without break, execution continues into the following case. That fall-through is deliberate in the language and is almost always a bug when it is accidental.
  - question: Does switch use == or ===?
    answer: Strict equality, so "1" does not match case 1. That is one of the few places JavaScript chose the strict comparison by default.
  - question: When should I use an object lookup instead?
    answer: When every branch just maps a value to another value. An object literal with a fallback is shorter, has no fall-through risk, and is easy to move to a config file.
  - question: Can I declare a variable inside a case?
    answer: Only inside braces. All cases share one block scope, so a let in one case collides with the same name in another unless you wrap the case body in its own braces.
---

```javascript
const describe = (code) => {
  switch (code) {
    case 200:
      return "ok";
    case 404:
      return "not found";
    case 500:
    case 502:
    case 503:
      return "server error";
    default:
      return "something else";
  }
};

console.log(describe(200), describe(502), describe(301));
```

```output
ok server error something else
```

Stacked cases with no body between them share the one below — that is
fall-through used deliberately, and it is the tidy way to group values.

:::syntax
```javascript
switch (value) {
  case a:
    ...
    break;        // without this, execution falls into the next case
  default:
    ...
}
```
:::

| | `switch` |
| --- | --- |
| Compares with | `===` — **no** conversion |
| Runs | From the first match **onwards** |
| Needs `break` | Yes, in every case |
| `let`/`const` in a case | Needs braces around that case |

## Why it works — fall-through

`switch` does not pick one branch. It finds the first matching `case` and then
runs **from there onwards** until something stops it:

```javascript
const level = "warn";

switch (level) {
  case "error":
    console.log("error");
  case "warn":
    console.log("warn");
  case "info":
    console.log("info");
}
```

```output
warn
info
```

One match, two lines printed. `break` is what stops it:

```javascript
const level = "warn";

switch (level) {
  case "error":
    console.log("error");
    break;
  case "warn":
    console.log("warn");
    break;
  case "info":
    console.log("info");
    break;
}
```

```output
warn
```

In a function, `return` does the same job and is shorter.

## Strict comparison

```javascript
const check = (value) => {
  switch (value) {
    case 1:
      return "number one";
    case "1":
      return "string one";
    default:
      return "neither";
  }
};

console.log(check(1), check("1"), check(true));
```

```output
number one string one neither
```

`switch` uses `===`, so `"1"` and `1` are different cases and `true` matches
neither.

## Scope inside cases

```javascript
const run = (kind) => {
  switch (kind) {
    case "a": {
      const message = "from a";
      return message;
    }
    case "b": {
      const message = "from b";     // same name, separate block
      return message;
    }
    default:
      return "none";
  }
};

console.log(run("a"), run("b"), run("z"));
```

```output
from a from b none
```

Without the braces, both `const message` declarations live in one block and the
second is a redeclaration error.

## When an object is better

```javascript
const MESSAGES = {
  200: "ok",
  404: "not found",
  500: "server error",
};

const describe = (code) => MESSAGES[code] ?? "something else";

console.log(describe(200), describe(404), describe(301));
```

```output
ok not found something else
```

Shorter, no fall-through to forget, and the mapping can move to a data file.
Use `switch` when the branches **do** something; use a lookup when they just
map a value to a value.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A missing `break` | Execution falls into the next case | `break` in every case; linters flag this |
| Expecting `==` | A string from a form never matches a numeric case | Convert first, or compare strings |
| `let` or `const` in a case without braces | Redeclaration error | Wrap that case in `{ }` |
| One branch per value and nothing else | A lookup written the long way | An object, or a `Map` |

## Practice

```javascript
const grade = (score) => {
  switch (true) {
    case score >= 90:
      return "A";
    case score >= 60:
      return "pass";
    default:
      return "fail";
  }
};

console.log(grade(95), grade(70), grade(10));
```

<details><summary>Answer</summary>

`A pass fail`. `switch (true)` compares `true` against each case expression, so
ranges work — a legitimate trick, though an `if` chain says the same thing more
plainly and most reviewers prefer it.

</details>

:::keypoints
- `switch` compares with `===`, so `"1"` never matches `case 1`.
- Execution falls through from the first match until a `break` or the end.
- Deliberate fall-through is how several values share one branch.
- Declare with `let`/`const` inside a case only within braces.
- A switch that only maps values to values wants to be an object lookup.
:::
