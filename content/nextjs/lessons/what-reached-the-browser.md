---
title: What reached the browser
description: How to find out which of your code is in the client bundle, why the boundary decides it, and the search trick that answers the question in one build.
kind: lesson
track: nextjs
block: E · Production
order: 54
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "Everything reachable from a 'use client' file is in the client bundle, and nothing else is. You can prove it for any specific code by building and searching .next/static for a string that only that code contains."
faq:
  - question: How do I check whether a library shipped?
    answer: Build, then search .next/static for a string the library contains. A function name will not work, because the minifier renames identifiers and keeps string literals.
  - question: Does importing a module in a server component ship it?
    answer: No. A server component's imports stay on the server unless a client file imports them too.
  - question: What if one file is imported by both sides?
    answer: It ships. Being imported anywhere in the client graph is enough, even if a server component also uses it.
  - question: Does the route table show bundle sizes?
    answer: Not in Next 16.5.3. The First Load JS column was removed, so size questions need the bundle analyser or a search like the one on this page.
---

Everything reachable from a `'use client'` file is in the browser bundle.

Nothing else is.

## Example

Two helpers in two files. One is imported by a server component, one by a
client component. The build decides which ships.

```next-build
// find: ONLY-ON-THE-SERVER
// find: SENT-TO-THE-BROWSER
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/server-only.ts
export function describeServer() {
  return 'ONLY-ON-THE-SERVER';
}

// file: app/shared.ts
export function describeClient() {
  return 'SENT-TO-THE-BROWSER';
}

// file: app/page.tsx
import { describeServer } from './server-only';
import { Badge } from './badge';

export default function Page() {
  return (
    <main>
      <p>{describeServer()}</p>
      <Badge />
    </main>
  );
}

// file: app/badge.tsx
'use client';

import { describeClient } from './shared';

export function Badge() {
  return <p>{describeClient()}</p>;
}
```

```output
client bundle contains "ONLY-ON-THE-SERVER": no
client bundle contains "SENT-TO-THE-BROWSER": yes
```

### Example explained

- Both files were imported and both functions ran.
- `server-only.ts` was imported by a **server** component, so it did not ship.
- `shared.ts` was imported by a **client** component, so it did.
- Neither file has a directive. The importer decided, not the file.

On this page you will learn:

- how to run this check yourself
- why searching for a function name does not work
- what makes a file ship
- what to do about a library you did not want

## Running the check yourself

```bash
next build
grep -r "SOME-STRING" .next/static
```

Pick a string that only the code you are asking about contains. A message, an
error string, a configuration value.

| Search for | Works |
| --- | --- |
| A string literal in the code | yes |
| An env value | yes |
| A library's error message | yes |
| A function or component **name** | **no** |

:::warning
Searching for a function name reports nothing even when that function shipped.
The minifier renames every identifier and leaves string literals alone. Measured
on this exact example: both helper names came back absent, while the strings
they return answered correctly.
:::

## What makes a file ship

| The file | In the client bundle |
| --- | --- |
| Has `'use client'` | yes |
| Imported by a client file | yes |
| Imported by a server file only | no |
| Imported by both | **yes** |
| Imported by nobody | no |

The last interesting row is "imported by both". There is no splitting: one
import from the client graph is enough, and the server keeps using its own copy.

So a utilities file that grows a client import quietly starts shipping, with
everything it imports.

## When the answer is wrong

| Problem | Fix |
| --- | --- |
| A heavy library in the bundle | move the work to a server component |
| A date or money formatter | format on the server, pass the string |
| One helper dragging a whole file in | split the file |
| A library that must run in the browser | `dynamic` import, so it loads on demand |
| A server-only module imported by mistake | add the `server-only` package; the build then fails |

That last one is worth knowing:

```tsx
import 'server-only';

export async function getUsers() {
  return db.users.all();
}
```

Any client file importing this now fails the build instead of shipping your
database code.

## Why it works

Next builds the client bundle by following imports from every `'use client'`
file, and never from anywhere else.

```text
1. find every 'use client' file
2. follow its imports, and their imports
3. that set is the client bundle
4. everything else stays on the server
```

Which explains each row of the table:

- **The importer decides, not the file.** A plain `.ts` file has no opinion;
  it ships if something in the client graph reaches it.
- **Both means yes.** Reachability is reachability, however many other paths
  exist.
- **Splitting a file works**, because the graph follows modules, not functions.
- **Minified names are useless to search for**, but string literals are not,
  because renaming a string would change what the program does.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Searching for a function name | reports absent, always | search for a string literal |
| Assuming a server import is free | it is, until a client file imports it too | check with a search |
| One `utils.ts` for everything | one client import ships all of it | split by side |
| Formatting dates in a client component | the formatter ships | format on the server |
| Expecting sizes in the route table | removed in Next 16 | use the analyser or a search |
| Guessing | the boundary is not obvious in a big tree | build and grep |

## Practice

<details><summary>Prove that a formatting helper stays on the server when only the page uses it.</summary>

```next-build
// find: FORMATTED-ON-SERVER
// find: COUNTED-IN-BROWSER
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

// file: app/format.ts
export function formatTotal(pennies: number) {
  return 'FORMATTED-ON-SERVER ' + (pennies / 100).toFixed(2);
}

// file: app/count.ts
export function label(n: number) {
  return 'COUNTED-IN-BROWSER ' + n;
}

// file: app/page.tsx
import { formatTotal } from './format';
import { Counter } from './counter';

export default async function Page() {
  const total = await Promise.resolve(1250);

  return (
    <main>
      <p>{formatTotal(total)}</p>
      <Counter />
    </main>
  );
}

// file: app/counter.tsx
'use client';

import { useState } from 'react';
import { label } from './count';

export function Counter() {
  const [n, setN] = useState(0);
  return <button onClick={() => setN(n + 1)}>{label(n)}</button>;
}
```

```output
client bundle contains "FORMATTED-ON-SERVER": no
client bundle contains "COUNTED-IN-BROWSER": yes
```

The formatter ran on the server and its string is not in the bundle. Move
`formatTotal` into `counter.tsx` and the same search answers `yes`.

</details>

:::keypoints
- The client bundle is everything reachable from a `'use client'` file.
- A plain module ships because of who imports it, not what is in it.
- Imported by both sides means it ships.
- Build and search `.next/static` for a **string literal** to check.
- Function names are minified away and cannot be searched for.
- `import 'server-only'` turns a mistaken client import into a build failure.
:::
