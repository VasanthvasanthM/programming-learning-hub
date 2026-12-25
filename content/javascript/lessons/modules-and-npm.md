---
title: Modules and npm
description: import and export, why a module runs once, the difference from CommonJS, and how to install a package without breaking your project.
kind: lesson
track: javascript
block: G · In the browser
order: 44
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: A module is a file with its own scope that shares what it exports. It is executed once and cached, imports are hoisted, and the bindings are live — so an imported value can change after you import it.
faq:
  - question: What is the difference between a named and a default export?
    answer: A named export must be imported by its exact name, which makes renames visible and autocompletion work. A default can be imported under any name, which is convenient and makes a codebase harder to search.
  - question: Why does my import path need the .js extension?
    answer: Because that is how the standard works in browsers and in Node ESM. Bundlers often hide it, which is why code that runs in a bundler can fail in a browser.
  - question: What is the difference between ESM and CommonJS?
    answer: ESM uses import/export, is statically analysable and has live bindings. CommonJS uses require and module.exports and is loaded dynamically. New code should be ESM; you will still meet CommonJS in older Node packages.
  - question: Why is my node_modules folder so large?
    answer: Because dependencies have dependencies. That is normal — but every one of them is code that runs on your machine, so the number of direct dependencies you add is worth being deliberate about.
---

:::syntax
```javascript
export function f() {}          // named export
export default thing;           // default export
import { f } from "./util.js";  // named import — note the .js
import thing from "./util.js";  // default import
```
:::

| Fact | Consequence |
| --- | --- |
| A module has its own scope | Nothing leaks to the global scope |
| It runs **once** and is cached | A second import re-uses the result |
| Imports are **hoisted** | The imported module runs before your first line |
| Bindings are **live** | An imported value can change after you import it |

## Exporting and importing

```javascript
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "modules-"));

writeFileSync(join(dir, "math.js"), `
export const PI = 3.14159;
export function area(r) { return PI * r * r; }
export default function circumference(r) { return 2 * PI * r; }
`);

const { PI, area, default: circumference } = await import(`file://${join(dir, "math.js")}`);

console.log(PI, area(2).toFixed(2), circumference(2).toFixed(2));
```

```output
3.14159 12.57 12.57
```

In a normal file you would write the static form:

```text
import circumference, { PI, area } from "./math.js";
import * as math from "./math.js";
export { area as calculateArea };
```

Named exports must match by name. The default can be imported under any name,
which is convenient and makes a codebase harder to grep.

## Why it works — a module runs once

```javascript
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "modules-"));
const path = `file://${join(dir, "counter.js")}`;

writeFileSync(join(dir, "counter.js"), `
console.log("module body ran");
export let count = 0;
export const increment = () => { count += 1; };
`);

const first = await import(path);
const second = await import(path);      // cached: body does not run again

console.log(first === second);
console.log(first.count);
first.increment();
console.log("after increment:", first.count, second.count);
```

```output
module body ran
true
0
after increment: 1 1
```

Three facts in that output. The body ran **once** no matter how many files
import it — which is why a module is the normal way to hold shared state. Both
imports are the same object. And the imported `count` updated to `1` even
though it was imported as a value, because ESM bindings are **live**, not
copies.

That liveness is the main difference from CommonJS, where `require` copies the
value at the moment of the call.

## Imports are hoisted

```javascript
console.log("this runs after the import above it, not before");
```

```output
this runs after the import above it, not before
```

Static `import` statements are processed before any code in the file runs,
whatever order they appear in. That is also why you cannot `import` inside an
`if` — use the dynamic `import()` form, which returns a promise:

```javascript
const useHeavy = false;
const module = useHeavy ? await import("node:zlib") : null;
console.log(module === null ? "not loaded" : "loaded");
```

```output
not loaded
```

That is how a page avoids downloading a large library until the moment it is
needed.

## In the browser

```text
<script type="module" src="./app.js"></script>
```

A module script is deferred automatically, runs in strict mode, has its own
scope, and may use `import`. The one thing to know: **the path must be a real
path** — `./math.js` with the extension, not `math`. Bare specifiers such as
`import lodash from "lodash"` need a bundler or an import map.

## npm, briefly

```bash
npm init -y                 # creates package.json
npm install date-fns        # adds a dependency
npm install -D vitest       # a dev dependency: tooling, not shipped
npm ci                      # install exactly what the lockfile says
npm run build               # run a script from package.json
```

```text
{
  "name": "my-app",
  "type": "module",
  "scripts": { "build": "node scripts/build.js" },
  "dependencies": { "date-fns": "^4.1.0" },
  "devDependencies": { "vitest": "^3.0.0" }
}
```

`"type": "module"` is what makes `.js` files ESM in Node. Without it Node reads
them as CommonJS and `import` is a syntax error.

Commit `package-lock.json` and never commit `node_modules`. Use `npm ci` in CI,
which installs the locked versions exactly rather than resolving ranges again.

## Before you install anything

Installing a package runs its code on your machine, now or later.

- **Read the name twice.** Typosquatting is common and effective.
- **Check the weekly downloads and the last publish date.**
- **Check what it brings with it.** One small helper can pull in twenty
  packages.
- **Ask whether you need it.** `left-pad` has a one-line equivalent;
  `date-fns` does not.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Missing `.js` in the import path | Works in a bundler, fails in a browser | Write the extension |
| No `"type": "module"` in Node | `import` is a syntax error | Add it, or use `.mjs` |
| Expecting the module body to run per import | It runs once | Export a function if you need per-call work |
| Committing `node_modules` | Thousands of platform-specific files | Commit the lockfile instead |

## Practice

<details><summary>What does this print, and why only once?</summary>

```text
// logger.js
console.log("logger loaded");
export const log = (m) => console.log(m);

// a.js
import { log } from "./logger.js";

// b.js
import { log } from "./logger.js";
```

`logger loaded` prints exactly once, however many files import it. The module
is evaluated on first import and cached, which is what makes a module a
reliable place for shared setup — and what makes side effects in a module body
run at an unpredictable time.

</details>

:::keypoints
- A module has its own scope and shares only what it exports.
- It executes once; later imports get the cached result.
- Imports are hoisted, so dependencies run before the importing file's first line.
- Imported bindings are live views, not copies.
- In the browser, write the `.js` extension and serve over HTTP, not `file://`.
:::
