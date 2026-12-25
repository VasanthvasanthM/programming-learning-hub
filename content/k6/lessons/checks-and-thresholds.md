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
answer: A check records whether a response was what you expected, and never fails the test. A threshold is a pass-fail condition on a metric, and it is the only thing that changes the exit code. You almost always want both.
faq:
  - question: Why did my test pass when a check failed?
    answer: Because checks do not fail tests, by design. A load test is about overall behaviour, so one bad response in ten thousand should not stop the run. Add a threshold on the checks metric to make a failure rate fail the build.
  - question: What is the difference from an assertion in a unit test?
    answer: An assertion stops. A check records and carries on, because stopping at the first bad response would end a load test just as it started producing useful data.
  - question: Should I use check or fail?
    answer: Use check for things you want counted. Use fail for a precondition that makes the rest of the iteration pointless, such as a login that returned no token.
  - question: Can a threshold apply to my own metric?
    answer: Yes. Any metric k6 collects can carry a threshold, including custom Counters, Rates, Trends and Gauges.
---

Two features, constantly confused, doing opposite jobs.

| | What it does | Fails the test? |
| --- | --- | --- |
| `check()` | records whether a response was as expected | **never** |
| `thresholds` | a pass-fail condition on a metric | **yes — the only thing that does** |

A test with a hundred failed checks and no thresholds exits 0 and reports
success. That is not a bug.

On this page you will learn:

- why a failed check still exits 0
- how to write a threshold that turns a check rate into a build gate
- which statistic a threshold may use on which metric
- when to reach for `fail()` instead

## A failed check does not fail the test

:::syntax
```k6
check(res, {
  'status is 200': (r) => r.status === 200,
});
```

A label and a function returning a boolean. The label is what appears in the
summary, so write it as the thing that should be true.
:::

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

Two of eight checks failed. Two requests returned 500. **k6 exited 0.**

The summary records the failure in full — the `✗`, the 75% rate, the breakdown
— and the process still reported success.

That is deliberate. A load test running for ten minutes should not stop because
request 400 of 60,000 returned a 500. The failure *rate* is the result, not an
interruption.

Unit-test instincts are exactly wrong here.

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

Same script. Same failures. Two `✗` verdicts and exit 99.

The thresholds did not detect anything the checks had missed. They turned what
the checks already recorded into a **verdict**.

> **Checks observe. Thresholds decide.** A script with checks and no thresholds
> is instrumentation without a gate.

## Threshold syntax

:::syntax
```k6
export const options = {
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<200', 'p(99)<500'],
  },
};
```

A metric name, then a list of conditions. Every condition in the list must
hold.
:::

```text
metric_name: ['aggregation operator value']
```

| Condition | Use it on |
| --- | --- |
| `rate<0.01` | Rate metrics: `http_req_failed`, `checks` |
| `rate==1.0` | every single one must pass |
| `p(95)<200` | Trend metrics, in milliseconds |
| `avg<100` | Trend — and usually the wrong statistic |
| `max<1000` | Trend. Harsh, and occasionally what you mean |
| `count<100` | Counter metrics |

The statistic has to be one the metric type keeps, so the metric decides what
you may write:

| Metric type | Statistics available | Examples of such metrics |
| --- | --- | --- |
| Counter | `count`, `rate` | `http_reqs`, `iterations`, `dropped_iterations` |
| Rate | `rate` | `http_req_failed`, `checks` |
| Trend | `avg`, `min`, `med`, `max`, `p(n)` | `http_req_duration`, `iteration_duration`, `group_duration` |
| Gauge | `value` | `vus`, `vus_max` |

Asking for `p(95)` of a Rate is rejected when the test starts, not at the end
of the run — which is the one kind of threshold mistake k6 catches for you.

List two conditions and **both** must hold. It is an AND, not a choice.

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

## Checks see the response, thresholds see the metric

This is what decides which one to reach for.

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

Sixteen checks, all passing.

A threshold could not express any of these. It works on aggregated numbers, and
"is this the right user" is not a number.

| | Sees | Fatal? |
| --- | --- | --- |
| `check` | one response, any logic you like | no |
| `threshold` | an aggregate number | yes, but cannot see a body |

So the split is forced. **Checks say what correct means. Thresholds say how much
incorrectness is acceptable.** Neither replaces the other.

:::tip
Split checks finely rather than combining them. Three named checks tell you
*which* property broke; one combined `'response is good'` check reports 75%
and sends you looking through the code to find out what that meant.
:::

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

Three iterations, three failed logins, **zero checks** — `fail()` ended each
iteration before the check ran. Three requests instead of six.

Use `fail()` when carrying on would produce noise rather than data.

Note what it does **not** do: it does not fail the test either. The iteration is
marked interrupted and the run continues. You still need a threshold if a broken
login should stop the build.

| Tool | Scope | Stops the iteration? | Changes the exit code? |
| --- | --- | --- | --- |
| `check()` | one response | no | no |
| `fail()` | the current iteration | yes | no |
| `throw` in `setup()` | the whole test | — the test never starts | yes, 104 |
| `thresholds` | the whole run | no | **yes, 99** |

:::warning
Three of those four do not fail the build. If a condition must stop a deploy,
there is exactly one place to express it — a threshold.
:::

## Why it works

k6 separates these because a load test is a **measurement**, and a measurement
that stops at its first anomaly is not a measurement.

A unit test asserts a property of a predictable system: either it holds or the
code is wrong, so stopping at the first violation loses nothing.

A load test samples a system that is allowed to be imperfect. The question is
never "did any request fail" but "what fraction failed, and is that acceptable".
Stopping at the first 500 throws away the denominator and leaves you with no
answer at all.

So checks are **counters, not assertions**. Every call adds to
`checks_succeeded` or `checks_failed`, and that rate is itself a metric — which
is exactly what makes `checks: ['rate>0.95']` possible. That is the hinge the
whole design turns on.

It also explains why a threshold cannot see a response body. Thresholds are
evaluated against aggregated numbers at the end of the run, by which point the
individual responses are long gone. The body was available exactly once, in the
check. So anything you want to assert about content must be asserted there and
turned into a number for the gate.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Checks with no thresholds | the summary shows failures in full and the process exits 0 | add `checks: ['rate>0.95']` so the recorded rate becomes a verdict |
| Expecting `check()` to stop the test | the iteration carries on and later checks run against a body they cannot handle | checks are counters; use `fail()` for a broken precondition |
| Checking only the status code | a 200 carrying the wrong body passes every gate | assert the shape and the contents too |
| One combined "response is good" check | it reports 75% and hides which property broke | split it into named checks, one per property |
| Using `fail()` as an assertion | the iteration ends but the build still goes green | put a threshold behind it |
| A latency threshold on `avg` | the tail is hidden, and the tail is what users feel | gate on `p(95)` and `p(99)` |
| Putting content assertions in a threshold | thresholds run on aggregates after the responses are gone | assert content in a check, gate on the resulting rate |
| A statistic the metric does not keep | k6 rejects the threshold at startup | match the statistic to the metric type — `rate` for a Rate, `p(n)` for a Trend |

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

Twelve iterations against an endpoint that fails every fourth request. Both
thresholds are `✗` and k6 exited 99.

The useful part is **which** checks failed:

| Check | Passed | What it tells you |
| --- | --- | --- |
| `status is 200` | 9 of 12 | the three 500s |
| `body parses` | 12 of 12 | the error response is still valid JSON |
| `reports ok` | 9 of 12 | the error body has no `status` field |

That breakdown is why the checks are split into three instead of one combined
condition. A single `'response is good'` check would report 75% and tell you
nothing about whether the problem was the status, the parsing, or the content —
and those three point at completely different faults.

Two thresholds, for the same reason:

- `checks: rate>0.95` failing means **responses were wrong**.
- `http_req_failed: rate<0.05` failing means **requests did not succeed**.

A service returning 200s with wrong bodies fails the first and passes the
second. That is a different incident from one returning 500s, and a build log
should tell you which you have.

One note on why this example can appear here at all: the practice API fails on a
counter, not at random. A genuinely random endpoint would give different output
every run, and it would not be on this page.

</details>

:::keypoints
- `check()` records and carries on. It never fails a test, and that is deliberate.
- `thresholds` are the only thing that changes k6's exit code.
- Checks see one response and any logic you like; thresholds see an aggregate number and nothing else.
- Because the check rate is itself a metric, `checks: ['rate>0.95']` is what turns assertions into a gate.
- Split checks finely — the breakdown tells you which property broke.
- `fail()` ends the current iteration only. It is for preconditions, not for failing a build.
- The statistic in a threshold must be one the metric type keeps, or k6 rejects it at startup.
:::
