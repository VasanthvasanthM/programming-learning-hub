---
title: The four stages of a k6 script
description: Init, setup, the VU function and teardown — what runs once, what runs per virtual user, and why putting a file read in the wrong place breaks the test.
kind: lesson
track: k6
block: A · The idea
order: 3
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-23
answer: A k6 script has four stages. Init runs once per virtual user, setup once for the whole test, the default function once per iteration, and teardown once at the end. Code in the wrong stage either runs thousands of times or cannot see the data it needs.
faq:
  - question: Why does my console.log at the top of the file print many times?
    answer: Because init runs once per virtual user, not once per test. Twenty VUs means the module body runs at least twenty times.
  - question: How do I share data between setup and the VU function?
    answer: Return it from setup. Whatever setup returns arrives as the first argument to the default function and to teardown. That is the only supported channel.
  - question: Can I open a file inside the default function?
    answer: No. File access only works in init. That is deliberate — a file read per iteration would measure your disk instead of the service.
  - question: Does teardown run if a threshold fails?
    answer: Yes. It runs after the test whatever the verdict, which is what makes it safe to use for cleaning up data the test created.
---

A k6 script has four stages. Each one runs a different number of times.

| Stage | Runs | Use it for |
| --- | --- | --- |
| `init` (the file body) | once **per virtual user** | imports, file reads, shared data |
| `setup()` | once for the whole test | log in, seed data, fetch a token |
| `default()` | once **per iteration** | the actual requests |
| `teardown()` | once for the whole test | clean up what the test created |

Putting a line in the wrong stage is the most common structural bug in a k6
script. It usually fails silently.

## Seeing it happen

```k6
import http from 'k6/http';
import { check } from 'k6';

// Stage 1: init. Runs once per VU — note the count in the output.
console.log('init');

export const options = { vus: 2, iterations: 4 };

export function setup() {
  // Stage 2: once for the entire test, before any VU starts.
  console.log('setup');
  return { startedBy: 'setup' };
}

export default function (data) {
  // Stage 3: once per iteration. `data` is whatever setup returned.
  const res = http.get(`${__ENV.BASE}/health`);
  check(res, { 'setup data arrived': () => data.startedBy === 'setup' });
}

export function teardown(data) {
  // Stage 4: once, after everything, pass or fail.
  console.log(`teardown saw ${data.startedBy}`);
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 4 <rate>/s
    checks_succeeded...: 100.00% 4 out of 4
    checks_failed......: 0.00% 0 out of 4

    ✓ setup data arrived

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 4
    http_reqs......................: 4 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 4 <rate>/s

    NETWORK
    data_received..................: 680 B <rate>
    data_sent......................: 308 B <rate>



level=info msg=init source=console
level=info msg=init source=console
level=info msg=init source=console
level=info msg=init source=console
level=info msg=setup source=console
level=info msg=init source=console
level=info msg="teardown saw setup" source=console
level=info msg=init source=console
```

Count the log lines. `setup` and `teardown` appear once each.

`init` appears **six times — for a two-VU test.**

Do not memorise that number. k6 builds an init context for each VU, plus more
for running `setup` and `teardown` and for starting up. The count depends on
how the test runs.

The rule to remember:

> **Never assume the top of the file runs once.**

The file body is not "program start". It is "build a context", and k6 builds
as many as it needs.

## Why init runs per VU

Every virtual user gets its own JavaScript context. Running the module body is
how that context gets built.

That is what makes a VU cheap to create and isolated from the others. It also
means anything expensive at the top of the file is paid for **once per VU**.

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = { vus: 3, iterations: 3 };

// Computed in init, so each VU gets its own copy. Fine for something small,
// a problem for anything large or slow.
const names = ['ada', 'bruno', 'chen'];

export default function () {
  // __VU is 1-based; the array is 0-based.
  const name = names[(__VU - 1) % names.length];
  const res = http.get(`${__ENV.BASE}/users/${__VU}`);
  check(res, {
    'found a user': (r) => r.status === 200,
    'name is a string': (r) => typeof r.json('name') === 'string',
    'picked a local name': () => typeof name === 'string',
  });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 9 <rate>/s
    checks_succeeded...: 100.00% 9 out of 9
    checks_failed......: 0.00% 0 out of 9

    ✓ found a user
    ✓ name is a string
    ✓ picked a local name

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 3
    http_reqs......................: 3 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 3 <rate>/s

    NETWORK
    data_received..................: 590 B <rate>
    data_sent......................: 234 B <rate>
```

`__VU` tells a virtual user which one it is. **It starts at 1, not 0.** Forget
the `- 1` when indexing an array and you silently skip the first element.

For data too big to copy per VU, use `SharedArray`. It loads once and is
shared read-only:

```text
50 MB CSV at the top level, 100 VUs   ->  5 GB
the same file in a SharedArray        ->  50 MB
```

## setup is the only way in

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = { vus: 2, iterations: 4 };

export function setup() {
  // Log in once, not once per iteration. This is the canonical use of setup.
  const res = http.post(
    `${__ENV.BASE}/login`,
    JSON.stringify({ username: 'ada', password: 'secret' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  return { token: res.json('token'), status: res.status };
}

export default function (data) {
  const res = http.get(`${__ENV.BASE}/users`, {
    headers: { Authorization: `Bearer ${data.token}` },
  });
  check(res, {
    'login succeeded in setup': () => data.status === 200,
    'token was passed through': () => data.token === 'test-token-abc123',
    'request with token is 200': (r) => r.status === 200,
  });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 12 <rate>/s
    checks_succeeded...: 100.00% 12 out of 12
    checks_failed......: 0.00% 0 out of 12

    ✓ login succeeded in setup
    ✓ token was passed through
    ✓ request with token is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 5
    http_reqs......................: 5 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 4 <rate>/s

    NETWORK
    data_received..................: 1.4 kB <rate>
    data_sent......................: 635 B <rate>
```

One login, four authenticated iterations.

Two rules about what `setup` returns, and both of them bite:

**It must be JSON-serialisable.** k6 serialises it to hand to each VU. A
function, a class instance or a circular reference will not survive. Use plain
objects, arrays, strings and numbers.

**Each VU gets a copy, not a reference.** Changing `data` inside the default
function changes nothing for anyone else — not even the next iteration of the
same VU. k6 has no shared mutable state between VUs, by design.

## Where the login does not belong

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = { vus: 1, iterations: 3 };

export default function () {
  // WRONG: logging in inside the iteration. Every iteration now measures
  // two requests, and half the reported load is your own auth traffic.
  const login = http.post(
    `${__ENV.BASE}/login`,
    JSON.stringify({ username: 'ada', password: 'secret' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  const res = http.get(`${__ENV.BASE}/users`, {
    headers: { Authorization: `Bearer ${login.json('token')}` },
  });
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 3 <rate>/s
    checks_succeeded...: 100.00% 3 out of 3
    checks_failed......: 0.00% 0 out of 3

    ✓ status is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 6
    http_reqs......................: 6 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 3 <rate>/s

    NETWORK
    data_received..................: 1.4 kB <rate>
    data_sent......................: 852 B <rate>
```

Three iterations, **six requests**.

Half the traffic in this test is logging in. Real users do not re-authenticate
on every click, and the latency figures now blend two very different
endpoints.

Compare the `setup` version above: four iterations, five requests. One login
plus four real ones. That difference is the whole reason `setup` exists.

## Why it works

A load test has four genuinely different kinds of work. Mixing them up gives
you a test that measures the wrong thing.

**Init is per-VU because a VU *is* a JavaScript context.** k6 makes thousands
of them, and each needs its own variables and closures. Running the module
body is how one comes into existence. So "once per VU" is not a rule k6 chose;
it is what building a VU means.

**Setup is once because some work is not part of the load.** Creating a test
user or fetching a token is something the service does, but it is not the
traffic you are testing. Doing it per iteration puts your own setup work into
the measurement.

**The default function is the unit of measurement.** k6 counts iterations and
times them. So whatever you put in it defines what "one unit of user activity"
means in your results. Two requests in there means every per-iteration number
is about that pair, not about either request.

**Teardown runs win or lose**, because cleanup that only happened on success
would leave the worst runs to be tidied up by hand.

The file-access rule follows from all of this. `open()` works only in init,
because a file read inside an iteration would show up in the timings as if it
were the service being slow. A load test that is secretly measuring your disk
is worse than no load test.

## Common mistakes

- **Expecting the file body to run once.** It runs once per VU, at least.
- **Logging in inside the default function.** Doubles the requests and blends
  the latencies.
- **Returning a function or class from setup.** It will not survive
  serialisation.
- **Changing the setup data expecting it to stick.** Every VU has its own copy.
- **Forgetting `__VU` starts at 1.** Indexing an array with it skips element
  zero.
- **Loading a big file at the top level.** Multiplied by every VU. Use
  `SharedArray`.

## Practice

<details><summary>Authenticate once, hit two endpoints per iteration, and prove the setup data reached every virtual user.</summary>

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = { vus: 3, iterations: 6 };

export function setup() {
  const res = http.post(
    `${__ENV.BASE}/login`,
    JSON.stringify({ username: 'ada', password: 'secret' }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  // Fail loudly here rather than letting every iteration fail confusingly.
  // An unauthenticated test that reports 401s as "the service is broken" has
  // wasted everybody's afternoon before.
  if (res.status !== 200) {
    throw new Error(`setup could not log in: ${res.status}`);
  }

  return { token: res.json('token'), users: 3 };
}

export default function (data) {
  const headers = { Authorization: `Bearer ${data.token}` };

  const list = http.get(`${__ENV.BASE}/users`, { headers });
  const one = http.get(`${__ENV.BASE}/users/${(__ITER % data.users) + 1}`, { headers });

  check(list, {
    'list is 200': (r) => r.status === 200,
    'list has all users': (r) => r.json('users').length === data.users,
  });
  check(one, {
    'single user is 200': (r) => r.status === 200,
    'single user has an id': (r) => typeof r.json('id') === 'number',
  });
}

export function teardown(data) {
  console.log(`teardown: token was ${data.token.length} characters`);
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 24 <rate>/s
    checks_succeeded...: 100.00% 24 out of 24
    checks_failed......: 0.00% 0 out of 24

    ✓ list is 200
    ✓ list has all users
    ✓ single user is 200
    ✓ single user has an id

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 13
    http_reqs......................: 13 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 6 <rate>/s

    NETWORK
    data_received..................: 3.1 kB <rate>
    data_sent......................: 1.6 kB <rate>



level=info msg="teardown: token was 17 characters" source=console
```

Six iterations, three VUs, twenty-four checks, **thirteen requests**.

Check that arithmetic: one login plus twelve real requests. If `http_reqs` had
said 18, the login would have leaked into the iteration.

Three details worth copying:

| Detail | Why |
| --- | --- |
| `throw` in setup | a failed login stops the test instead of producing a hundred confusing 401s |
| `__ITER % data.users` | cycles through users predictably, so the request mix is reproducible |
| `data.users` | the count lives in setup's return value, so there is one source of truth |

The `throw` is the part people leave out. Without it, setup returns
`{token: undefined}`, every iteration sends `Bearer undefined`, and the summary
shows a service returning 401s. That looks like a finding about the service
rather than a bug in your test.

One more inconsistency to remember: `__ITER` counts iterations within a VU and
**starts at 0**, while `__VU` starts at 1.

</details>
