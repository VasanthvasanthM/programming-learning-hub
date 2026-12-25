---
title: What Ansible is, and how the inventory picks hosts
description: Ansible sets up servers over SSH with nothing installed on them. Learn the inventory, groups, and how a host pattern chooses which machines to run on.
kind: lesson
track: devops
block: I · Ansible
order: 67
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Ansible connects over SSH and needs nothing installed on the machines it manages. The inventory lists those machines in groups, and a host pattern selects from it by union, intersection with an ampersand, and exclusion with an exclamation mark.
faq:
  - question: What does agentless actually mean?
    answer: Nothing runs permanently on the managed machines. Ansible connects over SSH, copies a small Python program, runs it, collects the result and removes it. There is no daemon to install, upgrade, or leave running.
  - question: What do the ampersand and exclamation mark do in a host pattern?
    answer: An ampersand means the host must also be in that group, and an exclamation mark removes hosts in that group. Plain patterns are combined as a union first, then the intersections apply, then the exclusions.
  - question: What happens if a pattern matches no hosts?
    answer: Ansible prints that no hosts matched and exits successfully. It is not an error, so a typo in a limit can produce a run that does nothing at all and still reports success.
  - question: Do the managed machines need Python?
    answer: Yes, most modules are Python programs that run on the target. The control machine needs Ansible itself, and each managed machine needs a Python interpreter, which almost every Linux distribution already has.
  - question: How do I check a pattern before running a playbook?
    answer: Use the list-hosts flag. It prints exactly which machines the pattern selects and runs nothing, which is the fastest way to catch a pattern that is narrower or wider than you intended.
---

Ansible sets up your servers for you.

You write down what you want — nginx installed, a config file in place, the service
running. Ansible connects to each server and makes it true.

On this page you will learn how to:

- see what "agentless" means in practice — connect, run, clean up
- write an inventory of groups, and groups made of groups
- pick machines with a host pattern: add, narrow with `:&`, remove with `:!`
- prove a pattern selects what you think with `--list-hosts`
- tell `UNREACHABLE` from `FAILED`, which have different causes

:::syntax
```bash
ansible <host-pattern> -m <module> -a '<arguments>'
ansible-playbook <playbook.yml> --limit '<host-pattern>'
```

The pattern chooses the machines, the module does the work. Quote the pattern.
:::

## Ansible is agentless

Most tools need software installed on every server you manage. Ansible does not.

```text
  your laptop                      your servers
  ┌─────────────┐                  ┌──────────┐
  │   ansible   │ ──── SSH ──────> │  web-1   │   nothing installed
  │  inventory  │ ──── SSH ──────> │  web-2   │   nothing installed
  │  playbooks  │ ──── SSH ──────> │  db-1    │   nothing installed
  └─────────────┘                  └──────────┘
```

For each task, Ansible:

1. Connects over SSH.
2. Copies a small Python program to the server.
3. Runs it.
4. Reads the result.
5. Deletes the program.

Nothing is left behind.

:::note
Each server needs only two things: SSH access and a Python interpreter. Every
mainstream Linux distribution ships both, so a new machine is usually ready to
be managed the moment you add it to the inventory.
:::

:::warning
Ansible crosses the network for every task on every host. That is comfortable
for ten servers and slow for several hundred, where you start tuning `forks`,
enabling pipelining, and caching facts.
:::

## The commands

| Command | What it does |
| --- | --- |
| `ansible all -m ping` | Check you can reach every server |
| `ansible web -m command -a 'uptime'` | Run one command on a group |
| `ansible-playbook site.yml` | Run a playbook |
| `--limit web-1` | Only these servers |
| `--list-hosts` | Show which servers match. Runs nothing. |
| `--check` | Show what would change. Changes nothing. |
| `--diff` | Show the file changes |
| `-i inventory.ini` | Use this inventory file |

### Example: can I reach my servers?

```bash
$ ansible all -m ping
web-1 | SUCCESS => {
    "changed": false,
    "ping": "pong"
}
db-1 | UNREACHABLE! => {
    "changed": false,
    "msg": "Failed to connect to the host via ssh: ssh: connect to host db-1 port 22: Connection timed out",
    "unreachable": true
}
```

`web-1` answered `pong`. Good.

`db-1` did not answer at all.

:::note
`-m ping` is not a network ping. Ansible resolves the name, logs in over SSH and
runs a tiny Python program on the far side. So `pong` is a much stronger claim
than a network ping: DNS, SSH, your key and Python all worked.
:::

The two bad outcomes are not the same thing, and they have different causes:

| Result | Means |
| --- | --- |
| `UNREACHABLE` | Ansible could not log in |
| `FAILED` | Ansible logged in, but the task did not work |

## The inventory

The inventory is your list of servers, in groups.

```ini
[web]
web-1
web-2
web-3
web-4

[db]
db-1
db-2

[staging]
web-1
web-2
db-1

[production]
web-3
web-4
db-2

[canary]
web-3

[linux:children]
web
db
```

| Piece | Means |
| --- | --- |
| `[web]` | A group named `web` |
| `[linux:children]` | A group made of other **groups** |
| `all` | Every server |
| `ungrouped` | Servers in no group |

A server can be in many groups. `web-1` is in `web` **and** `staging`.

That is on purpose. It lets you say "the web servers" or "the staging servers"
without keeping two lists.

## Host patterns

A host pattern picks which servers to run on.

| Pattern | Meaning | Example |
| --- | --- | --- |
| `web` | One group | all 4 web servers |
| `web:db` | Either group — **adds** them | web + db |
| `web:&staging` | Both groups — **narrows** | web servers in staging |
| `web:!canary` | Not this group — **removes** | web servers except the canary |
| `web-*` | Wildcard | every name starting `web-` |

A pattern is resolved in a fixed order, whatever order you write the terms in:

| Order | Terms | Set operation |
| --- | --- | --- |
| 1 | plain names, groups and wildcards | **Add** — union them together |
| 2 | `:&group` | **Narrow** — keep only hosts also in that group |
| 3 | `:!group` | **Remove** — drop every host in that group |

That order is why `web:&staging:!canary` means "web servers that are also in
staging, minus the canary" and never anything else.

## Why it works

Here are real patterns run against the inventory above.

```python
from fnmatch import fnmatch

groups = {
    "web":        ["web-1", "web-2", "web-3", "web-4"],
    "db":         ["db-1", "db-2"],
    "staging":    ["web-1", "web-2", "db-1"],
    "production": ["web-3", "web-4", "db-2"],
    "canary":     ["web-3"],
}
children = {"linux": ["web", "db"]}

every_host = sorted({host for members in groups.values() for host in members})

def hosts_in(term):
    """One term: a group, a child group, a server name, or a wildcard."""
    if term in ("all", "*"):
        return set(every_host)
    if term in children:
        return {h for group in children[term] for h in groups[group]}
    if term in groups:
        return set(groups[term])
    return {h for h in every_host if fnmatch(h, term)}

def select(pattern):
    """Add the plain terms, narrow to the & terms, remove the ! terms."""
    chosen, narrow, remove = set(), [], []
    for term in pattern.split(":"):
        if term.startswith("&"):
            narrow.append(term[1:])
        elif term.startswith("!"):
            remove.append(term[1:])
        else:
            chosen |= hosts_in(term)
    for term in narrow:
        chosen &= hosts_in(term)
    for term in remove:
        chosen -= hosts_in(term)
    return sorted(chosen)

patterns = [
    "all",
    "web",
    "web:db",
    "linux",
    "web-*",
    "web:&staging",
    "web:!canary",
    "production:&web:!canary",
    "staging:&production",
]

print(f"{'pattern':26} {'servers':>7}  picks")
print("-" * 74)
empty = []
for pattern in patterns:
    hosts = select(pattern)
    shown = ", ".join(hosts) if hosts else "NOTHING -- the play is skipped"
    print(f"{pattern:26} {len(hosts):>7}  {shown}")
    if not hosts:
        empty.append(pattern)

print()
print(f"{len(empty)} pattern(s) picked no servers: {', '.join(empty)}")
print("Ansible prints 'skipping: no hosts matched' and exits 0.")
print("A run that did nothing reports success.")
```

```output
pattern                    servers  picks
--------------------------------------------------------------------------
all                              6  db-1, db-2, web-1, web-2, web-3, web-4
web                              4  web-1, web-2, web-3, web-4
web:db                           6  db-1, db-2, web-1, web-2, web-3, web-4
linux                            6  db-1, db-2, web-1, web-2, web-3, web-4
web-*                            4  web-1, web-2, web-3, web-4
web:&staging                     2  web-1, web-2
web:!canary                      3  web-1, web-2, web-4
production:&web:!canary          1  web-4
staging:&production              0  NOTHING -- the play is skipped

1 pattern(s) picked no servers: staging:&production
Ansible prints 'skipping: no hosts matched' and exits 0.
A run that did nothing reports success.
```

Look at `production:&web:!canary`. It picked **one** server.

Step by step:

1. Start with production: `web-3`, `web-4`, `db-2`
2. Narrow to web servers: `web-3`, `web-4`
3. Remove the canary: `web-4`

That is how you say "deploy to the production web servers, but not the canary".

## Watch out: a pattern can pick nothing

`staging:&production` looks fine. Both groups exist. Both have servers.

But no server is in **both** groups. So the result is empty.

Ansible does not call this an error. It prints:

```text
skipping: no hosts matched
```

Then it exits with code `0` — success.

Your deploy script sees success and moves on. Nothing was deployed.

A typo does the same thing. `--limit webb` matches nothing, changes nothing, and
succeeds.

## Check the pattern first

```bash
$ ansible-playbook deploy.yml --limit 'production:&web:!canary' --list-hosts
playbook: deploy.yml

  play #1 (production:&web:!canary): Deploy shop-api	TAGS: []
    pattern: ['production:&web:!canary']
    hosts (1):
      web-4
```

`--list-hosts` runs nothing. It just tells you which servers match.

:::warning
Always quote the pattern. Your shell treats `!`, `*` and `&` as special
characters and will consume them before Ansible sees the argument.
:::

```bash
$ ansible-playbook deploy.yml --limit web:!canary      # breaks
$ ansible-playbook deploy.yml --limit 'web:!canary'    # correct
```

## Real-world scenarios

**"It said success but nothing changed on the servers."**

The pattern picked no servers. Run `--list-hosts` to see. Check for a typo first.

**"`ansible all -m ping` works but the playbook cannot connect."**

The playbook is using a different inventory or user. Check `-i` and `remote_user`.

**"One server says UNREACHABLE, the rest are fine."**

That is SSH or the network, not your playbook. Try `ssh` to it by hand.

**"Our staging deploy went to production."**

Someone wrote `web:staging` instead of `web:&staging`.

`web:staging` = all web servers **plus** all staging servers.
`web:&staging` = web servers **that are also** in staging.

**"`--limit web:!canary` does nothing useful."**

The shell ate the `!`. Put quotes around it.

**"Do we install anything on a new server?"**

No. Add it to the inventory. It needs SSH and Python, which it already has.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Treating "no hosts matched" as success | The run exits `0` having touched nothing, and the deploy script moves on happily | Read the host count, and run `--list-hosts` before the real run |
| Writing `:` where you meant `:&` | A union instead of an intersection, so far more machines are selected than you intended | `web:&staging` narrows to the overlap; `web:staging` adds the two together |
| Leaving the pattern unquoted | The shell consumes `!`, `*` and `&` before Ansible ever sees them | Single-quote every pattern: `--limit 'web:!canary'` |
| Confusing `UNREACHABLE` with `FAILED` | You debug the playbook when the problem is SSH, or the reverse | `UNREACHABLE` is login; `FAILED` is the task. Try `ssh` by hand for the first |
| Thinking `-m ping` is a network ping | A passing check is read as a much weaker claim than it is | It is a full SSH login plus Python on the target; `pong` proves the whole chain |
| Skipping `--list-hosts` on a hand-typed limit | A typo such as `webb` selects nothing, changes nothing, and reports success | Run the limit with `--list-hosts` first; it takes a second |
| `ansible all -m ping` works but the playbook cannot connect | The two commands are reading a different inventory or logging in as a different user | Check `-i` and `remote_user` in the playbook against the ad-hoc command |

## Practice

You run this:

```bash
$ ansible-playbook deploy.yml --limit 'staging:&web'
```

It reports `ok=0 changed=0`, no errors, exit code `0`.

Your colleague says the staging web servers definitely exist. Who is right?

**You both are.** `staging:&web` picks servers in *both* groups. `ok=0` proves
that in your inventory, nothing is in both.

Two common causes:

- The group is spelled differently — `stage`, or `staging-web`.
- The staging web servers were added to `staging` but never to `web`.

Check the groups directly:

```bash
$ ansible staging --list-hosts
$ ansible web --list-hosts
```

Compare the two lists. The missing overlap is your answer.

:::warning
Exit code `0` does not mean work happened. A script that checks only the exit
code will report a clean deploy to zero servers, every time, for as long as the
typo survives.
:::

:::keypoints
- Ansible is agentless: it logs in over SSH, copies a small Python program, runs it, reads the result and deletes it.
- The inventory is your list of machines in groups, and one machine can belong to many groups.
- A host pattern resolves in a fixed order — add the plain terms, narrow to the `:&` terms, remove the `:!` terms.
- A pattern that matches nothing is not an error: Ansible exits `0` having done nothing at all.
- `--list-hosts` answers "which machines?" without running anything. Use it on every limit you type by hand.
- `UNREACHABLE` means Ansible never logged in; `FAILED` means it logged in and the task did not work.
:::
