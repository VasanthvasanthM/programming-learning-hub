---
title: Think time and sleep
description: What sleep() actually does to a VU, why a test without it measures your loop rather than your users, and the metric it quietly inflates.
kind: lesson
track: k6
block: B · The load model
order: 7
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-23
answer: sleep() pauses one VU for a number of seconds. It models the gap between a real user's actions, and leaving it out turns a load test into a measurement of how fast your own loop can send requests.
faq:
  - question: Is sleep() required?
    answer: No, and that is the problem. A script without it is valid and runs, but each VU sends requests back to back, which no real user does. The result is a throughput number that no amount of real traffic would ever produce.
  - question: Does sleep() count towards http_req_duration?
    answer: No. http_req_duration covers the request only. sleep() lands in iteration_duration, which is why that metric looks alarming on a script with realistic think time and should not be read as latency.
  - question: Should I randomise think time?
    answer: Usually yes, because identical sleeps put every VU in lockstep and produce a synchronised burst that real traffic does not have. The cost is that your iteration counts stop being reproducible.
  - question: Does sleep() reduce the load an arrival-rate executor applies?
    answer: No. An arrival-rate executor starts iterations on a schedule, so sleep consumes more VUs rather than lowering the rate. Under a VU-based executor it does reduce throughput, roughly in proportion to the time added.
---

`sleep(n)` pauses **one VU** for `n` seconds. That is the whole API, and it is
the most consequential line most load tests do not contain.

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

Four iterations, eight requests, eight checks — and roughly a second of the
run spent deliberately doing nothing.

## What a test without sleep measures

```text
no sleep     VU: request -> response -> request -> response -> ...
             gap between a VU's requests = your service's latency

with sleep   VU: request -> response -> wait 30s -> request -> ...
             gap between a VU's requests = how real people behave
```

A VU with no think time is not a user. It is a benchmark harness, and the
throughput it produces is a fact about your loop rather than about your
traffic.

The consequence is a sizing error, and it runs in the direction that hurts:

```text
50 VUs, no sleep, 100 ms responses   ->   500 requests/second
50 VUs, 30s think time               ->   about 1.6 requests/second

The same 50 VUs. A factor of 300.
```

So "we tested with 50 concurrent users and it held up" means nothing until
somebody says whether those users were thinking. Fifty hammering VUs may
represent fifteen thousand real sessions — or your 50-VU test may be
reproducing the load of fifty people and you have concluded your service
handles 50 users when it handles far more.

## The metric it inflates

```text
http_req_duration    the request only.          sleep is NOT in here.
iteration_duration   the whole function body.   sleep IS in here.
```

This catches people on their first realistic script. Add `sleep(30)` to model
a reading pause and `iteration_duration` jumps to thirty-odd seconds, which
looks like catastrophic latency in a dashboard and is in fact the pause you
asked for.

Read `http_req_duration` for latency. `iteration_duration` is useful for
capacity arithmetic — it tells you how long a VU is occupied, which is what
decides how many VUs a given arrival rate needs — but it is not a user-facing
number.

## Sleep under an arrival-rate executor

Here is the part that is genuinely counterintuitive, and it is the reason the
previous lesson's distinction matters.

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

**Sixteen iterations — exactly as many as the same scenario without any sleep
at all.** The half-second pause did not reduce the load by one request.

That is the defining property of an arrival-rate executor. It starts
iterations on a schedule, and a sleeping VU is simply a VU that is
unavailable, so the cost of think time is paid in **VUs consumed**, not in
throughput lost. Add enough sleep and you will exhaust `maxVUs` and start
dropping iterations — but until that point the rate is held exactly.

Under a VU-based executor the same change behaves completely differently:

```text
constant-vus + sleep(0.5)     throughput falls by roughly the added time
constant-arrival-rate + same  throughput unchanged; VU usage rises instead
```

Which is why "we added realistic think time and the load dropped" is a
symptom of a VU-based executor, not of the sleep.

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

Identical sleeps are a trap of their own. If every VU waits exactly three
seconds, every VU wakes at the same instant, and the load arrives as a
synchronised pulse every three seconds rather than as a steady stream. Real
users are not synchronised, and a service that copes with a smooth 15/s may
not cope with 45 requests arriving three times a minute.

This example has **no output block**, for two reasons that are both worth
naming: it is duration-based, and it is explicitly random. There is no fixed
iteration count to publish, and any number printed here would be a fact about
one run on one machine.

If you need both realism and reproducibility, seed the randomness yourself
rather than reaching for `Math.random()`, which k6 does not let you seed.

## Why it works

`sleep()` blocks the VU's own execution and nothing else. Each VU in k6 is an
independent JavaScript runtime driven by its own goroutine, so one VU parked
in `sleep` does not delay any other VU, and the scheduler simply has one fewer
runnable VU for the duration.

That single fact explains both behaviours above. A VU-based executor derives
throughput from the VUs it has — `throughput = VUs / iteration_duration` — and
`sleep` is a term in the denominator, so adding it lowers throughput directly.
An arrival-rate executor inverts the relationship: throughput is the input,
and the executor solves for the VUs required, which by Little's law is
`VUs = rate x iteration_duration`. `sleep` is in that product too, so the
same half-second appears as a demand for more VUs instead of as less load.

Little's law is the thing worth carrying away, because it also tells you how
many VUs to pre-allocate without guessing:

```text
VUs needed = arrival rate x time each iteration occupies a VU

  15/s x 0.5s sleep  ->  about 8 VUs just for the sleeping
  plus the request time itself, plus headroom for latency spikes
```

That is why the example above allocates 20 and permits 40 for a rate of 15.
Not superstition — arithmetic, with room for the service to slow down without
the test misreporting its own shortfall as a service fault.

## Common mistakes

**No sleep at all**, then reporting the VU count as a user count. Off by two
orders of magnitude.

**Reading `iteration_duration` as latency.** It contains the think time you
added on purpose.

**Identical sleeps for every VU.** Produces a synchronised pulse instead of a
stream.

**`sleep` inside a loop over requests that a real user fires in parallel.** A
browser requesting twelve assets does not pause between them.

**Expecting sleep to reduce load under an arrival-rate executor.** It consumes
VUs instead, and silently drops iterations once they run out.

**Think time copied from another team's script.** Thirty seconds suits an
article; a checkout flow is seconds, and an API client is zero.

## Practice

<details><summary>Model a user who lands, reads, searches, reads again, and leaves — and size the VU pool for it deliberately.</summary>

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

Eleven sessions, twenty-two requests, twenty-two checks, four green
thresholds.

Three decisions in there are the actual answer:

```text
http_req_duration p(95)<500   the gate on LATENCY
                              iteration_duration would assert the sleep

preAllocatedVUs from Little's law, not from a guess
                              10/s x ~0.45s ≈ 5, allocate 15, permit 30

no trailing sleep             the session is over; a pause after the last
                              request models nothing and inflates a metric
```

The threshold choice is the one that separates a useful test from a decorative
one. `iteration_duration: ['p(95)<500']` would fail this script every single
time, because 450 ms of the iteration is sleep that you wrote deliberately —
and the natural next move, raising the threshold until it passes, produces a
gate that no longer detects anything. Assert the thing the user feels.

</details>
