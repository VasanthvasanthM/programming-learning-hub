---
title: Ansible rolling updates — serial, forks and failure
description: How serial limits the blast radius of a bad change, what max_fail_percentage actually compares, and the split fleet a stopped deploy leaves behind.
kind: lesson
track: devops
block: I · Ansible
order: 74
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: serial splits a play into batches that each complete every task before the next begins, so a broken change damages one batch rather than the fleet. max_fail_percentage aborts the play when the failed share of the current batch exceeds it, which leaves the untouched hosts on the old version.
faq:
  - question: What is the difference between serial and forks?
    answer: forks is how many hosts Ansible talks to at once and does not change the order of work. serial splits the play into batches where each batch finishes every task before the next batch starts, which is what makes a rolling deploy rolling.
  - question: What does max_fail_percentage compare against?
    answer: The percentage of failed hosts in the current batch, not the whole play. The play aborts when that percentage is strictly greater than the number you set, so exactly fifty percent against a threshold of fifty continues.
  - question: What happens to failed hosts by default?
    answer: Ansible removes them from the play and carries on with the rest, stopping entirely only if every host has failed. That default is reasonable for configuration and wrong for a deploy, which is why rolling deploys set a threshold.
  - question: What does any_errors_fatal do?
    answer: It aborts the whole play as soon as any host fails, after finishing the current task across the batch. Use it where a partial rollout is worse than no rollout, such as a coordinated schema change.
  - question: Can serial take more than one value?
    answer: Yes. A list such as one then five then ten runs a single canary host first, then grows the batches, which gets you a canary and a fast rollout from the same play.
---

Running a change across every machine at once is fine until the change is wrong.
`serial` is how you make a play roll through the fleet in batches instead, so that
a bad change reaches a few machines rather than all of them.

## `serial` versus `forks`

These two get confused constantly and do completely different things.

| | What it controls |
| --- | --- |
| `forks` | How many hosts Ansible talks to **at the same time** |
| `serial` | How many hosts complete **the whole play** before the next batch starts |

```text
forks: 5, no serial            every task runs across ALL hosts, 5 at a time
  task 1: ████████████████████   all 20 hosts
  task 2: ████████████████████   all 20 hosts

serial: 5                      each batch finishes everything, then the next
  batch 1: █████  task 1, task 2, task 3
  batch 2: █████  task 1, task 2, task 3
  batch 3: █████  ...
```

**`forks` is a speed setting; `serial` is a safety setting.** Raising `forks` makes
the same work finish sooner. Setting `serial` changes the order of the work so that
some machines are completely done before others are touched at all.

```yaml
- name: Deploy shop-api
  hosts: web
  serial: 2
  max_fail_percentage: 25

  tasks:
    - name: Take the host out of the load balancer
      ansible.builtin.command: /usr/local/bin/drain

    - name: Deploy the new version
      ansible.builtin.unarchive:
        src: "shop-api-{{ app_version }}.tar.gz"
        dest: /srv/shop-api

    - name: Check it is healthy
      ansible.builtin.uri:
        url: "http://localhost:8080/health"
        status_code: 200
      retries: 5
      delay: 3

    - name: Put it back in the load balancer
      ansible.builtin.command: /usr/local/bin/undrain
```

| Setting | Does |
| --- | --- |
| `serial: 2` | Two hosts at a time, all tasks |
| `serial: "25%"` | A quarter of the hosts per batch |
| `serial: [1, 5, 10]` | One host, then five, then ten, then ten… |
| `max_fail_percentage: 25` | Abort if more than 25% of a batch fails |
| `any_errors_fatal: true` | Abort as soon as any host fails |

**`serial: [1, 5, 10]` is the shape worth copying.** The first batch is a single
canary — if the change is broken, exactly one machine finds out. Then the batches
grow, so a good change still rolls out quickly.

## Why it works — blast radius, and where a deploy stops

Two separate questions here, and they have different answers.

**How much damage does a broken change do?** That is `serial`. A change that fails
everywhere damages one batch before the play stops, so the batch size *is* the
blast radius.

**When does the play stop?** That is `max_fail_percentage`, and the comparison it
makes is narrower than people expect: it is the failed share of the **current
batch**, and the play aborts only when that share is **strictly greater** than your
number.

```python
hosts = [f"web-{n}" for n in range(1, 11)]

def batches(host_list, serial):
    """serial may be an int or a list that grows."""
    sizes = serial if isinstance(serial, list) else [serial]
    out, index, step = [], 0, 0
    while index < len(host_list):
        size = sizes[min(step, len(sizes) - 1)]
        out.append(host_list[index:index + size])
        index += size
        step += 1
    return out

def deploy(serial, failing, threshold):
    """Returns (updated, failed, never touched)."""
    updated, failed = [], []
    for batch in batches(hosts, serial):
        batch_failed = [h for h in batch if h in failing]
        updated += [h for h in batch if h not in failing]
        failed += batch_failed
        share = len(batch_failed) / len(batch) * 100
        if threshold is not None and share > threshold:   # STRICTLY greater
            break
    touched = set(updated) | set(failed)
    return updated, failed, [h for h in hosts if h not in touched]

print("A BROKEN CHANGE: every host it reaches fails. threshold 0.")
print(f"{'serial':>10} {'batch size':>11} {'damaged':>8} {'untouched':>10}")
print("-" * 44)
for serial in (1, 2, 5, 10, [1, 5, 10]):
    updated, failed, untouched = deploy(serial, set(hosts), 0)
    size = batches(hosts, serial)[0]
    print(f"{str(serial):>10} {len(size):>11} {len(failed):>8} {len(untouched):>10}")

print()
print("the first batch size is the blast radius. nothing else about the")
print("play changes it.")
print()

print("ONE BAD HOST: web-5 fails. serial 2, so its batch is 50% failed.")
print(f"{'max_fail_percentage':>21} {'aborts?':>9} {'updated':>8} {'failed':>7} {'untouched':>10}")
print("-" * 60)
for threshold in (0, 25, 50, 75, None):
    updated, failed, untouched = deploy(2, {"web-5"}, threshold)
    aborted = "yes" if untouched else "no"
    shown = "unset" if threshold is None else str(threshold)
    print(f"{shown:>21} {aborted:>9} {len(updated):>8} {len(failed):>7} {len(untouched):>10}")

print()
print("50% failed is NOT greater than a threshold of 50, so that row")
print("continues. the boundary is strict, and 25 vs 50 is the difference")
print("between stopping and finishing.")
print()
updated, failed, untouched = deploy(2, {"web-5"}, 25)
print(f"when it does abort at threshold 25:")
print(f"  {len(updated)} hosts on the NEW version: {', '.join(updated)}")
print(f"  {len(failed)} host failed:              {', '.join(failed)}")
print(f"  {len(untouched)} hosts on the OLD version: {', '.join(untouched)}")
print("  -- a split fleet, which is the state you have to plan for.")
```

```output
A BROKEN CHANGE: every host it reaches fails. threshold 0.
    serial  batch size  damaged  untouched
--------------------------------------------
         1           1        1          9
         2           2        2          8
         5           5        5          5
        10          10       10          0
[1, 5, 10]           1        1          9

the first batch size is the blast radius. nothing else about the
play changes it.

ONE BAD HOST: web-5 fails. serial 2, so its batch is 50% failed.
  max_fail_percentage   aborts?  updated  failed  untouched
------------------------------------------------------------
                    0       yes        5       1          4
                   25       yes        5       1          4
                   50        no        9       1          0
                   75        no        9       1          0
                unset        no        9       1          0

50% failed is NOT greater than a threshold of 50, so that row
continues. the boundary is strict, and 25 vs 50 is the difference
between stopping and finishing.

when it does abort at threshold 25:
  5 hosts on the NEW version: web-1, web-2, web-3, web-4, web-6
  1 host failed:              web-5
  4 hosts on the OLD version: web-7, web-8, web-9, web-10
  -- a split fleet, which is the state you have to plan for.
```

**The first table is the whole argument for `serial`.** The same broken change
damages 1 host or 10 depending on one setting, and nothing else in the play affects
it. `serial: 10` on ten hosts is not a rolling deploy at all — it is a deploy with
extra words.

**`serial: [1, 5, 10]` gives the smallest blast radius available**, because the
first batch is one machine. That is the canary, and it costs you one batch's worth
of time on a good day.

**The second table is where the subtlety is.** `web-5` fails, its batch is two
hosts, so that batch is 50% failed. Against a threshold of 25 the play aborts;
against 50 it does not, because the comparison is *strictly greater than* and 50 is
not greater than 50. One host failing out of ten either stops the deploy or does
not, depending on a boundary that is easy to get backwards.

**The threshold is per batch, not per play.** With `serial: 2`, a single failure is
always 50% of its batch — so on small batches almost any threshold under 50 means
one bad host stops everything. That is often what you want, but it is worth
knowing you have chosen it.

**And the last block is what an aborted deploy actually leaves you.** Five machines
on the new version, one broken, four still on the old version, and traffic going to
a mixture of two releases. Note that `web-6` succeeded — it shared the failing
batch, so it was updated before the abort was evaluated. That state is not a failure of `serial` — it is the
unavoidable consequence of stopping partway, and it is the thing to design for:

| Plan for it with | Which gives you |
| --- | --- |
| Backward-compatible releases | A split fleet that works |
| A health check in the play | The abort happens before traffic returns |
| `drain` before, `undrain` after | Broken hosts never serve traffic |
| A rollback play you have tested | A way back from the split |

**The health check task is what makes the batch size meaningful.** Without it, a
batch "succeeds" because the files copied, and the deploy rolls happily onward
installing a broken release everywhere. With it, the first batch fails and the
blast radius holds.

## `any_errors_fatal`

```yaml
- name: Apply the schema migration
  hosts: db
  any_errors_fatal: true
```

Aborts the entire play the moment any host fails, after finishing the current task
across the batch.

**Use it where a partial rollout is worse than none** — a coordinated schema change,
a cluster reconfiguration, anything where half-applied is a broken state rather
than a mixed one.

## Speed, once it is safe

| Setting | Effect |
| --- | --- |
| `forks = 50` in `ansible.cfg` | More hosts in flight; the default 5 is conservative |
| `pipelining = True` | Fewer SSH operations per task |
| `gather_facts: false` | One less round trip per host, when facts are unused |
| `strategy: free` | Hosts run ahead instead of waiting at each task |

**`strategy: free` is the one to be careful with.** It lets each host run through the
tasks as fast as it can rather than waiting for the batch at every task — which is
faster, and means you lose the guarantee that task 3 has finished everywhere before
task 4 starts anywhere. For a rolling deploy with a drain and a health check, that
guarantee is the point, so keep the default `linear`.

## The commands — running and resuming a rollout

| Command | Does |
| --- | --- |
| `-f 50` / `--forks 50` | Override the fork count for this run |
| `--limit web-7:web-8:web-9:web-10` | Run against only the named hosts |
| `--limit @retry_hosts.txt` | Run against a list of hosts from a file |
| `-e app_version=2.1.0` | Pass the release being deployed |
| `--list-hosts` | Confirm the selection before you start |
| `--tags deploy` | Run only the deploy tasks, skipping setup |
| `--check --diff` | Rehearse the rollout without changing anything |

### Starting a deploy

```bash
$ ansible-playbook deploy.yml -e app_version=2.1.0 --limit web --list-hosts
playbook: deploy.yml

  play #1 (web): Deploy shop-api	TAGS: []
    pattern: ['web']
    hosts (10):
      web-1
      web-2
      web-3
      web-4
      web-5
      web-6
      web-7
      web-8
      web-9
      web-10

$ ansible-playbook deploy.yml -e app_version=2.1.0 -f 20
```

**`--list-hosts` before a deploy is worth the two seconds.** It is the same check
from the inventory page, and on a rollout the cost of a wrong pattern is higher
than anywhere else.

### Resuming after an abort

The split fleet measured above leaves you with hosts in three states, and the way
back is `--limit`:

```bash
$ ansible-playbook deploy.yml -e app_version=2.1.0 \
    --limit 'web-7:web-8:web-9:web-10'

$ cat > /tmp/remaining.txt <<'HOSTS'
web-7
web-8
web-9
web-10
HOSTS
$ ansible-playbook deploy.yml -e app_version=2.1.0 --limit @/tmp/remaining.txt
```

**`--limit @file` reads a host list from a file**, which is the practical form once
the list is longer than a few names. Ansible can also write that file for you:
setting `retry_files_enabled = True` in `ansible.cfg` makes a failed run save the
failed hosts to a `.retry` file next to the playbook.

**Resuming is not the same as rolling back.** `--limit` on the untouched hosts
finishes a rollout you still believe in. If the release was the problem, what you
need is the same playbook with the previous version, against the hosts that already
changed:

```bash
$ ansible-playbook deploy.yml -e app_version=2.0.9 \
    --limit 'web-1:web-2:web-3:web-4:web-6'
```

**That command is the one to have written down before you need it.** Working it out
during an incident, from a recap you are reading for the first time, is how a
ten-minute rollback becomes an hour.

## Real-world scenarios

**"A bad release went to every server."**

No `serial`. The blast radius is the first batch size, and without `serial` the
first batch is the whole fleet.

**"One host failed and the deploy carried on regardless."**

That is the default — failed hosts are dropped and the play continues. Set
`max_fail_percentage` to make a failure stop the rollout.

**"One host failed and the whole deploy stopped, which we did not want."**

With small batches, one failure is a large percentage of its batch. On `serial: 2`
it is 50%. Raise the threshold or the batch size.

**"The deploy stopped halfway and now two versions are live."**

Expected, and the reason releases need to be backward compatible. The alternative is
`any_errors_fatal`, which stops sooner but still leaves the earlier batches updated.

**"Our deploy is slow and safe, and we want it faster."**

Raise `forks` and enable `pipelining` before touching `serial`. Those make the same
rollout quicker without widening the blast radius.

**"The deploy passed and the application is broken."**

There is no health check in the play, so a batch succeeded because files copied.
Add a `uri` check with retries before `undrain`.

## Common mistakes

**No `serial` on a deploy.** The blast radius is the whole fleet.

**No health check between drain and undrain.** The rollout cannot detect a broken
release.

**Assuming `max_fail_percentage` is per play.** It is per batch.

**Forgetting the comparison is strictly greater than.** 50 against a threshold of
50 continues.

**Using `forks` to limit blast radius.** It only controls concurrency, not order.

**`strategy: free` on a rolling deploy.** You lose the ordering the deploy relies
on.

**No tested rollback.** A stopped deploy always leaves a split fleet.

## Practice

A team deploys to 40 hosts with `serial: "25%"` and `max_fail_percentage: 10`.
A release is broken on every host. How many machines end up broken, and is that
what they intended?

**Ten machines break.** `25%` of 40 is a batch of 10, every host in it fails, 100%
is greater than 10, and the play aborts after that first batch. So the blast radius
is ten machines — a quarter of production — and thirty are untouched.

**Almost certainly not what they intended.** The `max_fail_percentage: 10` looks
protective and does nothing useful here: by the time the percentage is evaluated,
the batch has already completed every task on all ten hosts. The threshold governs
*whether the next batch starts*, not how much the current one may damage. People
read it as a limit on harm and it is a limit on continuation.

**The fix is `serial: [1, 5, 10, 25]`.** The first batch is a single canary, so a
broken release breaks one machine instead of ten, and the play stops there. On a
good release the batches grow and the rollout still finishes in four rounds rather
than four hundred.

**The general rule the first table makes concrete: your blast radius is the size of
your first batch, and nothing else in the play changes it.** `max_fail_percentage`,
`any_errors_fatal` and health checks all decide whether to *continue* — they are
evaluated after a batch has finished doing whatever it was going to do. If you want
a smaller worst case, the only lever is a smaller first batch.
