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
answer: Stages describe a load profile as a list of targets and durations, and k6 moves smoothly between them. The shape of the increase decides whether you are testing steady capacity or the ability to absorb a sudden surge.
faq:
  - question: Why ramp up instead of starting at full load?
    answer: They test different things. A ramp finds the point where behaviour changes. Starting cold at full load tests whether the service can absorb a surge, which is a separate question.
  - question: What does target mean in a stage?
    answer: The number of VUs to reach by the end of that stage. k6 moves steadily from the current count to the target over the stage's duration.
  - question: Do I need a ramp-down stage?
    answer: For a capacity test, usually not. For a soak test or to check connection cleanup, yes. How a service behaves as load falls away is where pool and keep-alive bugs appear.
  - question: Why do these examples have no output block?
    answer: Time-based tests do as many iterations as fit in the time, which varied by 18% between runs on one machine. There is no fixed output to publish honestly.
---

Stages turn a flat test into a shape. Each entry says **how long** and **how
many VUs to reach by the end**. k6 moves steadily between them.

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

That is the standard shape of a load test. The three parts do different jobs:

| Part | Job |
| --- | --- |
| Ramp up | find where behaviour changes, and let caches and pools warm up |
| Hold | measure steady state — **this is where your numbers come from** |
| Ramp down | optional. Shows up connection-cleanup and pool-return bugs |

## Why these pages show no output

Every example here is time-based, and a time-based test does **as many
iterations as fit in the time**.

On the machine that built this site, three identical runs of a four-second ramp
gave 2928, 3335 and 2816 iterations.

So there is no fixed output to publish. Any number printed here would be a fact
about one machine on one afternoon. See
[virtual users and iterations](/k6/virtual-users-and-iterations/) for the
verified, iteration-based examples.

That is worth sitting with rather than treating as a quirk:

> **The throughput a ramp produces is an output of the test, not an input.**
> If you need a reproducible number, fix the work rather than the time.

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

| Shape | Question it answers |
| --- | --- |
| The spike | Can the service **absorb** a surge? Tests autoscaling speed, cold caches, pool growth. |
| The climb | Where does the service **degrade**? Each step is a steady state you can read a number off. |

A service can pass one and fail the other.

Autoscaling that takes 90 seconds to add capacity handles the gradual climb
comfortably and drops requests in the first 30 seconds of the spike. A test
that only ever ramps gently will never find that.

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
extra steps tell you how much headroom you have, which is what people ask about
afterwards.

Watch the threshold caveat in that comment. **A threshold covers the entire run
by default.** If the last stages deliberately overload the service, a global
`http_req_failed` threshold will fail — and tell you only that the overload
stage overloaded it.

Scope the threshold to the stage you are actually promising, using tags. See
[groups and tags](/k6/groups-and-tags/).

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

When a ramp-down removes a VU, that VU may be mid-request.
`gracefulRampDown` is how long k6 waits for it to finish. The default of 30
seconds is usually right.

Set it to zero on a slow endpoint and you get interrupted iterations, which
appear in the summary as dropped requests.

> Those are **your test's errors, not the service's** — one of the easiest ways
> to report a fault that does not exist.

## Why it works

A stage list is a straight line from one VU count to the next, and k6 follows
it continuously. At any moment it works out how many VUs the shape calls for
and adds or removes them to match.

That is why `target` is a destination rather than a rate.
`{ duration: '30s', target: 20 }` starting from zero means "be at 20 in thirty
seconds", so k6 adds roughly one VU every one and a half seconds.

Two stages with the same target produce a hold, because the line is flat
across them. There is no separate "hold" setting and none is needed.

The deeper reason ramping matters:

> **Load is not a single number.**

A service under 50 VUs has a *state*: caches warm or cold, pools grown or not,
autoscaler reacted or not. How it got to 50 decides which of those are true. So
"the service at 50 VUs" is not one condition but several, and the ramp picks
between them.

That is also why your numbers come from the hold stage. During a ramp, every
measurement is an average across a changing condition — a percentile taken
while load tripled describes no particular load at all.

## Common mistakes

- **No hold stage.** Every measurement is taken during a transition.
- **Only ever ramping gently.** Misses surge-absorption failures.
- **Stopping at the expected load.** You learn that today is fine and nothing
  about headroom.
- **A global threshold over a run with a deliberate overload stage.** It fails
  for the reason you designed in.
- **`gracefulRampDown: 0` on slow endpoints.** Interrupted iterations get
  reported as service errors.
- **Reading a time-based iteration count as a stable figure.** It varies by
  double digits between identical runs.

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

Seven stages, six and a half minutes. Each one has a job:

| Stage | Job |
| --- | --- |
| 30s to 5 | warm-up. Not measured — the first requests to a cold service are a different population |
| 4 × 1m holds | the measurement. Doubling each time, so the knee is bracketed rather than stepped past |
| 1m to 160 | past the believed limit. The most informative minute, and the one people cut |
| 30s to 0 | ramp-down, where pool-return and keep-alive bugs live |

The doubling is deliberate. Linear steps — 10, 20, 30, 40 — spend most of the
run below the interesting region, because the knee of a performance curve
usually sits at an order of magnitude rather than a round number. Doubling
brackets it in four steps instead of fifteen.

The missing latency threshold is the judgement call worth defending. A
capacity-finding run is *supposed* to degrade. Asserting `p(95)<200` across it
guarantees a red build that reports the very thing you set out to discover.

Keep the error-rate threshold, which still catches "it fell over" as distinct
from "it got slower", and read the latency from the per-stage numbers instead.

</details>
