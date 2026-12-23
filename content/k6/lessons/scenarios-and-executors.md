---
title: Scenarios and executors
description: The seven executors, the difference between holding VUs constant and holding arrival rate constant, and why the second is what most tests should use.
kind: lesson
track: k6
block: B · The load model
order: 6
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-23
answer: A scenario is a named load pattern with its own executor, and an executor decides what is held constant. VU-based executors fix concurrency and let throughput fall as latency rises; arrival-rate executors fix throughput and add VUs to maintain it.
faq:
  - question: Which executor should I use by default?
    answer: constant-arrival-rate or ramping-arrival-rate for anything modelling real traffic, because real traffic arrives at a rate regardless of how fast you answer. VU executors are right for modelling a fixed number of concurrent clients.
  - question: Why does my VU-based test slow down under load instead of overloading the service?
    answer: Because a VU waits for its response before sending the next request. As the service slows, each VU sends fewer requests, so the load you apply drops exactly when you wanted it to stay constant.
  - question: What is preAllocatedVUs for?
    answer: Arrival-rate executors need VUs ready to send requests. preAllocatedVUs reserves them up front; if the rate cannot be met with those, k6 warns and the test under-delivers.
  - question: Can I run several scenarios at once?
    answer: Yes, and they can start at different times with startTime and target different functions with exec. That is how you model a realistic mix of traffic.
  - question: Why did a rate of 20 per second for 1 second give me 21 iterations?
    answer: k6 fires the first arrival at t=0, so a 1-second window at 50 ms intervals contains starts at 0 through 1000 ms — 21 of them. The one at exactly 1000 ms sits on the boundary and fires only sometimes, which is why the count alternates between 20 and 21 between runs. Choose a duration that is not a whole multiple of the arrival interval, and never assert an exact iteration count.
---

A scenario is a named load pattern. An executor is the rule it follows, and
the choice of executor decides **what is held constant** — which is the most
consequential decision in a load test and the one most often made by
accident.

```text
VU-based                     holds CONCURRENCY constant
  shared-iterations            N iterations shared across VUs
  per-vu-iterations            N iterations each
  constant-vus                 N VUs for a duration
  ramping-vus                  VU count follows stages

arrival-rate based           holds THROUGHPUT constant
  constant-arrival-rate        N iterations per unit time
  ramping-arrival-rate         rate follows stages

externally-controlled        VU count driven by the k6 API at runtime
```

## Naming a scenario

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    browse: {
      executor: 'per-vu-iterations',
      vus: 2,
      iterations: 3,
    },
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 6 <rate>/s
    checks_succeeded...: 100.00% 6 out of 6
    checks_failed......: 0.00% 0 out of 6

    ✓ status is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 6
    http_reqs......................: 6 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 6 <rate>/s

    NETWORK
    data_received..................: 1.8 kB <rate>
    data_sent......................: 456 B <rate>
```

Six iterations, named `browse`. Naming matters beyond tidiness: the scenario
name becomes a tag on every metric it produces, so a multi-scenario run can
be read apart afterwards.

## The problem with VU-based load

This is the reason arrival-rate executors exist, and it is worth stating
plainly.

```text
A VU sends a request and WAITS for the response.

  service answers in  50 ms  ->  one VU produces 20 requests/second
  service answers in 500 ms  ->  one VU produces  2 requests/second

So as the service degrades, your test applies LESS load — at exactly the
moment you wanted it to keep pushing.
```

A `constant-vus` test is therefore self-limiting. It cannot overload a
service that is already struggling, because the struggle throttles the test.
That makes it a poor model of the real world, where users keep arriving
whether or not you are answering.

## Arrival rate holds throughput instead

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    steady_traffic: {
      executor: 'constant-arrival-rate',
      // 20 iterations per second, regardless of response time.
      rate: 20,
      timeUnit: '1s',
      // Deliberately NOT a whole multiple of the 50 ms arrival interval.
      // See "the boundary iteration" below — at exactly '1s' this test
      // returns 20 or 21 iterations depending on the run.
      duration: '1.03s',
      // VUs k6 may use to maintain that rate. Too few and it cannot.
      preAllocatedVUs: 10,
    },
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/health`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 21 <rate>/s
    checks_succeeded...: 100.00% 21 out of 21
    checks_failed......: 0.00% 0 out of 21

    ✓ status is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 21
    http_reqs......................: 21 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 21 <rate>/s
    vus............................: <vus>
    vus_max........................: 10 min=10 max=10

    NETWORK
    data_received..................: 3.6 kB <rate>
    data_sent......................: 1.6 kB <rate>
```

Twenty-one iterations, not twenty — and that off-by-one is worth explaining
rather than rounding away. k6 starts an iteration on schedule whether or not
the previous one finished, and uses as many of the pre-allocated VUs as that
requires.

**That is a fundamentally different experiment.** The VU count becomes an
output — "it needed six VUs to sustain 20/s" — and the throughput becomes the
input. If the service slows, k6 does not slow with it; it consumes more VUs,
and tells you when it runs out.

## The boundary iteration

A rate of 20 per second is an arrival every 50 ms, and k6 fires the first one
at `t=0`:

```text
rate: 20, timeUnit: '1s'  ->  starts at t = 0, 50, 100, ... ms

duration: '1s'      last start at t=1000ms, exactly on the boundary
                    -> 20 or 21 iterations, depending on the run
duration: '1.03s'   last start at t=1000ms, comfortably inside
                    -> 21 iterations, every time
```

At exactly `'1s'` the final scheduled start lands on the instant the window
closes, and whether it fires is a coin toss decided by scheduler jitter. Three
runs of this script at `'1s'` gave 21, 20 and 20.

That is why the example above asks for `'1.03s'`. It is not a trick to make
the documentation tidy — **the count is only stable when no scheduled start
coincides with the end of the window**, and `1.03s` is simply the nearest
duration for which that is true.

The practical lesson is for your own thresholds. A gate like
`iterations: ['count==1200']` on a sixty-second test at 20/s will go red
roughly half the time for no reason at all, and nothing in the summary will
explain why. Assert `count>=1200` instead, or pick a duration off the
boundary.

## When the rate cannot be met

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    too_fast: {
      executor: 'constant-arrival-rate',
      // 30 per second against an endpoint that takes ~120 ms, with only
      // 2 VUs allocated. Two VUs can manage about 16/s. It will fall short.
      rate: 30,
      timeUnit: '1s',
      duration: '1s',
      preAllocatedVUs: 2,
      maxVUs: 2,
    },
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/slow`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

This example carries **no output block**, and the reason is the lesson. Three
runs on the machine that built this site produced:

```text
run 1    iterations 13    dropped_iterations 18
run 2    iterations 14    dropped_iterations 18
run 3    iterations 14    dropped_iterations 16
```

Unlike the boundary problem above, this is not fixable by choosing a tidier
duration. How many 120 ms requests two VUs finish inside a second depends on
real latency jitter, so the shortfall is a **measurement of the service**, not
a property of the script. There is no honest fixed number to print.

One part of the output is stable, and it is the part you need:

```text
level=warning msg="Insufficient VUs, reached 2 active VUs and cannot
initialize more" executor=constant-arrival-rate scenario=too_fast
```

So k6 does tell you. **Dropped iterations** is the metric to watch on any
arrival-rate test, because a test that silently under-delivers reports
comfortable latency for a load it never actually applied.

```text
dropped_iterations > 0   means one of two things:
  not enough VUs         -> raise preAllocatedVUs / maxVUs
  the service is too slow -> that IS the finding
```

Telling those two apart is the point of `maxVUs`. With it set low, as here,
dropping is your configuration's fault. With it set generously, dropping
means the service genuinely could not keep up — and that is a result worth
reporting.

## Several scenarios at once

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    readers: {
      executor: 'per-vu-iterations',
      vus: 2,
      iterations: 3,
      exec: 'browse',
    },
    writers: {
      executor: 'per-vu-iterations',
      vus: 1,
      iterations: 2,
      exec: 'submit',
      // Start after the readers, to model a mid-test write burst.
      startTime: '1s',
    },
  },
};

export function browse() {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'browse is 200': (r) => r.status === 200 });
}

export function submit() {
  const res = http.post(
    `${__ENV.BASE}/login`,
    JSON.stringify({ username: 'ada', password: 'secret' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(res, { 'submit is 200': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 8 <rate>/s
    checks_succeeded...: 100.00% 8 out of 8
    checks_failed......: 0.00% 0 out of 8

    ✓ browse is 200
    ✓ submit is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 8
    http_reqs......................: 8 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 8 <rate>/s
    vus............................: <vus>
    vus_max........................: 3 min=3 max=3

    NETWORK
    data_received..................: 2.1 kB <rate>
    data_sent......................: 790 B <rate>
```

Eight iterations from two scenarios — six reads and two writes — each running
a different exported function via `exec`, with the writers starting a second
later.

This is how a realistic traffic mix is expressed. Production is never one
endpoint at one rate, and a test that pretends otherwise misses the
interactions: the write that invalidates the cache the reads depend on, the
report query that holds a connection the checkout needs.

## Why it works

Every executor is answering the same question differently: **when should the
next iteration start?**

A VU executor answers "when the previous one finished". That makes the VU a
closed loop — request, wait, repeat — and the loop's period is the service's
response time. Throughput is therefore `VUs / latency`, which means latency
appears in the denominator of your own load. The test and the service are
coupled, and the coupling is negative: the worse it performs, the gentler
your test becomes.

An arrival-rate executor answers "on a schedule, regardless". That breaks the
coupling by decoupling iteration start from iteration completion, which is
why it needs a pool of VUs rather than a fixed count — an iteration that has
not finished still occupies a VU, so sustaining a rate against a slowing
service requires progressively more of them. The pool size becomes the
measurement.

This maps onto a real distinction in queueing theory. A closed system has a
fixed population of clients who each wait for a response before asking again
— a desktop application with ten users, say. An open system has arrivals
independent of service time, which is what a public HTTP API is: nobody
outside stops arriving because you got slow. Modelling an open system with a
closed-system executor systematically understates the load, and the
understatement is largest exactly when the service is in trouble.

That is why the default recommendation is an arrival-rate executor for
anything public-facing, and a VU executor only when the thing you are
modelling genuinely has a fixed client population.

## Common mistakes

**`constant-vus` for a public API.** Self-limiting; it cannot overload a
degrading service.

**Ignoring `dropped_iterations`.** The test under-delivered and the latency
figures describe a load that never happened.

**`preAllocatedVUs` too low.** The rate is not met and the cause looks like
the service.

**Confusing `rate` with VU count.** `rate: 20` is twenty iterations per
second, not twenty users.

**One scenario for a multi-endpoint service.** Misses the interactions, which
are usually the problem.

**Forgetting `exec`.** Every scenario then runs the default function and the
mix is not a mix.

**Asserting an exact iteration count on an arrival-rate test.** The boundary
arrival fires or does not, so the gate flakes about half the time. Use
`count>=`.

## Practice

<details><summary>Model a service with steady read traffic and a periodic write burst, and prove the rate was actually delivered.</summary>

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    // Open model: reads arrive at a fixed rate whatever the latency.
    steady_reads: {
      executor: 'constant-arrival-rate',
      rate: 15,
      timeUnit: '1s',
      // Off the arrival boundary, so the iteration count is reproducible.
      duration: '1.03s',
      preAllocatedVUs: 10,
      // Generous, so a shortfall means the SERVICE could not keep up
      // rather than that the test was under-provisioned.
      maxVUs: 30,
      exec: 'read',
    },
    // Closed model: a fixed number of batch workers, each doing fixed work.
    write_burst: {
      executor: 'per-vu-iterations',
      vus: 2,
      iterations: 2,
      startTime: '1s',
      exec: 'write',
    },
  },
  thresholds: {
    http_req_failed: ['rate==0.0'],
    checks: ['rate==1.0'],
    // The gate that matters on an arrival-rate test: the load you asked for
    // is the load that was applied. Without it, a shortfall is invisible.
    dropped_iterations: ['count==0'],
  },
};

export function read() {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'read is 200': (r) => r.status === 200 });
}

export function write() {
  const res = http.post(
    `${__ENV.BASE}/login`,
    JSON.stringify({ username: 'ada', password: 'secret' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(res, { 'write is 200': (r) => r.status === 200 });
}
```

```output
█ THRESHOLDS

    checks
    ✓ 'rate==1.0' rate=100.00%

    dropped_iterations
    ✓ 'count==0' count=0

    http_req_failed
    ✓ 'rate==0.0' rate=0.00%


  █ TOTAL RESULTS

    checks_total.......: 20 <rate>/s
    checks_succeeded...: 100.00% 20 out of 20
    checks_failed......: 0.00% 0 out of 20

    ✓ read is 200
    ✓ write is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 20
    http_reqs......................: 20 <rate>/s

    EXECUTION
    dropped_iterations.............: 0 <rate>/s
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 20 <rate>/s
    vus............................: <vus>
    vus_max........................: 12 min=12 max=12

    NETWORK
    data_received..................: 5.5 kB <rate>
    data_sent......................: 1.9 kB <rate>
```

Twenty iterations — sixteen reads at the requested rate plus four writes —
with all three thresholds green.

The `dropped_iterations: ['count==0']` threshold is the one to copy onto
every arrival-rate test you write. Without it, a test that delivered 9
iterations per second instead of 15 still reports excellent latency, because
the latency it measured was the latency of a load one third lighter than the
one you specified. Nothing else in the summary flags that; the iteration
count looks plausible and the percentiles look good.

```text
two executors, two models, deliberately
  steady_reads   open   — arrivals independent of service time
  write_burst    closed — a fixed batch, done when it is done

maxVUs 30 vs preAllocatedVUs 10
  headroom, so k6 can add VUs if latency rises. A shortfall then means
  the service, not the configuration.
```

The two executors in one run are the realistic part. A background batch job
competing with user traffic for the same connection pool is one of the most
common causes of a latency spike that a single-scenario test will never
reproduce — and `startTime` is how you make the burst land in the middle of
the read traffic rather than beside it.

</details>
