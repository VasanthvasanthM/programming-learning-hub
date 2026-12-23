---
title: Stages and ramping
description: Ramping load up and down with stages, why a sudden jump to full load tests something different, and what a ramp reveals that a flat test hides.
kind: lesson
track: k6
block: B · The load model
order: 5
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-23
answer: Stages describe a load profile as a list of targets and durations, and k6 moves linearly between them. Ramping matters because the shape of the increase decides whether you are testing steady-state capacity or the ability to absorb a surge.
faq:
  - question: Why ramp up instead of starting at full load?
    answer: Because they test different things. A ramp finds the point where behaviour changes; a cold start at full load tests whether the service can absorb a surge, which is a separate question with a different answer.
  - question: What does target mean in a stage?
    answer: The number of VUs to reach by the end of that stage. k6 moves linearly from the current count to the target over the stage's duration.
  - question: Do I need a ramp-down stage?
    answer: For a capacity test, usually not. For a soak or a test of connection cleanup, yes — how a service behaves as load falls away is where pool and keep-alive bugs appear.
  - question: Why do these examples have no output block?
    answer: Duration-based tests do as many iterations as fit in the time, which differs by up to 18% between runs on one machine. There is no fixed output to publish honestly.
---

Stages turn a flat test into a profile. Each entry says *how long* and *how
many VUs to reach by the end*, and k6 moves linearly between them.

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 20 },  // ramp 0 -> 20 over 30s
    { duration: '1m',  target: 20 },  // hold 20 for a minute
    { duration: '10s', target: 0 },   // ramp down
  ],
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

That is the standard shape of a load test, and the three parts have distinct
jobs:

```text
ramp up   find where behaviour changes, and let caches and pools warm
hold      measure steady state — this is where your numbers come from
ramp down optional. Reveals connection-cleanup and pool-return bugs.
```

## Why these pages show no output

Every example on this page is duration-based, and a duration-based test
performs **as many iterations as fit in the time**. On the machine that built
this site, three identical runs of a four-second ramp produced 2928, 3335 and
2816 iterations.

So there is no fixed output to publish. Every number a page could print would
be a fact about one machine on one afternoon, and this site does not print
those. The
[virtual users and iterations](/k6/virtual-users-and-iterations/) lesson has
the verified, iteration-based examples; this one is about shape.

That is worth sitting with rather than treating as a documentation quirk:
**the throughput a ramp produces is an output of the test, not an input.**
If you need a reproducible number, you have to fix the work rather than the
time.

## The shape changes what you measure

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  // A spike: straight to 50, hold briefly, straight back down.
  stages: [
    { duration: '5s',  target: 50 },
    { duration: '20s', target: 50 },
    { duration: '5s',  target: 0 },
  ],
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  // A gradual climb to the same peak over several minutes.
  stages: [
    { duration: '2m', target: 10 },
    { duration: '2m', target: 25 },
    { duration: '2m', target: 50 },
    { duration: '2m', target: 50 },
    { duration: '30s', target: 0 },
  ],
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

Same peak, same endpoint, different questions:

```text
the spike      can the service ABSORB a sudden surge? Tests autoscaling
               reaction time, cold caches, connection-pool growth, and
               whatever queues in front of it.

the climb      where does the service DEGRADE? Each step is a steady state
               you can read a number off, so you find the knee rather than
               only learning that 50 was too many.
```

A service can pass one and fail the other. Autoscaling that takes 90 seconds
to add capacity handles the gradual climb comfortably and drops requests in
the first 30 seconds of the spike — and a test that only ever ramps gently
will never find that.

## The stage you should almost always add

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 20 },
    { duration: '2m',  target: 20 },
    // Keep going past the target you believe in, to find the edge.
    { duration: '30s', target: 40 },
    { duration: '2m',  target: 40 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    // Evaluated over the WHOLE run, including the part that is meant to hurt.
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

Testing only the load you expect tells you whether today is survivable. The
extra steps tell you how much headroom you have, which is the question anyone
will actually ask after the test.

Note the threshold caveat in that comment, because it catches people: a
threshold is evaluated across the entire run by default. If the last stages
deliberately overload the service, a global `http_req_failed` threshold will
fail — and that failure says "the overload stage overloaded it", which you
already knew. Scope the threshold to the stage you are making a promise
about, using tags, which the
[groups and tags](/k6/groups-and-tags/) lesson covers.

## gracefulRampDown

```k6
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    ramping: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '10s', target: 10 },
        { duration: '10s', target: 0 },
      ],
      // How long a VU being removed may take to finish its current
      // iteration. The default is 30s; set it to 0 and k6 interrupts
      // iterations mid-flight, which shows up as errors you caused.
      gracefulRampDown: '10s',
    },
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/slow`);
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(0.1);
}
```

When a ramp-down removes a VU, that VU may be mid-iteration.
`gracefulRampDown` is how long k6 waits for it to finish before cutting it
off, and the default of 30 seconds is usually right.

Setting it to zero on a slow endpoint produces interrupted iterations, which
appear in the summary as dropped requests. Those are **your test's errors,
not the service's** — one of the easiest ways to report a fault that does not
exist.

## Why it works

A stage list is a piecewise-linear function from time to VU count, and k6
samples it continuously: at any instant it computes how many VUs the profile
calls for and adds or removes them to match.

That linearity is why `target` is a destination rather than a rate. `{
duration: '30s', target: 20 }` starting from zero means "be at 20 in thirty
seconds", so k6 adds roughly one VU every one and a half seconds. Two
consecutive stages with the same target produce a hold, because the function
is flat across them — there is no separate "hold" primitive and none is
needed.

The deeper reason ramping matters is that **load is not a scalar.** A service
under 50 VUs has a state: caches populated or cold, connection pools grown or
not, JIT warmed or not, autoscaler reacted or not. How it arrived at 50
determines which of those are true, so "the service at 50 VUs" is not one
condition but several, and the ramp is what selects between them.

This is also why the hold stage is where your numbers come from. During a
ramp, every measurement is an average across a changing condition — a
percentile computed over a period in which load tripled describes no
particular load at all. The flat section is the only part of the run where
"the service at N VUs" means something, which is why it should be the
longest.

## Common mistakes

**No hold stage.** Every measurement is then taken during a transition and
describes nothing specific.

**Only ever ramping gently.** Misses surge-absorption failures entirely.

**Stopping at the expected load.** You learn that today is fine and nothing
about headroom.

**A global threshold over a run with a deliberate overload stage.** It fails
for the reason you designed in.

**`gracefulRampDown: 0` on slow endpoints.** Interrupted iterations get
reported as service errors.

**Reading a duration-based iteration count as a stable figure.** It varies
by double digits between identical runs.

## Practice

<details><summary>Design a profile that finds the knee of a service's performance curve, and say what each stage is for.</summary>

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    find_the_knee: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        // Warm: let caches, pools and the JIT settle before measuring.
        { duration: '30s', target: 5 },

        // Four steady states, each long enough to read a number off.
        { duration: '1m', target: 10 },
        { duration: '1m', target: 20 },
        { duration: '1m', target: 40 },
        { duration: '1m', target: 80 },

        // Past the believed capacity, deliberately.
        { duration: '1m', target: 160 },

        // Down gently, so connection cleanup is exercised and any
        // pool-return bug has somewhere to show itself.
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    // Deliberately NOT a latency threshold. The whole point of this run is
    // to find where latency degrades, so a threshold asserting it does not
    // would fail by design and tell you nothing.
    http_req_failed: ['rate<0.05'],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

Seven stages, six and a half minutes, each doing one job:

```text
30s to 5      warm-up. Not measured — the first requests to a cold service
              are a different population from the rest.
4 x 1m holds  the measurement. Doubling each time, so the knee is bracketed
              rather than stepped past.
1m to 160     past the believed limit. The most informative minute of the
              run, and the one people cut.
30s to 0      ramp-down, which is where pool-return and keep-alive bugs live.
```

The doubling is deliberate. Linear steps — 10, 20, 30, 40 — spend most of the
run below the interesting region, because the knee of a performance curve is
usually at an order of magnitude rather than at a round number. Doubling
brackets it in four steps instead of fifteen.

The absent latency threshold is the judgement call worth defending. A
capacity-finding run is *supposed* to degrade; asserting `p(95)<200` across it
guarantees a red build that reports the thing you set out to discover. Keep
the error-rate threshold, which still catches "it fell over" as distinct from
"it got slower", and read the latency from the per-stage numbers rather than
from a pass or a fail.

</details>
