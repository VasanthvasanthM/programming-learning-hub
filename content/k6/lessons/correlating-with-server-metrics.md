---
title: Correlating with server metrics
description: Why a k6 summary shows that a service is slow but never why, what to capture server-side, and how to pull the server's own timings into k6 from a response header.
kind: lesson
track: k6
block: D · Reading results
order: 12
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-24
answer: A load test measures a service from outside, so it can show that latency rose but never which resource caused it. Correlation means capturing server-side signals over the same window and tagging the run so the two sets of numbers line up.
faq:
  - question: Why is the k6 summary not enough on its own?
    answer: It is measured entirely from the client. It can show that p(95) tripled at 400 requests per second, but not whether the cause was CPU, a connection pool, garbage collection or a slow query. All four look identical from outside.
  - question: What should I capture on the server during a load test?
    answer: Utilisation, saturation and errors for each resource — CPU, memory and GC, connection pool in use versus maximum, query time, and queue depth. Queue depth and pool saturation explain most latency curves.
  - question: How do I line up k6's numbers with the server's?
    answer: Tag the run and keep the clocks honest. Pass --tag testid=... so every metric carries it, record the start and end timestamps, and keep both sides on UTC.
  - question: Can k6 see inside the server at all?
    answer: Only what the server tells it. A Server-Timing response header is the standard way to report an internal breakdown, and k6 can parse it into custom metrics.
---

Everything in the k6 summary is measured from **outside** the service. That is
the point of a load test, and also its hard limit.

```text
what k6 can show      p(95) tripled when load reached 400/s
what k6 cannot show   why
```

Five different causes produce the same curve:

- CPU saturation
- connection pool full
- GC pauses
- a slow query
- a noisy neighbour

All five look like "latency rises with load". Telling them apart needs numbers
from the other side of the wire.

On this page you will learn:

- which server-side signals explain a latency curve
- how to tag a run so the two sets of numbers line up
- how to parse `Server-Timing` into k6 metrics
- why the unexplained remainder matters more than the reported phases

Each cause leaves a different server-side fingerprint:

| Cause | Where it shows up server-side | k6 symptom on its own |
| --- | --- | --- |
| CPU saturation | per-core CPU at 100%, run queue climbing | latency rises with load |
| Connection pool full | pending acquires, in-use equals max | latency rises with load |
| GC pauses | pause time, with no matching CPU cost | latency rises with load |
| A slow query | query time by shape, slow log entries | latency rises with load |
| A noisy neighbour | steal time, or nothing at all on your host | latency rises with load |

The right-hand column is the whole problem: the client sees one curve for five
different faults.

## What to capture

For each resource, three things:

| Signal | Meaning | Examples |
| --- | --- | --- |
| Utilisation | how busy | CPU %, pool in-use / max |
| Saturation | how backed up | queue depth, pending acquires |
| Errors | how broken | timeouts, rejections, restarts |

**Saturation is the one people skip and the one that usually holds the answer.**

Utilisation stops telling you anything at 100%. A CPU at 100% looks the same
whether the backlog is two requests or two thousand. Queue depth keeps climbing,
and it tracks the latency you are measuring.

Worth having on any HTTP service:

```text
CPU per core, not averaged     one saturated core is invisible in an average
memory + GC pause time         a GC pause is a latency spike with no CPU cost
connection pool in-use/max     the single most common cause of the curve
DB query time + slow log       by query shape, not aggregate
queue depth / pending acquires the leading indicator
thread or worker count         if it is fixed, it is a hidden concurrency cap
```

## Tagging the run so it can be found

A test you cannot locate afterwards is a test you cannot correlate.

:::syntax
```text
k6 run --tag testid=checkout-2026-12-24-01 script.js
```

A run-wide tag. It is attached to every metric k6 emits, so the run can be
filtered out of a dashboard or quoted in a ticket later.
:::

Every metric k6 emits now carries that tag, your dashboards can be filtered to
the same window, and the run is quotable in a ticket six months later.

Two rules go with it:

- **Keep both sides on UTC.** A run that crosses a timezone boundary and is off
  by an hour correlates against nothing.
- **Record the start and end timestamps.** The interesting part of a server
  graph is often the thirty seconds *after* the load stops, where queue drain,
  pool return and GC catch-up show themselves.

:::warning
Correlating against the wrong hour does not look like an error. It looks like
a server that was perfectly healthy throughout, which is the most expensive
wrong answer available here.
:::

## Pulling the server's own timings into k6

The one way a load test can see inside a service is if the service says so.
`Server-Timing` is the standard header for that, and k6 can parse it.

```k6
import http from 'k6/http';
import { check } from 'k6';
import { Trend } from 'k6/metrics';

export const options = {
  scenarios: { t: { executor: 'per-vu-iterations', vus: 1, iterations: 2 } },
  summaryTrendStats: ['avg', 'max'],
};

// One Trend per server-side phase, so the breakdown lands in the summary
// beside k6's own measurements.
const serverDb = new Trend('server_db_ms');
const serverCache = new Trend('server_cache_ms');
const serverApp = new Trend('server_app_ms');

const PHASES = { db: serverDb, cache: serverCache, app: serverApp };

export default function () {
  const res = http.get(`${__ENV.BASE}/timed`);
  check(res, { 'status is 200': (r) => r.status === 200 });

  // Server-Timing: db;dur=53.2, cache;dur=1.8, app;dur=12.4
  const header = res.headers['Server-Timing'] || '';
  for (const entry of header.split(',')) {
    const [name, ...params] = entry.trim().split(';');
    const dur = params
      .map((p) => /^dur=(.+)$/.exec(p.trim()))
      .find(Boolean);
    if (dur && PHASES[name]) PHASES[name].add(Number(dur[1]));
  }
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 2 <rate>/s
    checks_succeeded...: 100.00% 2 out of 2
    checks_failed......: 0.00% 0 out of 2

    ✓ status is 200

    CUSTOM
    server_app_ms..................: avg=12.4 max=12.4
    server_cache_ms................: avg=1.8 max=1.8
    server_db_ms...................: avg=53.2 max=53.2

    HTTP
    http_req_duration..............: avg=<t> max=<t>
      { expected_response:true }...: avg=<t> max=<t>
    http_req_failed................: 0.00% 0 out of 2
    http_reqs......................: 2 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> max=<t>
    iterations.....................: 2 <rate>/s

    NETWORK
    data_received..................: 454 B <rate>
    data_sent......................: 152 B <rate>
```

The server reported 53.2 ms in the database, 1.8 ms in cache and 12.4 ms in
application code. Those are now k6 metrics — thresholdable, taggable, and in the
same summary as `http_req_duration`.

That changes what you can say. Instead of "the endpoint got slower", you can say
"the endpoint got slower and 80% of it was the database" — from the load
generator alone, with no access to the server's dashboards.

```text
http_req_duration      what the client waited
  = network + queueing + server_db + server_cache + server_app + ...
```

Subtract what the server admits to, and the remainder is yours: time in
transit, time queued, and time the server did not account for.

**Watch that remainder.** Say the gap between `http_req_duration` and the sum of
the phases keeps growing. Time is going somewhere the server is not measuring —
usually an accept queue, or a wait for a worker.

Application profiling will never find it. By the server's own clock, it was
fast.

:::note
`Server-Timing` is reported by the service, so it is only ever as complete as
the service's own instrumentation. Treat the phases as a claim and the
remainder as the thing to investigate.
:::

## Why it works

A load test cannot attribute latency, and that is structural rather than a
missing feature.

A request's duration is a single number that sums every queue, hop and
computation it passed through. Summing destroys the breakdown. There are
infinitely many ways to make up "400 ms", and nothing in the response
distinguishes them.

Correlation recovers the breakdown by adding independent observations of the
same interval. If CPU saturated when latency rose, CPU is a candidate. If it did
not, CPU is eliminated.

That is weaker than tracing — it is association, not causation — but
**elimination is most of the value**, because it rules out the four explanations
somebody would otherwise spend a week on.

:::tip
Decide what you will capture server-side *before* the run, not after reading a
disappointing summary. The window you need is gone by then, and the second run
is never quite the same experiment.
:::

`Server-Timing` gets closer to real attribution, because the server reports its
own internal spans rather than leaving you to infer them. It is the same idea as
distributed tracing, shrunk to fit in a response header. Its great virtue is that
the client can read it, so your load generator, your browser's developer tools
and your synthetic monitors all see the same breakdown.

The arithmetic above is also why the *residual* matters more than the reported
phases. Anything the server measures, it can fix. The dangerous latency is the
part that appears in neither the spans nor the logs, because from inside the
process it never happened.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reporting a load test with no server-side data | you can prove there is a problem and say nothing about where | decide what to capture before the run, and capture it over the same window |
| Averaging CPU across cores | one pegged core disappears into the mean | graph per core |
| Watching utilisation and not saturation | utilisation stops being informative at exactly 100%, when you need it most | track queue depth and pending acquires — they keep climbing |
| Stopping the capture when the test stops | queue drain, pool return and GC catch-up all happen afterwards | keep capturing for a minute past the last request |
| Mismatched clocks or timezones | you correlate against the wrong hour and see a healthy server | keep both sides on UTC and record start and end timestamps |
| No run identifier | the run cannot be found again, compared, or cited | pass `--tag testid=...` on every run |
| Trusting `Server-Timing` as the whole story | the phases cover only what the service instrumented | watch the remainder between duration and the sum of the phases |
| Putting `count` on a Trend threshold | k6 refuses to start — a Trend offers distribution statistics only | count arrivals with a `Counter` beside it |

## Practice

<details><summary>Produce a run that reports both sides of the wire and gates on each, so a regression names its own culprit.</summary>

```k6
import http from 'k6/http';
import { check } from 'k6';
import { Counter, Trend } from 'k6/metrics';

export const options = {
  scenarios: {
    t: { executor: 'per-vu-iterations', vus: 2, iterations: 2 },
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(95)', 'max'],
  thresholds: {
    // The client's view: what the user waits for.
    http_req_duration: ['p(95)<1000'],

    // The server's own account of itself, phase by phase. A regression in
    // any one of these now points at a subsystem instead of at "the API".
    server_db_ms: ['p(95)<200'],
    server_cache_ms: ['p(95)<50'],
    server_app_ms: ['p(95)<100'],

    // Proof that the header was actually parsed: 4 requests x 3 phases.
    // This has to be a COUNTER, not a Trend — `count` is not an available
    // aggregation on a trend metric, and asking for it is a startup error.
    // Without a gate like this, a renamed or missing Server-Timing header
    // leaves the three gates above measuring the empty set, and an empty
    // threshold passes.
    server_timing_phases: ['count==12'],

    http_req_failed: ['rate==0.0'],
    checks: ['rate==1.0'],
  },
};

const serverDb = new Trend('server_db_ms');
const serverCache = new Trend('server_cache_ms');
const serverApp = new Trend('server_app_ms');
const phasesParsed = new Counter('server_timing_phases');
const PHASES = { db: serverDb, cache: serverCache, app: serverApp };

export default function () {
  const res = http.get(`${__ENV.BASE}/timed`);

  check(res, {
    'status is 200': (r) => r.status === 200,
    // The header is a dependency of this test. Assert it exists rather than
    // discovering its absence as four silently-green thresholds.
    'has Server-Timing': (r) => !!r.headers['Server-Timing'],
  });

  const header = res.headers['Server-Timing'] || '';
  for (const entry of header.split(',')) {
    const [name, ...params] = entry.trim().split(';');
    const dur = params.map((p) => /^dur=(.+)$/.exec(p.trim())).find(Boolean);
    if (dur && PHASES[name]) {
      PHASES[name].add(Number(dur[1]));
      phasesParsed.add(1);
    }
  }
}
```

```output
█ THRESHOLDS

    checks
    ✓ 'rate==1.0' rate=100.00%

    http_req_duration
    ✓ 'p(95)<1000' p(95)=<t>

    http_req_failed
    ✓ 'rate==0.0' rate=0.00%

    server_app_ms
    ✓ 'p(95)<100' p(95)=12.4

    server_cache_ms
    ✓ 'p(95)<50' p(95)=1.8

    server_db_ms
    ✓ 'p(95)<200' p(95)=53.2

    server_timing_phases
    ✓ 'count==12' count=12


  █ TOTAL RESULTS

    checks_total.......: 8 <rate>/s
    checks_succeeded...: 100.00% 8 out of 8
    checks_failed......: 0.00% 0 out of 8

    ✓ status is 200
    ✓ has Server-Timing

    CUSTOM
    server_app_ms..................: avg=12.4 min=12.4 med=12.4 p(95)=12.4 max=12.4
    server_cache_ms................: avg=1.8 min=1.8 med=1.8 p(95)=1.8 max=1.8
    server_db_ms...................: avg=53.2 min=53.2 med=53.2 p(95)=53.2 max=53.2
    server_timing_phases...........: 12 <rate>/s

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> p(95)=<t> max=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> p(95)=<t> max=<t>
    http_req_failed................: 0.00% 0 out of 4
    http_reqs......................: 4 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> p(95)=<t> max=<t>
    iterations.....................: 4 <rate>/s

    NETWORK
    data_received..................: 908 B <rate>
    data_sent......................: 304 B <rate>
```

Four requests, eight checks, and a summary carrying the client's latency and the
server's self-report side by side.

The `server_timing_phases` counter is the part worth copying.

It has to be a `Counter`, not another condition on a `Trend`. That is a hard k6
rule, and an easy one to discover the slow way:

```text
thresholds: { server_db_ms: ['p(95)<200', 'count==4'] }

level=error msg="invalid threshold \"count==4\" applied on metric
  server_db_ms; reason: unsupported aggregation method count on metric of
  type trend. supported aggregation methods for this metric are:
  avg, min, max, med, p"
```

A Trend holds a distribution, so it offers distribution statistics and nothing
else. There is no `count` on it. To assert that samples *arrived* at all, you
need a counter beside it.

The good news is that it is a startup error rather than a silent pass. k6 refuses
to run instead of giving you a green gate over an unsupported condition.

What this run can now say:

| Observation | Conclusion |
| --- | --- |
| p(95) rose, `server_db_ms` rose with it | the database |
| p(95) rose, all three phases flat | queueing, the network, or a resource the server does not instrument |

That second row is the valuable one. A load test reporting only
`http_req_duration` cannot tell those two apart, and they lead to completely
different work: one is a query to optimise, the other is a pool to resize or a
queue to find.

</details>

:::keypoints
- k6 measures from outside, so it can show that latency rose and never which resource caused it.
- CPU saturation, a full pool, GC pauses, a slow query and a noisy neighbour all produce the same client-side curve.
- Capture utilisation, saturation and errors per resource — saturation is the one people skip and usually the answer.
- Tag every run with `--tag testid=...`, keep both sides on UTC, and record the start and end times.
- `Server-Timing` is the one way the service can report its own breakdown, and k6 can parse it into custom metrics.
- The residual between `http_req_duration` and the reported phases is the dangerous part: by the server's clock it never happened.
- Correlation eliminates candidates rather than proving causes, and elimination is most of the value.
:::
