---
title: What load testing actually measures
description: The four kinds of performance test, what a load test can and cannot tell you, and why the hard part is the traffic model rather than the tool.
kind: lesson
track: k6
block: A · The idea
order: 1
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-23
answer: A load test measures how a service behaves under traffic you describe — throughput, latency and error rate at a given concurrency. It cannot tell you what traffic you will actually receive, and that guess is the part that decides whether the result means anything.
faq:
  - question: What is the difference between a load test and a stress test?
    answer: A load test applies expected traffic and asks whether the service holds. A stress test deliberately exceeds it to find where and how it breaks. Same tool, different question.
  - question: Does a passing load test mean the service is fast?
    answer: No. It means the service survived one specific guess about its traffic. A different pattern at the same total volume can fail where that one passed.
  - question: Should I load-test from my laptop?
    answer: For learning and for comparing changes, yes. For an absolute number, no — your laptop's network, CPU and the test client itself all become part of the measurement.
  - question: How much traffic should I test with?
    answer: Start from real numbers — peak requests per second from your logs, not a round figure somebody liked. Then test above it, because the point is to find the edge before your users do.
---

Four tests get called "load testing" and they answer different questions.
Picking the wrong one is the most common way the exercise wastes a week.

```text
smoke       1 user, a few iterations    does the script work at all?
load        expected peak traffic       does the service hold under normal load?
stress      beyond expected peak        where does it break, and how?
soak        expected load, for hours    does it degrade — leaks, pools, disks?
```

k6 runs all four. The difference is three lines of configuration, not a
different tool — which is why the interesting decisions are about what you
point it at rather than how you drive it.

## The smallest real test

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 1,
  iterations: 1,
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'returns users': (r) => r.json('users').length === 3,
  });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 2 <rate>/s
    checks_succeeded...: 100.00% 2 out of 2
    checks_failed......: 0.00% 0 out of 2

    ✓ status is 200
    ✓ returns users

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 1
    http_reqs......................: 1 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 1 <rate>/s

    NETWORK
    data_received..................: 295 B <rate>
    data_sent......................: 76 B <rate>
```

One virtual user, one iteration, one request. That is a **smoke test**, and
it is worth running before any load test — it proves the script, the URL and
the assertions are right while the result is still small enough to read.

Note what it already tells you: two checks passed, one request succeeded,
and some number of bytes moved. What it tells you about performance is
nothing at all, and it is not supposed to.

## Concurrency is the whole point

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 5,
  iterations: 20,
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 20 <rate>/s
    checks_succeeded...: 100.00% 20 out of 20
    checks_failed......: 0.00% 0 out of 20

    ✓ status is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 20
    http_reqs......................: 20 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 20 <rate>/s

    NETWORK
    data_received..................: 5.9 kB <rate>
    data_sent......................: 1.5 kB <rate>
```

Twenty iterations spread across five virtual users. Each VU runs the default
function in a loop until the 20 are used up — so this is 20 requests made by
5 concurrent clients, not 100 requests.

**`iterations` is a total, not a per-VU count.** That is the single most
common misreading of a k6 configuration, and the summary is where you catch
it: `iterations....: 20`, not 100.

## What the numbers mean

The summary has four groups, and only two of them are about performance:

```text
checks_*        correctness. Did the responses say what you expected?
HTTP            http_reqs, http_req_failed, http_req_duration
EXECUTION       iterations, iteration_duration
NETWORK         data_sent, data_received
```

`http_req_duration` is the one people quote, and the average is the least
useful number in it. A service where 95 requests take 10 ms and 5 take 4
seconds has an average around 210 ms — a figure describing no request that
actually happened. The percentiles are what you report; the
[reading the summary](/k6/reading-the-summary/) lesson is about exactly this.

## What it cannot tell you

A load test measures the traffic **you described**. Three consequences, and
each has cost somebody a quarter:

**It does not discover your traffic.** 100 requests per second spread evenly
and 100 arriving in two bursts of 50 are the same number and different tests.
Real traffic is bursty, correlated and seasonal; a flat rate is a convenient
assumption, not a measurement.

**It does not find correctness bugs.** A service that returns the wrong user
at 10,000 requests per second has excellent latency. That is what `check()`
is for, and checking only the status code is checking almost nothing.

**A pass is not evidence of speed.** It is evidence that one guess about the
future was survivable. Change the mix of endpoints, the cache-hit rate or the
size of the database, and the same total volume can fail.

## Where the measurement includes you

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = { vus: 1, iterations: 3 };

export default function () {
  const slow = http.get(`${__ENV.BASE}/slow`);
  const fast = http.get(`${__ENV.BASE}/health`);
  check(slow, { 'slow endpoint ok': (r) => r.status === 200 });
  check(fast, { 'fast endpoint ok': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 6 <rate>/s
    checks_succeeded...: 100.00% 6 out of 6
    checks_failed......: 0.00% 0 out of 6

    ✓ slow endpoint ok
    ✓ fast endpoint ok

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 6
    http_reqs......................: 6 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 3 <rate>/s

    NETWORK
    data_received..................: 1.1 kB <rate>
    data_sent......................: 456 B <rate>
```

Six requests, two endpoints, one of which sleeps for about 120 ms on purpose.
The summary reports a single `http_req_duration` blended across both — which
is almost never what you want, and is why tags and groups exist.

It also quietly includes everything between k6 and the server: the loopback
stack here, and on a real test your network, your DNS, your TLS handshake and
the load generator's own CPU. **A number from a load test is a number about
the whole path**, and attributing it to the service is a choice you are making
rather than something the tool established.

## Why it works

A load test is a sampling experiment. You construct a population of requests,
apply it at a controlled concurrency, and measure the response distribution —
and like any sampling experiment, the result is only as good as the
construction.

That is why the tool is the easy part. k6 will faithfully apply whatever
traffic model you describe, and it has no opinion about whether that model
resembles your users. The expensive mistakes are all in the model: testing one
endpoint when production hits forty, testing with an empty database when
production has ten million rows, testing a cache-warm path and concluding the
cold path is fine.

The concurrency model matters for the same reason. A virtual user is a loop,
not a person — it sends a request, waits for the response, and immediately
sends the next. Real users pause, which is what `sleep()` approximates and
why a test without it applies far more pressure per user than its name
suggests. Neither is wrong; they measure different things, and knowing which
one you configured is the difference between a result and a number.

## Common mistakes

**Reading `iterations` as per-VU.** It is a total across all VUs.

**Quoting the average duration.** It describes no real request on a skewed
distribution. Quote percentiles.

**Checking only the status code.** A 200 containing the wrong data passes.

**Testing one endpoint.** Production traffic is a mix, and the mix is what
exhausts a connection pool.

**Load-testing from a laptop and quoting absolute numbers.** Useful for
comparing two versions, not for capacity planning.

**Treating a pass as proof.** It is one guess about the future, survived.

## Practice

<details><summary>Write a smoke test that would catch a server returning 200 with an empty body.</summary>

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = { vus: 1, iterations: 2 };

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);

  check(res, {
    'status is 200': (r) => r.status === 200,
    'body is not empty': (r) => r.body.length > 0,
    'parses as JSON': (r) => r.json() !== null,
    'has a users array': (r) => Array.isArray(r.json('users')),
    'users are populated': (r) => r.json('users').length === 3,
    'first user has a name': (r) => typeof r.json('users.0.name') === 'string',
  });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 12 <rate>/s
    checks_succeeded...: 100.00% 12 out of 12
    checks_failed......: 0.00% 0 out of 12

    ✓ status is 200
    ✓ body is not empty
    ✓ parses as JSON
    ✓ has a users array
    ✓ users are populated
    ✓ first user has a name

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 2
    http_reqs......................: 2 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 2 <rate>/s

    NETWORK
    data_received..................: 590 B <rate>
    data_sent......................: 152 B <rate>
```

Twelve checks from two iterations, all passing — and each one would catch a
different failure that a status-code check would wave through:

```text
status is 200          the server is up
body is not empty      a 200 with nothing in it
parses as JSON         a 200 serving an HTML error page
has a users array      the shape changed
users are populated    the database is empty or the query broke
first user has a name  the fields are there but null
```

That third one is the realistic nightmare. A misconfigured proxy returning
its own HTML error page with a 200 status is common, and the only check in the
list that catches it is the one that tries to parse the body.

The ordering matters too: `r.json('users').length` would throw if the body
were not JSON, so the cheap structural checks come first. k6 continues after a
failed check rather than aborting the iteration, which means a later check can
still run against a body it cannot handle — the
[checks and thresholds](/k6/checks-and-thresholds/) lesson covers what to do
about that.

</details>
