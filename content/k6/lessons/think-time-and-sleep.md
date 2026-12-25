---
title: Think time and sleep
description: What sleep() does, why a test without it measures your own loop instead of your users, and the one metric that it makes look much worse than it is.
kind: lesson
track: k6
block: B · The load model
order: 7
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-23
answer: sleep(n) pauses one virtual user for n seconds. It stands in for the time a real person spends reading or typing. Without it, each VU fires requests back to back, which no real user does.
faq:
  - question: Is sleep() required?
    answer: No, and that is the problem. A script without it still runs, but each VU sends requests back to back. The throughput you measure is then much higher than real traffic would ever produce.
  - question: Does sleep() count towards http_req_duration?
    answer: No. http_req_duration covers the request only. sleep() goes into iteration_duration, so that metric looks alarming on a realistic script even when nothing is wrong.
  - question: Should I randomise think time?
    answer: Usually yes. If every VU sleeps the same amount, they all wake at the same moment and the load arrives in pulses. Real users are not in step with each other.
  - question: Does sleep() reduce the load an arrival-rate executor applies?
    answer: No. It uses up more VUs instead, and the request rate stays the same. Under a VU-based executor it does reduce the load.
---

`sleep(n)` pauses **one virtual user** for `n` seconds.

That is the whole feature. Use it to stand in for the time a real person
spends reading a page or filling in a form.

On this page you will learn:

- what think time stands in for, and what it costs to leave out
- which metric `sleep()` inflates and which it leaves alone
- why sleeping does not slow an arrival-rate test down
- why identical think time is worse than randomised think time

## Example

:::syntax
```k6
import { sleep } from 'k6';

sleep(0.3);                    // a fixed pause, in SECONDS
sleep(1 + Math.random() * 3);  // between 1 and 4 seconds
```

Seconds, not milliseconds, and it pauses only the virtual user that calls it.
:::

```k6
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    browsing: {
      executor: 'per-vu-iterations',
      vus: 2,
      iterations: 2,
    },
  },
};

export default function () {
  const list = http.get(`${__ENV.BASE}/users`);
  check(list, { 'list is 200': (r) => r.status === 200 });

  // The user reads the list before clicking anything.
  sleep(0.3);

  const one = http.get(`${__ENV.BASE}/users/1`);
  check(one, { 'detail is 200': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 8 <rate>/s
    checks_succeeded...: 100.00% 8 out of 8
    checks_failed......: 0.00% 0 out of 8

    ✓ list is 200
    ✓ detail is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 8
    http_reqs......................: 8 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 4 <rate>/s

    NETWORK
    data_received..................: 2.0 kB <rate>
    data_sent......................: 616 B <rate>
```

4 iterations. 8 requests. 8 checks.

## Why sleep matters

A VU with no sleep sends its next request the moment the last one answers.
Nobody browses like that.

```text
no sleep     request -> response -> request -> response -> ...
with sleep   request -> response -> wait 30s -> request -> ...
```

Leaving sleep out changes the numbers a lot:

| Setup | Requests per second |
| --- | --- |
| 50 VUs, no sleep, 100 ms responses | about 500 |
| 50 VUs, 30 second think time | about 1.6 |

Same 50 VUs. **300 times the load.**

So "we tested 50 users and it was fine" means nothing on its own. You have to
say whether those users were thinking.

:::warning
This is the single biggest source of load tests that are secretly far harsher
than production. A VU count without a think time attached is not a traffic
description, and the two readings differ by orders of magnitude.
:::

## The metric it inflates

```text
http_req_duration    the request only.        sleep is NOT counted here.
iteration_duration   the whole function.      sleep IS counted here.
```

Add `sleep(30)` and `iteration_duration` jumps to about 30 seconds. That looks
like a broken service. It is just your own pause.

**Read `http_req_duration` for latency.** Use `iteration_duration` to work out
how long a VU is busy, not how fast the site feels.

| Metric | Covers | Includes `sleep()`? | Read it to answer |
| --- | --- | --- | --- |
| `http_req_duration` | one request, first byte sent to last byte received | no | how fast is the service? |
| `http_req_waiting` | time to first byte — the server's own thinking | no | is it the server or the transfer? |
| `iteration_duration` | one whole run of the default function | **yes** | how long does one VU hold a slot? |
| `group_duration` | one `group()` block | yes, if the sleep is inside it | how long does this step of the journey take? |

:::warning
A latency threshold on `iteration_duration` is asserting your own `sleep()`
calls. It will fail every run on a realistic script, and the fix people reach
for is removing the think time — which breaks the model instead of the gate.
:::

## Sleep with an arrival-rate executor

This part surprises people.

```k6
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    steady: {
      executor: 'constant-arrival-rate',
      rate: 15,
      timeUnit: '1s',
      // Off the arrival boundary, so the count is reproducible.
      duration: '1.03s',
      // Each iteration now occupies a VU for ~0.5s rather than ~0.002s,
      // so sustaining 15/s needs far more VUs. Allocate for that.
      preAllocatedVUs: 20,
      maxVUs: 40,
    },
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(0.5);
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 16 <rate>/s
    checks_succeeded...: 100.00% 16 out of 16
    checks_failed......: 0.00% 0 out of 16

    ✓ status is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 16
    http_reqs......................: 16 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 16 <rate>/s
    vus............................: <vus>
    vus_max........................: 20 min=20 max=20

    NETWORK
    data_received..................: 4.7 kB <rate>
    data_sent......................: 1.2 kB <rate>
```

16 iterations — the same as without any sleep.

The half second did not reduce the load at all. An arrival-rate executor
starts iterations on a clock, so a sleeping VU is just a busy VU. The sleep
costs you **VUs, not requests**.

| Executor | Effect of adding sleep |
| --- | --- |
| `constant-vus` | fewer requests per second |
| `constant-arrival-rate` | same rate, more VUs used |

So if someone says "we added think time and the load dropped", they are using
a VU-based executor.

:::note
Nothing is wrong in either case. They are answering different questions: one
asks what a fixed set of clients produces, the other what it costs to serve a
fixed arrival rate.
:::

## Randomised think time

```k6
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    browsing: {
      executor: 'constant-vus',
      vus: 5,
      duration: '10s',
    },
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'status is 200': (r) => r.status === 200 });

  // Between 1 and 4 seconds, so VUs drift out of step with each other.
  sleep(1 + Math.random() * 3);
}
```

If every VU sleeps exactly 3 seconds, they all wake together. Your load then
arrives in bursts instead of a steady stream.

A service that handles a smooth 15 requests per second may fall over when 45
arrive at once.

Think time is a property of the journey, not a constant to copy:

| Journey | Realistic think time |
| --- | --- |
| Reading an article | tens of seconds |
| Browsing a catalogue | a few seconds per page |
| Filling in a checkout form | a few seconds per field group |
| A mobile app polling in the background | fixed interval, no variance |
| A server-to-server API client | none at all |

:::tip
Randomise around the figure rather than replacing it. `sleep(1 + Math.random()
* 3)` keeps an average near 2.5 seconds while scattering the arrivals, which
is what real users do.
:::

> **No output block here.** This test is time-based and random, so the
> iteration count changes every run. There is no fixed number to show you.

## Why it works

`sleep()` pauses one VU and nothing else. Other VUs keep going.

Everything above follows from one formula:

```text
VUs needed = arrival rate x how long one iteration takes
```

Read it left to right and you get the VU-based case. You have a fixed number
of VUs, so a longer iteration means fewer requests per second.

Read it right to left and you get the arrival-rate case. The rate is fixed, so
a longer iteration means more VUs.

It also tells you what to pre-allocate:

```text
15 requests/second x 0.5s sleep = about 8 VUs, just for the sleeping
```

Add the request time, then add some headroom. That is why the example above
allocates 20 and allows up to 40.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No sleep at all, then calling the VU count a user count | 50 VUs apply the traffic of thousands of real users | add think time, and quote throughput rather than VU count |
| Reading `iteration_duration` as latency | the figure looks alarming because it contains your own pauses | read `http_req_duration`; `iteration_duration` tells you how long a VU is held |
| Gating a threshold on `iteration_duration` | it fails every run on a realistic script | put latency gates on `http_req_duration` |
| The same sleep for every VU | VUs wake in step and the load arrives in pulses | randomise around the figure, e.g. `sleep(1 + Math.random() * 3)` |
| Sleeping between assets a browser fetches in parallel | the model is slower than any real client | pause between *pages*, not between the requests within one |
| Expecting sleep to lower an arrival rate | the rate holds and the VU pool drains instead | sleep reduces load only under a VU-based executor |
| Copying think time from another team | an article's 30 seconds gets applied to an API client | derive it from the journey being modelled |
| A trailing sleep after the last request | `iteration_duration` grows while nothing extra is modelled | end the iteration at the last request |

## Practice

<details><summary>Model a user who lands, reads, opens a result, reads again, and leaves.</summary>

```k6
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    session: {
      executor: 'constant-arrival-rate',
      // 10 sessions start every second, whatever the service is doing.
      rate: 10,
      timeUnit: '1s',
      duration: '1.03s',
      // Little's law: each iteration holds a VU for ~0.45s of sleep plus
      // request time, so 10/s needs ~5 VUs steady-state. Allocate 15 and
      // permit 30, so a latency spike shows up as slower responses rather
      // than as dropped iterations that look like a service fault.
      preAllocatedVUs: 15,
      maxVUs: 30,
    },
  },
  thresholds: {
    http_req_failed: ['rate==0.0'],
    checks: ['rate==1.0'],
    // Proves the rate asked for was the rate delivered.
    dropped_iterations: ['count==0'],
    // Latency of the REQUESTS, not of the iterations. An iteration here
    // lasts about half a second by design, so a threshold on
    // iteration_duration would be asserting the sleep.
    http_req_duration: ['p(95)<500'],
  },
};

export default function () {
  // Land on the listing.
  const list = http.get(`${__ENV.BASE}/users`);
  check(list, { 'listing is 200': (r) => r.status === 200 });

  // Read it. The longest pause in the session, because reading is.
  sleep(0.25);

  // Open one result.
  const detail = http.get(`${__ENV.BASE}/users/2`);
  check(detail, { 'detail is 200': (r) => r.status === 200 });

  // Read that too, then leave. No trailing sleep: the session ends here,
  // and a pause after the last request only inflates iteration_duration
  // without modelling anything.
  sleep(0.2);
}
```

```output
█ THRESHOLDS

    checks
    ✓ 'rate==1.0' rate=100.00%

    dropped_iterations
    ✓ 'count==0' count=0

    http_req_duration
    ✓ 'p(95)<500' p(95)=<t>

    http_req_failed
    ✓ 'rate==0.0' rate=0.00%


  █ TOTAL RESULTS

    checks_total.......: 22 <rate>/s
    checks_succeeded...: 100.00% 22 out of 22
    checks_failed......: 0.00% 0 out of 22

    ✓ listing is 200
    ✓ detail is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 22
    http_reqs......................: 22 <rate>/s

    EXECUTION
    dropped_iterations.............: 0 <rate>/s
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 11 <rate>/s
    vus............................: <vus>
    vus_max........................: 15 min=15 max=15

    NETWORK
    data_received..................: 5.4 kB <rate>
    data_sent......................: 1.7 kB <rate>
```

11 sessions, 22 requests, 22 checks, 4 green thresholds.

Three choices make this work:

- **Gate on `http_req_duration`, not `iteration_duration`.** Half of each
  iteration is sleep you wrote on purpose, so gating on it would fail every
  run.
- **Size the VU pool from the formula.** 10/s x 0.45s is about 5, so 15
  allocated and 30 allowed gives room to spare.
- **No sleep after the last request.** The session is over. A pause there
  only inflates a metric.

</details>

:::keypoints
- `sleep(n)` pauses one virtual user for `n` **seconds** and affects nobody else.
- Without think time, 50 VUs can apply hundreds of times the load of 50 people.
- `sleep()` is excluded from `http_req_duration` and included in `iteration_duration` — gate on the former.
- Under a VU executor, sleeping lowers throughput. Under an arrival-rate executor, it spends VUs and the rate holds.
- Identical think time makes VUs wake in step and arrive in bursts. Randomise around the figure.
- `VUs needed = arrival rate × iteration duration` sizes `preAllocatedVUs` for you.
- Think time belongs to the journey: tens of seconds for an article, zero for a server-to-server client.
:::
