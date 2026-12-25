---
title: What not to load test
description: The tests that produce confident numbers about nothing — third-party APIs, your own laptop, a mocked dependency — and how to spot one before you run it.
kind: lesson
track: k6
block: E · In practice
order: 14
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-24
answer: Do not load test somebody else's service, an environment that differs from production in a way that matters, or a system whose dependencies are mocked. Each produces numbers that look authoritative and describe something other than your service under real load.
faq:
  - question: Can I load test a third-party API?
    answer: No. It is someone else's capacity, you have no permission to consume it, and the result measures their rate limiter rather than your code. Test your integration against a local fake instead.
  - question: Why is load testing from my laptop a problem?
    answer: Because the load generator becomes the bottleneck. One machine's CPU, file descriptors, ports and home network cap the test well below anything interesting, and you then report your laptop's limit as your service's.
  - question: Is it worth load testing against mocks?
    answer: Only to check the script. A mocked dependency answers instantly and never contends for a connection, so the test cannot find the problem real load causes, which is nearly always contention on a shared resource.
  - question: What about a staging environment smaller than production?
    answer: Useful for finding the shape of a problem, useless for capacity numbers. Say "staging degraded at N" and never extrapolate, because the bottleneck often moves between the two.
---

A load test is cheap to run and expensive to believe.

These are the ones whose numbers mean something other than they appear to.

On this page you will learn:

- why a third-party API is never a legitimate target
- how a laptop's own ceiling gets reported as your service's
- what a mocked dependency makes impossible to find
- how to report a staging result without lying

At a glance:

| Target | Verdict | What the number would actually describe |
| --- | --- | --- |
| Your service, production-shaped data | **test it** | your service |
| A third-party or vendor API | refuse | their rate limiter and their other tenants |
| Your service from one laptop, at scale | not for capacity | the laptop's CPU, ports and uplink |
| Your service with dependencies mocked | script check only | a system with no contention in it |
| Staging that differs from production | shape only, never a number | staging's bottleneck, which is usually a different one |

## Somebody else's service

Do not point a load test at:

- a third-party API you integrate with
- a public demo endpoint
- a SaaS vendor's staging environment
- any host you do not operate

Three reasons, each sufficient on its own:

| Reason | Detail |
| --- | --- |
| Permission | consuming someone's capacity without asking is an attack, whatever your intent, and their abuse detection will agree |
| Measurement | you measure **their** rate limiter and **their** shared tenancy, which says nothing about your code |
| Cost | many APIs bill per request. A load test is a large bill in somebody else's name |

Fake the dependency instead, and test your own handling of it:

:::syntax
```k6
const res = http.get(`${__ENV.BASE}/flaky`);
```

`__ENV.BASE` points at a stand-in you operate. The vendor's hostname never
appears in the script at all.
:::

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: { t: { executor: 'per-vu-iterations', vus: 1, iterations: 4 } },
  thresholds: {
    // The integration's job is to survive a flaky dependency, so the gate
    // is on YOUR behaviour, not on the dependency's success rate.
    checks: ['rate==1.0'],
  },
};

export default function () {
  // A local stand-in that fails every fourth request, deterministically.
  const res = http.get(`${__ENV.BASE}/flaky`);

  // The check is NOT "the dependency returned 200". It is "my code
  // classified the response correctly", which is the thing under test.
  check(res, {
    'handled': (r) => r.status === 200 || r.status === 500,
    'error body is parseable': (r) =>
      r.status !== 500 || typeof r.json().error === 'string',
  });
}
```

```output
█ THRESHOLDS

    checks
    ✓ 'rate==1.0' rate=100.00%


  █ TOTAL RESULTS

    checks_total.......: 8 <rate>/s
    checks_succeeded...: 100.00% 8 out of 8
    checks_failed......: 0.00% 0 out of 8

    ✓ handled
    ✓ error body is parseable

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 25.00% 1 out of 4
    http_reqs......................: 4 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 4 <rate>/s

    NETWORK
    data_received..................: 708 B <rate>
    data_sent......................: 304 B <rate>
```

Eight checks, all passing, over a dependency that failed a quarter of the time.

The test asserts that **your** code copes — the only part you can fix.

## Your own laptop as the load generator

One developer machine runs out of:

```text
CPU                k6 itself needs it to generate load
ephemeral ports    ~16k-28k, and TIME_WAIT holds them after close
file descriptors   often 256 or 1024 by default
home upload        10-40 Mbit, shared with everything else
```

The failure mode is the dangerous one. The test does not crash. It just stops
scaling, and the flat line looks exactly like your service reaching capacity.

```text
you report     "the service saturates at 1,200 requests/second"
reality        your laptop saturates at 1,200 requests/second
               the service was at 4% CPU
```

Two defences:

- **Watch the generator's own CPU.** Above about 80%, every number is suspect.
- **Watch `http_req_blocked`.** If it climbs while the server's metrics stay
  flat, suspect your side of the wire. Connection starvation at the client looks
  identical to slowness at the server.

:::warning
The generator never announces that it has become the bottleneck. Throughput
simply stops rising, which is the same curve a saturated service produces. The
only way to tell them apart is to watch both ends.
:::

## A system whose dependencies are mocked

```text
mocked dependency   answers in 0 ms, infinite concurrency, never locks
real dependency     a connection pool, a lock, a disk, a neighbour
```

Nearly every interesting load-test finding is **contention on a shared
resource** — a pool, a lock, a disk, a cache stampede. Mocks have none of those
by construction, so a load test against mocks cannot find any of them.

It is still worth running once, to confirm the script works and the pipeline is
wired up. Just do not report its numbers as capacity.

:::note
A fake is still the right answer for a dependency you do not own. The
distinction is what you claim afterwards: "our code handles their failures"
is supported by a mocked run, and "we sustain 400 requests per second" is
not.
:::

## An environment that differs in a way that matters

| Staging | Production |
| --- | --- |
| 1 app instance | 12 behind a load balancer |
| 4 GB database, no replicas | managed, with 2 read replicas |
| no CDN | CDN absorbing 80% of requests |
| empty tables | **40M rows, different query plans** |

The last row bites hardest. An index that is never used on 10,000 rows is
essential at 40 million.

A query plan chosen for an empty table is often the opposite of the one chosen
for a full one.

So a staging load test can be *faster* than production at the same load and
still be hiding the only bug that matters.

How to report it honestly:

```text
say this        "staging, 1 instance, 10k-row dataset, degraded at 80 VUs"
not this        "the service handles 80 concurrent users"
```

Because **the bottleneck moves.**

Say staging is limited by its single app instance, and production by database
connections. The two fail in different places. No multiplier converts between
them.

:::tip
Write the environment into the result, not into a footnote: instance count,
dataset size, cache state, and what you believe the binding constraint was.
A figure without those travels on its own and gets quoted for years.
:::

## Things that are not load problems

| Problem | Better tool |
| --- | --- |
| a slow query on one record | a profiler; load teaches you nothing extra |
| a memory leak | a soak test might show it, a load test will not |
| a race condition | concurrency testing, not load testing |
| an N+1 query | visible in one request's trace |
| a cold start | measure it directly; it happens once |

Load tests are expensive to set up and noisy to read. If one request with a
profiler attached would answer the question, that is the cheaper and more precise
tool.

## Why it works

Every item here is the same error wearing different clothes: **the system under
test is not the system you meant to test.**

A load test produces a number regardless. It cannot tell you whether that number
describes your service, your laptop, a vendor's rate limiter, or a query plan
chosen for an empty table. All of those produce a plausible latency curve with a
knee in it, and the curve carries no label saying which one it belongs to.

The rig's confidence is constant. Only its relevance varies.

So the discipline is to state, before running anything, what the test is a
measurement **of** — then check that every component in the path is either the
real thing or known not to matter.

That is why "the bottleneck moves" is the most important sentence here. A
capacity figure only transfers between two environments if the binding
constraint is the same in both, and that is a claim about architecture which no
amount of load generating can establish.

The corollary is freeing rather than discouraging. **A small, honest test of a
real system beats an elaborate test of an approximate one.** Three VUs against
production-shaped data will tell you more than three thousand against an empty
database.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Load testing a third-party API | you consume their capacity, measure their rate limiter, and may be indistinguishable from an attack | fake the dependency locally and ask them for their published limits |
| Generating load from one laptop | the generator saturates first and its flat line reads as the service's ceiling | watch the generator's CPU and `http_req_blocked`; use a dedicated generator for capacity work |
| Reporting staging numbers as production capacity | the binding constraint is usually somewhere else entirely | quote the environment with the figure, and never extrapolate |
| Load testing against mocks and reporting the throughput | there is no pool, lock or disk to contend for, so the real finding cannot appear | use mocked runs to validate the script, not to produce numbers |
| Empty or tiny datasets | the database picks different query plans, so it is a different system | seed production-shaped data before measuring anything |
| Using load to find a bug a profiler would show in one request | an expensive, noisy rig answers a question one trace would settle | profile first; load test what only load reveals |
| No statement of what is being measured | the number arrives regardless and gets quoted for years | write down what the test is a measurement *of* before running it |

## Practice

<details><summary>You are asked to "load test the checkout flow", which calls a payment provider. Say what you would test, what you would refuse, and why.</summary>

```k6
import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

export const options = {
  scenarios: {
    checkout: { executor: 'per-vu-iterations', vus: 2, iterations: 2 },
  },
  thresholds: {
    // Correctness of OUR handling, including of the provider's failures.
    checks: ['rate==1.0'],
    // Deliberately absent: http_req_failed: ['rate==0.0']. The stand-in
    // fails on purpose, so a global error-rate gate would assert that the
    // dependency never errs — which is the opposite of what we are testing.
    provider_failures_handled: ['count>=1'],
  },
};

const handledFailures = new Counter('provider_failures_handled');

export default function () {
  // 1. Our own service, under real load. This part is legitimate.
  const session = http.post(
    `${__ENV.BASE}/login`,
    JSON.stringify({ username: 'ada', password: 'secret' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(session, { 'session established': (r) => r.status === 200 });

  // 2. The payment provider, replaced by a local stand-in that fails every
  //    fourth call. We are NOT load testing the provider: we are testing
  //    that our checkout survives the provider misbehaving under load.
  const payment = http.get(`${__ENV.BASE}/flaky`);

  const failed = payment.status === 500;
  if (failed) handledFailures.add(1);

  check(payment, {
    // Not "payment succeeded" — that is the provider's business.
    'payment call resolved': (r) => r.status === 200 || r.status === 500,
    'failure is structured': (r) =>
      !failed || typeof r.json().error === 'string',
  });
}
```

```output
█ THRESHOLDS

    checks
    ✓ 'rate==1.0' rate=100.00%

    provider_failures_handled
    ✓ 'count>=1' count=1


  █ TOTAL RESULTS

    checks_total.......: 12 <rate>/s
    checks_succeeded...: 100.00% 12 out of 12
    checks_failed......: 0.00% 0 out of 12

    ✓ session established
    ✓ payment call resolved
    ✓ failure is structured

    CUSTOM
    provider_failures_handled......: 1 <rate>/s

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 12.50% 1 out of 8
    http_reqs......................: 8 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 4 <rate>/s

    NETWORK
    data_received..................: 1.4 kB <rate>
    data_sent......................: 972 B <rate>
```

Twelve checks passing and one provider failure handled, over four checkout
attempts. Note `http_req_failed` at 12.5%, exactly as designed.

The written half of the answer matters more than the script:

| Decision | What |
| --- | --- |
| **Test** | our checkout service, at the concurrency we expect, against production-shaped data |
| **Fake** | the payment provider — a local stand-in with their documented latency and error shape |
| **Refuse** | sending load at the provider's sandbox or live API. It is their capacity, it is rate limited, it may be billed per call |
| **Ask for** | the provider's published rate limits and p99 — the only honest source for those numbers |

Two details in the options block are the real lesson.

`http_req_failed` is deliberately **not** gated, because the stand-in fails a
quarter of the time by design. A global error-rate threshold would turn intended
behaviour into a red build.

And `provider_failures_handled: ['count>=1']` asserts that the failure path was
actually exercised. Without it, a stand-in that quietly stopped failing would
leave every check green while the resilience this test exists to prove went
untested.

That is the same idea as asserting counts in
[groups and tags](/k6/groups-and-tags/), applied to a negative path. It is not
enough for the bad case to be handled — the test has to prove the bad case
happened.

</details>

:::keypoints
- Every case here is one error in disguise: the system under test is not the system you meant to test.
- Never point load at a service you do not operate — it is their capacity, their rate limiter, and possibly their bill.
- A laptop generator stops scaling without saying so, and the flat line looks exactly like a saturated service.
- Mocks have no contention, and contention is where nearly every real finding lives.
- Empty tables produce different query plans, so staging can be *faster* than production and still hide the only bug that matters.
- The bottleneck moves between environments, so no multiplier converts a staging figure into a production one.
- A small, honest test of a real system beats an elaborate test of an approximate one.
:::
