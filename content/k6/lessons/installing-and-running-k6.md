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
answer: Install the single binary from your package manager, then run k6 run script.js. The exit code is what CI cares about — zero when every threshold passed, non-zero when one failed. That is how a load test blocks a deploy.
faq:
  - question: Does k6 need Node installed?
    answer: No. Scripts are JavaScript, but k6 is a single Go binary with its own runtime. There is no node_modules and no package.json, and Node APIs are not available.
  - question: Why does k6 exit non-zero when my test passed?
    answer: A failed threshold exits 99, even though the script ran fine. That is on purpose. It is how a load test fails a build instead of just reporting.
  - question: Can I use npm packages in a k6 script?
    answer: Not directly. k6 has its own modules. Some npm packages work if you bundle them first, but the built-in k6/http and k6/crypto cover most needs.
  - question: What does --quiet actually hide?
    answer: The live progress bar, not the summary. Use it in CI, where a redrawing progress bar turns into thousands of lines of control characters.
---

k6 is a single binary.

Nothing to install alongside it. No `node_modules`. No project setup. That is
the big practical difference from other JavaScript tools.

On this page you will learn:

- how to get the binary on any platform
- what a k6 script can and cannot import
- the handful of flags worth remembering
- what each exit code tells a pipeline

## Installing

| Platform | Command |
| --- | --- |
| Windows | `winget install --id GrafanaLabs.k6 --exact` |
| Windows | `choco install k6` |
| macOS | `brew install k6` |
| Linux | the Grafana apt/yum repo, or the release tarball |
| Docker | `docker run --rm -i grafana/k6 run - < script.js` |
| Any | download from github.com/grafana/k6/releases |

The Docker form is handy in CI. It needs nothing installed on the runner, and
`- < script.js` feeds the script in on standard input.

Check it worked:

```text
$ k6 version
k6.exe v2.4.0 (commit/dd9395906d, go1.26.11, windows/amd64)
```

**Check your version against any tutorial you follow.** k6 changed its summary
layout and some metric names between major versions, so older guides show
output you cannot reproduce. Every page here ran on k6 2.4.0.

## Scripts are JavaScript, not Node

:::syntax
```k6
import http from 'k6/http';

export default function () {
  http.get('https://example.test/health');
}
```

Every script is an ES module: `import` from the `k6/*` built-ins, and
`export default` the function one iteration runs.
:::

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

The syntax is JavaScript. The environment is not Node.

There is no `fs`, no `require`, no `process`, no npm. Here is what you get
instead:

```text
k6/http       the HTTP client
k6            check, sleep, group, fail
k6/crypto     hashing and HMAC
k6/encoding   base64
k6/data       SharedArray, for data that must not be copied per VU
__ENV         environment variables, as an object
__VU, __ITER  which virtual user and which iteration you are in
```

What that table means in practice:

| You want | In Node | In k6 |
| --- | --- | --- |
| an HTTP request | `fetch`, `axios` | `import http from 'k6/http'` |
| read a file | `fs.readFileSync` | `open()`, **init stage only** |
| a large dataset shared by every VU | a module-level constant | `SharedArray` from `k6/data` |
| an environment variable | `process.env.BASE` | `__ENV.BASE` |
| a hash or HMAC | `node:crypto` | `k6/crypto` |
| an npm package | `npm install` | bundle it first, or do without |

`__ENV` is how every script here finds the practice API, and how a real script
finds its target without hard-coding it.

:::note
`import` looks like Node and is not. There is no module resolution from
`node_modules`, so a stray `import fs from 'fs'` fails at parse time rather
than at the line that uses it.
:::

## The flags worth knowing

| Flag | What it does |
| --- | --- |
| `--quiet` / `-q` | no progress bar. Essential in CI. |
| `--no-color` | no colour codes. Also essential in CI. |
| `--summary-export` | write the summary to a JSON file. |
| `-e KEY=value` | set an `__ENV` variable. |
| `--vus` / `--iterations` / `--duration` | override `options`. |
| `--out` | stream metrics to InfluxDB, Prometheus, Grafana Cloud. |

Use the override flags to explore, then put the answer in the file.

:::tip
A script whose load model lives in `options` can be reviewed in a pull
request. One that lives in somebody's shell history cannot.
:::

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

Two VUs, six iterations, straight from the defaults.

Reading config from `__ENV` with a default in the file is the pattern that
survives review. The committed script runs as-is, and CI can still turn the
dial.

## The exit code is the point

This is what makes k6 a CI tool rather than a reporting tool.

| Exit code | Meaning |
| --- | --- |
| `0` | ran fine, every threshold passed |
| `99` | **a threshold failed** |
| `98` | the script threw an error |
| `104` | a setup or teardown error |

A pipeline runs `k6 run script.js` and nothing else. A failed threshold fails
the step, and the deploy stops. Nobody reads the summary or greps a number out
of it.

:::warning
Exit 99 and exit 98 look equally red in a pipeline and mean opposite things.
99 is a verdict about the service; 98 is a bug in your script. Print the code
in the job log, or you will debug the wrong thing.
:::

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

That `✗` is what a failing build looks like. k6 exited 99 to say so.

Notice the script itself was fine — four requests, none failed. **A failed
threshold is a verdict about speed, not a bug in your test.**

A threshold expression is a metric name, an operator and a value:

| Expression | Reads as |
| --- | --- |
| `max<0.001` | the slowest value recorded must be below 0.001 |
| `p(95)<200` | the 95th percentile must be below 200 |
| `avg<500` | the mean must be below 500 |
| `rate==0.0` | nothing in this metric may be a failure |
| `count==0` | this must not happen at all |

The statistic on the left (`max`, `avg`, `p(n)`, `rate`, `count`) has to be one
the metric actually keeps: `rate` belongs to a Rate metric, `p(95)` to a Trend.
Mismatch them and k6 rejects the threshold at startup rather than at the end of
the run. See [checks and thresholds](/k6/checks-and-thresholds/).

## Why it works

k6 is a Go program with a JavaScript runtime built into it. That one fact
explains most of the surprises.

The script is JavaScript because a load test needs real logic: conditions,
loops, pulling a token out of one response to use in the next. YAML or a GUI
cannot express that.

But the runtime is not Node, because k6 runs thousands of these at once and
schedules them itself. One Node process per virtual user would fall over at a
hundred VUs, never mind ten thousand.

So each VU is a small, cheap interpreter instance rather than an operating
system process. The missing standard library is the price of that.

The exit code follows from the same goal. k6 was built to live in a pipeline,
and the only thing a pipeline reliably reads is an exit status. The summary
and the JSON export are for people. The exit code is for the build.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting Node APIs | `fs`, `require`, `process` and npm are simply absent | use `k6/http`, `open()` in init, `__ENV` and `k6/crypto` |
| Following a guide written for an older k6 | the summary layout and some metric names do not match what you see | run `k6 version` first and match the guide to it |
| Running without `--quiet` in CI | the redrawing progress bar becomes thousands of lines of control characters | add `--quiet --no-color` to every CI invocation |
| Treating exit 99 as a broken test | someone "fixes" the script when the service was the finding | 99 means a threshold failed — that is the feature working |
| Putting the load model in shell flags | the committed script no longer describes the test that ran | keep `options` in the file and override only to explore |
| Hard-coding the target URL | the script works against one environment and nowhere else | read it from `__ENV` and pass it with `-e BASE=...` |

## Practice

<details><summary>Write a script that runs as committed, is configurable from CI, and fails the build if the service errors at all.</summary>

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

Four things make this committable rather than a snippet:

| Property | Why |
| --- | --- |
| defaults in the file | `k6 run script.js` works with no arguments |
| `__ENV` overrides | CI can raise the load without editing the script |
| `__ENV.BASE` | the target is not tied to one environment |
| thresholds present | the run has a verdict, so CI has something to fail on |

Both thresholds are gates, not goals. They say nothing went wrong. They do not
set a latency target, which is a different kind of promise.

There is no latency threshold here at all, on purpose. A number like
`p(95)<200` means nothing until you have measured the service and decided what
you are promising. Inventing one to look thorough is how a threshold ends up
being raised every time it fails, until it means nothing.

</details>

:::keypoints
- k6 is one binary. No Node, no `node_modules`, no project scaffolding.
- Scripts are JavaScript but the runtime is not Node — imports come from `k6/*`, environment from `__ENV`.
- `--quiet --no-color` belongs on every CI run; the progress bar is for humans.
- Exit 0 means every threshold passed, 99 means one failed, 98 means the script itself threw.
- A failed threshold is a verdict about the service, not a bug in the test.
- Keep the load model in `options` so the committed script is the record of what ran.
:::
