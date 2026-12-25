---
title: Matrix builds in GitHub Actions — with examples
description: How strategy.matrix expands one job into many, what include and exclude actually do to that list, and why fail-fast cancels work you wanted.
kind: lesson
track: devops
block: D · CI/CD
order: 29
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A matrix is the cartesian product of its lists, so two keys with three values each become nine jobs. exclude removes combinations from that product and include adds or extends entries afterwards, which is why include can both expand existing jobs and append new ones.
faq:
  - question: How many jobs does a matrix create?
    answer: The product of the list lengths. Three operating systems and four language versions is twelve jobs, each a full runner with its own checkout and install, so the cost grows multiplicatively rather than additively.
  - question: What is the difference between include and exclude?
    answer: exclude removes combinations from the product. include runs afterwards and either adds extra keys to matching existing combinations or appends a whole new combination if it matches none.
  - question: Why did my other matrix jobs get cancelled?
    answer: fail-fast defaults to true, so the first failing job cancels every sibling still running. Set fail-fast false when you want the full picture of which combinations fail.
  - question: How do I stop a matrix from using all the runners?
    answer: Set max-parallel to a number. The same jobs still run, just fewer at a time, which matters when your account has a concurrency limit shared with other repositories.
  - question: Can one matrix combination be allowed to fail?
    answer: Yes, with continue-on-error on the job and an expression referring to the matrix value. The job still reports its own result but no longer fails the workflow, which is how nightly or beta versions are usually handled.
---

One job definition, many runners. A matrix is how you test three Node versions
on three operating systems without writing nine jobs — and how people
accidentally start 48 runners for a small change.

On this page you will learn how to:

- turn one job definition into many runners
- apply `exclude` and `include` in the order Actions actually applies them
- read a cancelled sibling for what it is, rather than as a pass
- keep a matrix from quietly becoming expensive

:::syntax
```yaml
    strategy:
      matrix:
        os: [ubuntu-latest, windows-latest]
        node: [20, 22]
```

Every list is multiplied together. Two lists of two is four jobs.
:::

## The pieces at a glance

| Key | What it does |
| --- | --- |
| `strategy.matrix` | The lists to combine |
| `exclude:` | Remove combinations from the product |
| `include:` | Add keys to matching combinations, or append new ones |
| `fail-fast:` | Cancel siblings on the first failure (default `true`) |
| `max-parallel:` | Cap how many run at once |
| `matrix.<key>` | The value for this particular job |
| `continue-on-error:` | Let one combination fail without failing the run |

## The basic form

```yaml
jobs:
  test:
    runs-on: ${{ matrix.os }}
    strategy:
      matrix:
        os: [ubuntu-latest, windows-latest, macos-latest]
        node: [18, 20, 22]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ matrix.node }}
      - run: npm ci
      - run: npm test
```

Nine jobs, named `test (ubuntu-latest, 18)` and so on. Each is a clean runner:
its own checkout, its own install, its own cache lookup.

```bash
$ gh run view 12584331902
✓ main CI · 12584331902
Triggered via push about 6 minutes ago

JOBS
✓ test (ubuntu-latest, 18) in 1m14s (ID 35117742901)
✓ test (ubuntu-latest, 20) in 1m09s (ID 35117742902)
✓ test (ubuntu-latest, 22) in 1m11s (ID 35117742903)
✓ test (windows-latest, 18) in 3m48s (ID 35117742904)
✓ test (windows-latest, 20) in 3m41s (ID 35117742905)
✓ test (windows-latest, 22) in 3m52s (ID 35117742906)
✓ test (macos-latest, 18) in 2m02s (ID 35117742907)
✓ test (macos-latest, 20) in 1m58s (ID 35117742908)
✓ test (macos-latest, 22) in 2m04s (ID 35117742909)
```

:::warning
Note the Windows and macOS times. Private repositories are billed at 2× for
Windows and 10× for macOS, so those six jobs cost far more than the three Linux
ones. That is the real reason to trim a matrix rather than let it grow.
:::

## Trimming it with `exclude` and `include`

```yaml
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest, macos-latest]
        node: [18, 20, 22]
        exclude:
          - os: macos-latest
            node: 18
          - os: windows-latest
            node: 18
        include:
          - os: ubuntu-latest
            node: 22
            coverage: true
          - os: ubuntu-latest
            node: 23
            experimental: true
```

## Why it works — expansion, then exclude, then include

The order matters and is not obvious. Actions builds the full product first,
removes `exclude` matches, and *then* applies `include` — which is why `include`
can both decorate an existing job and create one that the product never
contained.

```python
from itertools import product

base = {
    "os":   ["ubuntu-latest", "windows-latest", "macos-latest"],
    "node": [18, 20, 22],
}

exclude = [
    {"os": "macos-latest",   "node": 18},
    {"os": "windows-latest", "node": 18},
]

include = [
    {"os": "ubuntu-latest", "node": 22, "coverage": True},      # matches an existing job
    {"os": "ubuntu-latest", "node": 23, "experimental": True},  # matches nothing
]

# 1. The cartesian product, in the order Actions produces it.
keys = list(base)
jobs = [dict(zip(keys, values)) for values in product(*base.values())]
print(f"1. product of {' x '.join(f'{k}({len(v)})' for k, v in base.items())}"
      f" = {len(jobs)} jobs")

# 2. exclude removes any job matching every key given.
def excluded(job):
    return any(all(job.get(k) == v for k, v in rule.items()) for rule in exclude)

jobs = [j for j in jobs if not excluded(j)]
print(f"2. after exclude          = {len(jobs)} jobs")

# 3. include runs last: extend a matching job, or append a new one.
for rule in include:
    original = {k: v for k, v in rule.items() if k in keys}
    matched = [j for j in jobs if all(j.get(k) == v for k, v in original.items())]
    if matched:
        for j in matched:
            j.update(rule)
    else:
        jobs.append(rule)
print(f"3. after include          = {len(jobs)} jobs")

print()
print("the actual job list:")
for j in jobs:
    extras = {k: v for k, v in j.items() if k not in keys}
    tail = f"   + {extras}" if extras else ""
    print(f"  test ({j['os']}, {j['node']}){tail}")

print()
# What fail-fast does to that list when one job fails.
failing = {"os": "windows-latest", "node": 22}
runtimes = {"ubuntu-latest": 70, "macos-latest": 120, "windows-latest": 225}
fails_at = 48  # seconds into the windows/22 job

print("if", f"test ({failing['os']}, {failing['node']})", f"fails at {fails_at}s:")
for mode, keep in [("fail-fast: true (default)", False), ("fail-fast: false", True)]:
    finished = sum(
        1 for j in jobs
        if keep or runtimes[j["os"]] <= fails_at or (j["os"], j["node"]) == (failing["os"], failing["node"])
    )
    print(f"  {mode:26} {finished}/{len(jobs)} jobs report a result")
print()
print("the difference is how many broken combinations you learn about")
print("per push -- one, or all of them.")
```

```output
1. product of os(3) x node(3) = 9 jobs
2. after exclude          = 7 jobs
3. after include          = 8 jobs

the actual job list:
  test (ubuntu-latest, 18)
  test (ubuntu-latest, 20)
  test (ubuntu-latest, 22)   + {'coverage': True}
  test (windows-latest, 20)
  test (windows-latest, 22)
  test (macos-latest, 20)
  test (macos-latest, 22)
  test (ubuntu-latest, 23)   + {'experimental': True}

if test (windows-latest, 22) fails at 48s:
  fail-fast: true (default)  1/8 jobs report a result
  fail-fast: false           8/8 jobs report a result

the difference is how many broken combinations you learn about
per push -- one, or all of them.
```

The nine becomes seven becomes eight. `exclude` took out the two Node 18 jobs on
Windows and macOS; the first `include` matched the existing Ubuntu/22 job and
added `coverage: true` to it rather than creating a job; the second matched
nothing, so Ubuntu/23 was appended.

:::warning
That asymmetry is the one to remember. An `include` entry whose matrix keys match
an existing combination *merges*. An `include` entry whose keys match nothing
*appends*. The same syntax does two different things depending on data it does
not mention.
:::

## `fail-fast` — the default that hides failures

**`fail-fast` defaults to `true`**, which cancels every sibling job the moment one
fails. The output above counts the cost: with the Windows job failing 48 seconds
in — before any sibling has finished — you get **1 result out of 8**. You learn
that Windows/22 is broken and nothing at all about Windows/20 or either macOS
job, because they were cancelled mid-run. With `fail-fast: false` you get all
eight.

```bash
$ gh run view 12584402255
X main CI · 12584402255

JOBS
✓ test (ubuntu-latest, 20) in 1m10s (ID 35118001101)
X test (windows-latest, 22) in 48s (ID 35118001102)
- test (windows-latest, 20) in 51s (ID 35118001103)
- test (macos-latest, 22) in 49s (ID 35118001104)

ANNOTATIONS
X The strategy configuration was canceled because "test.windows-latest_22" failed
```

:::warning
`-` means cancelled, not passed. Reading that run as "one failure" is wrong; it
is "one failure and two unknowns".
:::

Set `fail-fast: false` while you are fixing a cross-platform bug, and leave it at
the default on an expensive matrix where you only need to know *that* something
broke.

## `max-parallel` — same jobs, fewer at a time

```yaml
    strategy:
      max-parallel: 2
      matrix:
        node: [18, 20, 22, 23]
```

Four jobs still run; two at a time. Use it when the jobs contend for something
external — a shared test database, a rate-limited API, a licence server — or when
your account's runner concurrency is shared with other repositories and you do not
want one matrix to starve them.

## Letting one combination fail

```yaml
    strategy:
      fail-fast: false
      matrix:
        node: [18, 20, 22]
        include:
          - node: 23
            experimental: true
    continue-on-error: ${{ matrix.experimental == true }}
```

The Node 23 job still shows its real result, but it no longer fails the workflow.
This is the standard way to track an unreleased version without blocking merges
on it.

:::warning
`continue-on-error` sits on the job, not inside `strategy`. Putting it under
`matrix` makes it a matrix *value* — it silently becomes another dimension of the
product instead of a setting.
:::

## Real-world scenarios

**"One matrix job failed and the rest say cancelled — did they pass?"**

No. `-` is cancelled. `fail-fast` stopped them, so their result is unknown. Re-run
with `fail-fast: false` if you need to know whether the failure is one
combination or all of them.

**"Our pull request checks take 40 minutes now."**

Count the matrix. Three operating systems times four versions is twelve full
installs. Trim with `exclude` — most projects need every version on Linux and only
the newest on Windows and macOS.

**"`include` added a job I did not ask for."**

Its matrix keys matched no existing combination, so it was appended rather than
merged. Check that every key you meant as a filter actually appears in the base
matrix with that exact value — `node: "22"` as a string does not match `node: 22`.

**"The matrix job cannot find its matrix value."**

`matrix` is only available inside the job, not at workflow level, and not in
`jobs.<id>.if` conditions that are evaluated before expansion. If a value needs to
exist earlier, compute it in a prior job and pass it through `outputs`.

**"We need the matrix to come from a file."**

Have an earlier job read the file and emit JSON to an output, then
`matrix: ${{ fromJSON(needs.setup.outputs.combinations) }}`. That is how a matrix
becomes dynamic — the list is still fixed when the workflow starts, it just comes
from somewhere else.

**"Every matrix job misses the cache."**

The key has no `runner.os` or version in it, so all nine jobs compete for one key
on a cold cache, or they share a key whose contents only suit one of them. Put
every matrix dimension that changes the dependencies into the cache key.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading cancelled siblings as passes | "One failure" is really one failure and several unknowns | `-` is cancelled; re-run with `fail-fast: false` |
| Letting the product grow unchecked | Twelve full installs per pull request, at Windows and macOS rates | `exclude` down to every version on Linux and the newest elsewhere |
| Expecting `include` to filter | It merges or appends; it never removes | `exclude` removes |
| A type mismatch in `include`/`exclude` | `node: "22"` does not match `node: 22`, so the rule silently appends | Match the type exactly |
| `continue-on-error` inside `matrix` | It becomes another matrix dimension instead of a setting | Put it on the job |
| One cache key for every combination | Nine jobs compete for one key, or share contents that suit one of them | Put every dimension that changes dependencies into the key |
| Using `matrix` outside the matrix job | It does not exist until expansion | Compute the value in a prior job and pass it via `outputs` |

## Practice

A workflow has `os: [ubuntu-latest, windows-latest]`, `node: [18, 20]`, one
`exclude` for `{os: windows-latest, node: 18}`, and one `include` for
`{os: windows-latest, node: 18, legacy: true}`. How many jobs run, and which?

**Four jobs minus one, plus one back — so four.** The product is four. `exclude`
removes Windows/18, leaving three. Then `include` runs *after* `exclude`, and its
keys match nothing remaining, so Windows/18 is appended as a new job — this time
carrying `legacy: true`.

**The exclusion was undone.** The combination you removed came straight back,
because `include` is not filtered by `exclude`; it is applied to whatever survived
it. The run is `ubuntu/18`, `ubuntu/20`, `windows/20`, and `windows/18` with
`legacy: true`.

This is the trap worth internalising: `exclude` and `include` are not opposites
applied together, they are two sequential passes, and the second one can resurrect
what the first removed. If the intent was "do not test Node 18 on Windows", the
`include` has to go. If the intent was "test Node 18 on Windows differently", the
`exclude` is redundant — the `include` alone would have added `legacy: true` to
the existing job.

:::keypoints
- A matrix is the cartesian product of its lists — each combination is a clean runner with its own checkout and install.
- The order is expand, then `exclude`, then `include`. The second pass can resurrect what the first removed.
- An `include` whose keys match an existing combination **merges**; one that matches nothing **appends**.
- `fail-fast` defaults to `true`, so one failure cancels the siblings and you learn nothing about them. `-` means cancelled.
- `max-parallel` runs the same jobs fewer at a time — for shared databases, rate limits and licence servers.
- Windows is billed at 2× and macOS at 10× Linux on private repositories, which is the real reason to trim.
:::
