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

Updating every server at once is fine — until the update is broken.

`serial` makes the play roll through your fleet in batches. A bad change then
reaches a few servers instead of all of them.

## `serial` is not `forks`

These two get confused constantly.

| | What it controls |
| --- | --- |
| `forks` | How many servers Ansible talks to **at the same time** |
| `serial` | How many servers finish **the whole play** before the next batch |

```text
forks: 5, no serial            every task runs across ALL hosts, 5 at a time
  task 1: ████████████████████   all 20 hosts
  task 2: ████████████████████   all 20 hosts

serial: 5                      each batch finishes everything, then the next
  batch 1: █████  task 1, task 2, task 3
  batch 2: █████  task 1, task 2, task 3
  batch 3: █████  ...
```

- `forks` is a **speed** setting.
- `serial` is a **safety** setting.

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
| `serial: 2` | Two servers at a time, all tasks |
| `serial: "25%"` | A quarter of the fleet per batch |
| `serial: [1, 5, 10]` | One server, then five, then ten, then ten… |
| `max_fail_percentage: 25` | Stop if more than 25% of a batch fails |
| `any_errors_fatal: true` | Stop as soon as any server fails |

**`serial: [1, 5, 10]` is the shape to copy.** The first batch is one server — your
canary. If the release is broken, exactly one server finds out.

## Why it works

Two separate questions, two separate answers.

**How much damage can a broken release do?** That is `serial`. The first batch size
*is* your blast radius.

**When does the play stop?** That is `max_fail_percentage`. It compares the failed
share of the **current batch**, and stops only when that share is **strictly
greater** than your number.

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

### Table 1: the blast radius

The same broken release damages **1 server or 10**, depending on one setting.

Nothing else in the play changes that number.

`serial: 10` on ten servers is not a rolling deploy. It is a normal deploy with
extra words.

### Table 2: the strict comparison

`web-5` fails. Its batch has 2 servers, so the batch is 50% failed.

| Threshold | 50% greater than it? | Result |
| --- | --- | --- |
| 25 | Yes | **Stops** |
| 50 | No — 50 is not greater than 50 | Carries on |

One failure out of ten either stops the deploy or does not, on a boundary that is
easy to get backwards.

**The threshold is per batch, not per play.** On `serial: 2`, one failure is always
50% of its batch. So almost any threshold under 50 means one bad server stops
everything.

### What an aborted deploy leaves you

- **5 servers** on the new version
- **1 server** failed
- **4 servers** still on the old version

Note `web-6` succeeded. It shared the failing batch, so it updated before the
abort was checked.

That split is not a bug. It is what stopping partway means. Plan for it:

| Plan for it with | Which gives you |
| --- | --- |
| Backward-compatible releases | A split fleet that still works |
| A health check in the play | Stopping before traffic returns |
| `drain` before, `undrain` after | Broken servers never serve traffic |
| A rollback play you have tested | A way back |

**The health check is what makes the batch size mean anything.** Without it, a
batch "succeeds" because files copied — and the deploy rolls happily on, installing
a broken release everywhere.

## `any_errors_fatal`

```yaml
- name: Apply the schema migration
  hosts: db
  any_errors_fatal: true
```

Stops the whole play the moment any server fails.

**Use it when half-applied is worse than not applied** — a schema change, a cluster
reconfiguration.

## Speed, once it is safe

| Setting | Effect |
| --- | --- |
| `forks = 50` in `ansible.cfg` | More servers at once. The default 5 is low. |
| `pipelining = True` | Fewer SSH operations per task |
| `gather_facts: false` | One less round trip, when facts are unused |
| `strategy: free` | Servers run ahead instead of waiting |

**Be careful with `strategy: free`.** It lets each server race ahead. You lose the
guarantee that task 3 finished everywhere before task 4 starts anywhere.

For a deploy with a drain and a health check, that guarantee is the whole point.
Keep the default `linear`.

## The commands

| Command | Does |
| --- | --- |
| `-f 50` / `--forks 50` | Override the fork count for this run |
| `--limit web-7:web-8:web-9:web-10` | Only the named servers |
| `--limit @retry_hosts.txt` | Read the server list from a file |
| `-e app_version=2.1.0` | Pass the release you are deploying |
| `--list-hosts` | Confirm the selection first |
| `--tags deploy` | Run only the deploy tasks |
| `--check --diff` | Rehearse, changing nothing |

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

**Run `--list-hosts` first.** It takes two seconds, and a wrong pattern costs more
on a deploy than anywhere else.

### Resuming after a stop

Use `--limit` on the servers that were never touched:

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

**`--limit @file` reads the list from a file.** Ansible can write that file for
you: set `retry_files_enabled = True` in `ansible.cfg`.

### Resuming is not rolling back

Resuming finishes a rollout you still trust.

If the release itself was broken, you want the **previous** version on the servers
that already changed:

```bash
$ ansible-playbook deploy.yml -e app_version=2.0.9 \
    --limit 'web-1:web-2:web-3:web-4:web-6'
```

**Write that command down before you need it.** Working it out during an incident
turns a ten-minute rollback into an hour.

## Real-world scenarios

**"A bad release went to every server."**

No `serial`. Without it, the first batch is the whole fleet.

**"One server failed and the deploy carried on."**

That is the default. Set `max_fail_percentage`.

**"One server failed and the whole deploy stopped."**

On small batches, one failure is a big percentage. On `serial: 2` it is 50%. Raise
the threshold or the batch size.

**"The deploy stopped halfway and two versions are live."**

Expected. That is why releases need to be backward compatible.

**"Our deploy is safe but slow."**

Raise `forks` and turn on `pipelining`. Do not touch `serial`.

**"The deploy passed and the application is broken."**

No health check. A batch succeeded because files copied. Add a `uri` check before
`undrain`.

## Common mistakes

- No `serial` on a deploy. The blast radius is the whole fleet.
- No health check between drain and undrain.
- Thinking `max_fail_percentage` is per play. It is per batch.
- Forgetting the comparison is **strictly** greater than.
- Using `forks` to limit blast radius. It only controls concurrency.
- `strategy: free` on a rolling deploy. You lose the ordering.
- No tested rollback. A stopped deploy always leaves a split fleet.

## Practice

A team deploys to 40 servers with `serial: "25%"` and `max_fail_percentage: 10`.

The release is broken on every server. How many break?

**Ten.**

25% of 40 is a batch of 10. All ten fail. 100% is greater than 10, so the play
stops — after that first batch.

So a quarter of production is broken, and thirty servers are untouched.

**The `max_fail_percentage: 10` did nothing useful here.** By the time the
percentage is checked, the batch has already run every task on all ten servers.

The threshold decides **whether the next batch starts**. It is not a limit on
damage. People read it as one.

**The fix is `serial: [1, 5, 10, 25]`.** The first batch is one canary, so a broken
release breaks one server. A good release still finishes in four rounds.

**The rule:** your blast radius is the size of your first batch. Nothing else in
the play changes it. `max_fail_percentage`, `any_errors_fatal` and health checks
only decide whether to *continue*.
