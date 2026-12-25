---
title: Percentiles, and why the average lies
description: Why avg describes nobody, what p(95) actually means, why you cannot average two percentiles, and how a page of 40 requests turns a 1% tail into a 33% problem.
kind: lesson
track: k6
block: D · Reading results
order: 11
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-24
answer: An average squashes a lopsided distribution into a number no user experienced. A percentile names a rank — p(95) is the value 95% of requests came in under — which is why thresholds belong on percentiles, and why two percentiles can never be averaged together.
faq:
  - question: What exactly does p(95)=800 mean?
    answer: 95% of the measured requests took 800 ms or less, and 5% took longer. It says nothing about how much longer, which is why p(99) and max are worth reading beside it.
  - question: Why can I not average the p95 of two servers?
    answer: Because a percentile is a rank within one dataset, not a quantity that adds up. The example on this page has two servers whose p95s average to 510 while the p95 of their combined traffic is 69.
  - question: Is k6's percentile exact or estimated?
    answer: Exact for the samples it holds, and interpolated between the two ranks either side of the position. That is why a median of 30 can appear in data containing only 10s and 50s.
  - question: Which percentile should I threshold?
    answer: p(95) for a general promise, and p(99) if the endpoint sits on a path that fans out into many requests. Always read max as well.
---

Here is one line of a k6 summary with three statistics on it. They tell three
different stories.

On this page you will learn:

- why `avg` and `med` can both report values nothing measured
- what `p(95)` claims, and what it refuses to say
- why averaging two percentiles is arithmetic that cannot work
- why a 1% tail becomes a third of your page loads

:::syntax
```k6
export const options = {
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};
```

The statistics printed for every Trend metric. The default list stops at
`p(95)`, so `p(99)` and `max` have to be asked for.
:::

```k6
import { Trend } from 'k6/metrics';

export const options = {
  scenarios: { t: { executor: 'per-vu-iterations', vus: 1, iterations: 1 } },
  // The default list omits p(99). Ask for the statistics you want.
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

// A custom Trend, so the numbers are chosen rather than measured — the
// statistics below are therefore exact and reproducible, which a real
// latency distribution never is.
const latency = new Trend('fake_latency');

export default function () {
  // A plausible shape: most requests hit a cache, some miss, a few hit
  // a cold path or a lock.
  for (let i = 0; i < 50; i++) latency.add(10);
  for (let i = 0; i < 30; i++) latency.add(50);
  for (let i = 0; i < 20; i++) latency.add(800);
}
```

```output
█ TOTAL RESULTS

    CUSTOM
    fake_latency.........: avg=180 min=10 med=30 p(90)=800 p(95)=800 p(99)=800 max=800

    EXECUTION
    iteration_duration...: avg=<t> min=<t> med=<t> p(90)=<t> p(95)=<t> p(99)=<t> max=<t>
    iterations...........: 1 <rate>/s

    NETWORK
    data_received........: 0 B <rate>
    data_sent............: 0 B <rate>
```

Read that line slowly, because **two of those numbers are impossible.**

Every sample was 10, 50, or 800. Nothing else.

| Statistic | Value | Reality |
| --- | --- | --- |
| `avg` | 180 | no request took 180 ms |
| `med` | 30 | no request took 30 ms either |
| `p(90)` | 800 | one request in five took 800 ms |

The average sits between the clusters because that is what averages do to
lopsided data. The median is interpolated between the 10s and the 50s.

The only statistic here matching something real is `p(90)`, and it is alarming:
a fifth of this traffic took eighty times the fastest response. Neither the
average nor the median hints at it.

## What a percentile actually says

```text
p(95) = 800 ms

  means: 95% of measured requests completed in 800 ms or less
  means: 5% took longer
  does NOT say how much longer — that is what max is for
```

A percentile is a **rank**, not a quantity. Everything else in this lesson
follows from that.

| Statistic | Answers | Blind to |
| --- | --- | --- |
| `avg` | what is the total divided by the count? | shape — it lands between clusters |
| `min` | how fast can this possibly be? | everything typical |
| `med` / `p(50)` | what does the middle request see? | both tails |
| `p(90)`, `p(95)` | what do all but the unluckiest few see? | how bad the rest get |
| `p(99)` | what does the unlucky hundredth see? | a lone outlier, which it interpolates away |
| `max` | what is the worst thing that happened? | how often it happens |

No single row is the answer. `p(95)` with `max` beside it is the smallest pair
that does not mislead.

k6 interpolates between the two ranks either side of the position, which is why
`med=30` appeared above:

```text
100 samples, sorted. Median position = 0.5 x (100 - 1) = 49.5

  sorted[49] = 10
  sorted[50] = 50
  halfway    = 30      <- reported, and never measured
```

So a k6 percentile is exact for the samples it holds, and can still report a
value no sample had. Both halves of that matter when someone asks why the median
is not one of the numbers in the data.

## You cannot average two percentiles

This is the most commonly broken rule in performance reporting.

```k6
import { Trend } from 'k6/metrics';

export const options = {
  scenarios: { t: { executor: 'per-vu-iterations', vus: 1, iterations: 1 } },
  summaryTrendStats: ['p(95)'],
};

// Two servers behind one load balancer, and their combined traffic.
const serverA = new Trend('server_a');
const serverB = new Trend('server_b');
const combined = new Trend('both_servers');

export default function () {
  // A: mostly fast, with a bad tail.
  for (let i = 0; i < 90; i++) {
    serverA.add(10);
    combined.add(10);
  }
  for (let i = 0; i < 10; i++) {
    serverA.add(1000);
    combined.add(1000);
  }

  // B: uniformly mediocre, no tail at all.
  for (let i = 0; i < 100; i++) {
    serverB.add(20);
    combined.add(20);
  }
}
```

```output
█ TOTAL RESULTS

    CUSTOM
    both_servers.........: p(95)=69
    server_a.............: p(95)=1000
    server_b.............: p(95)=20

    EXECUTION
    iteration_duration...: p(95)=<t>
    iterations...........: 1 <rate>/s

    NETWORK
    data_received........: 0 B <rate>
    data_sent............: 0 B <rate>
```

Now do the arithmetic everybody does:

```text
p(95) of server A      1000
p(95) of server B        20
                       ----
"average p(95)"         510   <- meaningless

p(95) of the real combined traffic    69
```

**510 against 69.** Not a rounding difference — a factor of seven, in the
direction that makes your service look far worse than it is.

Averaging the two ranks pretends each server's 95th percentile describes the
same slice of one shared population. Combining the traffic re-sorts all 200
samples, and the 95% position lands somewhere neither original rank anticipated.

The same error in its everyday disguises:

- averaging p95 across servers
- averaging p95 across one-minute buckets
- averaging p95 across a week of daily reports

:::warning
All three look like ordinary reporting, and all three are the same error. If a
dashboard shows you "average p95", the number it displays corresponds to no
measurable property of the system.
:::

If you need a percentile over combined traffic, you need the **samples**, not
the percentiles. That is exactly why metrics backends store histograms rather
than computed percentiles: a histogram can be merged, a percentile cannot.

| Statistic | Combines across sources? | Needs |
| --- | --- | --- |
| `count`, `sum` | yes | nothing but addition |
| `avg` | yes | the sum and the count of each source |
| `min`, `max` | yes | the extremes alone |
| `p(n)` | **no** | the samples themselves, or a mergeable histogram |

## Why p(99) matters more than it looks

A single request has a 1% chance of landing in the p(99) tail. A *page* is
rarely a single request.

```k6
import { Trend } from 'k6/metrics';

export const options = {
  scenarios: { t: { executor: 'per-vu-iterations', vus: 1, iterations: 1 } },
  summaryTrendStats: ['max'],
};

// The script computes the arithmetic, so the output is a checked claim
// rather than a number quoted in prose.
const pagesAffected = new Trend('percent_of_pages_hitting_the_p99_tail');

export default function () {
  for (const requests of [1, 10, 40, 100]) {
    // P(at least one request in the slowest 1%) = 1 - 0.99^n
    pagesAffected.add(100 * (1 - Math.pow(0.99, requests)));
  }
}
```

```output
█ TOTAL RESULTS

    CUSTOM
    percent_of_pages_hitting_the_p99_tail...: max=63.396766

    EXECUTION
    iteration_duration......................: max=<t>
    iterations..............................: 1 <rate>/s

    NETWORK
    data_received...........................: 0 B <rate>
    data_sent...............................: 0 B <rate>
```

The `max` there is the figure for a 100-request page. The whole series is the
point:

| Requests per page | Chance the page contains a p(99) request |
| --- | --- |
| 1 | 1.0% |
| 10 | 9.6% |
| 40 | **33.1%** |
| 100 | 63.4% |

A modern page making forty requests — API calls, fonts, images, a few
third-party scripts — contains a p(99) response **a third of the time**.

The tail you dismissed as "one percent of requests" is a third of your page
loads. If any of those requests blocks rendering, it is a third of your users.

:::note
This is why `p(99)` belongs on any endpoint that sits on a fan-out path. The
per-request probability has not changed; the number of chances has.
:::

## Why it works

The mean and a percentile answer different questions, and the difference is not
a matter of taste.

A mean is the value that minimises total squared error. That makes it the right
summary when data clusters around one centre, and the wrong one the moment it
does not. Squaring gives distant points enormous pull, so a handful of
five-second responses drags the mean out into the empty space between clusters.

`avg=180` for data made of 10s, 50s and 800s is not a bug. It is the mean doing
its job on a distribution with no single centre to find.

A percentile assumes nothing about shape. It sorts and counts, so its value is
always near an actual observation. That robustness is the whole reason to prefer
it: latency distributions are reliably multi-modal. A cache hit, a cache miss, a
lock and a retry are genuinely different populations sharing one metric.

Rank is also why percentiles do not combine. Sorting is not a linear operation,
so there is no formula that turns `p95(A)` and `p95(B)` into `p95(A ∪ B)`. The
answer depends on how many samples each set contributed and where they
interleave — information the two percentiles have already thrown away.

Means *do* combine, given the counts. That is the one thing a mean is better at,
and why monitoring systems store sums and counts alongside histograms.

:::tip
When a percentile has to span sources or time, aggregate the samples and
compute once. Quoting a percentile of percentiles is the one reporting mistake
on this page that survives review, because the output looks entirely normal.
:::

The compounding arithmetic comes from the same place. A page escapes the tail
only if every one of its `n` requests does, with probability `(1 - q)^n`. That
decays geometrically, and geometric decay is fast.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reporting the average | the headline describes a user who does not exist | quote `p(95)` with `max` beside it |
| Averaging percentiles across servers, shards or time buckets | the figure is out by a factor of seven in the example above | aggregate the samples, or merge histograms, then compute once |
| Thresholding `avg` | a handful of ten-second requests cannot move a mean built from thousands of fast ones, so the gate never fires | gate on `p(95)` and `p(99)` |
| Reading `p(95)` without `max` | a 5% tail of 600 ms and one of 40 seconds look identical | always print `max` |
| Assuming `p(99)` is a rare edge case | on a 40-request page it appears in a third of page loads | gate `p(99)` on anything in a fan-out path |
| Forgetting `summaryTrendStats` | `p(99)` is never printed, so the tail is invisible | list the statistics you intend to read |
| Trusting `p(99)` on a small sample | it interpolates between the cluster and the outlier and resembles neither | read `max`, and give the run enough volume for the slowest percent to be a population |
| Comparing percentiles between runs of different lengths | a longer run has more chances to catch an outlier | compare runs with the same fixed `iterations` |
| Writing the same threshold key twice | JavaScript keeps the last one and discards the first, silently | put several conditions in one array |

## Practice

<details><summary>Build a summary that makes a tail problem impossible to miss, and gate on the percentile that catches it.</summary>

```k6
import http from 'k6/http';
import { check } from 'k6';
import { Trend } from 'k6/metrics';

export const options = {
  scenarios: {
    t: { executor: 'per-vu-iterations', vus: 2, iterations: 3 },
  },
  // Ask for the tail. The default list stops at p(95), which is precisely
  // where a tail problem starts being interesting.
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    // The promise users feel, at a rank rather than at a mean. Deliberately
    // not avg: an average built from thousands of fast requests cannot be
    // moved by a handful of ten-second ones, so a gate on it never fires.
    'http_req_duration{endpoint:list}': ['p(95)<500', 'p(99)<1000'],

    http_reqs: ['count==6'],
    checks: ['rate==1.0'],
  },
};

// A known distribution alongside the real measurements, so the summary
// carries a worked example of the shape you are looking for.
const illustration = new Trend('worked_example');

export default function () {
  const res = http.get(`${__ENV.BASE}/users`, { tags: { endpoint: 'list' } });
  check(res, { 'list is 200': (r) => r.status === 200 });

  // 99 fast, 1 slow — the canonical "my average looks fine" distribution.
  for (let i = 0; i < 99; i++) illustration.add(20);
  illustration.add(5000);
}
```

```output
█ THRESHOLDS

    checks
    ✓ 'rate==1.0' rate=100.00%

    http_req_duration{endpoint:list}
    ✓ 'p(95)<500' p(95)=<t>
    ✓ 'p(99)<1000' p(99)=<t>

    http_reqs
    ✓ 'count==6' count=6


  █ TOTAL RESULTS

    checks_total.......: 6 <rate>/s
    checks_succeeded...: 100.00% 6 out of 6
    checks_failed......: 0.00% 0 out of 6

    ✓ list is 200

    CUSTOM
    worked_example.................: avg=69.8 min=20 med=20 p(90)=20 p(95)=20 p(99)=69.8 max=5000

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> p(90)=<t> p(95)=<t> p(99)=<t> max=<t>
      { endpoint:list }............: avg=<t> min=<t> med=<t> p(90)=<t> p(95)=<t> p(99)=<t> max=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> p(90)=<t> p(95)=<t> p(99)=<t> max=<t>
    http_req_failed................: 0.00% 0 out of 6
    http_reqs......................: 6 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> p(90)=<t> p(95)=<t> p(99)=<t> max=<t>
    iterations.....................: 6 <rate>/s

    NETWORK
    data_received..................: 1.8 kB <rate>
    data_sent......................: 456 B <rate>
```

Look at `worked_example`, not the HTTP numbers. For every 99 samples at 20 ms
there is one at 5000 ms:

| Statistic | Value | What it suggests |
| --- | --- | --- |
| `avg` | 69.8 | a slightly slow service |
| `med` | 20 | a fast service |
| `p(90)` | 20 | still fast |
| `p(95)` | 20 | still fast |
| `p(99)` | 69.8 | a hint, and a misleading one |
| `max` | 5000 | **what actually happened** |

Two rows matter more than the rest of this page.

**`p(95)` reports 20 ms** for a service that regularly takes five seconds. The
99% of fast samples push the 95% rank well inside the fast cluster, so the gate
everyone writes — `p(95)<500` — passes comfortably.

**`p(99)` reports 69.8 ms, not 5000.** It moved, but nowhere near the truth.
That is the interpolation from earlier: the 99% position lands between the last
20 and the first 5000, so k6 reports a point one percent of the way along that
gap. A reader seeing `p(99)=69.8` concludes the worst case is about 70 ms. It is
seventy times that.

```text
always read max           the only statistic that sees a lone outlier
p(99) is interpolated     it reports a point BETWEEN the cluster and the
                          outlier, which resembles neither
p(99) needs volume        at 100 samples it barely moves; at 10,000 the
                          slowest percent is a population, not an accident
one slow request is       on a 40-request page, a third of page loads
  not one slow user       contain one
```

One last trap, since the options object is where it bites. A threshold key
written twice is **silently discarded**, because a JavaScript object cannot hold
two identical keys. The second wins, the first vanishes, and neither k6 nor
JavaScript says a word. Put several conditions in the array instead.

</details>

:::keypoints
- A percentile is a rank, not a quantity. `p(95)=800` means 95% came in at or under 800, and says nothing about the rest.
- `avg` lands between clusters and `med` is interpolated, so both can report values no request ever had.
- Percentiles cannot be averaged. Counts, sums, means, mins and maxes combine; ranks do not.
- Histograms are stored instead of computed percentiles precisely because a histogram can be merged.
- Always read `max` next to `p(95)` — it is the only statistic that sees a lone outlier.
- A 1% tail reaches a third of page loads once a page makes forty requests.
- `summaryTrendStats` is how you get `p(99)` and `max` printed at all.
:::
