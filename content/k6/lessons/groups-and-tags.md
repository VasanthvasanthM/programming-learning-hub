---
title: Groups and tags
description: Tagging requests so a threshold can apply to one endpoint instead of all of them, and the URL cardinality trap that quietly ruins a dashboard.
kind: lesson
track: k6
block: C · Correctness
order: 9
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-23
answer: Tags are key-value labels attached to metrics, and they let a threshold apply to one endpoint rather than to the whole run. Groups label a section of a script, which tags every metric inside it with the group's name.
faq:
  - question: Why would I tag a request?
    answer: So a threshold can name it. Without tags, every threshold applies to every request, and a fast endpoint's numbers mask a slow one's. A p(95) over a mixed workload describes none of the endpoints in it.
  - question: What is the URL cardinality problem?
    answer: k6 tags each request with its URL by default, so /users/1 and /users/2 become different metrics. A few thousand ids become a few thousand time series, which is slow to store and useless to read. Pass an explicit name tag so they collapse into one.
  - question: Do groups break out in the terminal summary?
    answer: Not in the default summary. Run with --summary-mode=full for a per-scenario, per-group tree, or put a threshold on group_duration with the group tag.
  - question: What is the double colon in group:::browse?
    answer: Group names are paths, and the separator is ::. A top-level group named browse has the full path ::browse, so the threshold key reads group:::browse — one colon for the tag, two for the empty root.
---

A threshold with no tag applies to every request in the run. That is almost
never what you mean.

```text
one p(95) over a mixed workload

  /health      2 ms    x 1000 requests
  /checkout  900 ms    x   10 requests

  p(95) looks excellent. Checkout is broken.
```

Tags are how you say *which* requests a number is about.

## Tagging a request

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    t: { executor: 'per-vu-iterations', vus: 1, iterations: 2 },
  },
  thresholds: {
    // Each endpoint gets its own promise, appropriate to that endpoint.
    'http_req_duration{endpoint:list}': ['p(95)<500'],
    'http_req_duration{endpoint:detail}': ['p(95)<500'],
  },
};

export default function () {
  const list = http.get(`${__ENV.BASE}/users`, {
    tags: { endpoint: 'list' },
  });
  check(list, { 'list ok': (r) => r.status === 200 });

  const detail = http.get(`${__ENV.BASE}/users/1`, {
    tags: { endpoint: 'detail' },
  });
  check(detail, { 'detail ok': (r) => r.status === 200 });
}
```

```output
█ THRESHOLDS

    http_req_duration{endpoint:detail}
    ✓ 'p(95)<500' p(95)=<t>

    http_req_duration{endpoint:list}
    ✓ 'p(95)<500' p(95)=<t>


  █ TOTAL RESULTS

    checks_total.......: 4 <rate>/s
    checks_succeeded...: 100.00% 4 out of 4
    checks_failed......: 0.00% 0 out of 4

    ✓ list ok
    ✓ detail ok

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { endpoint:detail }..........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { endpoint:list }............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 4
    http_reqs......................: 4 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 2 <rate>/s

    NETWORK
    data_received..................: 984 B <rate>
    data_sent......................: 308 B <rate>
```

Two thresholds, each evaluated over its own slice of the traffic. Note what
else appeared: `{ endpoint:detail }` and `{ endpoint:list }` as sub-rows under
`http_req_duration`.

That is worth knowing, because it is the only way to get a per-endpoint
breakdown out of the default summary: **k6 prints a sub-metric row when
something references it.** A tag with no threshold on it is recorded and not
displayed, so if you want to see an endpoint broken out, give it a threshold
even a generous one.

## Scoping a threshold to one stage

This is what the [stages and ramping](/k6/stages-and-ramping/) lesson
promised. A run whose last stage deliberately overloads the service cannot
carry a global error-rate threshold, because the overload stage will fail it
by design. Tag the traffic instead:

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    expected_load: {
      executor: 'per-vu-iterations',
      vus: 2,
      iterations: 2,
      exec: 'normal',
    },
    overload: {
      executor: 'per-vu-iterations',
      vus: 2,
      iterations: 2,
      exec: 'hammer',
      startTime: '1s',
    },
  },
  thresholds: {
    // A promise about the load we actually support...
    'http_req_failed{phase:expected}': ['rate==0.0'],
    // ...and none about the phase designed to hurt. Recorded, not asserted.
    'http_req_duration{phase:overload}': ['p(95)<10000'],
  },
};

export function normal() {
  const res = http.get(`${__ENV.BASE}/users`, { tags: { phase: 'expected' } });
  check(res, { 'expected ok': (r) => r.status === 200 });
}

export function hammer() {
  const res = http.get(`${__ENV.BASE}/slow`, { tags: { phase: 'overload' } });
  check(res, { 'overload ran': (r) => r.status === 200 });
}
```

```output
█ THRESHOLDS

    http_req_duration{phase:overload}
    ✓ 'p(95)<10000' p(95)=<t>

    http_req_failed{phase:expected}
    ✓ 'rate==0.0' rate=0.00%


  █ TOTAL RESULTS

    checks_total.......: 8 <rate>/s
    checks_succeeded...: 100.00% 8 out of 8
    checks_failed......: 0.00% 0 out of 8

    ✓ expected ok
    ✓ overload ran

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { phase:overload }...........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 8
      { phase:expected }...........: 0.00% 0 out of 4
    http_reqs......................: 8 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 8 <rate>/s
    vus............................: <vus>
    vus_max........................: 4 min=4 max=4

    NETWORK
    data_received..................: 1.9 kB <rate>
    data_sent......................: 604 B <rate>
```

The error-rate promise is now scoped to the phase you are prepared to make a
promise about. The overload phase still produces numbers — they are in the
summary — but it cannot turn the build red for doing its job.

## The URL cardinality trap

k6 tags every request with its URL by default. On a parameterised endpoint
that is a disaster:

```text
http.get(`/users/${id}`) for 5,000 ids

  default        5,000 distinct `name` tag values
                 -> 5,000 time series in your output backend
                 -> a dashboard that is slow and tells you nothing

with a name tag  1 time series, named /users/:id
```

The fix is one option:

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: { t: { executor: 'per-vu-iterations', vus: 1, iterations: 1 } },
  thresholds: {
    // All three requests below land in ONE metric, despite three URLs.
    'http_req_duration{name:/users/:id}': ['p(95)<500'],
    'http_reqs{name:/users/:id}': ['count==3'],
  },
};

export default function () {
  for (const id of [1, 2, 3]) {
    const res = http.get(`${__ENV.BASE}/users/${id}`, {
      // `name` is a SYSTEM tag. Setting it replaces the URL k6 would
      // have used, which is exactly the point.
      tags: { name: '/users/:id' },
    });
    check(res, { ok: (r) => r.status === 200 });
  }
}
```

```output
█ THRESHOLDS

    http_req_duration{name:/users/:id}
    ✓ 'p(95)<500' p(95)=<t>

    http_reqs{name:/users/:id}
    ✓ 'count==3' count=3


  █ TOTAL RESULTS

    checks_total.......: 3 <rate>/s
    checks_succeeded...: 100.00% 3 out of 3
    checks_failed......: 0.00% 0 out of 3

    ✓ ok

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { name:/users/:id }..........: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 3
    http_reqs......................: 3 <rate>/s
      { name:/users/:id }..........: 3 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 1 <rate>/s

    NETWORK
    data_received..................: 590 B <rate>
    data_sent......................: 234 B <rate>
```

`count==3` is the proof: three different URLs, one metric. The threshold
counted all three requests under a single `name`, which is what you want in
a dashboard and what you do not get by default.

Use the route template, not a label. `/users/:id` tells a reader which
endpoint it is; `user detail` makes them go and look it up.

## Groups

`group()` labels a section of the script, and everything inside it is tagged
with the group's name.

```k6
import http from 'k6/http';
import { check, group } from 'k6';

export const options = {
  scenarios: {
    t: { executor: 'per-vu-iterations', vus: 1, iterations: 2 },
  },
  thresholds: {
    // Group names are PATHS separated by ::, so a top-level group `browse`
    // has the path `::browse`. Hence the three colons: one for the tag,
    // two for the separator below an unnamed root.
    'group_duration{group:::browse}': ['avg<2000'],
  },
};

export default function () {
  group('browse', function () {
    const res = http.get(`${__ENV.BASE}/users`);
    check(res, { 'list ok': (r) => r.status === 200 });
  });

  group('inspect', function () {
    const res = http.get(`${__ENV.BASE}/users/1`);
    check(res, { 'detail ok': (r) => r.status === 200 });
  });
}
```

```output
█ THRESHOLDS

    group_duration{group:::browse}
    ✓ 'avg<2000' avg=<t>


  █ TOTAL RESULTS

    checks_total.......: 4 <rate>/s
    checks_succeeded...: 100.00% 4 out of 4
    checks_failed......: 0.00% 0 out of 4

    ✓ list ok
    ✓ detail ok

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 4
    http_reqs......................: 4 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 2 <rate>/s

    NETWORK
    data_received..................: 984 B <rate>
    data_sent......................: 308 B <rate>
```

Two things to notice, and the second is the one that disappoints people.

The threshold worked, so `group_duration` is real and you can assert on it.
But look at the `TOTAL RESULTS` section: **there is no per-group breakdown.**
The groups ran, their durations were recorded, and the default summary shows
you nothing about them.

To see the tree, ask for the fuller summary:

```text
k6 run --summary-mode=full script.js

  █ SCENARIO: t
    ↳ GROUP: browse
    ↳ GROUP: inspect
```

That output is not reproduced as a verified block here because this site's k6
runner uses the default summary mode for every example, so the flag's output
is shown above as plain text rather than claimed as a checked run.

## Why it works

A k6 metric is not a single series. It is a name plus a set of tags, and every
sample carries the tags that were in scope when it was taken. `http_req_duration`
is therefore not one thing but a family, and `http_req_duration{endpoint:list}`
selects one member of it.

That is why a threshold key looks the way it does: it is a **selector**, not a
setting. `http_req_duration{endpoint:list}` means "the duration samples whose
`endpoint` tag is `list`", and k6 creates that sub-metric lazily the first time
something refers to it — which is precisely why a tag you never reference is
invisible in the summary. Nothing asked for it, so it was never materialised.

Groups are a convenience built on the same mechanism. `group('browse', fn)`
pushes `browse` onto a path, runs `fn`, and pops it, tagging every sample taken
inside with `group: '::browse'`. There is no separate group machinery — which
explains both the odd `::` syntax and the fact that groups give you no
isolation: a group is a label on samples, not a scope, and a threshold inside
one still applies globally.

The cardinality problem falls out of the same design. `name` is a system tag
that defaults to the request URL, so a parameterised URL produces a distinct
tag value per request, and a distinct tag value means a distinct series. The
storage cost is linear in the number of distinct values, so a UUID in a path
will generate one series per request and make the metric both expensive and
meaningless. Overriding `name` collapses them, and it is the single most
valuable habit in this lesson.

## A threshold that measures nothing

The failure mode that makes all of this worth being careful about: misspell a
tag and the threshold referencing it **passes**.

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: { t: { executor: 'per-vu-iterations', vus: 1, iterations: 1 } },
  thresholds: {
    // Both of these reference endpoint:list, which nothing emits —
    // because the tag below says `endpiont`.
    'http_req_duration{endpoint:list}': ['p(95)<500'],
    'http_reqs{endpoint:list}': ['count>0'],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`, {
    tags: { endpiont: 'list' }, // <- the typo
  });
  check(res, { ok: (r) => r.status === 200 });
}
```

```output
█ THRESHOLDS

    http_req_duration{endpoint:list}
    ✓ 'p(95)<500' p(95)=<t>

    http_reqs{endpoint:list}
    ✗ 'count>0' count=0


  █ TOTAL RESULTS

    checks_total.......: 1 <rate>/s
    checks_succeeded...: 100.00% 1 out of 1
    checks_failed......: 0.00% 0 out of 1

    ✓ ok

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { endpoint:list }............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 1
    http_reqs......................: 1 <rate>/s
      { endpoint:list }............: 0 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 1 <rate>/s

    NETWORK
    data_received..................: 295 B <rate>
    data_sent......................: 76 B <rate>



level=error msg="thresholds on metrics 'http_reqs{endpoint:list}' have been crossed"
```

Read those two verdicts together, because that combination is the whole point:

```text
✓ 'p(95)<500'   the latency gate PASSED
✗ 'count>0'     count=0 — there were no samples to measure
```

The sub-metric is empty, so the percentile is computed over nothing, and
nothing is comfortably under 500. k6 does not warn you that a threshold key
matched no samples — there is no such warning, because a tag value that does
not exist yet is indistinguishable from one that simply has not been seen.

So a latency gate can sit in your CI pipeline, green on every run, measuring
the empty set. The `count` threshold is what turns that from a silent lie into
a red build, and it is the reason the practice solution below asserts counts
alongside every latency promise.

## Common mistakes

**No tags at all**, then reading one `p(95)` across a mixed workload. It
describes no endpoint in the run.

**Parameterised URLs without a `name` tag.** One time series per id.

**Expecting a tag to appear in the summary.** It materialises only when
something references it — give it a threshold.

**Expecting `group()` to scope a threshold.** It does not; it only labels
samples.

**Tagging with high-cardinality values** such as a user id or a timestamp.
Same explosion, different column.

**Forgetting the `::` in a group threshold key.** `group:browse` matches
nothing, and a threshold that matches nothing passes silently.

## Practice

<details><summary>Tag a two-endpoint script so each endpoint carries the promise that suits it, and prove the tags actually matched.</summary>

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    t: { executor: 'per-vu-iterations', vus: 2, iterations: 2 },
  },
  thresholds: {
    // A cheap read: hold it to a tight number.
    'http_req_duration{endpoint:list}': ['p(95)<300'],

    // A known-slow endpoint: a realistic promise, not an aspirational one.
    // The fixture sleeps 120 ms, so 500 is honest and 100 would be a lie
    // that fails every run and gets raised until it means nothing.
    'http_req_duration{endpoint:slow}': ['p(95)<500'],

    // The guard that makes the rest trustworthy. If a tag is misspelled the
    // sub-metric is empty, and an empty threshold PASSES — so assert the
    // counts and the tags cannot silently stop matching.
    'http_reqs{endpoint:list}': ['count==4'],
    'http_reqs{endpoint:slow}': ['count==4'],

    // Correctness still applies across everything.
    http_req_failed: ['rate==0.0'],
    checks: ['rate==1.0'],
  },
};

export default function () {
  const list = http.get(`${__ENV.BASE}/users`, {
    tags: { endpoint: 'list' },
  });
  check(list, { 'list is 200': (r) => r.status === 200 });

  const slow = http.get(`${__ENV.BASE}/slow`, {
    tags: { endpoint: 'slow' },
  });
  check(slow, { 'slow is 200': (r) => r.status === 200 });
}
```

```output
█ THRESHOLDS

    checks
    ✓ 'rate==1.0' rate=100.00%

    http_req_duration{endpoint:list}
    ✓ 'p(95)<300' p(95)=<t>

    http_req_duration{endpoint:slow}
    ✓ 'p(95)<500' p(95)=<t>

    http_req_failed
    ✓ 'rate==0.0' rate=0.00%

    http_reqs{endpoint:list}
    ✓ 'count==4' count=4

    http_reqs{endpoint:slow}
    ✓ 'count==4' count=4


  █ TOTAL RESULTS

    checks_total.......: 8 <rate>/s
    checks_succeeded...: 100.00% 8 out of 8
    checks_failed......: 0.00% 0 out of 8

    ✓ list is 200
    ✓ slow is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { endpoint:list }............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { endpoint:slow }............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 8
    http_reqs......................: 8 <rate>/s
      { endpoint:list }............: 4 <rate>/s
      { endpoint:slow }............: 4 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 4 <rate>/s

    NETWORK
    data_received..................: 1.9 kB <rate>
    data_sent......................: 604 B <rate>
```

Six green thresholds over four iterations, with each endpoint judged by its
own standard.

The `http_reqs{...}: ['count==4']` pair is the part worth stealing, and the
reason is a genuine failure mode rather than a style preference:

```text
a threshold over an EMPTY sub-metric passes

  tags: { endpiont: 'list' }          <- typo
  'http_req_duration{endpoint:list}'  <- matches nothing
  -> no samples -> nothing to breach -> green

Your latency gate is now permanently green and permanently blind.
```

That is the tag equivalent of a test that asserts nothing, and it is
invisible in a passing build — the threshold is listed, it has a tick beside
it, and it is measuring the empty set. Asserting the count turns a silent
mismatch into a red build, which is the only reason to trust the other
thresholds at all.

</details>
