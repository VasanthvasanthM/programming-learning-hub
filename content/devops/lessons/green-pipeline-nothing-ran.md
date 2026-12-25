---
title: Why a green pipeline can mean nothing ran
description: Five ways a workflow reports success without testing anything — skipped steps, swallowed failures, empty test runs — and how to audit for them.
kind: lesson
track: devops
block: D · CI/CD
order: 30
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A skipped step counts as success, continue-on-error turns a failure into a pass, and a test runner that finds no tests exits zero. All three produce a green check mark with nothing verified, so the only reliable signal is a count of assertions actually executed.
faq:
  - question: Does a skipped step fail the job?
    answer: No. A skipped step has conclusion skipped, which contributes success to the job, so a job whose every step is skipped is green. The same is true at workflow level for a run whose every job is skipped.
  - question: What does continue-on-error actually report?
    answer: The step shows as failed in the log but the job conclusion is success. The failure is visible only if someone opens the run, which is why it is the most common cause of a check mark nobody can explain.
  - question: How do I prove the tests really ran?
    answer: Print a count the build cannot fake — the number of tests executed — and fail the step if it is below a floor. Most runners have a flag for this, and otherwise a grep on the summary line works.
  - question: Why does a required check stay pending forever?
    answer: Because a paths or branches filter stopped the workflow from being triggered at all, so it never reports. A check that is required but never runs blocks the merge rather than passing it.
  - question: Is pipefail on by default in a run step?
    answer: Not with the implicit default shell, which is bash -e. Writing shell bash explicitly adds pipefail, so a failing command piped into another reports the second command's exit code unless you ask for it.
---

A green check mark means the workflow finished without a failing step. It does
not mean anything was tested. These two sentences differ by more than people
expect, and the gap between them is where bugs reach production with a tick next
to them.

On this page you will learn how to:

- name the six things that turn a tick into a lie
- read how Actions rolls a step conclusion up to a run
- find a false green in a repository you did not write
- add the one gate that catches every variant of this at once

:::syntax
```yaml
      - shell: bash           # adds -o pipefail
        run: npm test | tee test.log
```

Without `shell: bash`, a piped step reports the exit code of the last command in
the pipe — always `tee`'s, always zero.
:::

## The things that produce a false green

| Cause | What the log shows |
| --- | --- |
| `if:` condition false | Step **skipped** — counts as success |
| Needed job skipped | Dependent jobs skipped — run still green |
| `continue-on-error: true` | Step **failed**, job **success** |
| Test runner found no tests | Exit `0`, nothing asserted |
| Pipe without `pipefail` | Exit code of the *last* command in the pipe |
| `paths:` filter did not match | Workflow never ran; required check stays **pending** |

## Why it works — the step conclusion model

Actions computes a conclusion per step, rolls those up to a job, and rolls jobs up
to the run. `skipped` is not a failure at any level, and `continue-on-error`
rewrites `failure` to `success` before the roll-up. Here is that audit over five
runs that all reported success:

```python
runs = [
    # label                          cond   exit  swallow  executed  failed
    ("tests ran and passed",         True,     0,   False,     418,      0),
    ("step skipped by if:",          False, None,   False,       0,      0),
    ("failure swallowed",            True,     1,    True,     418,      3),
    ("runner found no test files",   True,     0,   False,       0,      0),
    ("piped to tee, no pipefail",    True,     0,   False,     418,      3),
]

def conclusion(cond, exit_code, swallow):
    """How Actions decides a step's conclusion."""
    if not cond:
        return "skipped"          # not a failure at any level
    if exit_code == 0:
        return "success"
    return "success" if swallow else "failure"

print(f"{'run':30} {'step':9} {'job':8} {'ran':>5}  {'failed':>6}  verdict")
print("-" * 78)

green_but_empty = 0
green_but_broken = 0

for label, cond, exit_code, swallow, executed, failed in runs:
    step = conclusion(cond, exit_code, swallow)
    # A skipped step still rolls up to a passing job.
    job = "failure" if step == "failure" else "success"
    if job == "success" and executed == 0:
        verdict = "GREEN, nothing verified"
        green_but_empty += 1
    elif job == "success" and failed > 0:
        verdict = "GREEN, failures hidden"
        green_but_broken += 1
    else:
        verdict = "green, genuinely"
    shown = "-" if exit_code is None else exit_code
    print(f"{label:30} {step:9} {job:8} {executed:>5}  {failed:>6}  {verdict}")

print()
print(f"{len(runs)} runs, {sum(1 for r in runs if conclusion(r[1], r[2], r[3]) != 'failure')} green")
print(f"  {green_but_empty} verified nothing")
print(f"  {green_but_broken} had failing assertions behind the tick")
print(f"  {len(runs) - green_but_empty - green_but_broken} actually proved something")

print()
# The same roll-up at workflow level: a run where every job is skipped.
jobs = {"build": "skipped", "test": "skipped", "deploy": "skipped"}
run_conclusion = "failure" if "failure" in jobs.values() else "success"
print("a run where every job was skipped:")
for name, state in jobs.items():
    print(f"  {name:8} {state}")
print(f"  run      {run_conclusion}   <- this is what the branch protection rule sees")
```

```output
run                            step      job        ran  failed  verdict
------------------------------------------------------------------------------
tests ran and passed           success   success    418       0  green, genuinely
step skipped by if:            skipped   success      0       0  GREEN, nothing verified
failure swallowed              success   success    418       3  GREEN, failures hidden
runner found no test files     success   success      0       0  GREEN, nothing verified
piped to tee, no pipefail      success   success    418       3  GREEN, failures hidden

5 runs, 5 green
  2 verified nothing
  2 had failing assertions behind the tick
  1 actually proved something

a run where every job was skipped:
  build    skipped
  test     skipped
  deploy   skipped
  run      success   <- this is what the branch protection rule sees
```

Only one of those five runs proved anything. Two reported success having executed
zero assertions, and two reported success while assertions were failing inside
them. That is not a contrived set — each row is a defect this page has seen in a
real repository.

:::warning
The last block is the worst case. When every job is skipped the run is green, and
a branch protection rule reading "all checks must pass" is satisfied by a run that
did nothing at all.
:::

## Each cause, and the fix

### `if:` conditions that quietly stop matching

```yaml
  deploy:
    if: github.ref == 'refs/heads/master'
    runs-on: ubuntu-latest
```

The default branch was renamed to `main` a year ago. The job has been skipped on
every push since, and every run has been green.

```bash
$ gh run view 12584551770 --json jobs \
    --jq '.jobs[] | "\(.conclusion)\t\(.name)"'
success	build
success	test
skipped	deploy
```

:::tip
The fix: grep your workflows for branch names and event names after any rename,
and prefer `github.event.repository.default_branch` over a literal where it fits.
:::

### `continue-on-error` left behind after a migration

```yaml
      - run: npm test
        continue-on-error: true   # "just until we fix the flaky ones"
```

It was never removed. The job is green with three failing tests in the log.

:::tip
The fix: `continue-on-error` belongs on experimental matrix entries, not on the
test step. If a test is flaky, quarantine that test, not the whole suite.
:::

### A test runner that found nothing

```bash
$ npx jest --passWithNoTests
No tests found, exiting with code 0
$ echo $?
0
```

A refactor moved the tests out of the configured `testMatch` directory. The
runner found nothing, and `--passWithNoTests` told it that was fine.

The fix is to make the count a gate.

```yaml
      - name: Tests must actually run
        run: |
          npx jest --ci --json --outputFile=result.json
          node -e '
            const n = require("./result.json").numTotalTests;
            console.log("tests executed:", n);
            if (n < 300) { console.error("too few tests ran"); process.exit(1); }
          '
```

:::tip
A floor on the test count catches every variant of this: a bad glob, a config
path that moved, an empty checkout, and a runner that silently skipped a suite.
:::

### Pipes without `pipefail`

```yaml
      - run: npm test | tee test.log      # implicit shell: bash -e
```

`-e` is on, but `pipefail` is not, so the step's exit code is `tee`'s — always
zero. Write the shell out explicitly:

```yaml
      - shell: bash                        # adds -o pipefail
        run: npm test | tee test.log
```

:::warning
This is the quietest one, because the log contains the failing test output and
the step is still green. Anyone scrolling the log sees failures and a tick.
:::

### A `paths:` filter and a required check

```yaml
on:
  pull_request:
    paths: ['src/**']
```

A pull request touching only `docs/` never triggers this workflow. If it is a
*required* check, GitHub has nothing to report and the check sits **pending** —
so this one blocks the merge rather than faking a pass. It is the same
misconfiguration, with the opposite symptom, which is why people fix it by
removing the filter and lose the speedup.

:::tip
The fix: keep the filter and add a second workflow with the same job name,
inverted paths, and a step that exits zero. The required check then always
reports.
:::

## Auditing a repository

```bash
$ grep -rn "continue-on-error" .github/workflows/
.github/workflows/ci.yml:41:        continue-on-error: true
.github/workflows/nightly.yml:28:    continue-on-error: ${{ matrix.experimental == true }}

$ gh run list --limit 20 --json conclusion,name \
    --jq 'group_by(.name)[] | "\(.[0].name)\t\(length) runs\t\(map(select(.conclusion=="failure"))|length) failed"'
CI	20 runs	0 failed

$ gh run view 12584551770 --json jobs --jq '[.jobs[].steps[].conclusion] | group_by(.) | map({(.[0]): length}) | add'
{
  "skipped": 4,
  "success": 7
}
```

:::warning
Twenty green runs and zero failures is a smell, not a trophy. A suite that has
never gone red in twenty runs is either covering nothing that changes, or not
running.
:::

## Real-world scenarios

**"Deploy has been green for months and production never updated."**

The deploy job is being skipped. Check its `if:` against the current branch name
and event — a branch rename or a switch from `push` to `merge_group` silently
falsifies it.

**"The log shows failing tests and the check is green."**

`continue-on-error: true` on that step, or a pipe without `pipefail`. Both show
the failure in the log and the success on the check.

**"A bug shipped that our tests definitely cover."**

Check how many tests the run executed, not whether it passed. If the number is
zero or much lower than local, the suite did not run in full.

**"Our required check is stuck pending."**

A `paths` or `branches` filter stopped the workflow from triggering. A required
check that never runs is never reported, so it blocks rather than passes.

**"Every job says skipped but the run is green."**

That is the documented roll-up: `skipped` is not a failure. If the whole run being
a no-op should be a failure, add a final job with `if: always()` that asserts the
jobs you care about actually succeeded, rather than merely did not fail.

**"How do we stop this happening again?"**

One gate: a step that prints the number of assertions executed and fails below a
floor. It is a few lines, it catches skipped suites, empty globs, and broken
configs together, and it turns "green" back into a claim about your code.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading `skipped` as `passed` | It rolls up to success while verifying nothing | Check the per-job conclusions, not the run's |
| `continue-on-error` left on a test step | The log shows failures and the check shows a tick | Quarantine the flaky test, not the whole suite |
| Trusting `--passWithNoTests` in CI | A moved `testMatch` means zero assertions and exit `0` | Keep it local; gate CI on the test count |
| Piping without `shell: bash` | The step reports `tee`'s exit code, always zero | `shell: bash` adds `-o pipefail` |
| Hard-coded branch names in `if:` | A branch rename silently skips the deploy for months | Compare against `github.event.repository.default_branch` |
| Treating a long green streak as health | Twenty green runs with no failures is a smell, not a trophy | Break the suite once on purpose and confirm it goes red |
| No floor on the test count | A bad glob, a moved config or an empty checkout all pass | Print the number executed and fail below a floor |

## Practice

A pull request check is green. The log contains `No tests found, exiting with code
0` and the deploy job is marked `skipped`. Is anything wrong, and what do you
check first?

**Two separate defects, and only one of them is a defect.** The skipped deploy job
is probably correct — deploys are normally gated on the default branch, so a pull
request *should* skip it. Confirm by reading its `if:`, then move on.

**`No tests found` is the real problem.** The runner executed zero assertions and
exited zero, so the check mark attests to nothing. Check the runner's config
against where the tests actually live — this is almost always a `testMatch` or
`roots` path that a refactor invalidated, or a working directory that changed when
the repository became a monorepo.

**Then make it impossible to repeat.** Add the test-count floor from above. The
reason to fix the gate and not just the glob is that the glob will break again,
in a way nobody predicts, and next time it should turn the pipeline red within
seconds instead of shipping quietly for a month.

:::keypoints
- A green check means no step failed. It does not mean anything was tested.
- `skipped` is not a failure at any level, so a run where every job is skipped reports success.
- `continue-on-error` rewrites `failure` to `success` before the roll-up — the failure stays in the log and leaves the check.
- A pipe in a `run:` block reports the last command's exit code unless you set `shell: bash`.
- A required check that never triggers sits **pending** rather than passing, which blocks the merge instead of faking it.
- A floor on the number of assertions executed is the one gate that catches all of these together.
:::
