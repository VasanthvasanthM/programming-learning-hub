---
title: A first GitHub Actions workflow — with examples
description: The workflow file explained key by key, and the on block that decides whether it runs at all — with branch and path filters worked through.
kind: lesson
track: devops
block: D · CI/CD
order: 25
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A workflow is a YAML file in .github/workflows that says when to run and what to do. The on block decides which events trigger it, jobs run in parallel on fresh machines, and steps run in order inside a job. Most "my workflow did not run" problems are the on block.
faq:
  - question: Where does the workflow file go?
    answer: In .github/workflows/ in the repository root, with a .yml or .yaml extension. The directory name is exact, and a file anywhere else is ignored silently with no error.
  - question: Why did my workflow not run at all?
    answer: Almost always the on block. Either the event is not listed, the branch filter does not match, a paths filter excluded every changed file, or the workflow file is not on the branch you pushed to.
  - question: What is the difference between uses and run?
    answer: uses runs a prebuilt action that someone published, such as actions/checkout. run executes a shell command on the runner. A typical step list mixes both.
  - question: Do jobs run in order?
    answer: No, jobs run in parallel by default and each gets its own fresh machine. Steps inside one job run in order and share a filesystem. Use needs to make one job wait for another.
  - question: Why do I need actions/checkout?
    answer: Because the runner starts empty and does not have your code. Nothing is cloned until you check it out, which is why it is the first step of nearly every workflow.
---

A workflow is a YAML file in `.github/workflows/`. It says **when** to run and
**what** to do.

The "what" is easy. The "when" is where almost every problem lives, so this page
spends most of its effort there.

On this page you will learn how to:

- write a complete workflow file, key by key
- work out why a workflow "did not run", using the three filters in `on:`
- tell `uses` from `run`, and why `actions/checkout` comes first
- avoid the sharp edges in `schedule`, `paths` and `pull_request_target`

:::syntax
```yaml
on:
  push:
    branches: [main]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm test
```

`on` is when, `jobs` is what. The file lives in `.github/workflows/`.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `gh workflow list` | The workflows in this repository |
| `gh workflow view <name>` | One workflow and its recent runs |
| `gh workflow run <name>` | Trigger it by hand (needs `workflow_dispatch`) |
| `gh workflow disable` / `enable` | Turn one off or on |
| `gh run list --workflow=ci.yml` | Runs of one workflow |
| `gh run watch` | Follow the current run |

## A complete workflow

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 10

    steps:
      - name: Check out the code
        uses: actions/checkout@v4

      - name: Set up Node
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Run the tests
        run: npm test

      - name: Build
        run: npm run build
        env:
          NODE_ENV: production
```

```bash
$ git add .github/workflows/ci.yml
$ git commit -m "Add CI"
$ git push
$ gh run watch
✓ main CI · 12583920471
Triggered via push about 10 seconds ago

JOBS
✓ test in 1m24s (ID 34982017744)
  ✓ Set up job
  ✓ Check out the code
  ✓ Set up Node
  ✓ Install dependencies
  ✓ Run the tests
  ✓ Build
  ✓ Complete job
```

:::note
`Set up job` and `Complete job` are added by GitHub. Your steps sit between them.
:::

## The keys, one at a time

| Key | What it does |
| --- | --- |
| `name:` | The workflow's display name. Optional; the filename is used otherwise. |
| `on:` | **Which events run it** |
| `jobs:` | A map of jobs. They run **in parallel** by default. |
| `runs-on:` | The machine — `ubuntu-latest`, `windows-latest`, `macos-latest` |
| `timeout-minutes:` | Cancel the job after this long |
| `steps:` | An ordered list. These share a filesystem. |
| `uses:` | Run a published action |
| `with:` | Inputs to that action |
| `run:` | Run a shell command |
| `env:` | Environment variables, at workflow, job or step level |

**`uses` versus `run`:**

```yaml
- uses: actions/checkout@v4        # somebody else's published action
- run: npm ci                      # a shell command on the runner
```

:::warning
Pin actions to a major version at least — `@v4`, not `@main`. An action tracking
a branch can change under you between two runs of the same commit.
Security-sensitive repositories pin the full commit SHA instead.
:::

:::note
`actions/checkout` is first in nearly every workflow because the runner starts
empty. Without it there is no code to build, and the error — `npm: no such file
or directory: package.json` — does not obviously say so.
:::

## Jobs run in parallel, steps run in order

```yaml
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npm run lint

  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npm test
```

```bash
$ gh run view 12583920471
✓ main CI · 12583920471
Triggered via push about 2 minutes ago

JOBS
✓ lint in 48s (ID 34982017744)
✓ test in 1m24s (ID 34982017801)
```

:::note
Two jobs, two machines, at the same time. They each check out the code and each
install dependencies, because they share nothing — not a filesystem, not a cache,
not an environment. That independence is why they are fast and why `npm ci`
appears twice.
:::

To make one wait for another you use `needs:`, which is the next lesson.

## Why it works — the on block decides everything

"My workflow did not run" is the most common GitHub Actions problem, and the
cause is nearly always the `on` block. Three filters have to pass: the **event**,
the **branch**, and the **paths**.

```yaml
on:
  push:
    branches: [main, 'release/**']
    paths:
      - 'src/**'
      - 'package.json'
      - '.github/workflows/**'
  pull_request:
    branches: [main]
  schedule:
    - cron: '0 3 * * *'
  workflow_dispatch:
```

Here is that evaluated against a set of real pushes:

```python
import fnmatch

# The on: block above, as the data GitHub works from.
workflow_on = {
    "push": {
        "branches": ["main", "release/**"],
        "paths": ["src/**", "package.json", ".github/workflows/**"],
    },
    "pull_request": {"branches": ["main"]},
    "schedule": [{"cron": "0 3 * * *"}],
    "workflow_dispatch": {},
}

def branch_matches(patterns, branch):
    """GitHub matches ** across slashes and * within one segment."""
    for pattern in patterns:
        if "**" in pattern:
            if fnmatch.fnmatch(branch, pattern.replace("**", "*")):
                return True
        elif "/" not in pattern and fnmatch.fnmatch(branch, pattern):
            return True
        elif pattern == branch:
            return True
    return False

def path_matches(patterns, changed):
    """A workflow runs if ANY changed file matches ANY pattern."""
    for path in changed:
        for pattern in patterns:
            if pattern.endswith("/**"):
                if path.startswith(pattern[:-3] + "/"):
                    return True
            elif fnmatch.fnmatch(path, pattern):
                return True
    return False

def will_run(event, branch=None, changed=()):
    if event not in workflow_on:
        return False, f"the workflow does not list {event!r}"
    rules = workflow_on[event] or {}
    if isinstance(rules, list):
        return True, "scheduled"
    if "branches" in rules and not branch_matches(rules["branches"], branch):
        return False, f"branch {branch!r} does not match {rules['branches']}"
    if "paths" in rules and not path_matches(rules["paths"], changed):
        return False, "no changed file matched the paths filter"
    return True, "all filters passed"

events = [
    ("push",            "main",              ["src/api.js"]),
    ("push",            "main",              ["README.md"]),
    ("push",            "main",              ["README.md", "src/api.js"]),
    ("push",            "release/2026-12",   ["src/api.js"]),
    ("push",            "feature/pricing",   ["src/api.js"]),
    ("push",            "main",              [".github/workflows/ci.yml"]),
    ("pull_request",    "main",              ["README.md"]),
    ("workflow_dispatch", None,              []),
    ("release",         "main",              ["src/api.js"]),
]

print(f"{'event':18} {'branch':18} {'changed files':32} runs?")
print("-" * 92)
for event, branch, changed in events:
    runs, why = will_run(event, branch, changed)
    files = ", ".join(changed) if changed else "—"
    print(f"{event:18} {str(branch or '—'):18} {files:32} "
          f"{'YES' if runs else 'no '}  {why}")

print()
print("Three rows worth noting:")
print("  push to main with only README.md  -> does NOT run, the paths filter")
print("  push to main with README AND src  -> DOES run, ANY file matching is enough")
print("  pull_request with only README.md  -> DOES run, because pull_request")
print("                                       here has no paths filter at all")
```

```output
event              branch             changed files                    runs?
--------------------------------------------------------------------------------------------
push               main               src/api.js                       YES  all filters passed
push               main               README.md                        no   no changed file matched the paths filter
push               main               README.md, src/api.js            YES  all filters passed
push               release/2026-12    src/api.js                       YES  all filters passed
push               feature/pricing    src/api.js                       no   branch 'feature/pricing' does not match ['main', 'release/**']
push               main               .github/workflows/ci.yml         YES  all filters passed
pull_request       main               README.md                        YES  all filters passed
workflow_dispatch  —                  —                                YES  all filters passed
release            main               src/api.js                       no   the workflow does not list 'release'

Three rows worth noting:
  push to main with only README.md  -> does NOT run, the paths filter
  push to main with README AND src  -> DOES run, ANY file matching is enough
  pull_request with only README.md  -> DOES run, because pull_request
                                       here has no paths filter at all
```

Four lessons in that table.

:::warning
A `paths` filter is any-match, not all-match. A commit touching `README.md` alone
does not run it; the same commit touching `README.md` *and* `src/api.js` does.
People expect a documentation change bundled with a code change to be skipped,
and it is not.
:::

**The filters are per event.** `push` has a `paths` filter here and
`pull_request` does not, so a README-only pull request runs the whole pipeline
while a README-only push does not. That asymmetry is almost always accidental.

**`release/**` matches across slashes; `*` does not.** `main` matches the literal
entry, `release/2026-12` matches the `**` pattern, and `feature/pricing` matches
nothing — so a workflow with `branches: [main]` never runs on a feature branch
push, which surprises people who expect CI on every branch.

**An event you did not list never fires.** `release` is simply absent, and
nothing warns you.

## The triggers worth knowing

| Trigger | When |
| --- | --- |
| `push` | A commit is pushed |
| `pull_request` | A PR is opened, updated or reopened |
| `pull_request_target` | The same, but runs in the **base** repository's context |
| `workflow_dispatch` | A human or `gh workflow run` triggers it |
| `schedule` | On a cron expression, **UTC** |
| `release` | A release is published |
| `workflow_call` | Another workflow calls this one |
| `issue_comment` | Somebody comments |

Three sharp edges:

| Edge | What happens |
| --- | --- |
| `schedule` is UTC, and late | `0 3 * * *` is 03:00 UTC, and GitHub delays scheduled runs under load — sometimes by many minutes |
| `schedule` only runs on the default branch | A scheduled workflow on a feature branch never fires |
| `pull_request_target` runs with the base repo's secrets | Against a fork's code, which is a real exposure |

:::warning
Never check out and run a pull request's code under `pull_request_target`. The
secrets lesson covers why in full.
:::

## Checking the file is even valid

Actions has no local runner, so the fastest feedback is the one it gives you:

```bash
$ gh workflow list
NAME   STATE   ID
CI     active  98214430
```

:::warning
A workflow missing from that list has not been registered — usually it is in the
wrong directory, has a syntax error, or is not on the default branch yet. GitHub
surfaces parse errors in the Actions tab rather than failing the push, so a bad
file is silent at `git push` time.
:::

```bash
$ gh workflow view ci.yml
CI - ci.yml
ID: 98214430

Total runs 42
Recent runs
✓  Add the contact page  CI  add-contact  pull_request  12583920471
✗  Fix the opening hours CI  main         push          12583901882
```

## Real-world scenarios

**"I pushed and nothing happened."**

Work through the three filters in order. Is the event listed? Does the branch
match? Did any changed file match `paths`? And check the workflow file is on the
branch you pushed — a workflow added on a feature branch does not run for pushes
to `main` until it is merged.

**"It runs twice for one push."**

A push to a branch with an open pull request matches both `push` and
`pull_request`. Either drop the `push` trigger for non-default branches, or add a
`concurrency` group. Page seven covers this.

**"`npm ci` says there is no package.json."**

The `actions/checkout` step is missing. The runner has no code until you check it
out.

**"The scheduled job never ran."**

Either it is not on the default branch, or you are reading a local time and it
ran at 03:00 UTC. Confirm with `gh run list --workflow=audit.yml`.

**"My action stopped working and I changed nothing."**

It is pinned to a branch rather than a version. `@main` moves; `@v4` does not.

**"How do I test a workflow change without pushing to main?"**

Add `workflow_dispatch`, push the workflow to a branch, and run it with
`gh workflow run ci.yml --ref my-branch`. That is the closest thing to a dry run
there is — Actions has no local executor built in.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Wrong directory | The workflow is never registered and nothing warns you | `.github/workflows/`; confirm with `gh workflow list` |
| Forgetting `actions/checkout` | `npm: no such file or directory: package.json` | Check out the code as the first step |
| Pinning an action to `@main` | It changes under you between two runs of the same commit | `@v4`, or the full commit SHA |
| Expecting `paths` to be all-match | A README change bundled with a code change still runs everything | Any matching file is enough — design the filter for that |
| Different filters on `push` and `pull_request` | A README-only pull request runs the whole pipeline while the push does not | Set the filters deliberately on both |
| Expecting jobs to run in order | They are parallel, so a deploy can start before the tests | `needs:` |
| Scheduling on a non-default branch | The workflow never fires | `schedule` only runs on the default branch |

## Practice

Your workflow has this trigger, and a colleague reports that their pull request
ran no checks at all:

```yaml
on:
  push:
    branches: [main]
```

Why, and what do you add?

The workflow only lists `push`, and only for `main`. A pull request from a
feature branch is a **`pull_request` event**, which is not listed, so nothing
runs — and pushes to the feature branch do not match `branches: [main]` either.
The checks only ever run *after* the merge, which is the opposite of what CI is
for.

Add the `pull_request` trigger:

```yaml
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
```

That reads as "run on pull requests **targeting** main, and on pushes **to**
main". The `branches` filter under `pull_request` matches the PR's *base*, not
its source — a common misreading, and the reason `branches: [main]` there does
not stop feature-branch PRs from running.

One more step makes it count: mark the check as required in the branch protection
rules. Until then the workflow runs and nothing stops a red pull request being
merged, which is a notification rather than a gate.

:::keypoints
- The file must be in `.github/workflows/`, and nothing warns you when it is not.
- Three filters decide whether a workflow runs: the event, the branch, and `paths`.
- A `paths` filter is **any**-match: a commit touching one listed file runs, however much else it touches.
- Jobs run in parallel and share nothing; steps run in order and share a filesystem.
- `actions/checkout` is first in nearly every workflow, because the runner starts empty.
- Pin actions to `@v4`, never `@main`. `schedule` is UTC, imprecise, and only runs on the default branch.
:::
