---
title: "SyntaxError: Cannot use import statement outside a module"
description: Why Node reads your .js file as CommonJS, the three ways to tell it otherwise, and how require and import differ underneath.
kind: error
track: javascript
slug: cannot-use-import-outside-module
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Node treated the file as CommonJS, where import is not valid syntax. Add "type" set to "module" to the nearest package.json, rename the file to .mjs, or in a browser give the script tag type="module".
related:
  - module-not-found
  - await-only-valid-in-async
faq:
  - question: What decides whether a .js file is a module?
    answer: The nearest package.json. With "type" set to "module" every .js file in that tree is an ES module, and with "commonjs" none of them are. With no type field at all, Node 22 and later detect it from the syntax. The .mjs and .cjs extensions override all of that per file.
  - question: Can I mix import and require in one file?
    answer: No. A file is one or the other. An ES module can load a CommonJS package with import, and modern Node can require an ES module, but the syntax in a single file cannot be mixed.
  - question: Why does the browser give this error?
    answer: Because a plain script tag is not a module. Add type="module", which also makes the script deferred and strict by default.
  - question: Does TypeScript change this?
    answer: Only in what it emits. If the compiler is set to produce CommonJS your import becomes require and the error disappears; if it emits ESM the same package.json rule applies to the output.
---

```text app.js
import { readFileSync } from "node:fs";
```

```text
SyntaxError: Cannot use import statement outside a module
    at wrapSafe (node:internal/modules/cjs/loader)
```

The file is valid. Node simply read it with the wrong parser, because something
told it this was CommonJS.

That last word matters, and it is where most advice on this error is now out of
date. Since Node 22 a `.js` file with no `package.json` to guide it is
**scanned for module syntax** and run as a module if it finds any. So the
plain case this error used to cover now works, and the error means something
more specific than it used to.

**The three things that decide it**

| | Module | CommonJS |
| --- | --- | --- |
| Syntax | `import` / `export` | `require` / `module.exports` |
| Node needs | `"type": "module"`, or a `.mjs` file | the default, or `.cjs` |
| Browser needs | `<script type="module">` | — |
| Has `__dirname` | No | Yes |

## The three things that decide it

```javascript
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "esm-"));
const source = 'import { sep } from "node:path";\nconsole.log("ran, separator is", JSON.stringify(sep));\n';

writeFileSync(join(dir, "app.js"), source);
writeFileSync(join(dir, "app.mjs"), source);

const run = (file) => {
  const result = spawnSync(process.execPath, ["--no-warnings", join(dir, file)], { encoding: "utf8" });
  const problem = result.stderr.split("\n").find((line) => line.includes("Error:")) ?? "";
  console.log(`${file.padEnd(8)} exit ${result.status} · ${(result.stdout.trim() || problem.trim())}`);
};

console.log("--- no package.json ---");
run("app.js");
run("app.mjs");

writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "commonjs" }));
console.log('--- "type": "commonjs" ---');
run("app.js");
run("app.mjs");

writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
console.log('--- "type": "module" ---');
run("app.js");
```

```output
--- no package.json ---
app.js   exit 0 · ran, separator is "\\"
app.mjs  exit 0 · ran, separator is "\\"
--- "type": "commonjs" ---
app.js   exit 1 · SyntaxError: Cannot use import statement outside a module
app.mjs  exit 0 · ran, separator is "\\"
--- "type": "module" ---
app.js   exit 0 · ran, separator is "\\"
```

The same bytes in `app.js`, three times, with nothing changed but a
`package.json` one line long. It worked with no `package.json` at all — that is
the syntax detection — and failed only when a `package.json` said
`"type": "commonjs"` explicitly.

`.mjs` worked throughout, because the extension decides on its own and no
`package.json` can override it.

## The rules, in one table

| File | Nearest package.json | Node reads it as |
| --- | --- | --- |
| `app.js` | `"type": "commonjs"` | CommonJS |
| `app.js` | `"type": "module"` | ES module |
| `app.js` | no `package.json`, or no `type` field | detected from the syntax |
| `app.mjs` | anything | ES module |
| `app.cjs` | anything | CommonJS |

"Nearest" means the first `package.json` found walking up from the file, which
is why one folder in a repository can be ESM and another CommonJS.

So in practice you now meet this error in four situations: a `package.json`
with `"type": "commonjs"`; a `.cjs` file; a browser `<script>` without
`type="module"`; or a project on Node 20 or older, where there is no detection
and a missing `"type"` means CommonJS. The last of those is still most of the
tutorials on the internet, which is why the advice to add `"type": "module"`
remains the right first move — detection is a fallback, not something to design
around.

## The fix, for each situation

**A Node project of your own.** Add it to `package.json`:

```text
{
  "name": "my-app",
  "type": "module",
  "scripts": { "start": "node src/app.js" }
}
```

**One file in a CommonJS project.** Rename it to `.mjs` and leave the rest
alone.

**A browser.** The script tag needs to say so:

```text
<script src="./app.js"></script>                  <!-- not a module -->
<script type="module" src="./app.js"></script>    <!-- a module -->
```

`type="module"` brings three changes at once: `import` works, the script is
deferred until the DOM is ready, and the code runs in strict mode.

**You cannot change either.** Use dynamic `import()`, which is a function and
works in CommonJS too:

```javascript
import { spawnSync } from "node:child_process";

const commonjs = `
  (async () => {
    const { sep } = await import("node:path");
    console.log("dynamic import works in CommonJS:", JSON.stringify(sep));
  })();
`;

const result = spawnSync(process.execPath, ["--no-warnings", "-e", commonjs], { encoding: "utf8" });
console.log(result.stdout.trim());
console.log("exit:", result.status);
```

```output
dynamic import works in CommonJS: "\\"
exit: 0
```

## The mirror image: require in a module

```javascript
import { spawnSync } from "node:child_process";

const run = (label, type, code) => {
  const result = spawnSync(
    process.execPath,
    ["--no-warnings", `--input-type=${type}`, "-e", code],
    { encoding: "utf8" },
  );
  const problem = result.stderr.split("\n").find((line) => line.includes("Error")) ?? "";
  console.log(`${label.padEnd(26)} ${result.stdout.trim() || problem.trim()}`);
};

run("import in CommonJS", "commonjs", 'import { sep } from "node:path";');
run("require in CommonJS", "commonjs", 'const { sep } = require("node:path"); console.log("ok");');
run("import in a module", "module", 'import { sep } from "node:path"; console.log("ok");');
run("require in a module", "module", 'const { sep } = require("node:path"); console.log("ok");');
```

```output
import in CommonJS         SyntaxError: Cannot use import statement outside a module
require in CommonJS        ok
import in a module         ok
require in a module        ReferenceError: require is not defined in ES module scope, you can use import instead
```

The second error is this page's error from the other direction, and its message
is noticeably more helpful. `require`, `module`, `exports`, `__dirname` and
`__filename` are all CommonJS-only.

## The CommonJS globals, and their module equivalents

```javascript
import { fileURLToPath } from "node:url";
import { dirname, basename } from "node:path";

const here = fileURLToPath(import.meta.url);

console.log("import.meta.url ends with .mjs:", import.meta.url.endsWith(".mjs"));
console.log("__filename equivalent is a path:", basename(here).length > 0);
console.log("__dirname equivalent is a directory:", dirname(here).length > 0);
console.log("import.meta.dirname available:", typeof import.meta.dirname === "string");
console.log("typeof require:", typeof require, "· typeof module:", typeof module);
```

```output
import.meta.url ends with .mjs: true
__filename equivalent is a path: true
__dirname equivalent is a directory: true
import.meta.dirname available: true
typeof require: undefined · typeof module: undefined
```

`import.meta.dirname` and `import.meta.filename` are the modern replacements and
need no conversion at all — the `fileURLToPath` dance is only necessary on
older Node versions.

## How to fix it, in 20 seconds

1. Is this Node or a browser?
2. **Browser** → add `type="module"` to the script tag.
3. **Node** → add `"type": "module"` to the nearest `package.json`, or rename
   the file to `.mjs`.
4. Getting `require is not defined` after that? The file is now a module;
   replace `require` with `import` and `__dirname` with
   `import.meta.dirname`.
5. Cannot change the file's type at all? Use `await import()` instead of
   `import`.

:::keypoints
- `import` works only in a module; `require` works only in CommonJS.
- In Node, `"type": "module"` in package.json decides it for every `.js` file.
- `.mjs` is always a module, `.cjs` is always CommonJS, whatever the package says.
- In the browser, a plain `<script>` is not a module — it needs `type="module"`.
- `__dirname` and `require` do not exist in modules; `import.meta.url` replaces them.
:::
