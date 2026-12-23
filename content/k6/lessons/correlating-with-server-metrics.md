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
answer: A load test measures the outside of a service, so it can establish that latency rose but never which resource caused it. Correlation means capturing server-side signals over the same window and tagging the run so the two sets of numbers can be lined up.
faq:
  - question: Why is the k6 summary not enough on its own?
    answer: It is measured entirely from the client. It can tell you that p(95) tripled at 400 requests per second, but not whether the cause was CPU, a connection pool, garbage collection, or a slow query — all of which look identical from outside.
  - question: What should I capture on the server during a load test?
    answer: Utilisation, saturation and errors for each resource — CPU, memory and GC, connection pool in use versus maximum, database query time, and queue depth. Queue depth and pool saturation are the two that most often explain a latency curve.
  - question: How do I line up k6's numbers with the server's?
    answer: Tag the run and keep the clocks honest. Pass --tag testid=... so every metric carries it, record the start and end timestamps, and make sure both sides are in UTC.
  - question: Can k6 see inside the server at all?
    answer: Only what the server tells it. A Server-Timing response header is the standard way to report an internal breakdown, and k6 can parse it into custom metrics — which this lesson does.
---

Everything in the k6 summary is measured from **outside** the service. That is
the point of a load test and also its hard limit.

```text
what k6 can establish      p(95) tripled when load reached 400/s
what k6 cannot establish   why

  CPU saturation           looks like: latency rises with load
  connection pool full     looks like: latency rises with load
  GC pauses                looks like: latency rises with load
  a slow query             looks like: latency rises with load
  a noisy neighbour        looks like: latency rises with load
```

All five produce the same curve. Picking between them requires numbers from
the other side of the wire.

## What to capture

```text
per resource, three things:

  utilisation   how busy      CPU %, pool in-use / max
  saturation    how backed up queue depth, run queue, pending acquires
  errors        how broken    timeouts, rejections, restarts
```

Saturation is the one people skip and the one that usually holds the answer.
Utilisation saturates at 100% and then stops telling you anything — a CPU at
100% looks the same whether the backlog is two requests or two thousand —
whereas queue depth keeps climbing and is roughly proportional to the latency
you are measuring.

The specific signals worth having on an HTTP service:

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

```text
k6 run --tag testid=checkout-2026-12-24-01 script.js

  every metric k6 emits now carries that tag
  your server dashboards can be filtered to the same window
  the run is quotable in a ticket six months later
```

Two practical rules go with it. Keep both sides on **UTC**, because a test run
across a timezone boundary that is off by an hour correlates against nothing.
And record the start and end timestamps of the run itself, since the
interesting part of a server graph is usually the thirty seconds *after* the
load stops — that is where queue drain, pool return and GC catch-up show
themselves.

## Pulling the server's own timings into k6

The one way a load test can see inside the service is if the service says so.
`Server-Timing` is the standard header for that, and k6 can parse it into
custom metrics.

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
application code, and those are now k6 metrics — thresholdable, tagged, and in
the same summary as `http_req_duration`.

That changes the kind of statement you can make. Instead of "the endpoint got
slower", you can say "the endpoint got slower and 80% of it was the database",
from the load generator alone, with no access to the server's dashboards.

```text
http_req_duration      what the client waited
  = network + queueing + server_db + server_cache + server_app + ...

Subtract what the server admits to and the remainder is yours:
  time in transit, time queued, and time the server did not account for.
```

That remainder is worth watching. A growing gap between `http_req_duration`
and the sum of the `Server-Timing` phases means time is going somewhere the
server is not measuring — most often waiting in an accept queue or for a
worker — and that is a class of problem no amount of application profiling
will find, because by the server's own clock it was fast.

## Why it works

The reason a load test cannot attribute latency is structural rather than a
missing feature. A request's duration is a single scalar that sums every
queue, hop and computation it passed through, and summing destroys the
decomposition: there are infinitely many breakdowns consistent with "400 ms",
and nothing in the response distinguishes them.

Correlation recovers the decomposition by adding independent observations of
the same interval. If CPU saturated at the same moment latency rose, CPU is a
candidate; if it did not, CPU is eliminated. This is weaker than tracing — it
is association, not causation, and a load test can rarely do better — but
elimination is most of the value, because it rules out the four explanations
somebody will otherwise spend a week on.

`Server-Timing` is the exception that gets closer to real attribution,
because the server is reporting its own internal spans rather than leaving you
to infer them. It is the same idea as distributed tracing, reduced to
something that fits in a response header, and its great virtue is that the
client can read it — which means your load generator, your browser's developer
tools and your synthetic monitors all see the same breakdown without being
wired into your observability stack.

The arithmetic above is also why the *residual* matters more than the reported
phases. Anything the server measures, it can fix. The dangerous latency is the
part that appears in neither the application's spans nor its logs, because
from inside the process it never happened.

## Common mistakes

**Reporting a load test with no server-side data.** It establishes that there
is a problem and nothing about where.

**Averaging CPU across cores.** One pegged core disappears.

**Watching utilisation and not saturation.** Utilisation stops being
informative at 100%, which is exactly when you need it.

**Stopping the capture when the test stops.** Queue drain and GC catch-up
happen afterwards.

**Mismatched clocks or timezones.** Correlation against the wrong hour finds
nothing and looks like a clean bill of health.

**No run identifier.** The test cannot be found again, compared, or cited.

**Trusting `Server-Timing` as the whole story.** It covers what the server
instrumented; the gap to `http_req_duration` is the interesting part.

**Putting `count` on a Trend threshold.** Not a supported aggregation — k6
refuses to start. Count with a `Counter`.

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

Four requests, eight checks, and a summary that carries the client's latency
and the server's self-report side by side.

The `server_timing_phases` counter is the part worth copying, and the reason
it is a `Counter` rather than another condition on a `Trend` is a hard k6
rule that is easy to discover the slow way:

```text
thresholds: { server_db_ms: ['p(95)<200', 'count==4'] }

level=error msg="invalid threshold \"count==4\" applied on metric
  server_db_ms; reason: unsupported aggregation method count on metric of
  type trend. supported aggregation methods for this metric are:
  avg, min, max, med, p"
```

A trend holds a distribution, so it offers distribution statistics and
nothing else — there is no `count` on it. To assert that samples *arrived* at
all you need a counter beside it, which is exactly what `server_timing_phases`
is for. It is a startup error rather than a silent pass, which is the one
piece of good news: k6 refuses to run instead of giving you a green gate over
an unsupported condition.

```text
what this run can now say

  p(95) rose          and server_db_ms rose with it   -> the database
  p(95) rose          and all three phases flat       -> queueing, or the
                                                         network, or a
                                                         resource the server
                                                         does not instrument
```

That second row is the valuable one. A load test that reports only
`http_req_duration` cannot distinguish those two cases, and they lead to
completely different work: one is a query to optimise, the other is a pool to
resize or a queue to find.

</details>
