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
    answer: Time to first byte — the gap between finishing the request and the first byte of the response. On most services it is nearly all of http_req_duration and is the closest thing to the server's own thinking time.
  - question: Why can I not see http_req_waiting in my summary?
    answer: The default summary shows only duration, failed and reqs. Run with --summary-mode=full for the whole breakdown, or put a threshold on the metric you want displayed.
  - question: What does http_req_failed actually count?
    answer: Responses outside the expected range, which defaults to 2xx and 3xx. A 404 is therefore a failure by default, and a connection error always is. It is not the same as a failed check.
---

The summary has four sections, and they answer four different questions.

```text
checks        did the responses say what I expected?
HTTP          how fast, and how many failed?
EXECUTION     how much load did I actually apply?
NETWORK       how much data moved?
```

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

Three HTTP metrics. That is what the default summary gives you, and for
diagnosing anything it is not enough.

## The breakdown the default output hides

The same script, run with one extra flag:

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

Nine HTTP metrics instead of three, plus a per-scenario repeat of the whole
set. **Nothing about the test changed** — those metrics were always being
collected, and the default summary simply does not print them.

That matters because the hidden ones are the diagnostic ones. `http_req_duration`
tells you there is a problem; `http_req_waiting` and `http_req_blocked` tell
you whose problem it is.

## What each metric is

```text
http_req_blocked        waiting for a free connection, plus DNS
http_req_connecting     establishing the TCP connection
http_req_tls_handshaking  the TLS handshake
http_req_sending        writing the request
http_req_waiting        time to first byte — the server thinking
http_req_receiving      reading the response body
http_req_duration       sending + waiting + receiving
```

The last line is the one to commit to memory, because of what it leaves out.

Every timing on this site is masked as `<t>`, because a latency figure from
the build machine is not a fact about your code. So here are the real averages
from one unmasked run of the script above, purely to show that the arithmetic
holds:

```text
http_req_duration = sending + waiting + receiving

  sending       0s
  waiting       9.03ms
  receiving     0.29ms
                -------
  duration      9.32ms   <- 9.32ms, exactly

NOT included: blocked (2.00ms), connecting (1.69ms)
```

Those six numbers are the one place on this page where you are being asked to
take a measurement on trust. Reproduce it with
`k6 run --summary-mode=full` against anything and the identity will hold
there too.

## The metric that is not in duration

`http_req_blocked` is time your VU spent waiting for a connection before the
request was even sent, and it is **excluded from `http_req_duration`**.

That exclusion is the single most misleading thing in the summary:

```text
a service under connection-pool starvation

  http_req_duration   12 ms     "the service is fast"
  http_req_blocked   800 ms     every request queued for a connection
  iteration_duration 820 ms     what the user actually experienced
```

Every latency threshold you are likely to write is on `http_req_duration`, so
the gate is green, the dashboard is green, and real users are waiting most of
a second. The symptom appears only in `http_req_blocked` — which the default
summary does not print — or as an unexplained gap between `http_req_duration`
and `iteration_duration`.

So when latency complaints do not match your test results, compare those two
numbers before anything else.

## Reading `http_req_failed`

```text
http_req_failed................: 0.00% 0 out of 2
```

This counts responses outside the **expected range**, which defaults to 2xx
and 3xx. Two consequences people trip over:

```text
a 404 counts as FAILED by default
  even when your test is deliberately asking for a missing record

a 500 with a valid JSON error body counts as FAILED
  even if your check passed, because the check and the metric are
  independent
```

`http_req_failed` is about status codes and transport errors.
`checks_succeeded` is about what you asserted. A run can have 100% checks
passing and a non-zero failure rate, and that combination usually means a
test that is deliberately requesting error responses — exactly what the
[practice API](/k6/the-practice-api/) page's `/error` endpoint is for.

The `{ expected_response:true }` sub-row you can see in the output above is
the same mechanism from the other side: it is `http_req_duration` restricted
to the requests that succeeded, which is usually the number you want, since
a fast 500 flatters an average.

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

Steps 1 to 3 come first for a reason: a fast run that did the wrong thing, or
applied a third of the intended load, has latency numbers that mean nothing at
all. Check that the experiment happened before reading its result.

## Why it works

Every one of these is a sample stream, not a counter. k6 records each HTTP
request as a set of durations taken from one Go HTTP trace, and the summary
prints each stream's statistics at the end — which is why `avg`, `min`, `med`,
`max` and the percentiles all appear on one line.

The split between the phases comes straight from the trace hooks:
`GetConn`/`GotConn` bracket the blocked period, `DNSStart`/`DNSDone` and
`ConnectStart`/`ConnectDone` the lookup and connection,
`WroteRequest`/`GotFirstResponseByte` the wait. `http_req_duration` is then
defined as the part that is *about this request* — sending, waiting,
receiving — while blocking and connecting are costs of the *connection*,
which may be shared by many requests or amortised across none.

That definition is defensible and it is also the trap. From the client's point
of view the connection wait is latency, because the user is waiting; from the
metric's point of view it is not part of the request, because the request had
not started. Both are true, and only one of them is in the number most people
threshold on.

The same reasoning explains `iteration_duration`. It is wall-clock time for
one pass of the exported function — every request's blocked time, every
`sleep`, and all your own JavaScript — which makes it the only metric that
cannot hide anything, and the only one you cannot interpret without knowing
what the script does.

## Common mistakes

**Reading `http_req_duration` as the user's wait.** It excludes connection
blocking.

**Thresholding only `http_req_duration`.** Green while the pool starves.

**Reading `avg`.** Use percentiles; the next lesson is about why.

**Assuming `http_req_failed: 0%` means the checks passed.** They are
independent.

**Treating a 404 as a pass** because the check for it passed. The metric still
counts it failed.

**Reporting latency from a run with `dropped_iterations > 0`.** The load you
measured is not the load you configured.

**Looking for the timing breakdown in the default summary.** It is not
printed; use `--summary-mode=full`.

## Practice

<details><summary>Produce a summary that shows the full timing breakdown AND proves the duration arithmetic, using thresholds rather than eyeballing.</summary>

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

Six green thresholds and six passing checks over three iterations, with the
whole breakdown printed.

The point of the exercise is the shape of that threshold list rather than any
individual number:

```text
http_req_duration    what you promise
http_req_waiting     whether the server is the reason
http_req_blocked     whether the CLIENT is the reason
iteration_duration   what the user actually waits
```

Four metrics, four different culprits. A test that thresholds only the first
can tell you that something is slow and never which of the three it is — and
on a real service the answer is quite often `http_req_blocked`, which is to
say the fault was in the load generator's connection pool and the service was
fine all along.

Note also the second check. `r.json().length > 0` is what stops this being a
performance test of an endpoint that returns nothing: an empty 200 is fast,
passes a status check, and satisfies every latency threshold on the page.

</details>
