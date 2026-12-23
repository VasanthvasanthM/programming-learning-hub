---
title: Checks and thresholds
description: Why a failed check does not fail the test, what a threshold is for, and the two-line combination that turns assertions into a build gate.
kind: lesson
track: k6
block: C · Correctness
order: 8
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-23
answer: A check records whether a response was what you expected and never fails the test. A threshold is a pass-fail condition on a metric, and it is the only thing that changes the exit code. You almost always want both, with a threshold on the check rate.
faq:
  - question: Why did my test pass when a check failed?
    answer: Because checks do not fail tests, by design. A load test is about aggregate behaviour, so one bad response out of ten thousand should not stop the run. Add a threshold on the checks metric to make a failure rate fail the build.
  - question: What is the difference from an assertion in a unit test?
    answer: An assertion aborts. A check records and continues, because aborting on the first bad response would end a load test at the moment it started producing interesting data.
  - question: Should I use check or fail?
    answer: check for things you want counted. fail for a precondition that makes the rest of the iteration meaningless, such as a login that did not return a token.
  - question: Can a threshold apply to my own metric?
    answer: Yes. Any metric k6 collects, including custom Counters, Rates, Trends and Gauges, can carry a threshold.
---

Two mechanisms, constantly confused, doing opposite jobs:

```text
check       records whether a response was as expected. Never fails the test.
threshold   a pass-fail condition on a metric. The ONLY thing that sets the
            exit code.
```

A test with a hundred failed checks and no thresholds exits 0 and reports
success. That is not a bug.

## A failed check does not fail the test

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = { vus: 1, iterations: 8 };

export default function () {
  // /flaky returns 500 on every 4th request, deterministically.
  const res = http.get(`${__ENV.BASE}/flaky`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 8 <rate>/s
    checks_succeeded...: 75.00% 6 out of 8
    checks_failed......: 25.00% 2 out of 8

    ✗ status is 200
      ↳  75% — ✓ 6 / ✗ 2

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 25.00% 2 out of 8
    http_reqs......................: 8 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 8 <rate>/s

    NETWORK
    data_received..................: 1.4 kB <rate>
    data_sent......................: 608 B <rate>
```

Two of eight checks failed, two requests returned 500, and **k6 exited 0**.
The summary records the failure in full — the `✗`, the 75% rate, the
breakdown — and the process still reported success.

That is deliberate. A load test running for ten minutes should not abort
because request 400 of 60,000 returned a 500; the failure rate is the result,
not an interruption. Unit-test instincts are exactly wrong here.

## A threshold is what fails the build

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 1,
  iterations: 8,
  thresholds: {
    // Now the same failures have consequences.
    checks: ['rate>0.95'],
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/flaky`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

```output
█ THRESHOLDS

    checks
    ✗ 'rate>0.95' rate=75.00%

    http_req_failed
    ✗ 'rate<0.01' rate=25.00%


  █ TOTAL RESULTS

    checks_total.......: 8 <rate>/s
    checks_succeeded...: 75.00% 6 out of 8
    checks_failed......: 25.00% 2 out of 8

    ✗ status is 200
      ↳  75% — ✓ 6 / ✗ 2

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 25.00% 2 out of 8
    http_reqs......................: 8 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 8 <rate>/s

    NETWORK
    data_received..................: 1.4 kB <rate>
    data_sent......................: 608 B <rate>



level=error msg="thresholds on metrics 'checks, http_req_failed' have been crossed"
```

Same script, same failures, two `✗` verdicts and exit 99. The thresholds did
not detect anything the checks had missed — they turned what the checks
already recorded into a verdict.

**That pairing is the one to internalise.** Checks observe; thresholds
decide. A script with checks and no thresholds is instrumentation without a
gate.

## Threshold syntax

```text
metric_name: ['aggregation operator value']

rate<0.01           for Rate metrics: http_req_failed, checks
rate==1.0           every single one must pass
p(95)<200           for Trend metrics: http_req_duration, in milliseconds
avg<100             also Trend, and usually the wrong statistic
max<1000            Trend. Harsh, and occasionally what you mean.
count<100           for Counter metrics
```

Several conditions on one metric are all evaluated, and any failure fails the
threshold:

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 2,
  iterations: 10,
  thresholds: {
    // Both must hold. Listing two is an AND, not a choice.
    http_req_failed: ['rate==0.0'],
    checks: ['rate==1.0'],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'has users': (r) => r.json('users').length === 3,
  });
}
```

```output
█ THRESHOLDS

    checks
    ✓ 'rate==1.0' rate=100.00%

    http_req_failed
    ✓ 'rate==0.0' rate=0.00%


  █ TOTAL RESULTS

    checks_total.......: 20 <rate>/s
    checks_succeeded...: 100.00% 20 out of 20
    checks_failed......: 0.00% 0 out of 20

    ✓ status is 200
    ✓ has users

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 10
    http_reqs......................: 10 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 10 <rate>/s

    NETWORK
    data_received..................: 3.0 kB <rate>
    data_sent......................: 760 B <rate>
```

Twenty checks, ten requests, both thresholds green, exit 0.

## Checks see the response; thresholds see the metric

This is the distinction that decides which to reach for.

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = { vus: 1, iterations: 4 };

export default function () {
  const res = http.get(`${__ENV.BASE}/users/1`);

  // A check can inspect anything about the response.
  check(res, {
    'status is 200': (r) => r.status === 200,
    'is JSON': (r) => String(r.headers['Content-Type']).includes('application/json'),
    'the right user': (r) => r.json('name') === 'Ada Okoye',
    'country is a 2-letter code': (r) => /^[A-Z]{2}$/.test(r.json('country')),
  });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 16 <rate>/s
    checks_succeeded...: 100.00% 16 out of 16
    checks_failed......: 0.00% 0 out of 16

    ✓ status is 200
    ✓ is JSON
    ✓ the right user
    ✓ country is a 2-letter code

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 4
    http_reqs......................: 4 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 4 <rate>/s

    NETWORK
    data_received..................: 788 B <rate>
    data_sent......................: 312 B <rate>
```

Sixteen checks, all passing. A threshold could not express any of these — it
operates on aggregated numbers, and "is this the right user" is not a number.

```text
check       arbitrary logic about ONE response. Counted, never fatal.
threshold   a comparison against an AGGREGATE. Fatal, and cannot see a body.
```

So the division of labour is forced: checks are how you say what correct
means, and thresholds are how you say how much incorrectness is acceptable.
Neither substitutes for the other.

## fail, for a broken precondition

```k6
import http from 'k6/http';
import { check, fail } from 'k6';

export const options = { vus: 1, iterations: 3 };

export default function () {
  const login = http.post(
    `${__ENV.BASE}/login`,
    JSON.stringify({ username: 'ada', password: 'wrong' }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  if (login.status !== 200) {
    // Ends THIS iteration, not the test. The remaining requests in this
    // iteration would be meaningless without a token, so there is nothing
    // to learn by sending them.
    fail(`login failed with ${login.status}`);
  }

  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    HTTP
    http_req_duration....: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed......: 100.00% 3 out of 3
    http_reqs............: 3 <rate>/s

    EXECUTION
    iteration_duration...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations...........: 3 <rate>/s

    NETWORK
    data_received........: 588 B <rate>
    data_sent............: 498 B <rate>



level=error msg="GoError: login failed with 401\n\tat go.k6.io/k6/v2/internal/js/modules/k6.(*K6).Fail-fm (native)\n\tat default (/path/to/example.js:17:9(35))\n" executor=shared-iterations hint="script exception" scenario=default source=stacktrace
level=error msg="GoError: login failed with 401\n\tat go.k6.io/k6/v2/internal/js/modules/k6.(*K6).Fail-fm (native)\n\tat default (/path/to/example.js:17:9(35))\n" executor=shared-iterations hint="script exception" scenario=default source=stacktrace
level=error msg="GoError: login failed with 401\n\tat go.k6.io/k6/v2/internal/js/modules/k6.(*K6).Fail-fm (native)\n\tat default (/path/to/example.js:17:9(35))\n" executor=shared-iterations hint="script exception" scenario=default source=stacktrace
```

Three iterations, three failed logins, **zero checks** — because `fail()`
ended each iteration before the check ran. The summary shows three requests
rather than six.

`fail()` is for when continuing would produce noise rather than data. Note
what it does *not* do: it does not fail the test either. The iteration is
marked as interrupted and the run continues, so you still need a threshold if
a broken login should stop the build.

## Why it works

k6 separates these because a load test is a **measurement**, and a
measurement that aborts on its first anomaly is not a measurement.

A unit test asserts a property of a deterministic system: either it holds or
the code is wrong, so stopping at the first violation loses nothing. A load
test samples a distribution over a system that is allowed to be imperfect —
the question is never "did any request fail" but "what fraction failed, and
is that fraction acceptable". Aborting at the first 500 would discard the
denominator and leave you with no answer at all.

So checks are counters, not assertions. Every call adds to `checks_succeeded`
or `checks_failed`, and the resulting rate is itself a metric — which is what
makes `checks: ['rate>0.95']` possible, and is the hinge the whole design
turns on. The assertion and the gate are deliberately different objects: the
assertion describes correctness per response, the gate describes tolerance
across the population.

That also explains why thresholds cannot see a response body. A threshold is
evaluated against an aggregated time series at the end of the run — by which
point individual responses are long gone, and only the numbers they
contributed remain. The body was available exactly once, in the check, which
is why anything you want to assert about content has to be asserted there and
converted into a number for the gate.

## Common mistakes

**Checks with no thresholds.** The test reports failures and exits 0.

**Expecting `check` to stop the test.** It never does, by design.

**Checking only the status code.** A 200 with the wrong body passes.

**Using `fail` as an assertion.** It ends the iteration, not the test, and
still needs a threshold behind it.

**A latency threshold on `avg`.** It hides the tail, which is the part users
notice.

**Putting content assertions in a threshold.** Thresholds cannot see a body.

## Practice

<details><summary>Write a script where the checks are specific, the thresholds are gates, and a flaky dependency fails the build for the right reason.</summary>

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 2,
  iterations: 12,
  thresholds: {
    // A gate on correctness: fewer than 5% of checks may fail.
    checks: ['rate>0.95'],
    // A gate on availability, stated separately so a failure says WHICH
    // kind of problem occurred rather than merely "something".
    http_req_failed: ['rate<0.05'],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/flaky`);

  check(res, {
    'status is 200': (r) => r.status === 200,
    'body parses': (r) => r.json() !== null,
    'reports ok': (r) => r.json('status') === 'ok',
  });
}
```

```output
█ THRESHOLDS

    checks
    ✗ 'rate>0.95' rate=83.33%

    http_req_failed
    ✗ 'rate<0.05' rate=25.00%


  █ TOTAL RESULTS

    checks_total.......: 36 <rate>/s
    checks_succeeded...: 83.33% 30 out of 36
    checks_failed......: 16.66% 6 out of 36

    ✗ status is 200
      ↳  75% — ✓ 9 / ✗ 3
    ✓ body parses
    ✗ reports ok
      ↳  75% — ✓ 9 / ✗ 3

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 25.00% 3 out of 12
    http_reqs......................: 12 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 12 <rate>/s

    NETWORK
    data_received..................: 2.1 kB <rate>
    data_sent......................: 912 B <rate>



level=error msg="thresholds on metrics 'checks, http_req_failed' have been crossed"
```

Twelve iterations against an endpoint that fails every fourth request, so
three of twelve requests returned 500. Both thresholds are `✗` and k6 exited
99.

The useful part is *which* checks failed and by how much:

```text
status is 200    9 of 12 — the three 500s
body parses      12 of 12 — the error response is still valid JSON
reports ok       9 of 12 — the error body has no "status" field
```

That breakdown is why the checks are split into three rather than written as
one combined condition. A single `'response is good'` check would have
reported 75% and told you nothing about whether the problem was the status,
the parsing, or the content — and those three point at completely different
faults.

Two thresholds rather than one, for the same reason. `checks: rate>0.95`
failing means responses were wrong; `http_req_failed: rate<0.05` failing
means requests did not succeed. A service returning 200s with wrong bodies
fails the first and passes the second, which is a different incident from one
returning 500s, and a build log should be able to tell you which you have.

Note the 25% failure rate is deterministic here because the practice API
fails on a counter rather than at random — a genuinely random endpoint would
make this example's output differ on every run, and it would not be on this
page.

</details>
