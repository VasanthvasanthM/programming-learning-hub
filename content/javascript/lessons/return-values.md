---
title: Return values
description: What return does, why a function with no return gives undefined, and the automatic semicolon that silently empties your return statement.
kind: lesson
track: javascript
block: D · Functions
order: 25
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: return hands a value to the caller and ends the function immediately. With no return — or with a line break after it — the function returns undefined, which is where most "cannot read properties of undefined" errors begin.
faq:
  - question: Why does my function return undefined when it has a return?
    answer: Either the return is inside a branch that did not run, or there is a line break between return and the value. The second inserts a semicolon and returns nothing.
  - question: How do I return several values?
    answer: Return an object or an array, and destructure at the call site. An object is better when the pieces have names; an array when order is obvious, like a coordinate.
  - question: Does code after return ever run?
    answer: No, except a finally block, which runs on the way out. Anything else below a return in the same branch is dead code and most linters flag it.
  - question: Should a function print or return?
    answer: Return. console.log shows a value to a person and gives the caller nothing. A function that logs instead of returning cannot be tested or composed.
---

| | `console.log` | `return` |
| --- | --- | --- |
| Shows text | Yes | No |
| Gives the caller a value | No — `undefined` | Yes |
| Usable in an expression | No | Yes |

:::warning
A line break after `return` inserts a semicolon for you, so the function
returns `undefined`. Keep the value on the same line as the `return`.
:::

## The basics

```javascript
const area = (width, height) => width * height;

function describe(n) {
  if (n < 0) return "negative";
  if (n === 0) return "zero";
  return "positive";
}

console.log(area(3, 4));
console.log(describe(-2), describe(0), describe(7));
```

```output
12
negative zero positive
```

Returning early keeps the nesting flat and is the normal JavaScript style.

## Several values

```javascript
const minMax = (values) => ({ min: Math.min(...values), max: Math.max(...values) });
const pair = (values) => [Math.min(...values), Math.max(...values)];

const { min, max } = minMax([5, 2, 9]);
const [low, high] = pair([5, 2, 9]);

console.log(min, max, low, high);
```

```output
2 9 2 9
```

An object when the pieces need names; an array when the order is self-evident.

## Why it works — undefined travels

A function with no `return`, or one that falls off the end, gives `undefined`:

```javascript
const logOnly = (n) => {
  console.log("value is", n);
};

const classify = (n) => {
  if (n > 0) return "positive";
  // no else, no final return
};

const a = logOnly(5);
console.log("a =", a);
console.log(classify(5), classify(-5));
```

```output
value is 5
a = undefined
positive undefined
```

Nothing threw. The `undefined` then travels until something tries to use it:

```javascript
const findUser = (users, name) => {
  for (const user of users) {
    if (user.name === name) return user;
  }
};

const user = findUser([{ name: "ana" }], "ravi");
console.log(user);

try {
  console.log(user.name);
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}
```

```output
undefined
TypeError: Cannot read properties of undefined (reading 'name')
```

The error arrives at the line that *used* the value, not the line that produced
it. Make the missing case explicit instead:

```javascript
const findUser = (users, name) => {
  for (const user of users) {
    if (user.name === name) return user;
  }
  return null;                       // "deliberately nothing"
};

const strict = (users, name) => {
  const found = findUser(users, name);
  if (found === null) throw new Error(`no user named ${name}`);
  return found;
};

console.log(findUser([{ name: "ana" }], "ravi"));
try {
  strict([{ name: "ana" }], "ravi");
} catch (error) {
  console.log(error.message);
}
```

```output
null
no user named ravi
```

## The line-break trap

```javascript
function broken() {
  return
    { ok: true };
}

function correct() {
  return {
    ok: true,
  };
}

console.log(broken(), correct());
```

```output
undefined { ok: true }
```

A semicolon is inserted straight after `return`, because a line break there
always ends the statement. The object below becomes unreachable. Keep the value
on the same line as `return`.

## return inside a loop

```javascript
const firstEven = (numbers) => {
  for (const n of numbers) {
    if (n % 2 === 0) return n;
  }
  return null;
};

console.log(firstEven([1, 3, 4, 5]), firstEven([1, 3]));
```

```output
4 null
```

`return` leaves the loop **and** the function, which is why it is usually
clearer than `break` plus a flag.

## finally runs anyway

```javascript
const withCleanup = () => {
  try {
    return "from try";
  } finally {
    console.log("finally still runs");
  }
};

console.log(withCleanup());
```

```output
finally still runs
from try
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Logging instead of returning | The caller gets `undefined` | `return` the value |
| A branch with no return | Falls off the end as `undefined` | Close every path |
| A line break after `return` | Returns `undefined`, silently | Keep the value on that line |
| Returning `undefined` for "not found" | Indistinguishable from a bug | Return `null`, or throw |

## Practice

```javascript
const grade = (score) => {
  if (score >= 50) return "pass";
};

const results = [grade(70), grade(30)];
console.log(results, results[1] === "fail");
```

<details><summary>Answer</summary>

`[ 'pass', undefined ] false`. The failing score matched no branch, so the
function fell off the end. `undefined` is not `"fail"`, and it will not behave
like a string anywhere downstream.

</details>

:::keypoints
- `return` ends the function immediately and supplies the call's value.
- No `return`, or an unclosed branch, means `undefined`.
- A newline after `return` is the silent version of the same bug.
- Several values means one object or array, which the caller destructures.
- `finally` still runs on the way out, even after a `return`.
:::
