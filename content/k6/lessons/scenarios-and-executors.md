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
answer: A scenario is a named load pattern with its own executor, and the executor decides what stays constant. VU-based executors fix concurrency and let throughput fall as latency rises. Arrival-rate executors fix throughput and add VUs to keep it.
faq:
  - question: Which executor should I use by default?
    answer: constant-arrival-rate or ramping-arrival-rate for anything modelling real traffic, because real traffic arrives at a rate whatever your response time. VU executors suit a fixed number of concurrent clients.
  - question: Why does my VU-based test slow down under load instead of overloading the service?
    answer: Because a VU waits for its response before sending the next request. As the service slows, each VU sends fewer requests, so your load drops exactly when you wanted it to hold.
  - question: What is preAllocatedVUs for?
    answer: Arrival-rate executors need VUs ready to send requests. preAllocatedVUs reserves them up front. If the rate cannot be met with those, k6 warns and the test under-delivers.
  - question: Can I run several scenarios at once?
    answer: Yes. They can start at different times with startTime and run different functions with exec. That is how you model a realistic mix of traffic.
  - question: Why did a rate of 20 per second for 1 second give me 21 iterations?
    answer: k6 fires the first arrival at t=0, so a 1-second window at 50 ms intervals has starts at 0 through 1000 ms — 21 of them. The one at exactly 1000 ms fires only sometimes, so the count alternates between 20 and 21.
---

A scenario is a named load pattern. An executor is the rule it follows.

The executor decides **what stays constant**, which is the most important
choice in a load test and the one most often made by accident.

| Family | What it holds constant | Executors |
| --- | --- | --- |
| VU-based | **concurrency** | `shared-iterations`, `per-vu-iterations`, `constant-vus`, `ramping-vus` |
| Arrival-rate | **throughput** | `constant-arrival-rate`, `ramping-arrival-rate` |
| External | VU count set at runtime | `externally-controlled` |

On this page you will learn:

- which executor to pick, and what each one holds constant
- why a VU-based test applies *less* load as the service degrades
- what `preAllocatedVUs` and `maxVUs` actually reserve
- how to run several traffic patterns in one test

### Use this executor when

| Executor | Use it when | What you set |
| --- | --- | --- |
| `shared-iterations` | a fixed batch of work must be done once, by whoever is free | `vus`, `iterations` |
| `per-vu-iterations` | every VU stands for an account and must do the same work | `vus`, `iterations` |
| `constant-vus` | you are modelling a fixed number of concurrent clients | `vus`, `duration` |
| `ramping-vus` | you want to find where behaviour changes as concurrency grows | `stages`, `startVUs` |
| `constant-arrival-rate` | you are modelling public traffic at a steady rate | `rate`, `timeUnit`, `duration`, `preAllocatedVUs` |
| `ramping-arrival-rate` | you want to grow or spike the **request rate**, not the user count | `stages`, `timeUnit`, `preAllocatedVUs` |
| `externally-controlled` | a human or a script will turn the dial mid-run | `vus`, `maxVUs`, `duration` |

## Naming a scenario

:::syntax
```k6
export const options = {
  scenarios: {
    my_name: { executor: 'constant-vus', vus: 10, duration: '30s' },
  },
};
```

The key is the scenario's name, and it is tagged onto every metric the
scenario emits.
:::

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

Six iterations, named `browse`.

Naming is more than tidiness. The name becomes a tag on every metric the
scenario produces, so you can pull a multi-scenario run apart afterwards.

## The problem with VU-based load

This is why arrival-rate executors exist.

A VU sends a request and **waits** for the response:

```text
service answers in  50 ms  ->  one VU produces 20 requests/second
service answers in 500 ms  ->  one VU produces  2 requests/second
```

So as the service gets worse, your test applies **less** load — exactly when
you wanted it to keep pushing.

A `constant-vus` test is self-limiting. It cannot overload a service that is
already struggling, because the struggle throttles the test. That makes it a
poor model of the real world, where users keep arriving whether or not you are
answering.

:::warning
This is the failure mode that produces a reassuring report about a service
that is already failing. Throughput falls, latency looks acceptable because
fewer requests are in flight, and nothing in the summary says the test eased
off. Check `http_reqs` against what you intended to apply.
:::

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

Twenty-one iterations, not twenty. The off-by-one is explained in the next
section.

k6 starts an iteration on schedule whether or not the previous one finished,
and uses as many of the pre-allocated VUs as that needs.

**This is a different experiment.** The VU count becomes an output — "it needed
six VUs to sustain 20/s" — and throughput becomes the input. If the service
slows, k6 does not slow with it. It uses more VUs, and tells you when it runs
out.

The options an arrival-rate executor accepts:

| Option | Meaning | Notes |
| --- | --- | --- |
| `rate` | iterations to start per `timeUnit` | with `timeUnit: '1s'`, `rate: 20` is 20 per second |
| `timeUnit` | the period `rate` is counted over | defaults to `1s` |
| `duration` | how long to keep starting iterations | `constant-arrival-rate` only |
| `stages` | `{ duration, target }` steps on the **rate** | `ramping-arrival-rate` only |
| `preAllocatedVUs` | VUs initialised before the scenario starts | required; initialising costs time, so k6 does it up front |
| `maxVUs` | the ceiling k6 may grow the pool to | defaults to `preAllocatedVUs`, meaning no growth |
| `exec` | which exported function to run | defaults to `default` |
| `startTime` | delay before this scenario begins | lets scenarios overlap deliberately |

:::note
`preAllocatedVUs` is a reservation, not a target. k6 initialises that many VU
contexts before the clock starts, because spinning one up mid-run would add
its own latency to the measurement.
:::

## The boundary iteration

A rate of 20 per second is one arrival every 50 ms, and k6 fires the first at
`t=0`:

```text
rate: 20, timeUnit: '1s'  ->  starts at t = 0, 50, 100, ... ms

duration: '1s'      last start at t=1000ms, exactly on the boundary
                    -> 20 or 21 iterations, depending on the run
duration: '1.03s'   last start at t=1000ms, comfortably inside
                    -> 21 iterations, every time
```

At exactly `'1s'` the final start lands on the instant the window closes, and
whether it fires is decided by scheduler timing. Three runs at `'1s'` gave 21,
20 and 20.

That is why the example above uses `'1.03s'`. **The count is only stable when
no scheduled start lands on the end of the window.**

The practical lesson is about your own thresholds. A gate like
`iterations: ['count==1200']` on a sixty-second test at 20/s will go red about
half the time for no reason. Use `count>=1200` instead, or pick a duration off
the boundary.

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
runs gave:

| Run | Iterations | Dropped |
| --- | --- | --- |
| 1 | 13 | 18 |
| 2 | 14 | 18 |
| 3 | 14 | 16 |

Unlike the boundary problem above, a tidier duration will not fix this. How
many 120 ms requests two VUs finish in a second depends on real timing
jitter, so the shortfall is a **measurement of the service**, not a property of
the script.

One part of the output is stable, and it is the part you need:

```text
level=warning msg="Insufficient VUs, reached 2 active VUs and cannot
initialize more" executor=constant-arrival-rate scenario=too_fast
```

So k6 does tell you. **Watch `dropped_iterations` on every arrival-rate test**,
because a test that quietly under-delivers reports comfortable latency for a
load it never applied.

Two causes, and `maxVUs` is how you tell them apart — which makes setting it
generously a diagnostic choice rather than a tuning one:

| `dropped_iterations > 0` | Cause |
| --- | --- |
| `maxVUs` set low, as here | your configuration |
| `maxVUs` set generously | the service genuinely could not keep up — **that is the finding** |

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

Eight iterations from two scenarios — six reads and two writes — each running a
different function via `exec`, with the writers starting a second later.

This is how you express a realistic traffic mix. Production is never one
endpoint at one rate, and a single-scenario test misses the interactions: the
write that invalidates the cache the reads depend on, the report query holding
the connection checkout needs.

## Why it works

Every executor answers the same question differently: **when should the next
iteration start?**

A VU executor answers "when the last one finished". That makes the VU a closed
loop — request, wait, repeat — and the loop's speed is the service's response
time. So throughput is `VUs / latency`, which puts latency in the denominator
of your own load. The test and the service are coupled, and badly: the worse it
performs, the gentler your test becomes.

An arrival-rate executor answers "on schedule, regardless". That breaks the
coupling, which is why it needs a pool of VUs rather than a fixed count. An
iteration that has not finished still occupies a VU, so keeping a rate against
a slowing service needs more and more of them. The pool usage becomes the
measurement.

This maps onto a real distinction:

| System | Description | Example |
| --- | --- | --- |
| Closed | fixed population, each waits before asking again | a desktop app with ten users |
| Open | arrivals independent of service time | a public HTTP API |

Nobody outside your system stops arriving because you got slow. Modelling an
open system with a closed-system executor understates the load, and understates
it most when the service is in trouble.

:::tip
The quick test for which model you need: if the thing being modelled can
*queue*, it is open. Users with a browser queue. A fixed pool of worker
processes does not.
:::

Hence the default: an arrival-rate executor for anything public-facing, and a
VU executor only when the thing you are modelling really does have a fixed
number of clients.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `constant-vus` for a public API | the test eases off exactly when the service degrades, and reports comfortable latency | use `constant-arrival-rate` or `ramping-arrival-rate` for open traffic |
| Ignoring `dropped_iterations` | the latency figures describe a load that was never applied | add `dropped_iterations: ['count==0']` to every arrival-rate test |
| `preAllocatedVUs` too low | the rate is missed, and the shortfall looks like a service fault | size it from rate × iteration duration, then add headroom |
| Leaving `maxVUs` at the default | the pool cannot grow, so you cannot tell a config limit from a service limit | set it generously, so a shortfall is genuinely the finding |
| Confusing `rate` with VU count | `rate: 20` is read as twenty users and the load is wrong by a wide margin | `rate` is iterations started per `timeUnit` |
| One scenario for a multi-endpoint service | the interactions between traffic types are never exercised | run several scenarios with `exec` and `startTime` |
| Forgetting `exec` | every scenario runs the default function, so the mix is not a mix | name the function each scenario should run |
| Asserting an exact iteration count on an arrival-rate test | the boundary arrival makes the gate flake about half the time | use `count>=`, or pick a duration off the arrival boundary |

## Practice

<details><summary>Model a service with steady read traffic and a write burst, and prove the rate was actually delivered.</summary>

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

Twenty iterations — sixteen reads at the requested rate plus four writes — and
all three thresholds green.

Copy `dropped_iterations: ['count==0']` onto every arrival-rate test you write.

Without it, a test that delivered 9 iterations per second instead of 15 still
reports excellent latency — because the latency it measured belonged to a load
a third lighter than the one you asked for. Nothing else in the summary flags
that. The iteration count looks plausible and the percentiles look good.

Two executors in one run is the realistic part:

| Scenario | Model | Why |
| --- | --- | --- |
| `steady_reads` | open | arrivals independent of service time |
| `write_burst` | closed | a fixed batch, done when it is done |

A background batch job competing with user traffic for the same connection pool
is a very common cause of latency spikes. A single-scenario test never
reproduces it.

`startTime` is how you make the burst land in the middle of the read traffic
rather than beside it.

</details>

:::keypoints
- A scenario is a named load pattern; the executor decides what stays constant.
- VU-based executors hold concurrency and let throughput fall as latency rises. Arrival-rate executors hold throughput and spend VUs to keep it.
- Public traffic is an open system, so an arrival-rate executor is the default for anything user-facing.
- `preAllocatedVUs` is reserved before the clock starts; `maxVUs` is the ceiling it may grow to.
- Watch `dropped_iterations` on every arrival-rate run — a test that under-delivers still reports good latency.
- With `maxVUs` set generously, a shortfall is a finding about the service rather than about your config.
- Several scenarios with `exec` and `startTime` are how you model a realistic traffic mix.
:::
