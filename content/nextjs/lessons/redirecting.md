---
title: Redirecting
description: How redirect works by throwing, the status code each function sends, and why calling it inside a try block silently turns a redirect into an error.
kind: lesson
track: nextjs
block: D · Mutations
order: 43
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-28
answer: "redirect() throws a special error that Next catches and turns into a 307 response. permanentRedirect() sends a 308. Because it throws, code after it never runs, and a try/catch around it will swallow the redirect."
faq:
  - question: Which status does redirect send?
    answer: 307 Temporary Redirect. permanentRedirect sends 308. Both preserve the request method, which matters when the redirect follows a POST from a form.
  - question: Do I need to return after calling redirect?
    answer: No. It never returns, so TypeScript treats the following code as unreachable and narrows types accordingly.
  - question: Why did my redirect stop working inside try/catch?
    answer: Because it works by throwing. Your catch caught the redirect signal and treated it as a failure. Call it outside the try, or re-throw anything with a NEXT_REDIRECT digest.
  - question: Can I redirect from a client component?
    answer: Use useRouter().push from next/navigation. redirect is for server components, server actions and route handlers.
---

`redirect()` works by **throwing**. Next catches it and sends a redirect.

```tsx
import { redirect } from 'next/navigation';

if (!session) redirect('/login');
```

Nothing after it runs.

## Example

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/auth.ts
export async function getSession() {
  return null as { user: string } | null;
}

// file: app/page.tsx
import { redirect } from 'next/navigation';
import { getSession } from './auth';

export default async function Page() {
  const session = await getSession();
  if (!session) redirect('/login');

  return <p>Welcome {session.user}</p>;
}
```

```output
[redirect to /login, status 307]
```

### Example explained

- No HTML was produced. The render stopped at the `redirect` call.
- The status is **307**, which preserves the request method.
- `session.user` below type-checks, because `redirect()` returns `never`.
- There is no `return redirect(...)` and none is needed.

On this page you will learn:

- which function sends which status
- why `try`/`catch` breaks it
- where each one may be called
- what to use in a client component

## The two functions

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/page.tsx
import { permanentRedirect } from 'next/navigation';

export default async function Page() {
  permanentRedirect('/new-home');
}
```

```output
[redirect to /new-home, status 308]
```

| Function | Status | Use for |
| --- | --- | --- |
| `redirect()` | 307 | sign-in, after a write, anything conditional |
| `permanentRedirect()` | 308 | a URL that has genuinely moved for good |

Both preserve the method, so a POST stays a POST. The older 301 and 302 codes
do not, which is why Next does not use them.

:::warning
308 is cached by browsers, sometimes forever. Use `permanentRedirect` only when
the old URL is never coming back. A mistaken 308 is very hard to undo in a
user's browser.
:::

## try/catch swallows it

This is the bug worth knowing in advance.

```tsx
// Broken: the catch eats the redirect.
try {
  await save();
  redirect('/done');
} catch {
  return <p>Could not save.</p>;
}
```

The save succeeded, the redirect threw, the catch caught it, and the user sees
"Could not save."

Two fixes:

```tsx
// 1. Redirect outside the try. Usually the right shape.
try {
  await save();
} catch {
  return <p>Could not save.</p>;
}
redirect('/done');
```

```tsx
// 2. Re-throw the signal, if the call must stay inside.
import { isRedirectError } from 'next/dist/client/components/redirect-error';

try {
  await save();
  redirect('/done');
} catch (error) {
  if (isRedirectError(error)) throw error;
  return <p>Could not save.</p>;
}
```

The first is better. Keep the `try` around the part that can fail, and nothing
else.

## Where it can be called

| Called from | Works |
| --- | --- |
| A server component | yes |
| A server action | yes |
| A route handler | yes |
| A client component | **no** — use `useRouter().push` |
| Inside a `catch` | yes, but see above |

## Why it works

The function throws an error carrying a digest that Next recognises.

```text
redirect('/login')
  ->  throw new Error with digest NEXT_REDIRECT;replace;/login;307;
  ->  Next catches it, sends a 307 to /login
```

Everything on this page follows from that:

- **Code after it is unreachable**, so its return type is `never` and
  TypeScript narrows for you.
- **`try`/`catch` intercepts it**, because it is a throw like any other.
- **It cannot work in the browser**, because there is no response to write a
  status onto.
- **It renders no HTML**, so there is nothing to see in the output but the
  redirect itself.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `redirect()` inside a `try` | the catch reports a failure | call it after the `try` |
| `return redirect(...)` | harmless, but it never returns | drop the `return` |
| `permanentRedirect` for a temporary move | browsers cache it, possibly forever | use `redirect` |
| `redirect()` in a client component | it does nothing useful | `useRouter().push` |
| Expecting the old route to refresh | a redirect clears no cache | `revalidatePath` as well |
| Code written after it | unreachable | move it above |

## Practice

<details><summary>Send a signed-out visitor to the sign-in page, and keep the error handling.</summary>

```next
// file: app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

// file: app/auth.ts
export async function getSession() {
  return null as { user: string } | null;
}

export async function getProfile() {
  throw new Error('profile service unavailable');
}

// file: app/page.tsx
import { redirect } from 'next/navigation';
import { getSession, getProfile } from './auth';

export default async function Page() {
  const session = await getSession();

  // The try wraps only the call that can fail.
  let profile: unknown = null;
  if (session) {
    try {
      profile = await getProfile();
    } catch {
      profile = null;
    }
  }

  // Outside the try, so the catch above cannot swallow it.
  if (!session) redirect('/login');

  return <p>{profile ? 'Loaded' : 'Profile unavailable'}</p>;
}
```

```output
[redirect to /login, status 307]
```

The `try` covers `getProfile` and nothing else, so the redirect cannot be
caught by it. That ordering is the whole lesson.

</details>

:::keypoints
- `redirect()` throws; Next catches it and sends a **307**.
- `permanentRedirect()` sends a **308**, which browsers cache.
- Both preserve the request method, unlike 301 and 302.
- Code after the call is unreachable, and its type is `never`.
- A `try`/`catch` around it will swallow the redirect.
- Client components use `useRouter().push` instead.
:::
