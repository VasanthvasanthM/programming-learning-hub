---
title: Installing and running k6
description: Getting the binary on Windows, macOS and Linux, the four flags worth knowing, and what the exit code tells CI that the summary does not.
kind: lesson
track: k6
block: A · The idea
order: 2
runtime: k6
version: k6 2.4.0
tested: yes
reviewed: 2026-12-23
answer: Install the single binary from your package manager, then run k6 run script.js. The exit code is the part CI cares about — zero when every threshold passed, non-zero when one failed, and that is how a load test blocks a deploy.
faq:
  - question: Does k6 need Node installed?
    answer: No. Scripts are JavaScript but k6 is a single Go binary with its own runtime, so there is no node_modules and no package.json. Node APIs are not available either.
  - question: Why does k6 exit non-zero when my test passed?
    answer: A failed threshold exits 99 by default, even though the script ran fine. That is deliberate — it is how a load test fails a build rather than merely reporting.
  - question: Can I use npm packages in a k6 script?
    answer: Not directly. k6 has its own module system and standard library. Some npm packages work if bundled first, but the built-in k6/http and k6/crypto cover most needs.
  - question: What does --quiet actually hide?
    answer: The live progress bar, not the summary. Use it in CI where a redrawing progress bar becomes thousands of lines of control characters in the log.
---

k6 is a single binary. There is no runtime to install alongside it, no
`node_modules`, and no project scaffolding — which is the main practical
difference from every JavaScript tool you have used.

## Installing

```text
Windows      winget install --id GrafanaLabs.k6 --exact
             choco install k6
macOS        brew install k6
Linux        the Grafana apt/yum repository, or the release tarball
Docker       docker run --rm -i grafana/k6 run - < script.js
Any          download the binary from github.com/grafana/k6/releases
```

The Docker form is worth noting for CI: it needs nothing installed on the
runner, and the `- < script.js` reads the script from standard input.

Check it worked:

```text
$ k6 version
k6.exe v2.4.0 (commit/dd9395906d, go1.26.11, windows/amd64)
```

That version matters more than it looks. k6 changed its summary layout and
several metric names between major versions, so a tutorial written against
an older one will show output you cannot reproduce. Every page here states
the version it ran — this track is k6 2.4.0.

## Scripts are JavaScript, not Node

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = { vus: 1, iterations: 2 };

export default function () {
  const res = http.get(`${__ENV.BASE}/health`);
  check(res, { 'is up': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 2 <rate>/s
    checks_succeeded...: 100.00% 2 out of 2
    checks_failed......: 0.00% 0 out of 2

    ✓ is up

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 2
    http_reqs......................: 2 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 2 <rate>/s

    NETWORK
    data_received..................: 340 B <rate>
    data_sent......................: 154 B <rate>
```

The syntax is JavaScript and the environment is not Node. There is no `fs`,
no `require`, no `process`, and no npm. What there is instead:

```text
k6/http       the HTTP client
k6            check, sleep, group, fail
k6/crypto     hashing and HMAC
k6/encoding   base64
k6/data       SharedArray, for test data that must not be copied per VU
__ENV         environment variables, as an object
__VU, __ITER  which virtual user and which iteration you are in
```

`__ENV` is how every script on this site finds the practice API, and how a
real script finds its target without hard-coding an environment.

## The flags worth knowing

```text
--quiet / -q        no progress bar. Essential in CI.
--no-color          no ANSI codes. Also essential in CI logs.
--summary-export    write the end-of-test summary to a JSON file.
-e KEY=value        set an __ENV variable from the command line.
--vus / --iterations / --duration
                    override options from the command line.
--out               stream metrics to InfluxDB, Prometheus, Grafana Cloud.
```

The override flags are a trap worth knowing about rather than using. A script
whose load model lives in `options` is reproducible and reviewable; one whose
model lives in whoever's shell history is neither. Use them to explore, then
put the answer in the file.

## Overriding from the command line

```k6
import http from 'k6/http';
import { check } from 'k6';

// A default the command line can override. The value that ends up in the
// summary is the one that ran, which is why the summary is the record.
export const options = {
  vus: Number(__ENV.VUS || 2),
  iterations: Number(__ENV.ITERATIONS || 6),
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 6 <rate>/s
    checks_succeeded...: 100.00% 6 out of 6
    checks_failed......: 0.00% 0 out of 6

    ✓ status is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 6
    http_reqs......................: 6 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 6 <rate>/s

    NETWORK
    data_received..................: 1.8 kB <rate>
    data_sent......................: 456 B <rate>
```

Two VUs and six iterations, from the defaults. Reading configuration through
`__ENV` with a default in the file is the pattern that survives review: the
committed script is runnable as-is, and CI can still turn the dial.

## The exit code is the point

This is the part that makes k6 a CI tool rather than a reporting tool.

```text
0    the script ran and every threshold passed
99   a threshold failed          <- the one that matters
98   the script threw
104  a setup or teardown error
```

A pipeline step runs `k6 run script.js` and does nothing else. If a threshold
fails, the step fails, and the deploy stops. Nobody has to read the summary
or parse a number out of it — which is exactly why thresholds, rather than
eyeballing percentiles, are how a load test becomes a gate.

```k6
import http from 'k6/http';

export const options = {
  vus: 1,
  iterations: 4,
  thresholds: {
    // Deliberately impossible, to show what a failure looks like.
    http_req_duration: ['max<0.001'],
  },
};

export default function () {
  http.get(`${__ENV.BASE}/health`);
}
```

```output
█ THRESHOLDS

    http_req_duration
    ✗ 'max<0.001' max=<t>


  █ TOTAL RESULTS

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 4
    http_reqs......................: 4 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 4 <rate>/s

    NETWORK
    data_received..................: 680 B <rate>
    data_sent......................: 308 B <rate>



level=error msg="thresholds on metrics 'http_req_duration' have been crossed"
```

The `✗` on the threshold line is what a failing build looks like, and k6
exited 99 to say so. Note that the script itself was fine — four requests,
none failed. **A failed threshold is a verdict about performance, not an
error in the test.**

## Why it works

k6 is a Go program with an embedded JavaScript runtime. That one fact
explains most of its surprises.

The script is JavaScript because a load test needs real logic — conditionals,
loops, parsing a token out of one response to use in the next — and a YAML
or GUI configuration cannot express that. But the runtime is embedded rather
than Node, because k6 needs to run thousands of these concurrently and
schedule them itself. A Node process per virtual user would be unusable at a
hundred VUs, let alone ten thousand.

So the JavaScript you write is not running in an environment that was built
for general programming. It is running in one built for being cheap to
duplicate, and the missing standard library is the price of that — each VU is
a lightweight interpreter instance, not an operating-system process.

The exit code follows from the same design goal. k6 was built to live in a
pipeline, and a pipeline's only reliable input is an exit status. Everything
else — the summary, the JSON export, the streamed metrics — is for humans and
dashboards; the exit code is for the build.

## Common mistakes

**Expecting Node APIs.** No `fs`, no `require`, no npm. The script runs in
k6's own runtime.

**Following a tutorial written for an older k6.** Metric names and the
summary layout both changed. Check `k6 version` against the page.

**Running without `--quiet` in CI.** The progress bar becomes thousands of
lines of control characters.

**Treating exit 99 as a broken test.** It means a threshold failed, which is
the feature working.

**Putting the load model in shell flags.** The committed script then does not
describe the test that ran.

**Hard-coding the target URL.** Use `__ENV`, so the same script can run
against staging and production.

## Practice

<details><summary>Write a script that is runnable as committed, configurable from CI, and fails the build if the service errors at all.</summary>

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: Number(__ENV.VUS || 3),
  iterations: Number(__ENV.ITERATIONS || 9),
  thresholds: {
    // No request may fail, ever. A gate, not a target.
    http_req_failed: ['rate==0.0'],
    // Every check must pass. Catches a 200 with the wrong body.
    checks: ['rate==1.0'],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/users`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'has three users': (r) => r.json('users').length === 3,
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

    checks_total.......: 18 <rate>/s
    checks_succeeded...: 100.00% 18 out of 18
    checks_failed......: 0.00% 0 out of 18

    ✓ status is 200
    ✓ has three users

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 9
    http_reqs......................: 9 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 9 <rate>/s

    NETWORK
    data_received..................: 2.7 kB <rate>
    data_sent......................: 684 B <rate>
```

Nine iterations across three VUs, eighteen checks, two thresholds, exit 0.

Four properties make this a script you can commit rather than a snippet:

```text
defaults in the file     `k6 run script.js` works with no arguments
__ENV overrides          CI can raise the load without editing the script
__ENV.BASE               the target is not hard-coded to one environment
thresholds present       the run has a verdict, so CI has something to fail on
```

The two thresholds are chosen to be gates rather than goals.
`http_req_failed: rate==0.0` and `checks: rate==1.0` are both statements that
nothing went wrong — they do not encode a latency target, which is a
different kind of claim and belongs in a separate threshold you can tune
without weakening these.

Note there is no latency threshold here at all. That is deliberate: a number
like `p(95)<200` is meaningless until you have measured the service and
decided what you are promising, and inventing one to look thorough is how a
threshold ends up being raised every time it fails until it means nothing.

</details>
