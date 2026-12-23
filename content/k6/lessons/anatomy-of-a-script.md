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
    answer: Because the init stage runs once per virtual user, not once per test. Twenty VUs means twenty executions of the module body.
  - question: How do I share data between setup and the VU function?
    answer: Return it from setup. Whatever setup returns is passed as the first argument to the default function and to teardown — it is the only supported channel.
  - question: Can I open a file inside the default function?
    answer: No. File access is only available in the init stage. That restriction is deliberate: a file read per iteration would measure your disk rather than the service.
  - question: Does teardown run if a threshold fails?
    answer: Yes. It runs after the test regardless of the verdict, which is what makes it usable for cleaning up data the test created.
---

Four stages, each running a different number of times. Getting a line into
the wrong one is the most common structural bug in a k6 script, and it is
usually silent.

```text
1. init       once PER VIRTUAL USER    imports, file reads, shared data
2. setup      once for the whole test  log in, seed data, fetch a token
3. default    once per ITERATION       the actual requests
4. teardown   once for the whole test  clean up what the test created
```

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

Read the log lines against the stage table. `setup` and `teardown` appear
once each — and `init` appears **six times, for a two-VU test**.

That is the surprise, and the exact number is worth not memorising. k6 builds
an init context for each VU, and additional ones for running `setup` and
`teardown` and for its own instantiation. The count depends on the execution
mode, so the lesson is not "init runs N times" but:

```text
Never assume the module body runs once.
```

The top level of the file is not "program start" — it is "context
construction", and it happens as often as k6 needs a context.

## Why init runs per VU

Each virtual user gets its own JavaScript context, and the module body is how
that context is built. That is what makes a VU cheap to create and isolated
from its siblings — and it means anything expensive at the top level is paid
for once per VU rather than once per test.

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

`__VU` is how a virtual user knows which one it is, and it is 1-based — the
`- 1` when indexing an array is a real off-by-one that silently skips the
first element if you forget it.

For data too big to copy per VU, k6 has `SharedArray`, which loads once and
is shared read-only across every VU. A 50 MB CSV loaded at the top level of a
100-VU test is 5 GB; the same file in a `SharedArray` is 50 MB.

## setup is the only channel into the test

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

One login, four authenticated iterations. Twelve checks, all passing.

Two rules about that returned value, both of which bite:

**It must be JSON-serialisable.** k6 serialises it to hand to each VU, so a
function, a class instance or anything with a circular reference will not
survive. Plain objects, arrays, strings and numbers only.

**It is a copy, not a reference.** Mutating `data` inside the default
function changes nothing for anybody else, including the next iteration of
the same VU. There is no shared mutable state between VUs in k6, by design.

## Where the authentication call does not belong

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

Three iterations and **six requests**. Half the traffic in this test is
authentication the real users would not be sending on every action, and the
latency figures are blended across two very different endpoints.

Compare that with the `setup` version above: four iterations, five requests —
one login plus four real ones. The difference is the whole reason `setup`
exists.

## Why it works

The four stages exist because a load test has four genuinely different kinds
of work, and conflating them produces a test that measures the wrong thing.

**Init is per-VU because a VU is a JavaScript context.** k6 creates thousands
of these, and each needs its own module instances, its own closures and its
own variables. Running the module body is how that context comes into
existence — so "once per VU" is not a policy, it is what constructing a VU
means.

**Setup is once because some work is not part of the load.** Creating a test
user, seeding a database, obtaining a token: the service has to do these, but
they are not the traffic under test. Running them per iteration would put
your own fixture work into the measurement, which is the mistake the last
example shows.

**The default function is the unit of measurement.** k6 counts iterations,
times them, and reports `iteration_duration` — so whatever you put in it
defines what one "unit of user activity" means in your results. Two requests
in there means one iteration is two requests, and every per-iteration figure
is about that pair rather than either one.

**Teardown runs regardless of the verdict**, because cleanup that only
happened on success would leave the worst runs to clean up by hand.

The file-access restriction follows from all of this. `open()` works only in
init, because a file read inside an iteration would appear in the timings as
if it were the service's latency — and a load test that is secretly measuring
your disk is worse than no load test.

## Common mistakes

**Expecting the module body to run once.** It runs once per VU.

**Logging in inside the default function.** Doubles the request count and
blends the latencies.

**Returning something unserialisable from setup.** Functions and class
instances do not survive.

**Mutating the setup data expecting it to persist.** Each VU has a copy.

**Forgetting `__VU` is 1-based.** Indexing an array with it skips element
zero.

**Loading a large file at the top level.** Multiplied by every VU. Use
`SharedArray`.

## Practice

<details><summary>Write a script that authenticates once, exercises two endpoints per iteration, and proves the setup data reached every virtual user.</summary>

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

Six iterations, three VUs, twenty-four checks, and **thirteen requests** —
one login plus twelve real ones. That arithmetic is the thing to check: if
`http_reqs` had been 18, the login would have leaked into the iteration.

Three details worth copying:

```text
throw in setup        a failed login stops the test instead of producing
                      a hundred confusing 401s
__ITER % data.users   cycles through users deterministically, so the
                      request mix is reproducible rather than random
data.users            the count lives in setup's return value, so the
                      script has one source of truth for it
```

The `throw` is the part people leave out. Without it, a setup failure returns
`{token: undefined}`, every iteration sends `Bearer undefined`, and the
summary reports a service returning 401s — which looks like a finding about
the service rather than a bug in the test. Failing in setup costs one clear
error message instead.

`__ITER` is the iteration counter within a VU, and unlike `__VU` it is
0-based. The two differing is an inconsistency worth remembering rather than
rediscovering.

</details>
