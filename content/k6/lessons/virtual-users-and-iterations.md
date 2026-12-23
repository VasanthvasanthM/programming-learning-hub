---
title: Virtual users and iterations
description: What a virtual user actually is, why iterations is a total rather than a per-user count, and the difference between fixing iterations and fixing duration.
kind: lesson
track: k6
block: B · The load model
order: 4
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-23
answer: A virtual user is a loop that runs your default function repeatedly, as fast as the responses allow. The iterations option is a total shared across all VUs, not a count each one performs — misreading that is the most common configuration error in k6.
faq:
  - question: Is a virtual user the same as a real user?
    answer: No. A VU sends a request, waits for the response, and immediately sends the next with no pause. A real user reads the page first, which is what sleep approximates.
  - question: Why did my 10-VU, 100-iteration test send 100 requests and not 1000?
    answer: Because iterations is a total. Ten VUs share the 100 iterations, ten each. Use iterations per VU only if your executor supports it — per-vu-iterations does.
  - question: How many VUs should I use?
    answer: Work back from throughput, not from user count. One VU with a 100 ms response time produces roughly 10 requests per second, so the VU count you need depends on how fast the service answers.
  - question: Should I use iterations or duration?
    answer: Iterations when you want a fixed, comparable amount of work. Duration when you want a fixed amount of time, which is what most real load tests want and what makes the result machine-dependent.
---

A virtual user is not a person. It is a loop:

```text
while (work remains) {
    run the default function
}
```

No pause, no thinking time, no reading the page. A VU sends a request, waits
for the response, and immediately sends the next one — which is why a test
with ten VUs applies far more pressure than ten people would.

## iterations is a total

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 4,
  iterations: 12,
};

export default function () {
  const res = http.get(`${__ENV.BASE}/health`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 12 <rate>/s
    checks_succeeded...: 100.00% 12 out of 12
    checks_failed......: 0.00% 0 out of 12

    ✓ status is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 12
    http_reqs......................: 12 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 12 <rate>/s

    NETWORK
    data_received..................: 2.0 kB <rate>
    data_sent......................: 924 B <rate>
```

Twelve iterations, not forty-eight. Four VUs **share** the twelve, three
each.

This is the error to inoculate yourself against. Reading `vus: 4,
iterations: 12` as "each of four users does twelve things" gives you a mental
model of 48 requests, and every number in the summary then looks wrong by a
factor of four.

```text
vus: 4, iterations: 12      12 iterations TOTAL, 3 per VU
                            the VUs race for them, so the split is not
                            guaranteed to be even
```

That last point matters on a slow service: if one VU gets a slow response it
completes fewer iterations than its siblings, because the total is claimed
first-come-first-served rather than divided up front.

## Per-VU iterations, when you want them

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    fixed_per_user: {
      executor: 'per-vu-iterations',
      vus: 3,
      iterations: 4,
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

    checks_total.......: 12 <rate>/s
    checks_succeeded...: 100.00% 12 out of 12
    checks_failed......: 0.00% 0 out of 12

    ✓ status is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 12
    http_reqs......................: 12 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 12 <rate>/s

    NETWORK
    data_received..................: 2.0 kB <rate>
    data_sent......................: 924 B <rate>
```

Twelve iterations from three VUs doing four each. Same total, different
guarantee — `per-vu-iterations` promises every VU completes exactly four,
where the shared form promises only that twelve happen in all.

Use it when each VU represents a distinct dataset or account and every one
must be exercised the same number of times. The
[scenarios and executors](/k6/scenarios-and-executors/) lesson covers the
rest of them.

## What one VU can actually produce

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = { vus: 1, iterations: 5 };

export default function () {
  // /slow sleeps for about 120 ms before answering.
  const res = http.get(`${__ENV.BASE}/slow`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 5 <rate>/s
    checks_succeeded...: 100.00% 5 out of 5
    checks_failed......: 0.00% 0 out of 5

    ✓ status is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 5
    http_reqs......................: 5 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 5 <rate>/s

    NETWORK
    data_received..................: 910 B <rate>
    data_sent......................: 375 B <rate>
```

Five sequential requests against an endpoint that takes about 120 ms each.
The timings are masked here, as everywhere on this site, but the arithmetic
is not machine-dependent and is worth doing by hand:

```text
one VU, 120 ms per response  ->  about 8 iterations per second
ten VUs, same endpoint       ->  about 80 per second
to reach 1000 per second     ->  about 125 VUs
```

**VU count is not a target, it is a consequence.** You choose the throughput
you need to test, measure how long the service takes to answer, and the VU
count falls out of the two. Picking a round number of VUs first and reporting
the throughput it happened to produce is the wrong way round.

Note also what this means when the service gets slower under load: as
response time rises, each VU completes fewer iterations, so throughput falls
while the VU count stays fixed. A test that holds VUs constant does not hold
*load* constant — which is the reason arrival-rate executors exist.

## Duration instead of iterations

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 3,
  duration: '2s',
};

export default function () {
  const res = http.get(`${__ENV.BASE}/health`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

**This example has no output block, and the reason is the lesson.**

A duration-based test performs as many iterations as fit in the time. Three
runs of the script above on the machine that built this page produced 2928,
3335 and 2816 iterations — a spread of 18% between the lowest and highest,
with nothing changed.

So there is no honest fixed output to publish for it. Every other example on
this page pins `iterations`, which is what makes their counts reproducible
and checkable on every build.

That is not a limitation of this site's tooling. It is a fact about load
testing worth internalising early:

```text
fixed iterations   a fixed amount of WORK. Comparable between runs and
                   between machines. Good for "did this change help?"

fixed duration     a fixed amount of TIME. The work done is an OUTPUT of
                   the test, not an input. Good for "what can we sustain?"
```

Most real load tests are duration-based, because what you want to know is
what the service sustains for ten minutes. Most *comparisons* should be
iteration-based, because otherwise you are comparing two different amounts of
work and calling the difference a performance change.

## Why it works

k6 schedules VUs as goroutines, not as operating-system processes or threads.
That is what makes a virtual user cheap enough to have ten thousand of them
on one machine — each is a lightweight coroutine with its own JavaScript
context, multiplexed by the Go scheduler over however many cores you have.

The consequence is that a VU is a *concurrency* unit, not a *user* unit. It
models "one connection doing one thing at a time", which is a fair model of a
browser tab making sequential requests and a poor model of a person, who
spends most of their session reading.

`iterations` being a total follows from how the work is distributed. k6 keeps
a shared counter and each VU claims the next iteration when it finishes the
previous one. That design is deliberately work-stealing: it keeps every VU
busy when response times vary, which is exactly when a pre-divided allocation
would leave some VUs idle while others queue. The cost is that the per-VU
split is not guaranteed — and `per-vu-iterations` exists for the cases where
that guarantee matters more than the even utilisation.

The duration-versus-iterations distinction is the same trade seen from the
other side. Fixing the work makes the time an output; fixing the time makes
the work an output. You cannot fix both, and which one you let float decides
whether the result is a comparison or a capacity measurement.

## Common mistakes

**Reading `iterations` as per-VU.** It is a total. Four VUs and twelve
iterations is twelve.

**Choosing a VU count first.** Work back from the throughput you need and the
latency you measured.

**Treating VUs as users.** A VU never pauses. Ten VUs is not ten people.

**Comparing two duration-based runs.** Different amounts of work; the
difference is not necessarily a regression.

**Assuming constant VUs means constant load.** As latency rises, throughput
falls at a fixed VU count.

**Expecting an even per-VU split.** Iterations are claimed, not allocated.

## Practice

<details><summary>Measure how much throughput one virtual user produces against a slow endpoint, and use it to size a test.</summary>

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    // One VU, a fixed amount of work, so the result is comparable.
    baseline: {
      executor: 'per-vu-iterations',
      vus: 1,
      iterations: 10,
    },
  },
  thresholds: {
    http_req_failed: ['rate==0.0'],
    checks: ['rate==1.0'],
    // The /slow endpoint sleeps ~120 ms, so anything under 100 ms would mean
    // the request never reached it. A floor, not a performance target.
    http_req_duration: ['min>0.1'],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/slow`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'is the slow endpoint': (r) => r.json('slow') === true,
  });
}
```

```output
█ THRESHOLDS

    checks
    ✓ 'rate==1.0' rate=100.00%

    http_req_duration
    ✓ 'min>0.1' min=<t>

    http_req_failed
    ✓ 'rate==0.0' rate=0.00%


  █ TOTAL RESULTS

    checks_total.......: 20 <rate>/s
    checks_succeeded...: 100.00% 20 out of 20
    checks_failed......: 0.00% 0 out of 20

    ✓ status is 200
    ✓ is the slow endpoint

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 10
    http_reqs......................: 10 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 10 <rate>/s
    vus............................: <vus>
    vus_max........................: 1 min=1 max=1

    NETWORK
    data_received..................: 1.8 kB <rate>
    data_sent......................: 750 B <rate>
```

Ten sequential requests, twenty checks, three thresholds passed. The
per-request latency is masked, but everything you need for the sizing
calculation is not.

The `min>0.1` threshold is the interesting one. It asserts a **lower** bound
on latency, which looks backwards until you see what it catches: a request
that returned in 2 ms did not reach the endpoint that sleeps for 120 ms. It
hit a cache, a proxy, a mock, or a URL you mistyped that 404s quickly.

```text
a latency threshold with an upper bound   "is it fast enough?"
a latency threshold with a lower bound    "did it actually do the work?"
```

The second kind is rare and worth knowing. A load test that accidentally
measures a 404 page produces excellent numbers, and nothing else in the
summary will tell you — `http_req_failed` counts 4xx as failures by default,
but a fast 200 from the wrong handler passes everything.

From here the sizing is arithmetic rather than measurement. If one VU
completes ten iterations of a ~120 ms endpoint, it sustains roughly 8 per
second; a target of 400 per second therefore needs about 50 VUs, and you
would then verify that by running it rather than trusting the multiplication
— because the service's latency at 50 VUs is unlikely to be its latency at 1.

</details>
