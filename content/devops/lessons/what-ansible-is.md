---
title: What Ansible is, and how the inventory picks hosts
description: Why agentless matters, how groups and children build an inventory, and what a host pattern like web and staging but not canary really selects.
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

Ansible configures machines. You describe the state you want — this package
installed, this file present, this service running — and Ansible connects to each
machine and makes it so.

The thing that made it popular is what it does **not** need: no agent, no daemon,
no server process on the machines you manage.

## Agentless, and why that matters

```text
  your laptop                            the managed machines
  ┌─────────────┐                        ┌──────────┐
  │   ansible   │ ──── SSH ────────────> │  web-1   │  (nothing installed)
  │  inventory  │ ──── SSH ────────────> │  web-2   │  (nothing installed)
  │  playbooks  │ ──── SSH ────────────> │  db-1    │  (nothing installed)
  └─────────────┘                        └──────────┘
```

For each task, Ansible connects over SSH, copies a small Python program to the
machine, runs it, reads the result, and deletes it. Nothing is left behind.

| Consequence | What it means for you |
| --- | --- |
| No agent to install | A new machine is manageable as soon as SSH works |
| No agent to upgrade | No fleet-wide agent version to chase |
| Nothing listening | No extra service to secure on every machine |
| Needs SSH and Python on the target | Almost always already there on Linux |
| Every task is a round trip | **Latency multiplies**, which is page 74's subject |

**The trade is latency.** A tool with an agent does the work locally; Ansible
reaches across the network for every task on every host. That is fine for tens of
machines and needs tuning for hundreds.

## The commands you will use

| Command | What it does |
| --- | --- |
| `ansible all -m ping` | Check you can reach every machine |
| `ansible web -m command -a 'uptime'` | Run one command on a group |
| `ansible-playbook site.yml` | Run a playbook |
| `--limit web-1` | Restrict to some hosts |
| `--list-hosts` | Show which hosts match, run nothing |
| `--check` | Report what would change, change nothing |
| `--diff` | Show the actual file differences |
| `-i inventory.ini` | Use a specific inventory |

### Checking you can reach the machines

```bash
$ ansible all -m ping
web-1 | SUCCESS => {
    "ansible_facts": {"discovered_interpreter_python": "/usr/bin/python3.11"},
    "changed": false,
    "ping": "pong"
}
db-1 | UNREACHABLE! => {
    "changed": false,
    "msg": "Failed to connect to the host via ssh: ssh: connect to host db-1 port 22: Connection timed out",
    "unreachable": true
}
```

**`ping` is not an ICMP ping.** It connects over SSH, runs a tiny Python module and
expects `pong` back — so a success proves the whole chain works: DNS, SSH, your
key, and Python on the target. That is exactly what you want to verify first.

**`UNREACHABLE` and `FAILED` are different.** Unreachable means Ansible never got
there; failed means it got there and the task did not work. They have completely
different causes and the output distinguishes them for you.

## The inventory

The inventory is the list of machines, in groups:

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
| `[web]` | A group called `web` |
| `[linux:children]` | A group whose members are other **groups** |
| A host in several groups | Perfectly normal, and how staging/production overlays work |
| `all` | Every host in the inventory |
| `ungrouped` | Hosts in no group |

**A host belonging to several groups is the point, not a mistake.** `web-1` is in
`web` and in `staging`, which lets you say "the web machines" and "the staging
machines" without maintaining two lists.

## Why it works — host patterns are set arithmetic

A host pattern is how a play or a `--limit` picks machines, and it is three set
operations applied in a fixed order:

1. **Union.** Plain names are added together.
2. **Intersection.** A term starting with `&` means the host must *also* be in
   that group.
3. **Exclusion.** A term starting with `!` removes hosts in that group.

The order is always union, then intersection, then exclusion — regardless of how
you write them. Here is that arithmetic over the inventory above:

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
    """One term of a pattern: a group, a child group, a host, or a wildcard."""
    if term == "all" or term == "*":
        return set(every_host)
    if term in children:
        return {h for group in children[term] for h in groups[group]}
    if term in groups:
        return set(groups[term])
    return {h for h in every_host if fnmatch(h, term)}

def select(pattern):
    """Union the plain terms, intersect the & terms, subtract the ! terms."""
    chosen, required, excluded = set(), [], []
    for term in pattern.split(":"):
        if term.startswith("&"):
            required.append(term[1:])
        elif term.startswith("!"):
            excluded.append(term[1:])
        else:
            chosen |= hosts_in(term)
    for term in required:
        chosen &= hosts_in(term)
    for term in excluded:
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

print(f"{'pattern':26} {'hosts':>5}  selects")
print("-" * 74)
empty = []
for pattern in patterns:
    hosts = select(pattern)
    shown = ", ".join(hosts) if hosts else "NOTHING -- the play is skipped"
    print(f"{pattern:26} {len(hosts):>5}  {shown}")
    if not hosts:
        empty.append(pattern)

print()
print(f"{len(empty)} pattern(s) matched no hosts: {', '.join(empty)}")
print("Ansible prints 'skipping: no hosts matched' and exits 0.")
print("A run that did nothing reports success.")
```

```output
pattern                    hosts  selects
--------------------------------------------------------------------------
all                            6  db-1, db-2, web-1, web-2, web-3, web-4
web                            4  web-1, web-2, web-3, web-4
web:db                         6  db-1, db-2, web-1, web-2, web-3, web-4
linux                          6  db-1, db-2, web-1, web-2, web-3, web-4
web-*                          4  web-1, web-2, web-3, web-4
web:&staging                   2  web-1, web-2
web:!canary                    3  web-1, web-2, web-4
production:&web:!canary        1  web-4
staging:&production            0  NOTHING -- the play is skipped

1 pattern(s) matched no hosts: staging:&production
Ansible prints 'skipping: no hosts matched' and exits 0.
A run that did nothing reports success.
```

**Read `production:&web:!canary` carefully.** It starts with the three production
machines, keeps only the ones that are also web machines, then drops the canary —
leaving exactly one host. That is how a real "deploy to production web servers,
but not the canary we are already testing on" selection is written, and it reads
backwards until you know the three-step order.

**`staging:&production` is the one to remember.** Both groups exist, both have
hosts, and the intersection is empty because no machine is in both. Ansible does
not treat that as an error. It prints `skipping: no hosts matched`, exits zero,
and your deploy script carries on believing it deployed.

**That is the Ansible version of a green pipeline that did nothing.** A typo in a
`--limit` behaves identically: `--limit webb` matches no host, changes nothing,
and succeeds.

### So check the pattern first

```bash
$ ansible-playbook deploy.yml --limit 'production:&web:!canary' --list-hosts
playbook: deploy.yml

  play #1 (production:&web:!canary): Deploy shop-api	TAGS: []
    pattern: ['production:&web:!canary']
    hosts (1):
      web-4
```

**`--list-hosts` costs nothing and answers the question exactly.** Run it before any
limit you have not used before, and before every `--limit` you typed by hand.

**Quote the pattern in your shell.** `!` and `*` and `&` all mean something to a
shell, and `--limit web:!canary` unquoted will not reach Ansible intact.

## Real-world scenarios

**"The playbook said success but nothing changed on the servers."**

The pattern matched no hosts. Re-run with `--list-hosts`. A typo in a group name
or an impossible intersection both produce a successful run that touches nothing.

**"`ansible all -m ping` works but the playbook cannot connect."**

The playbook is using a different inventory, or a different user. Check `-i` and
the `remote_user`, and compare with `--list-hosts` which inventory is in play.

**"One host says UNREACHABLE and the rest are fine."**

That host is a network or SSH problem, not a playbook problem — Ansible never got
far enough to run anything. Try `ssh` to it by hand with the same user and key.

**"Our staging deploy went to production."**

The pattern was a union where an intersection was meant. `web:staging` is *all*
web machines plus all staging machines; `web:&staging` is the web machines that
are in staging. One character.

**"`--limit web:!canary` does nothing useful in my shell."**

The shell ate the `!`. Quote it.

**"Do we need to add new machines to Ansible?"**

They need to be in the inventory, but nothing needs installing on them. That is
the agentless part — SSH access and a Python interpreter is the whole
prerequisite.

## Common mistakes

**Treating "no hosts matched" as success.** It exits zero and does nothing.

**A union where an intersection was meant.** `web:staging` is far wider than
`web:&staging`.

**Unquoted patterns.** The shell interprets `!`, `*` and `&` before Ansible sees
them.

**Confusing `UNREACHABLE` with `FAILED`.** One is the network, one is the task.

**Assuming `-m ping` is ICMP.** It is a full SSH and Python round trip, which is
why it is a useful check.

**Skipping `--list-hosts` on a hand-typed limit.** It is free and it is the only
thing that catches a typo before the run.

**Expecting the same speed as an agent-based tool.** Every task is a network
round trip per host.

## Practice

You run `ansible-playbook deploy.yml --limit 'staging:&web'` and it reports
`ok=0 changed=0` with no errors, exit code 0. Your colleague insists the staging
web servers exist. Who is right, and what do you check?

**Both of you can be right, and the answer is in the inventory rather than the
playbook.** `staging:&web` selects hosts that are in *both* groups. Against the
inventory on this page that is `web-1` and `web-2`, so it would work — but
`ok=0` proves that in *your* inventory the intersection is empty. The usual
causes are that the staging machines are listed under a group spelled
differently (`stage`, `staging-web`), or that the web machines in staging were
never added to the `web` group at all, because somebody put them straight into
`staging` and nothing complained.

**Check it with one command, not by reading files:**

```bash
$ ansible-playbook deploy.yml --limit 'staging:&web' --list-hosts
$ ansible staging --list-hosts
$ ansible web --list-hosts
```

The second and third show you each group's real membership, and the difference
between them is your answer.

**The part worth taking away is not the fix, it is the exit code.** A pattern that
selects nothing is indistinguishable from a successful deploy if you only look at
whether the command succeeded. If a deploy script runs Ansible and checks the exit
status, it will report a clean deploy to a set of zero machines, every time,
forever. Where that matters, assert on the host count — `--list-hosts` output, or
a task that fails when `ansible_play_hosts` is empty — rather than trusting that
a successful run implies a run.
