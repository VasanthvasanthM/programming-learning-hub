---
title: The practice API
description: The small HTTP service every k6 example on this site runs against, its endpoints, and why the examples do not load-test somebody else's server.
kind: reference
track: k6
nav: k6
reviewed: 2026-12-23
answer: A tiny local HTTP server with fixed responses, started automatically when these pages are verified. Every k6 example here targets it, so the results are reproducible, work offline, and consume nobody else's bandwidth.
faq:
  - question: Why not load-test httpbin or the k6 demo site?
    answer: Both are somebody's bandwidth, and their latency and rate limits vary. An example that depends on a public endpoint produces different output on different days, so it could never be checked on every build.
  - question: Can I run these examples myself?
    answer: Yes. The server is scripts/k6-target.mjs in this site's repository — run it with node, then point BASE at it. Or point the scripts at any service of your own.
  - question: Why are the timings masked in the output?
    answer: Because they are not reproducible. Two identical runs differ in every percentile, so the build masks them and compares the counts, the check results and the threshold verdicts exactly.
  - question: Does the flaky endpoint fail randomly?
    answer: No, every fourth request, deterministically. A random failure rate would make http_req_failed differ between runs and the example unverifiable.
---

Every k6 script on this site runs against a small HTTP server that lives in
this repository. It is started automatically when the examples are verified,
on a loopback port, and shut down afterwards.

Scripts read its address from `__ENV.BASE`, which is why none of them contain
a hard-coded port.

## Endpoints

```text
GET  /health           {"status":"ok"}
GET  /users            {"users":[ ... 3 users ... ]}
GET  /users/:id        one user, or 404 with {"error":"not found"}
GET  /slow             200 after a deliberate ~120 ms delay
GET  /timed            200 with a Server-Timing header (db, cache, app)
GET  /flaky            500 on every 4th request, 200 otherwise
GET  /error            always 500
POST /login            200 {"token":"..."} for ada/secret, else 401
```

Bodies are fixed rather than generated, so `data_received` in the summary
does not move between runs.

## The first script

```k6
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 1,
  iterations: 3,
};

export default function () {
  const res = http.get(`${__ENV.BASE}/health`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
```

```output
█ TOTAL RESULTS

    checks_total.......: 3 <rate>/s
    checks_succeeded...: 100.00% 3 out of 3
    checks_failed......: 0.00% 0 out of 3

    ✓ status is 200

    HTTP
    http_req_duration..............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
      { expected_response:true }...: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    http_req_failed................: 0.00% 0 out of 3
    http_reqs......................: 3 <rate>/s

    EXECUTION
    iteration_duration.............: avg=<t> min=<t> med=<t> max=<t> p(90)=<t> p(95)=<t>
    iterations.....................: 3 <rate>/s

    NETWORK
    data_received..................: 510 B <rate>
    data_sent......................: 231 B <rate>
```

Three iterations, three requests, three checks — and every count in that
summary is asserted on every build.

## Why not a public endpoint

Three reasons, in order of how much they matter.

**Reproducibility.** A public service's latency, availability and rate limits
all vary. An example whose output depends on them produces a different
summary every day, so it could never be compared against a stored result —
and this site's whole discipline is that a stored result is a claim.

**Offline.** The build checks its own examples. Needing the internet to do
that makes the check fragile in exactly the situations where you most want
it to work.

**Courtesy.** Load-testing somebody else's server to illustrate a tutorial is
rude. `httpbin.org` and `test.k6.io` both exist partly for this, and both are
somebody's bandwidth and somebody's bill. A local target costs nothing and
teaches the same thing.

## What is masked, and why

k6 reports latency percentiles and throughput rates. Neither is reproducible
— two runs of the same script against the same server differ in every one of
them — so the verifier replaces them before comparing:

```text
masked        avg= min= med= max= p(90)= p(95)=   shown as <t>
              requests per second, kB/s            shown as <rate>

asserted      checks_total, checks_succeeded, checks_failed
exactly       http_reqs, http_req_failed, iterations
              every check name and its ✓ or ✗
              every threshold verdict
              data_sent and data_received in bytes
```

The masks are visible in the output on every page, which is the point. A
number that looks authoritative and is not would be worse than no number —
and the figures that *are* printed are facts about the script rather than
about the machine that ran it.

Your own numbers will differ in the masked places and should match in the
rest. If a count differs, something about your setup differs; if a percentile
differs, that is simply your machine.
