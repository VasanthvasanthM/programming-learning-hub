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
    answer: No. It is someone else's capacity, you have no permission to consume it, and the result measures their rate limiter rather than your code. Test your integration against a local fake, and test the third party's limits by reading their documentation.
  - question: Why is load testing from my laptop a problem?
    answer: Because the load generator becomes the bottleneck. One machine's CPU, file descriptors, ephemeral ports and home network cap the test well below anything interesting, and you then report your laptop's limit as your service's.
  - question: Is it worth load testing against mocks?
    answer: Only for the script. A mocked dependency answers instantly and never contends for a connection, so the test cannot find the problem that real load actually causes, which is nearly always contention on a shared resource.
  - question: What about load testing a staging environment that is smaller than production?
    answer: Useful for finding the shape of a problem, useless for capacity numbers. Report it as "staging degraded at N" and never extrapolate to production, because the bottleneck often moves between the two.
---

A load test is cheap to run and expensive to believe. These are the ones whose
numbers mean something other than they appear to.

## Somebody else's service

```text
DO NOT run a load test against
  a third-party API you integrate with
  a public demo endpoint
  a SaaS vendor's staging environment
  any host you do not operate
```

Three separate reasons, each sufficient:

```text
permission   consuming someone's capacity without asking is an attack,
             regardless of intent, and their abuse detection will agree

measurement  you measure THEIR rate limiter and THEIR shared tenancy,
             which tells you nothing about your code

cost         many APIs bill per request. A load test is a large bill
             arriving in somebody else's name
```

What to do instead is to fake the dependency and test your own handling of
it:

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

Eight checks, all passing, over a dependency that failed a quarter of the
time. The test asserts that **your** code copes — which is the only part you
can fix.

## Your own laptop as the load generator

```text
one developer machine caps out on

  CPU                k6 itself needs it to generate load
  ephemeral ports    ~16k-28k, and TIME_WAIT holds them after close
  file descriptors   often 256 or 1024 by default
  home upload        10-40 Mbit, shared with everything else
```

The failure mode is the dangerous one: the test does not crash, it just stops
scaling, and the flat line looks exactly like your service reaching capacity.

```text
you report     "the service saturates at 1,200 requests/second"
reality        your laptop saturates at 1,200 requests/second
               the service was at 4% CPU
```

Two defences. Watch the load generator's own resources during the run — if its
CPU is above about 80%, every number is suspect. And when `http_req_blocked`
starts climbing while the server's own metrics stay flat, suspect your side of
the wire before theirs, because connection starvation at the client looks
identical to slowness at the server.

## A system whose dependencies are mocked

```text
mocked dependency      answers in 0 ms, infinite concurrency, never locks
real dependency        a connection pool, a lock, a disk, a neighbour
```

Nearly every interesting load-test finding is **contention on a shared
resource** — a pool, a lock, a disk, a cache stampede. Mocks have none of
those by construction, so a load test against mocks cannot find any of them.

It is still worth running once, for one narrow purpose: to confirm the script
works and the pipeline is wired up. Just do not report its numbers as capacity.

## An environment that differs in a way that matters

```text
staging                      production
  1 app instance               12 behind a load balancer
  4 GB database, no replicas   managed, with 2 read replicas
  no CDN                       CDN absorbing 80% of requests
  empty tables                 40M rows, different query plans
```

The last row is the one that bites hardest. An index that is never used on
10,000 rows is essential at 40 million, and a query plan chosen for an empty
table is often the opposite of the one chosen for a full one. A staging load
test can therefore be *faster* than production at the same load and still be
hiding the only bug that matters.

The honest way to report it:

```text
say this        "staging, 1 instance, 10k-row dataset, degraded at 80 VUs"
not this        "the service handles 80 concurrent users"
```

Because the bottleneck moves. If staging is limited by its single app
instance and production is limited by database connections, the two systems
fail in different places and no multiplier converts between them.

## Things that are not load problems

```text
a slow query on one record      profile it; load will not teach you more
a memory leak                   a soak test MIGHT show it, a load test won't
a race condition                concurrency testing, not load testing
an N+1 query                    visible in one request's trace
a cold start                    measure it directly; it happens once
```

Load tests are expensive to set up and noisy to interpret. If a single request
with a profiler attached would answer the question, that is the cheaper and
more precise tool — and reaching for load first is how teams end up with a
beautiful rig and an unexplained latency curve.

## Why it works

Every item here is the same error wearing different clothes: **the system
under test is not the system you meant to test.**

A load test produces a number regardless. It cannot tell you whether that
number describes your service, your laptop, a vendor's rate limiter, or a
query plan chosen for an empty table — all of those produce a plausible
latency curve with a knee in it, and the curve carries no label saying which
one it belongs to. The rig's confidence is constant; only its relevance
varies.

So the discipline is to state, before running anything, what the test is a
measurement *of* — and then to check that every component in the path is
either the real thing or known not to matter. That is why "the bottleneck
moves" is the most important sentence in this lesson. A capacity figure is
only transferable between two environments if the binding constraint is the
same in both, and that is a claim about architecture which no amount of
load-generating can establish.

The corollary is freeing rather than discouraging: a small, honest test of a
real system beats an elaborate test of an approximate one. Three VUs against
production-shaped data will tell you more than three thousand against an empty
database.

## Common mistakes

**Load testing a third-party API.** Measures their rate limiter, consumes
their capacity, and may be indistinguishable from an attack.

**Generating load from one laptop.** The generator saturates first and the
flat line reads as the service's ceiling.

**Reporting staging numbers as production capacity.** The bottleneck is
usually somewhere else.

**Load testing against mocks** and reporting the throughput. There is no
contention to find.

**Empty or tiny datasets.** Different query plans, so a different system.

**Using load to find a bug a profiler would show in one request.** Expensive,
noisy and less precise.

**No statement of what is being measured.** The number arrives anyway, and
gets quoted for years.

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
attempts — and note `http_req_failed` sitting at 12.5%, exactly as designed.

The written half of the answer matters more than the script:

```text
TEST            our checkout service, at the concurrency we expect,
                against production-shaped data

FAKE            the payment provider — a local stand-in with their
                documented latency and error shape

REFUSE          sending load at the provider's sandbox or live API.
                It is their capacity, it is rate limited, it may be
                billed per call, and it would measure their limiter

ASK FOR         the provider's published rate limits and p99, which is
                the only honest source for those numbers
```

Two details in the options block are the real lesson. `http_req_failed` is
deliberately **not** gated, because the stand-in fails a quarter of the time by
design and a global error-rate threshold would turn the intended behaviour
into a red build. And `provider_failures_handled: ['count>=1']` asserts that
the failure path was actually exercised — without it, a stand-in that quietly
stopped failing would leave every check green while the resilience this test
exists to prove went untested.

That is the same idea as asserting counts in
[groups and tags](/k6/groups-and-tags/), applied to a negative path: it is not
enough for the bad case to be handled, the test has to prove the bad case
happened.

</details>
