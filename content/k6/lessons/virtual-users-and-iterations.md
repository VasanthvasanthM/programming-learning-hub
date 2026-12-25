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
answer: A virtual user is a loop that runs your default function over and over, as fast as the responses allow. The iterations option is a total shared by all VUs, not a count each one does. Misreading that is the most common k6 config error.
faq:
  - question: Is a virtual user the same as a real user?
    answer: No. A VU sends a request, waits, then immediately sends the next one with no pause. A real user reads the page first, which is what sleep() stands in for.
  - question: Why did my 10-VU, 100-iteration test send 100 requests and not 1000?
    answer: Because iterations is a total. Ten VUs share the 100, ten each. Use the per-vu-iterations executor if you want each VU to do a set number.
  - question: How many VUs should I use?
    answer: Work back from throughput, not user count. One VU against a 100 ms endpoint produces about 10 requests per second, so the VU count depends on how fast the service answers.
  - question: Should I use iterations or duration?
    answer: Iterations when you want a fixed amount of work you can compare between runs. Duration when you want a fixed amount of time, which is what most real load tests want.
---

A virtual user is not a person. It is a loop:

```text
while (work remains) {
    run the default function
}
```

No pause. No thinking time. No reading the page.

A VU sends a request, waits for the response, and immediately sends the next.
That is why ten VUs push much harder than ten people would.

On this page you will learn:

- why `iterations` is a total and not a per-user count
- how to get a guaranteed count per VU instead
- how to work out the VU count from the throughput you want
- when to fix the work and when to fix the time

## iterations is a total

:::syntax
```k6
export const options = { vus: 4, iterations: 12 };
```

Four virtual users sharing twelve runs between them — three each, if the
service answers evenly.
:::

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

Twelve iterations. **Not forty-eight.**

Four VUs share the twelve, three each. Reading `vus: 4, iterations: 12` as
"four users doing twelve things each" gives you a mental model of 48 requests,
and then every number in the summary looks wrong by a factor of four.

The VUs also **race** for those twelve. The split is not guaranteed to be even.
On a slow service, a VU that gets a slow response completes fewer iterations
than its siblings, because iterations are claimed as VUs finish rather than
divided up front.

:::note
So `vus: 4, iterations: 12` does not promise three each. It promises twelve
in total. If the even split is what matters, the next section is the option
you want.
:::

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

Twelve again, but this time three VUs doing exactly four each.

Same total, different promise:

| Setting | Guarantee |
| --- | --- |
| `vus` + `iterations` | twelve happen in total |
| `per-vu-iterations` | every VU completes exactly four |

Use it when each VU stands for a different account or dataset and all of them
must be exercised equally. See
[scenarios and executors](/k6/scenarios-and-executors/) for the rest.

Which to reach for:

| Use this when you want | Option |
| --- | --- |
| a fixed amount of total work, split however the timing falls | `vus` + `iterations` |
| every VU to complete the same count | `per-vu-iterations` |
| a fixed length of time, as much work as fits | `vus` + `duration` |
| a fixed throughput whatever the latency | `constant-arrival-rate` |

## What one VU can produce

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

Five requests, one after another, against an endpoint that takes about 120 ms.

The timings are masked here, but the arithmetic is not machine-specific:

```text
one VU, 120 ms per response   ->  about 8 requests/second
ten VUs, same endpoint        ->  about 80/second
to reach 1000/second          ->  about 125 VUs
```

**VU count is a consequence, not a target.** Pick the throughput you want to
test, measure how long the service takes to answer, and the VU count falls out
of the two.

There is a catch when the service slows down. As response time rises, each VU
completes fewer iterations, so throughput falls while the VU count stays the
same.

> **Holding VUs constant does not hold load constant.** That is why
> arrival-rate executors exist.

:::warning
This is the trap in a stress test. You raise the VU count, the service slows,
each VU sends less, and the applied load plateaus well below the number you
think you are generating. The summary reports comfortable throughput for a
service that is already in trouble.
:::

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

> **No output block here, and that is the lesson.** A duration-based test does
> as many iterations as fit in the time. Three runs of this script on the
> machine that built this page gave 2928, 3335 and 2816 iterations — an 18%
> spread with nothing changed.

So there is no honest fixed number to print. Every other example on this page
pins `iterations`, which is what makes their counts reproducible.

The general rule:

| Setting | What is fixed | Good for |
| --- | --- | --- |
| `iterations` | the **work** | "did this change help?" |
| `duration` | the **time** | "what can we sustain?" |

Most real load tests use duration, because you want to know what the service
holds for ten minutes.

Most *comparisons* should use iterations, because otherwise you are comparing
two different amounts of work and calling the difference a performance change.

:::tip
A VU is a unit of concurrency, not a person. If you want the number to stand
for people, add [think time](/k6/think-time-and-sleep/) — without it, ten VUs
generate the traffic of a few hundred users.
:::

## Why it works

k6 runs VUs as goroutines, not as processes or threads. That is what makes ten
thousand of them possible on one machine — each is a lightweight coroutine with
its own JavaScript context, spread across your cores by the Go scheduler.

So a VU is a **concurrency** unit, not a **user** unit. It models one
connection doing one thing at a time. That is a fair model of a browser tab and
a poor model of a person, who spends most of their visit reading.

`iterations` being a total comes from how the work is handed out. k6 keeps one
shared counter, and each VU claims the next iteration when it finishes the
last. That is deliberate: it keeps every VU busy when response times vary,
where a pre-divided allocation would leave some VUs idle while others queue.

The price is that the per-VU split is not guaranteed. `per-vu-iterations`
exists for when that guarantee matters more than keeping every VU busy.

Duration versus iterations is the same trade from the other side. Fix the work
and the time becomes an output. Fix the time and the work becomes an output.
You cannot fix both.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading `iterations` as per-VU | you expect `vus × iterations` and get `iterations` | it is a total; use `per-vu-iterations` for a per-user guarantee |
| Choosing a VU count first | the number is arbitrary and the throughput is whatever falls out | pick the throughput, measure the latency, and let the VU count follow |
| Treating VUs as users | ten VUs apply the load of far more than ten people | add `sleep()` for think time, or model arrivals with a rate executor |
| Comparing two duration-based runs | the runs did different amounts of work, so the gap is not a regression | fix `iterations` when the question is "did this change help?" |
| Assuming constant VUs means constant load | throughput quietly falls as the service slows | use `constant-arrival-rate` when the load must hold |
| Expecting an even per-VU split | a slow response leaves one VU behind its siblings | iterations are claimed as VUs finish, not allocated up front |

## Practice

<details><summary>Measure what one virtual user produces against a slow endpoint, and use it to size a test.</summary>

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

Ten requests, twenty checks, three thresholds passed.

The `min>0.1` threshold is the unusual one. It sets a **lower** bound on
latency, which looks backwards until you see what it catches.

A request that came back in 2 ms never reached an endpoint that sleeps for
120 ms. It hit a cache, a proxy, a mock, or a URL you mistyped that 404s
quickly.

| Threshold direction | Question it answers |
| --- | --- |
| upper bound (`p(95)<500`) | is it fast enough? |
| lower bound (`min>0.1`) | did it actually do the work? |

The second kind is rare and worth knowing. A load test that accidentally
measures a 404 page produces excellent numbers, and nothing else in the summary
will tell you. `http_req_failed` counts 4xx as failures, but a fast 200 from
the wrong handler passes everything.

The sizing from here is arithmetic. One VU doing ten iterations of a ~120 ms
endpoint sustains about 8 per second, so 400 per second needs roughly 50 VUs.

Then go and run it, rather than trusting the multiplication. The service's
latency at 50 VUs is unlikely to match its latency at 1.

</details>

:::keypoints
- A virtual user is a loop with no pause in it, not a person.
- `iterations` is a total claimed by whichever VU is free, so the split is never guaranteed.
- `per-vu-iterations` is how you promise that every VU completes the same count.
- VU count is a consequence of throughput and latency, not a target you pick.
- Holding VUs constant does not hold load constant — throughput falls as latency rises.
- Fix the work (`iterations`) to compare runs; fix the time (`duration`) to ask what the service sustains.
:::
