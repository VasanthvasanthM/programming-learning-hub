---
title: What load testing actually measures
description: The four kinds of performance test, what a load test can and cannot tell you, and why the traffic you guess at matters more than the tool you use.
kind: lesson
track: k6
block: A · The idea
order: 1
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-23
answer: A load test measures how a service behaves under traffic you describe — throughput, latency and errors at a given concurrency. It cannot tell you what traffic you will really get, and that guess decides whether the result means anything.
faq:
  - question: What is the difference between a load test and a stress test?
    answer: A load test applies the traffic you expect and asks if the service holds. A stress test goes past that on purpose to find where it breaks. Same tool, different question.
  - question: Does a passing load test mean the service is fast?
    answer: No. It means the service survived one guess about its traffic. A different pattern at the same total volume can still fail.
  - question: Should I load-test from my laptop?
    answer: For learning and for comparing two versions, yes. For a real capacity number, no. Your network, CPU and the test tool all become part of the measurement.
  - question: How much traffic should I test with?
    answer: Start from your logs, not a round number. Find your real peak requests per second, then test above it. The point is to find the edge before your users do.
---

Four different tests get called "load testing". They answer different
questions.

| Test | Traffic | Question it answers |
| --- | --- | --- |
| Smoke | 1 user, a few runs | Does the script work at all? |
| Load | Expected peak | Does the service hold up normally? |
| Stress | More than peak | Where does it break, and how? |
| Soak | Expected load, for hours | Does it leak or degrade over time? |

k6 runs all four. The difference is a few lines of config, not a different
tool.

So the hard part is not k6. It is deciding what traffic to send.

On this page you will learn:

- what each of the four test kinds is for
- how to write the smallest test worth running
- which summary numbers are about speed and which are not
- what a load test cannot tell you, however green it is

## The smallest real test

:::syntax
```k6
export const options = { vus: 1, iterations: 1 };
```

`vus` is how many run at once. `iterations` is the **total** across all of
them, not a count for each.
:::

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

One user. One run. One request.

That is a **smoke test**. Run it before any load test, to prove your script,
URL and checks are right while the output is still small enough to read.

It tells you nothing about performance. It is not meant to.

## Concurrency is the point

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

Look at the iteration count: **20, not 100.**

`iterations` is a total shared by all VUs. It is not per VU. Five users split
20 runs between them.

That is the most common misreading of a k6 config, and the summary is where
you catch it.

## What the numbers mean

The summary has four groups. Only two are about speed.

```text
checks_*     correctness. Did the response say what you expected?
HTTP         how many requests, how many failed, how long they took
EXECUTION    how many iterations, and how long each took
NETWORK      how much data moved
```

Each group holds metrics k6 records for you, with no configuration:

| Metric | Group | What it measures |
| --- | --- | --- |
| `checks_total`, `checks_succeeded`, `checks_failed` | checks | how many `check()` assertions ran and how many held |
| `http_reqs` | HTTP | requests sent, and the rate they went out at |
| `http_req_duration` | HTTP | the full request, from first byte sent to last byte received |
| `http_req_failed` | HTTP | the share of requests k6 judged failures — 4xx and 5xx included |
| `iterations` | EXECUTION | completed runs of the default function |
| `iteration_duration` | EXECUTION | how long one run took, including any `sleep()` |
| `vus`, `vus_max` | EXECUTION | virtual users active now, and allocated |
| `data_received`, `data_sent` | NETWORK | bytes over the wire in each direction |

People quote `http_req_duration`. Inside it, the average is the least useful
number.

Say 95 requests take 10 ms and 5 take 4 seconds. The average is about 210 ms —
a number no request actually had. Quote percentiles instead. See
[reading the summary](/k6/reading-the-summary/).

## What it cannot tell you

A load test measures the traffic **you described**. That has three
consequences.

| It cannot | Because | So |
| --- | --- | --- |
| discover your real traffic | you supplied the pattern | 100/second spread evenly and 100 in two bursts of 50 are the same number and a different test |
| find wrong answers | latency says nothing about correctness | a service returning the wrong user at 10,000/second has excellent numbers — use `check()` |
| prove the service is fast | one pattern was tried, not all of them | a pass means one guess about the future was survivable |

## The number includes you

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

Two endpoints here. One is fast, one sleeps for about 120 ms on purpose.

The summary blends them into a single `http_req_duration`. That is almost
never what you want, and it is why tags and groups exist.

The number also includes everything between k6 and the server: your network,
DNS, TLS handshake, and the load generator's own CPU.

**A load test measures the whole path.** Blaming the service for the result is
a choice you are making.

:::warning
Blending a 120 ms endpoint and a 2 ms one into one `http_req_duration` is the
default, not an error k6 will report. Separate them with
[groups and tags](/k6/groups-and-tags/) before you quote a percentile.
:::

## Why it works

A load test is a sampling experiment. You build a set of requests, send them
at a set concurrency, and measure what comes back.

Like any sampling experiment, it is only as good as the sample.

That is why the tool is the easy part. k6 will faithfully send whatever you
describe. It has no opinion on whether that matches your users. The expensive
mistakes are all in the description:

- Testing one endpoint when production hits forty.
- Testing an empty database when production has ten million rows.
- Testing a warm cache and assuming the cold path is fine.

:::note
None of those three are k6 problems, and no flag fixes them. They are
decisions about the sample, made before you open the editor.
:::

The concurrency model matters for the same reason. A virtual user is a loop,
not a person. It sends a request, waits, and immediately sends the next. Real
people pause. That gap is what `sleep()` fills, and a test without it pushes
much harder than its user count suggests.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading `iterations` as per-VU | you expect 100 requests and the summary reports 20 | it is a total across all VUs — divide it, or use the `per-vu-iterations` executor |
| Quoting the average duration | on skewed data the headline number describes no real request | quote `p(95)` and `p(99)` instead |
| Checking only the status code | a 200 carrying the wrong body passes | add `check()`s on the shape and contents of the response |
| Testing one endpoint | the connection pool is never exhausted, so the real limit stays hidden | model the production mix of endpoints |
| Quoting absolute numbers from a laptop test | your network, CPU and k6 itself are inside the measurement | compare versions on a laptop; size capacity from a dedicated generator |
| Treating a pass as proof of speed | one survived guess gets reported as a guarantee | state the traffic the test assumed next to the verdict |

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

Six checks, two iterations, twelve passes. Each check catches something a
status check would miss:

| Check | What it catches |
| --- | --- |
| `status is 200` | the server is down |
| `body is not empty` | a 200 with nothing in it |
| `parses as JSON` | a 200 serving an HTML error page |
| `has a users array` | the response shape changed |
| `users are populated` | empty database, or a broken query |
| `first user has a name` | fields present but null |

The third row is the realistic one. A misconfigured proxy returning its own
HTML error page with a 200 status is common. Only the JSON parse check catches
it.

Order matters too. `r.json('users').length` would throw if the body were not
JSON, so the cheap structural checks go first.

k6 keeps going after a failed check instead of stopping the iteration. So a
later check can still run against a body it cannot handle. See
[checks and thresholds](/k6/checks-and-thresholds/) for what to do about that.

</details>

:::keypoints
- Smoke, load, stress and soak are the same tool asking different questions — the config changes, not k6.
- `iterations` is a total shared by every VU, never a count each one runs.
- A load test measures the traffic you described, so the description *is* the experiment.
- A 200 can still carry the wrong answer. That is what `check()` is for.
- The measurement includes your network, DNS, TLS handshake and the load generator's own CPU.
- A pass means one guess about the future was survivable, not that the service is fast.
:::
