---
title: k6 in CI
description: Why a failing check does not fail your build, which tests belong on a pull request, and why latency thresholds on a shared runner produce flaky pipelines.
kind: lesson
track: k6
block: E · In practice
order: 13
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-24
answer: Only thresholds set k6's exit code — a failing check exits 0 and a failing threshold exits 99. So every assertion you want CI to enforce must be backed by a threshold, and latency thresholds belong on dedicated hardware rather than a shared runner.
faq:
  - question: Does a failing check fail the build?
    answer: No. k6 exits 0 when checks fail and 99 when a threshold fails. A check is an observation; a threshold is the gate. Back every check with a checks rate threshold or CI will go green over a broken API.
  - question: What should run on every pull request?
    answer: A smoke test — one VU, a handful of iterations, thresholds on correctness only. It finishes in seconds and catches the thing that actually breaks, which is the script rather than the service.
  - question: Why not run the full load test on every PR?
    answer: Shared CI runners have unpredictable CPU and network, so latency varies between runs for reasons that have nothing to do with your code. The gate flakes, and people learn to ignore it.
  - question: How do I fail the build on a specific condition?
    answer: Put it in thresholds. Anything else — console output, a failing check, a non-zero custom metric — leaves the exit code at 0.
---

Start with the fact that decides everything else about running k6 in a
pipeline.

```text
failed THRESHOLD   ->  k6 exits 99
failed CHECK       ->  k6 exits 0
```

Both of those were measured, and the second one is the trap. **A check that
fails does not fail your build.** It prints a cross, the summary shows
`checks_succeeded: 50.00%`, and the pipeline goes green.

## The gate is the threshold

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: { t: { executor: 'per-vu-iterations', vus: 1, iterations: 2 } },
  // Without this, the failing check below exits 0 and CI is happy.
  thresholds: {
    checks: ['rate==1.0'],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    // Fails on purpose: the API returns {users:[...]}, not an array.
    'body is an array': (r) => Array.isArray(r.json()),
  });
}
```

```output
█ THRESHOLDS

    checks
    ✗ 'rate==1.0' rate=50.00%


  █ TOTAL RESULTS

    checks_total.......: 4 <rate>/s
    checks_succeeded...: 50.00% 2 out of 4
    checks_failed......: 50.00% 2 out of 4

    ✓ status is 200
    ✗ body is an array
      ↳  0% — ✓ 0 / ✗ 2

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



level=error msg="thresholds on metrics 'checks' have been crossed"
```

The threshold is what turned a failing assertion into a failing run. Remove
the `thresholds` block and everything else about that output stays the same —
the cross, the 50%, the counts — while the exit code becomes 0.

So the rule for CI is short: **every check you care about needs
`checks: ['rate==1.0']` behind it**, or the check is documentation rather than
a gate.

## What belongs on a pull request

```text
on every PR        a SMOKE test
                     1 VU, a few iterations, correctness thresholds only
                     runs in seconds, catches 90% of what breaks

nightly / on merge  the real load test
                     on dedicated hardware, latency thresholds included

before a launch     the capacity run, by hand, watched by a person
```

The smoke test is the one people skip and the one that earns its place. What
breaks week to week is rarely the service's capacity — it is the test script:
an endpoint that was renamed, a login flow that changed shape, a response that
is now wrapped in an envelope. A one-VU run catches all of that in about two
seconds.

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    smoke: { executor: 'per-vu-iterations', vus: 1, iterations: 3 },
  },
  thresholds: {
    // Correctness only. Nothing here depends on how loaded the CI runner is.
    checks: ['rate==1.0'],
    http_req_failed: ['rate==0.0'],
    // A ceiling so generous it only fires if something is badly wrong —
    // a timeout, a hung dependency — rather than if the runner is busy.
    http_req_duration: ['p(95)<5000'],
  },
};

export default function () {
  const list = http.get(`${__ENV.BASE}/users`);
  check(list, {
    'list is 200': (r) => r.status === 200,
    'list has users': (r) => r.json().users.length === 3,
  });

  const login = http.post(
    `${__ENV.BASE}/login`,
    JSON.stringify({ username: 'ada', password: 'secret' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(login, {
    'login is 200': (r) => r.status === 200,
    'login returns a token': (r) => !!r.json().token,
  });
}
```

```output
█ THRESHOLDS

    checks
    ✓ 'rate==1.0' rate=100.00%

    http_req_duration
    ✓ 'p(95)<5000' p(95)=<t>

    http_req_failed
    ✓ 'rate==0.0' rate=0.00%


  █ TOTAL RESULTS

    checks_total.......: 12 <rate>/s
    checks_succeeded...: 100.00% 12 out of 12
    checks_failed......: 0.00% 0 out of 12

    ✓ list is 200
    ✓ list has users
    ✓ login is 200
    ✓ login returns a token

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 6
    http_reqs......................: 6 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 3 <rate>/s

    NETWORK
    data_received..................: 1.4 kB <rate>
    data_sent......................: 729 B <rate>
```

Twelve checks across three iterations and six requests, in a run that costs a
couple of seconds — and every one of them is about whether the API still
behaves as the script believes.

## Why latency thresholds flake in CI

```text
a shared CI runner has

  unpredictable CPU        other jobs on the same host
  unpredictable network    shared egress, variable DNS
  cold everything          new container, empty caches, cold JIT
  no fixed baseline        today's runner is not yesterday's
```

A `p(95)<200` gate on that hardware fails for reasons unrelated to your
change. It then gets raised to 500, then to 1000, and once a threshold has
been raised twice to stop it flaking it is no longer measuring anything — it
has become a timeout check wearing a performance gate's clothes.

Two honest options:

```text
dedicated runner       fixed hardware, nothing else on it, same every time
                       -> latency thresholds mean something

shared runner          correctness thresholds only
                       -> record latency as an artifact, do not gate on it
```

Recording without gating is underrated. Write the summary to a file, keep it,
and let the trend be read by a person looking at a graph — a 20% regression is
obvious over thirty runs and invisible in any single pass/fail.

```text
k6 run --out json=results.json --summary-export=summary.json script.js
```

## A pipeline that does the right thing

```yaml
# .github/workflows/smoke.yml
name: API smoke test
on: [pull_request]

jobs:
  smoke:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install k6
        run: |
          curl -fsSL https://dl.k6.io/key.gpg \
            | sudo gpg --dearmor -o /usr/share/keyrings/k6.gpg
          echo "deb [signed-by=/usr/share/keyrings/k6.gpg] https://dl.k6.io/deb stable main" \
            | sudo tee /etc/apt/sources.list.d/k6.list
          sudo apt-get update && sudo apt-get install -y k6

      - name: Smoke test
        # BASE_URL comes from the environment, never from the script.
        # A hard-coded host is how a CI job ends up load-testing production.
        env:
          BASE: ${{ vars.STAGING_URL }}
          API_TOKEN: ${{ secrets.API_TOKEN }}
        # No `|| true`. The exit code IS the result.
        run: k6 run --quiet --no-color smoke.js

      - name: Keep the numbers
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: k6-summary
          path: summary.json
```

Four details in there matter more than the YAML around them:

```text
BASE from the environment    a hard-coded URL eventually points at prod
secrets via secrets:         never in the script, never in the repo
no `|| true`                 that one idiom disables the entire gate
if: always() on the upload   you want the artifact most when it failed
```

## Why it works

k6's exit code is derived from threshold evaluation and nothing else, which
looks arbitrary until you consider what a check is. A check records an
observation about one response; it is a counter increment with a label, and
k6 has no way to know whether a 404 on one request out of a million is a
catastrophe or the point of the test. A threshold, by contrast, is a statement
about the whole run that you wrote deliberately, which makes it the only thing
in the system that carries intent.

So the separation is principled: **checks describe, thresholds decide.** The
cost is that the separation is invisible — a failing check looks exactly like
a problem in the terminal, and the person reading the log has no reason to
suspect the pipeline disagreed. That is why `checks: ['rate==1.0']` belongs in
almost every options block you write, and why its absence is worth treating as
a bug rather than a preference.

The flakiness argument has the same shape. A threshold is a claim that must be
reproducible to be useful, and reproducibility is a property of the
environment rather than of the assertion. On shared hardware a latency claim
is not reproducible, so it cannot be a gate — not because the number is
uninteresting, but because a gate that fires at random trains everybody to
ignore it, and an ignored gate is worse than no gate at all.

## Common mistakes

**Relying on checks to fail the build.** They exit 0.

**`|| true` or `continue-on-error`** on the k6 step. The gate is now
decorative.

**Latency thresholds on a shared runner.** Flaky, then raised, then
meaningless.

**The full load test on every pull request.** Slow, noisy, and it teaches
people to merge through red.

**A hard-coded base URL.** Sooner or later that is production.

**No artifact.** The run that failed is the one whose numbers you wanted.

**Thresholds that were raised to stop them flaking.** Nobody remembers they
were raised; the gate looks real and is not.

## Practice

<details><summary>Write the smoke test you would actually put on a pull request, and make every assertion enforceable.</summary>

```k6
import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

export const options = {
  scenarios: {
    smoke: { executor: 'per-vu-iterations', vus: 1, iterations: 2 },
  },
  thresholds: {
    // The gate. Without this the checks below are decorative.
    checks: ['rate==1.0'],
    http_req_failed: ['rate==0.0'],

    // Generous on purpose: this must not flake on a busy shared runner.
    // It catches a hang, not a regression.
    http_req_duration: ['p(95)<5000'],

    // Proves the script did the work it claims. A smoke test that silently
    // skipped its second request would otherwise pass every gate above.
    endpoints_exercised: ['count==6'],
  },
};

const exercised = new Counter('endpoints_exercised');

export default function () {
  // 1. The read path, including the SHAPE of the response — the thing that
  //    actually changes when somebody refactors a serialiser.
  const list = http.get(`${__ENV.BASE}/users`);
  check(list, {
    'list is 200': (r) => r.status === 200,
    'list is enveloped': (r) => Array.isArray(r.json().users),
    'list has 3 users': (r) => r.json().users.length === 3,
  });
  exercised.add(1);

  // 2. A single record, to catch route changes that the collection hides.
  const one = http.get(`${__ENV.BASE}/users/1`);
  check(one, {
    'detail is 200': (r) => r.status === 200,
    'detail has a name': (r) => typeof r.json().name === 'string',
  });
  exercised.add(1);

  // 3. The auth path. Most API breakages are here, and a smoke test that
  //    only reads will never see them.
  const login = http.post(
    `${__ENV.BASE}/login`,
    JSON.stringify({ username: 'ada', password: 'secret' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(login, {
    'login is 200': (r) => r.status === 200,
    'login returns a token': (r) => !!r.json().token,
  });
  exercised.add(1);
}
```

```output
█ THRESHOLDS

    checks
    ✓ 'rate==1.0' rate=100.00%

    endpoints_exercised
    ✓ 'count==6' count=6

    http_req_duration
    ✓ 'p(95)<5000' p(95)=<t>

    http_req_failed
    ✓ 'rate==0.0' rate=0.00%


  █ TOTAL RESULTS

    checks_total.......: 14 <rate>/s
    checks_succeeded...: 100.00% 14 out of 14
    checks_failed......: 0.00% 0 out of 14

    ✓ list is 200
    ✓ list is enveloped
    ✓ list has 3 users
    ✓ detail is 200
    ✓ detail has a name
    ✓ login is 200
    ✓ login returns a token

    CUSTOM
    endpoints_exercised............: 6 <rate>/s

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 6
    http_reqs......................: 6 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 2 <rate>/s

    NETWORK
    data_received..................: 1.4 kB <rate>
    data_sent......................: 642 B <rate>
```

Fourteen checks and six endpoint visits in a run that takes about as long as
the checkout step before it.

Three choices in there are the answer to the exercise:

```text
checks: ['rate==1.0']        the only reason any check above is enforced
http_req_duration p(95)<5000 a hang detector, not a performance gate
endpoints_exercised count==6 proof the script ran all of itself
```

The last one deserves the most thought, because it defends against the failure
nobody tests for: a smoke test that **stops doing anything** still passes. Wrap
the login call in a condition that silently becomes false, and `checks` stays
at `rate==1.0` over the two checks that remain, `http_req_failed` stays at
zero, and the pipeline is green over a test that no longer tests the auth path.

Counting the work is how a test asserts its own completeness, and it is the
same instinct as the `count` thresholds in the
[groups and tags](/k6/groups-and-tags/) lesson: assert that the samples
arrived, not only that they looked good.

</details>
