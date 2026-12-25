---
title: "Error: Cannot find module"
description: Why Node cannot find your file, the difference between a relative path and a package name, and why the extension is required in ES modules.
kind: error
track: javascript
slug: module-not-found
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: Node looked for the file or package at the path it derived and found nothing. In ES modules a relative import must include the file extension, and a name without a leading dot is looked up in node_modules rather than next to your file.
related:
  - cannot-use-import-outside-module
  - cannot-access-before-initialization
faq:
  - question: Why do I need the .js extension?
    answer: Because the ES module specification requires a real path, and Node follows it. Bundlers add the extension for you, which is why code that works in a bundler can fail when Node or a browser runs it directly.
  - question: What is the difference between "./utils" and "utils"?
    answer: The dot makes it a path relative to the importing file. Without it, Node treats the name as a package and looks in node_modules, then reports it as not found.
  - question: Why does it work on my machine and not in CI?
    answer: Almost always file-name case. Windows and macOS ignore case by default and Linux does not, so Utils.js and utils.js are the same file locally and two different files in CI.
  - question: Does npm install fix it?
    answer: Only if the missing name really is a package. If the message names a path ending in .js, no install will help — the file is not where the import says it is.
---

```text app.js
import { helper } from "./utils";
```

```text
node:internal/modules/esm/resolve:271
    throw new ERR_MODULE_NOT_FOUND(
          ^

Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/home/me/project/utils' imported from /home/me/project/app.js
    at finalizeResolution (node:internal/modules/esm/resolve:271:11)
    at moduleResolve (node:internal/modules/esm/resolve:865:10)
```

Read past the internal frames to the path in quotes. Here it ends in `utils`
with no extension, which is the single most common cause: in ES modules the
extension is part of the path.

Older Node versions added a `Did you mean to import "./utils.js"?` hint, which
Node 24 no longer prints — so the path in quotes is all you get, and comparing
it against what is actually on disk is the whole diagnosis.

**At a glance**

| | |
| --- | --- |
| In a browser or Node ESM | The `.js` extension is **required** |
| `./util` | Looked for literally, not resolved |
| `./util.js` | Correct |
| `utils` with no `./` | A **package** name, looked for in `node_modules` |
| A folder | Not resolved either — name the file |

## The extension is required

```javascript
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const dir = mkdtempSync(join(tmpdir(), "modules-"));
writeFileSync(join(dir, "helper.js"), "export const hello = () => 'hello from helper';");

const withExtension = pathToFileURL(join(dir, "helper.js")).href;
const { hello } = await import(withExtension);
console.log("with .js:", hello());

const attempts = [
  ["without the extension", withExtension.replace(/\.js$/, "")],
  ["wrong name", withExtension.replace("helper", "helpers")],
  ["wrong case", withExtension.replace("helper", "Helper")],
];

for (const [label, target] of attempts) {
  try {
    await import(target);
    console.log(`${label}: imported`);
  } catch (error) {
    console.log(`${label}: ${error.code}`);
  }
}
```

```output
with .js: hello from helper
without the extension: ERR_MODULE_NOT_FOUND
wrong name: ERR_MODULE_NOT_FOUND
wrong case: imported
```

The last line is the one to think about, and it is the reason this error has a
reputation for appearing only in CI.

`Helper.js` **imported successfully** — because this ran on a filesystem that
ignores case, as Windows and macOS do by default. Node asks the filesystem, and
the filesystem said yes. On Linux, where the same lookup is case sensitive, that
line would read `ERR_MODULE_NOT_FOUND`.

So a wrong-case import is a bug your machine cannot show you. It passes locally,
passes review, and fails the moment it is built on Linux. The defences are
conventions rather than tools: lower-case file names everywhere, and a
case-sensitivity lint rule if your project has one.

## Relative, absolute and bare specifiers

```javascript
const classify = (specifier) => {
  if (specifier.startsWith("node:")) return "a built-in module";
  if (specifier.startsWith("./") || specifier.startsWith("../")) return "relative to this file";
  if (specifier.startsWith("/")) return "absolute from the filesystem root";
  if (specifier.startsWith("#")) return "a subpath imports entry in package.json";
  return "a package, looked up in node_modules";
};

for (const specifier of ["./utils.js", "../lib/db.js", "/etc/config.js", "node:fs", "date-fns", "@scope/pkg", "#internal/log", "utils.js"]) {
  console.log(`${specifier.padEnd(16)} ${classify(specifier)}`);
}
```

```output
./utils.js       relative to this file
../lib/db.js     relative to this file
/etc/config.js   absolute from the filesystem root
node:fs          a built-in module
date-fns         a package, looked up in node_modules
@scope/pkg       a package, looked up in node_modules
#internal/log    a subpath imports entry in package.json
utils.js         a package, looked up in node_modules
```

The last line is the catch. `utils.js` has no leading `./`, so Node looks for a
**package** called `utils.js` in `node_modules` and reports it missing. One
missing dot changes where Node searches entirely.

## Reading the message

```javascript
const attempts = [
  ["a missing relative file", "./definitely-not-here.js"],
  ["a missing package", "a-package-that-does-not-exist"],
  ["a missing built-in", "node:not-a-real-builtin"],
];

for (const [label, specifier] of attempts) {
  try {
    await import(specifier);
  } catch (error) {
    console.log(`${label}: ${error.code}`);
  }
}
```

```output
a missing relative file: ERR_MODULE_NOT_FOUND
a missing package: ERR_MODULE_NOT_FOUND
a missing built-in: ERR_UNKNOWN_BUILTIN_MODULE
```

The `code` property is the part to branch on; the message is for people. A
built-in gets its own code, which is how you tell a typo in `node:fs` from a
missing file.

## Importing a folder does not work either

```javascript
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const dir = mkdtempSync(join(tmpdir(), "folder-"));
mkdirSync(join(dir, "lib"));
writeFileSync(join(dir, "lib", "index.js"), "export const name = 'the index file';");

for (const [label, target] of [
  ["the folder", join(dir, "lib")],
  ["the folder with a slash", join(dir, "lib") + "/"],
  ["index.js explicitly", join(dir, "lib", "index.js")],
]) {
  try {
    const module = await import(pathToFileURL(target).href);
    console.log(`${label}: ${module.name}`);
  } catch (error) {
    console.log(`${label}: ${error.code}`);
  }
}
```

```output
the folder: ERR_UNSUPPORTED_DIR_IMPORT
the folder with a slash: ERR_UNSUPPORTED_DIR_IMPORT
index.js explicitly: the index file
```

CommonJS resolved `./lib` to `./lib/index.js` automatically. ES modules do not,
and they do not even report it as a missing module — the dedicated
`ERR_UNSUPPORTED_DIR_IMPORT` code says the path was found and is a directory.
Name the file.

## How to fix it, in 20 seconds

1. Read the path in the message. Is it where you expect the file to be?
2. Does the import end in `.js`? Add it if not.
3. Does a relative import start with `./` or `../`? A bare name is a package.
4. Check the case of every segment, especially before pushing to CI.
5. If it really is a package: is it in `package.json`, and has `npm install`
   run? `npm ls <name>` answers both.

```bash
npm ls date-fns          # is it installed, and at what version
node --input-type=module -e "import('date-fns').then(() => console.log('resolves'))"
```

## The adjacent error: a package that exists but has no such export

```javascript
try {
  await import("node:fs").then((fs) => fs.notARealFunction());
} catch (error) {
  console.log(error.constructor.name + ":", error.message);
}

try {
  const { notExported } = await import("node:path");
  console.log("named import:", notExported);
} catch (error) {
  console.log(error.code);
}
```

```output
TypeError: fs.notARealFunction is not a function
named import: undefined
```

Neither of those is a module-not-found error — the module was found. A missing
*named export* in a static `import` statement is a different error again,
`ERR_IMPORT_ASSERTION` territory, reported at load time rather than when you
use it. That is the advantage of static imports over dynamic ones: the mistake
surfaces before any of your code runs.

:::keypoints
- Native modules do not guess extensions — write `.js`.
- A specifier starting with `./` or `../` is a file path; anything else is a package name.
- So `import x from "utils"` looks in `node_modules`, not in your folder.
- Importing a folder does not find its `index.js` — name the file.
- A package that exists but has no such export is a different, adjacent error.
:::
