---
title: Fetching data
description: The three states every request has, why you need a cleanup flag, and the race that shows a stale result when two requests finish out of order.
kind: lesson
track: react
block: D · Data and structure
order: 17
runtime: react
version: React 19.3.1
tested: yes
reviewed: 2026-12-25
answer: Every request has three states — loading, loaded and failed — and your component has to render all three. Fetch in an effect, and always clean up, or a slow response from an old render will overwrite a newer one.
faq:
  - question: Where should I fetch data?
    answer: In an effect, or in a framework's own loader. Not during render, because render must be pure and may run twice.
  - question: Why do I need a cleanup function on a fetch?
    answer: Because the component may re-render or be removed before the response arrives. Without cleanup an old response can overwrite newer data.
  - question: What are the three states?
    answer: Loading, loaded, and failed. Code that only handles the first two shows a blank screen when the request fails.
  - question: Why did my effect fetch twice?
    answer: StrictMode mounts, unmounts and remounts in development. If your cleanup is correct, the second response is ignored and nothing is wrong.
  - question: Should I write this by hand in a real app?
    answer: Usually not. Use a data library or your framework's loader. Knowing what they do is how you can tell when they are not doing it.
---

Every request your component makes has three possible states:

- **loading** — it has been sent, nothing back yet
- **loaded** — you have data
- **failed** — it went wrong

All three end up on screen. Code that forgets the third shows a blank box.

:::syntax
```javascript
useEffect(() => {
  let ignore = false;
  load().then((data) => { if (!ignore) setData(data); });
  return () => { ignore = true; };
}, [id]);
```

Fetch in an effect. Set a flag in the cleanup. Check it before setting state.
:::

On this page you will learn:

- how the three states sequence in a real browser
- why a cleanup flag is not optional
- what a stale response looks like when you skip it
- why fetching during render is wrong

## The three states

```react-dom states.tsx
import { useEffect, useState } from 'react';

type User = { name: string };

// Stands in for a request. A promise is a promise.
function load(id: number): Promise<User> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (id === 0) reject(new Error('no such user'));
      else resolve({ name: 'Ada' });
    }, 5);
  });
}

export default function Profile() {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;
    load(1)
      .then((result) => {
        if (!ignore) setUser(result);
      })
      .catch((reason: unknown) => {
        if (!ignore) setError(reason instanceof Error ? reason.message : 'failed');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  if (loading) return <span>loading</span>;
  if (error) return <span>error: {error}</span>;
  return <span>hello {user?.name}</span>;
}

export const steps = [{ wait: 60 }];
```

```output
mount: loading
after waiting 60ms: hello Ada
```

Two states, in order: `loading`, then the data. The component rendered both,
because both really happen.

And the failing case, which is the same component asking for user `0`:

```react-dom failed.tsx
import { useEffect, useState } from 'react';

type User = { name: string };

function load(id: number): Promise<User> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (id === 0) reject(new Error('no such user'));
      else resolve({ name: 'Ada' });
    }, 5);
  });
}

export default function Profile() {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;
    load(0)
      .then((result) => {
        if (!ignore) setUser(result);
      })
      .catch((reason: unknown) => {
        if (!ignore) setError(reason instanceof Error ? reason.message : 'failed');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  if (loading) return <span>loading</span>;
  if (error) return <span>error: {error}</span>;
  return <span>hello {user?.name}</span>;
}

export const steps = [{ wait: 60 }];
```

```output
mount: loading
after waiting 60ms: error: no such user
```

| State | What to render | Forgetting it gives you |
| --- | --- | --- |
| loading | A spinner or skeleton | A blank flash, then a jump |
| loaded | The data | — |
| failed | A message and a retry | A blank box and no explanation |
| empty result | "Nothing found" | A list that looks broken |

:::tip
Treat "loaded but empty" as a fourth state. An empty array is a successful
response and usually needs its own message.
:::

## The race

Here is why the cleanup flag matters. Two requests, the first slower than the
second.

```react-dom race.tsx
import { useEffect, useState } from 'react';

// Request 1 takes 40ms, request 2 takes 5ms. The slow one was asked first.
function load(id: number): Promise<string> {
  const delay = id === 1 ? 40 : 5;
  return new Promise((resolve) => setTimeout(() => resolve('user ' + id), delay));
}

export default function Profile() {
  const [id, setId] = useState(1);
  const [name, setName] = useState('nothing yet');

  useEffect(() => {
    // NO cleanup. Every response sets state, whenever it arrives.
    load(id).then((result) => setName(result));
  }, [id]);

  return (
    <div>
      <span>showing {name}</span>
      <button id="next" onClick={() => setId(2)}>
        next
      </button>
    </div>
  );
}

export const steps = [{ click: '#next' }, { wait: 100 }];
```

```output
mount: showing nothing yetnext
click #next: showing nothing yetnext
after waiting 100ms: showing user 1next
```

Read the last line. The component is showing **user 1** — the one that was
asked for first and cancelled by clicking.

The sequence: ask for 1, click to ask for 2, 2 arrives quickly and renders,
then 1 finally arrives and overwrites it. The screen now shows data nobody
asked for.

Add the flag and the stale response is ignored:

```react-dom race-fixed.tsx
import { useEffect, useState } from 'react';

function load(id: number): Promise<string> {
  const delay = id === 1 ? 40 : 5;
  return new Promise((resolve) => setTimeout(() => resolve('user ' + id), delay));
}

export default function Profile() {
  const [id, setId] = useState(1);
  const [name, setName] = useState('nothing yet');

  useEffect(() => {
    let ignore = false;
    load(id).then((result) => {
      // The old effect's cleanup has already set ignore = true.
      if (!ignore) setName(result);
    });
    return () => {
      ignore = true;
    };
  }, [id]);

  return (
    <div>
      <span>showing {name}</span>
      <button id="next" onClick={() => setId(2)}>
        next
      </button>
    </div>
  );
}

export const steps = [{ click: '#next' }, { wait: 100 }];
```

```output
mount: showing nothing yetnext
click #next: showing nothing yetnext
after waiting 100ms: showing user 2next
```

Same timings, same clicks, and now it ends on **user 2**.

:::warning
This bug is invisible on a fast connection and obvious to users on a slow one.
It is also invisible in development if you only ever click once. The flag costs
three lines.
:::

## Do not fetch during render

```react-dom during-render.tsx
import { useState } from 'react';

const calls = { started: 0 };

function load(): Promise<string> {
  calls.started += 1;
  console.log('request started', calls.started);
  return new Promise((resolve) => setTimeout(() => resolve('done'), 5));
}

export default function Bad() {
  const [count, setCount] = useState(0);

  // Called during render. Runs on every render, twice in development.
  load();

  return (
    <button id="inc" onClick={() => setCount(count + 1)}>
      count {count}
    </button>
  );
}

export const clicks = ['#inc', '#inc'];
```

```output
mount: count 0
click #inc: count 1
click #inc: count 2
--- console ---
request started 1
request started 2
request started 3
request started 4
request started 5
request started 6
```

Six requests for two clicks. Render is not a place to start work — React calls
it whenever it likes, and twice in development.

## Why it works

An effect runs after the screen is updated, which is exactly when starting a
request is safe. The render itself stays pure, so React can call it twice
without sending two requests you did not intend.

The cleanup flag works because of the order React guarantees. When `id`
changes, React runs the **previous** effect's cleanup before the new effect.
So by the time the slow response from the old request arrives, that closure's
`ignore` is already `true`, and it refuses to set state.

Each effect run gets its own `ignore` variable, captured in its own closure.
That is the whole trick: not a shared flag, but one per request, and the
cleanup is the only thing that can set it.

`AbortController` does the same job one level lower by cancelling the request
itself rather than ignoring its answer. Prefer it with real `fetch`, because it
also stops the network work. The flag is what you need when the thing you are
waiting on cannot be cancelled.

## Common mistakes

- **No cleanup.** A slow old response overwrites a new one.
- **Forgetting the failed state.** A blank box with no explanation.
- **Treating an empty result as an error.** It is a success with nothing in it.
- **Fetching during render.** Runs on every render, twice in development.
- **Leaving `loading` true after a failure.** Use `finally`, or set it in both
  branches.
- **Fighting StrictMode's double fetch.** If cleanup is right, the second
  response is ignored and there is no bug to fix.

:::keypoints
- Three states, and all three get rendered.
- Fetch in an effect, never during render.
- Every effect run needs its own `ignore` flag, set by its own cleanup.
- Without it, the slowest response wins rather than the newest.
:::

## Practice

<details><summary>This component has a cleanup and still shows the wrong user. Why?</summary>

```react-dom shared-flag.tsx
import { useEffect, useState } from 'react';

function load(id: number): Promise<string> {
  const delay = id === 1 ? 40 : 5;
  return new Promise((resolve) => setTimeout(() => resolve('user ' + id), delay));
}

// One flag, shared by every effect run.
let ignore = false;

export default function Profile() {
  const [id, setId] = useState(1);
  const [name, setName] = useState('nothing yet');

  useEffect(() => {
    ignore = false;
    load(id).then((result) => {
      if (!ignore) setName(result);
    });
    return () => {
      ignore = true;
    };
  }, [id]);

  return (
    <div>
      <span>showing {name}</span>
      <button id="next" onClick={() => setId(2)}>
        next
      </button>
    </div>
  );
}

export const steps = [{ click: '#next' }, { wait: 100 }];
```

```output
mount: showing nothing yetnext
click #next: showing nothing yetnext
after waiting 100ms: showing user 1next
```

It ends on **user 1** again, exactly like the version with no cleanup at all.

The flag is a module variable, so there is only one of it. The sequence:

1. Effect for id 1 runs, sets `ignore = false`, starts the slow request.
2. Click. Cleanup runs and sets `ignore = true`.
3. Effect for id 2 runs and immediately sets `ignore = false` again.
4. Request 2 arrives, renders user 2.
5. Request 1 arrives. `ignore` is `false`, so it sets state and wins.

Step 3 undid step 2. The flag has to be **inside** the effect, so each run has
its own:

```react-dom shared-flag-fixed.tsx
import { useEffect, useState } from 'react';

function load(id: number): Promise<string> {
  const delay = id === 1 ? 40 : 5;
  return new Promise((resolve) => setTimeout(() => resolve('user ' + id), delay));
}

export default function Profile() {
  const [id, setId] = useState(1);
  const [name, setName] = useState('nothing yet');

  useEffect(() => {
    // Declared here, so every run has its own.
    let ignore = false;
    load(id).then((result) => {
      if (!ignore) setName(result);
    });
    return () => {
      ignore = true;
    };
  }, [id]);

  return (
    <div>
      <span>showing {name}</span>
      <button id="next" onClick={() => setId(2)}>
        next
      </button>
    </div>
  );
}

export const steps = [{ click: '#next' }, { wait: 100 }];
```

```output
mount: showing nothing yetnext
click #next: showing nothing yetnext
after waiting 100ms: showing user 2next
```

`let ignore` inside the effect is not a style choice. It is what makes the flag
belong to one request.

</details>
