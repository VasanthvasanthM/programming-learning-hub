---
title: Reading the summary
description: What every line of the k6 summary means, the timing breakdown the default output hides, and the one metric that is not part of http_req_duration.
kind: lesson
track: k6
block: D · Reading results
order: 10
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-23
answer: The summary has four sections — checks, HTTP, execution and network. http_req_duration is the headline latency, and it equals sending plus waiting plus receiving. It does not include http_req_blocked, which is where connection-pool starvation hides.
faq:
  - question: Which metric is the response time?
    answer: http_req_duration. It covers sending the request, waiting for the server, and receiving the response — but not the time spent waiting for a free connection, which is http_req_blocked.
  - question: What is http_req_waiting?
    answer: Time to first byte, the gap between finishing the request and the first byte of the reply. On most services it is nearly all of http_req_duration and is the closest thing to the server's own thinking time.
  - question: Why can I not see http_req_waiting in my summary?
    answer: The default summary shows only duration, failed and reqs. Run with --summary-mode=full for the whole breakdown, or put a threshold on the metric you want displayed.
  - question: What does http_req_failed actually count?
    answer: Responses outside the expected range, which defaults to 2xx and 3xx. So a 404 counts as a failure, and a connection error always does. It is not the same as a failed check.
---

The summary has four sections, and they answer four different questions.

| Section | Question |
| --- | --- |
| `checks` | Did the responses say what I expected? |
| `HTTP` | How fast, and how many failed? |
| `EXECUTION` | How much load did I actually apply? |
| `NETWORK` | How much data moved? |

On this page you will learn:

- what each of the four summary sections answers
- how to print the timing breakdown the default output hides
- what `http_req_duration` includes, and the one phase it leaves out
- the order to read the numbers in

Here is the whole thing for a trivial script.

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    t: { executor: 'per-vu-iterations', vus: 1, iterations: 2 },
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { ok: (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 2 <rate>/s
    checks_succeeded...: 100.00% 2 out of 2
    checks_failed......: 0.00% 0 out of 2

    ✓ ok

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

Three HTTP metrics. For diagnosing anything, that is not enough.

## The breakdown the default output hides

:::syntax
```text
k6 run --summary-mode=full script.js
```

The full mode prints every metric k6 already collected, plus a per-scenario
repeat. It changes the report, never the test.
:::

The same script, with one extra flag:

```k6
// k6-flags: --summary-mode=full
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    t: { executor: 'per-vu-iterations', vus: 1, iterations: 2 },
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { ok: (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 2 <rate>/s
    checks_succeeded...: 100.00% 2 out of 2
    checks_failed......: 0.00% 0 out of 2

    ✓ ok

    HTTP
    http_req_blocked...............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_connecting............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 2
    http_req_receiving.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_sending...............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_tls_handshaking.......: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_waiting...............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_reqs......................: 2 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 2 <rate>/s

    NETWORK
    data_received..................: 590 B <rate>
    data_sent......................: 152 B <rate>


  █ SCENARIO: t

    checks_total.......: 2 <rate>/s
    checks_succeeded...: 100.00% 2 out of 2
    checks_failed......: 0.00% 0 out of 2

    ✓ ok

    HTTP
    http_req_blocked...........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_connecting........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_duration..........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed............: 0.00% 0 out of 2
    http_req_receiving.........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_sending...........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_tls_handshaking...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_waiting...........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_reqs..................: 2 <rate>/s

    EXECUTION
    iteration_duration.........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.................: 2 <rate>/s

    NETWORK
    data_received..............: 590 B <rate>
    data_sent..................: 152 B <rate>
```

Nine HTTP metrics instead of three, plus a per-scenario repeat.

**Nothing about the test changed.** Those metrics were always being collected.
The default summary simply does not print them.

That matters because the hidden ones are the diagnostic ones.
`http_req_duration` tells you there is a problem. `http_req_waiting` and
`http_req_blocked` tell you whose problem it is.

:::tip
Putting a threshold on a metric also makes it print, so you can surface one
hidden metric without switching the whole summary to full mode.
:::

## What each metric is

| Metric | What it covers |
| --- | --- |
| `http_req_blocked` | waiting for a free connection, plus DNS |
| `http_req_connecting` | establishing the TCP connection |
| `http_req_tls_handshaking` | the TLS handshake |
| `http_req_sending` | writing the request |
| `http_req_waiting` | **time to first byte — the server thinking** |
| `http_req_receiving` | reading the response body |
| `http_req_duration` | **sending + waiting + receiving** |

That last row is the one to remember, because of what it leaves out.

Every timing on this site is masked as `<t>`, because a latency figure from the
build machine is not a fact about your code. So here are the real averages from
one unmasked run of the script above, purely to show the arithmetic holds:

```text
http_req_duration = sending + waiting + receiving

  sending       0s
  waiting       9.03ms
  receiving     0.29ms
                -------
  duration      9.32ms   <- 9.32ms, exactly

NOT included: blocked (2.00ms), connecting (1.69ms)
```

## The metric that is not in duration

`http_req_blocked` is time your VU spent waiting for a connection before the
request was even sent. It is **excluded from `http_req_duration`**.

That exclusion is the most misleading thing in the summary:

```text
a service under connection-pool starvation

  http_req_duration   12 ms     "the service is fast"
  http_req_blocked   800 ms     every request queued for a connection
  iteration_duration 820 ms     what the user actually experienced
```

Every latency threshold you are likely to write is on `http_req_duration`. So
the gate is green, the dashboard is green, and real users are waiting most of a
second.

The symptom only appears in `http_req_blocked` — which the default summary does
not print — or as an unexplained gap between `http_req_duration` and
`iteration_duration`.

> When latency complaints do not match your test results, compare those two
> numbers first.

:::warning
`http_req_blocked` is excluded from `http_req_duration`, so a latency
threshold on duration alone stays green through complete connection-pool
starvation. Gate `http_req_blocked` as well, every time.
:::

## Reading http_req_failed

```text
http_req_failed................: 0.00% 0 out of 2
```

This counts responses outside the **expected range**, which defaults to 2xx and
3xx. Two things trip people up:

- **A 404 counts as failed**, even when your test asked for a missing record on
  purpose.
- **A 500 with a valid JSON error body counts as failed**, even if your check
  passed — the check and the metric are independent.

`http_req_failed` is about status codes and transport errors.
`checks_succeeded` is about what you asserted.

| What happened | `http_req_failed` | `checks_succeeded` |
| --- | --- | --- |
| 200 with the body you expected | pass | pass |
| 200 with the wrong body | pass | **fail** |
| 404 your test asked for on purpose | **fail** | pass |
| 500 with a valid JSON error body | **fail** | depends on what you asserted |
| connection refused or timed out | **fail** | fail — there is no response to assert on |

The two middle rows are the ones that cause arguments in a post-mortem. They
are independent metrics measuring independent things.

A run can have 100% checks passing and a non-zero failure rate. That usually
means a test deliberately requesting error responses, which is what the
[practice API](/k6/the-practice-api/)'s `/error` endpoint is for.

The `{ expected_response:true }` sub-row is the same mechanism from the other
side: `http_req_duration` restricted to the requests that succeeded. That is
usually the number you want, since a fast 500 flatters an average.

## Where to look, in order

```text
1  checks_failed        did it do the right thing at all?
2  http_req_failed      did requests error or return unexpected codes?
3  dropped_iterations   did the test apply the load you asked for?
4  http_req_duration    how slow, at the percentiles you care about
5  http_req_waiting     is the slowness the server's?
6  http_req_blocked     or is it connection contention?
7  iteration_duration   does it exceed duration by more than your sleeps?
```

Steps 1 to 3 come first for a reason. A fast run that did the wrong thing, or
applied a third of the intended load, has latency numbers that mean nothing.

**Check that the experiment happened before reading its result.**

## Why it works

Each of these is a stream of samples, not a counter. k6 records every request's
durations from one Go HTTP trace, then prints each stream's statistics at the
end. That is why `avg`, `min`, `med`, `max` and the percentiles all sit on one
line.

The split between phases comes straight from the trace hooks: one pair brackets
the blocked period, another the DNS lookup and connection, another the wait for
the first byte.

`http_req_duration` is then defined as the part that is *about this request* —
sending, waiting, receiving. Blocking and connecting are costs of the
**connection**, which may be shared by many requests or amortised across none.

That definition is defensible, and it is also the trap. From the client's point
of view the connection wait is latency, because the user is waiting. From the
metric's point of view it is not part of the request, because the request had
not started. Both are true, and only one of them is in the number most people
threshold on.

The same reasoning explains `iteration_duration`. It is wall-clock time for one
pass of your function — every request's blocked time, every `sleep`, and all
your own JavaScript. That makes it the only metric that cannot hide anything,
and the only one you cannot interpret without knowing what the script does.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading `http_req_duration` as the user's wait | connection blocking is excluded, so the real wait can be far longer | compare it against `iteration_duration`, minus your own sleeps |
| Thresholding only `http_req_duration` | the gate stays green through connection-pool starvation | gate `http_req_blocked` and `http_req_waiting` as well |
| Reading `avg` | the tail that users actually notice is averaged away | read `p(95)` and `p(99)` |
| Assuming `http_req_failed: 0%` means the checks passed | a 200 with a wrong body satisfies the metric | they are independent — read both lines |
| Treating a 404 as a pass because your check for it passed | the metric still counts it as failed and the gate goes red | expect it, or scope the metric with tags |
| Reporting latency from a run with `dropped_iterations > 0` | the figures describe a lighter load than you configured | fix the shortfall, then re-run before quoting anything |
| Looking for the timing breakdown in the default summary | only three HTTP metrics are printed and the diagnostic ones are missing | run with `--summary-mode=full`, or threshold the metric you need |

## Practice

<details><summary>Produce a summary that shows the full timing breakdown and gates on each part, so a regression names its own culprit.</summary>

```k6
// k6-flags: --summary-mode=full
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    t: { executor: 'per-vu-iterations', vus: 1, iterations: 3 },
  },
  thresholds: {
    // The headline number.
    http_req_duration: ['p(95)<500'],

    // The server's own thinking time. On this fixture it is nearly all of
    // the duration, which is what you want to confirm before blaming the
    // network for anything.
    http_req_waiting: ['p(95)<500'],

    // Connection blocking. Asserting this is the habit worth forming: it is
    // excluded from http_req_duration, so nothing else you threshold will
    // ever catch a starved connection pool.
    http_req_blocked: ['p(95)<500'],

    // The envelope. Must exceed duration, because it contains it — and by
    // how much is exactly the blocked time plus your own code.
    iteration_duration: ['p(95)<2000'],

    // Correctness, as always, separately from speed.
    checks: ['rate==1.0'],
    http_req_failed: ['rate==0.0'],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    // Checking the body matters: a 200 with an empty body is still a 200,
    // and a latency test against a broken endpoint is a fast lie.
    'body has users': (r) => r.json().users.length > 0,
  });
}
```

```output
█ THRESHOLDS

    checks
    ✓ 'rate==1.0' rate=100.00%

    http_req_blocked
    ✓ 'p(95)<500' p(95)=<t>

    http_req_duration
    ✓ 'p(95)<500' p(95)=<t>

    http_req_failed
    ✓ 'rate==0.0' rate=0.00%

    http_req_waiting
    ✓ 'p(95)<500' p(95)=<t>

    iteration_duration
    ✓ 'p(95)<2000' p(95)=<t>


  █ TOTAL RESULTS

    checks_total.......: 6 <rate>/s
    checks_succeeded...: 100.00% 6 out of 6
    checks_failed......: 0.00% 0 out of 6

    ✓ status is 200
    ✓ body has users

    HTTP
    http_req_blocked...............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_connecting............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 3
    http_req_receiving.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_sending...............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_tls_handshaking.......: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_waiting...............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_reqs......................: 3 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 3 <rate>/s

    NETWORK
    data_received..................: 885 B <rate>
    data_sent......................: 228 B <rate>


  █ SCENARIO: t

    checks_total.......: 6 <rate>/s
    checks_succeeded...: 100.00% 6 out of 6
    checks_failed......: 0.00% 0 out of 6

    ✓ status is 200
    ✓ body has users

    HTTP
    http_req_blocked...........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_connecting........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_duration..........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed............: 0.00% 0 out of 3
    http_req_receiving.........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_sending...........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_tls_handshaking...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_waiting...........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_reqs..................: 3 <rate>/s

    EXECUTION
    iteration_duration.........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.................: 3 <rate>/s

    NETWORK
    data_received..............: 885 B <rate>
    data_sent..................: 228 B <rate>
```

Six green thresholds and six passing checks, with the whole breakdown printed.

The point is the **shape** of that threshold list, not any single number:

| Metric | What it tells you |
| --- | --- |
| `http_req_duration` | what you promise |
| `http_req_waiting` | whether the server is the reason |
| `http_req_blocked` | whether the **client** is the reason |
| `iteration_duration` | what the user actually waits |

Four metrics, four different culprits. A test that gates only the first can
tell you something is slow and never which of the three it is.

On a real service the answer is quite often `http_req_blocked` — meaning the
fault was in the load generator's connection pool and the service was fine all
along.

Note the second check too. `r.json().users.length > 0` is what stops this being
a performance test of an endpoint that returns nothing. An empty 200 is fast,
passes a status check, and satisfies every latency threshold on the page.

</details>

:::keypoints
- Four sections: checks for correctness, HTTP for speed and errors, EXECUTION for load applied, NETWORK for bytes.
- `http_req_duration` = sending + waiting + receiving. It does **not** include `http_req_blocked`.
- `http_req_waiting` is time to first byte, and is the closest thing to the server's own thinking.
- `http_req_blocked` is where connection-pool starvation hides, and no duration threshold will catch it.
- `--summary-mode=full` prints metrics k6 was already collecting; a threshold on a metric also makes it print.
- `http_req_failed` counts status codes and transport errors; `checks_succeeded` counts what you asserted. Neither implies the other.
- Confirm the experiment happened — checks, failures, dropped iterations — before reading any latency figure.
:::
