---
title: Your first Ansible playbook, and what idempotence means
description: The parts of a play, how to read the recap line, and why running the same playbook twice should change nothing the second time — except when it does.
kind: lesson
track: devops
block: I · Ansible
order: 68
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A playbook describes the state a machine should be in, so running it twice should report changes the first time and none the second. Tasks using command or shell break that, because Ansible cannot inspect an arbitrary command and therefore always reports it as changed.
faq:
  - question: What does idempotent mean here?
    answer: Running the playbook again makes no further changes, because every task checks the current state before acting. It is what lets you run a playbook safely at any time rather than only on a fresh machine.
  - question: Why does ok count more tasks than I expected?
    answer: Because changed is a subset of ok, not a separate category. A recap reading ok eight, changed six means eight tasks succeeded and six of those made a change, not fourteen tasks in total.
  - question: Why is my command task always changed?
    answer: Ansible cannot know what an arbitrary command did, so it assumes it changed something. Use a real module where one exists, or add creates or changed_when to tell Ansible how to decide.
  - question: What does check mode actually do?
    answer: It reports what each task would change without changing anything. Modules that support it inspect the machine and report, but a command task cannot be predicted, so it is skipped rather than simulated.
  - question: Do I need become on every task?
    answer: Only where root is required. Setting it on the play applies to every task, which is simpler but means everything runs as root, so prefer setting it on the tasks that genuinely need it.
---

A playbook is a file describing the state you want. Not the steps to get there —
the state. "nginx is installed", not "run the installer".

That distinction is what makes a playbook safe to run repeatedly, and it is the
first thing to understand about Ansible.

## A playbook, part by part

```yaml
- name: Configure the web servers
  hosts: web
  become: true

  vars:
    app_port: 8080

  tasks:
    - name: Install nginx
      ansible.builtin.package:
        name: nginx
        state: present

    - name: Create the application directory
      ansible.builtin.file:
        path: /srv/shop-api
        state: directory
        mode: '0755'

    - name: Write the nginx site configuration
      ansible.builtin.template:
        src: shop-api.conf.j2
        dest: /etc/nginx/conf.d/shop-api.conf
        mode: '0644'

    - name: Start and enable nginx
      ansible.builtin.service:
        name: nginx
        state: started
        enabled: true
```

| Key | What it does |
| --- | --- |
| `name` | A human label, shown in the output |
| `hosts` | The host pattern this play applies to |
| `become` | Run as root, through sudo |
| `vars` | Variables for this play |
| `tasks` | The list of things to make true |
| `gather_facts` | Whether to collect machine facts first (default `true`) |

**`mode: '0755'` is quoted on purpose.** Unquoted, YAML reads `0755` as a number,
and the number it produces is not the permission you meant. This is the most
common YAML mistake in Ansible and it fails quietly — the file gets the wrong
permissions and nothing says so.

## Running it

```bash
$ ansible-playbook -i inventory.ini site.yml

PLAY [Configure the web servers] ***********************************************

TASK [Gathering Facts] *********************************************************
ok: [web-1]
ok: [web-2]

TASK [Install nginx] ***********************************************************
changed: [web-1]
changed: [web-2]

TASK [Create the application directory] ****************************************
changed: [web-1]
changed: [web-2]

TASK [Write the nginx site configuration] **************************************
changed: [web-1]
changed: [web-2]

TASK [Start and enable nginx] **************************************************
changed: [web-1]
changed: [web-2]

PLAY RECAP *********************************************************************
web-1   : ok=5    changed=4    unreachable=0    failed=0    skipped=0
web-2   : ok=5    changed=4    unreachable=0    failed=0    skipped=0
```

**`ok=5 changed=4` is five tasks, not nine.** `changed` is a *subset* of `ok` — it
counts how many of those five successful tasks actually altered something. The
fifth was fact gathering, which succeeded and changed nothing.

Reading the recap as nine tasks is a small misunderstanding with a large
consequence: it makes `changed=0` look alarming when it is in fact the goal.

| Column | Means |
| --- | --- |
| `ok` | Tasks that succeeded, **including** the changed ones |
| `changed` | How many of those made an actual change |
| `unreachable` | Could not connect at all |
| `failed` | Connected, task did not work |
| `skipped` | A `when` condition was false |

## Why it works — the second run is the real test

Every well-written module does the same three things: look at the machine, compare
with what you asked for, act only if they differ. That is why the second run of a
good playbook reports `changed=0`.

It is also the test that finds your broken tasks. Here is a play with eight tasks,
run twice:

```python
# The machine's state, as Ansible would find it.
host = {"packages": set(), "files": {}, "dirs": set(), "services": {}}

def package(name):
    if name in host["packages"]:
        return "ok"
    host["packages"].add(name)
    return "changed"

def copy(dest, content):
    if host["files"].get(dest) == content:
        return "ok"
    host["files"][dest] = content
    return "changed"

def directory(path):
    if path in host["dirs"]:
        return "ok"
    host["dirs"].add(path)
    return "changed"

def service(name, state, enabled):
    if host["services"].get(name) == (state, enabled):
        return "ok"
    host["services"][name] = (state, enabled)
    return "changed"

def command(_cmd):
    # Ansible cannot inspect an arbitrary command, so it assumes it changed
    # something. This is the whole reason command tasks break idempotence.
    return "changed"

tasks = [
    ("Gathering Facts",         lambda: "ok"),
    ("Install nginx",           lambda: package("nginx")),
    ("Create /srv/shop-api",    lambda: directory("/srv/shop-api")),
    ("Write the site config",   lambda: copy("/etc/nginx/conf.d/shop-api.conf", "listen 8080;")),
    ("Write the unit override", lambda: copy("/etc/systemd/system/shop-api.conf", "Restart=always")),
    ("Start and enable nginx",  lambda: service("nginx", "started", True)),
    ("Stamp the deploy time",   lambda: command("date > /srv/shop-api/DEPLOYED")),
    ("Reload systemd",          lambda: command("systemctl daemon-reload")),
]

for run in (1, 2):
    results = [(name, action()) for name, action in tasks]
    changed = [name for name, result in results if result == "changed"]
    ok_total = len(results)          # changed is a SUBSET of ok

    print(f"run {run}")
    for name, result in results:
        print(f"  {result:8} {name}")
    print(f"  PLAY RECAP   ok={ok_total}  changed={len(changed)}")
    if run == 2:
        print()
        print(f"  the second run should be changed=0. It is {len(changed)}.")
        print(f"  the tasks that are not idempotent:")
        for name in changed:
            print(f"    - {name}")
    print()

print("both offenders are command tasks. Every other task compared the")
print("machine with the request and found nothing to do.")
```

```output
run 1
  ok       Gathering Facts
  changed  Install nginx
  changed  Create /srv/shop-api
  changed  Write the site config
  changed  Write the unit override
  changed  Start and enable nginx
  changed  Stamp the deploy time
  changed  Reload systemd
  PLAY RECAP   ok=8  changed=7

run 2
  ok       Gathering Facts
  ok       Install nginx
  ok       Create /srv/shop-api
  ok       Write the site config
  ok       Write the unit override
  ok       Start and enable nginx
  changed  Stamp the deploy time
  changed  Reload systemd
  PLAY RECAP   ok=8  changed=2

  the second run should be changed=0. It is 2.
  the tasks that are not idempotent:
    - Stamp the deploy time
    - Reload systemd

both offenders are command tasks. Every other task compared the
machine with the request and found nothing to do.
```

**The second run is where you learn whether your playbook is any good.** The first
run changed seven things; the second changed two. Five tasks inspected the
machine, found it already correct, and reported `ok` — and fact gathering reported
`ok` as it always does. The remaining two reported `changed` again, and they will
report `changed` on every run until the end of time.

**Both offenders are `command` tasks, and that is not a coincidence.** Ansible has
no idea what `date > /srv/shop-api/DEPLOYED` does. It cannot inspect it, cannot
predict it, and cannot tell whether running it again would alter anything. So it
assumes the worst and reports `changed`.

**Why this matters beyond tidiness:** a `changed` result is what triggers handlers.
A task that always reports changed will restart your service on every single run,
forever, including runs where nothing about the service changed. That is how a
playbook meant to be safe becomes a playbook nobody dares run during the day.

### The three fixes

```yaml
    # 1. Use a real module. Always the best answer when one exists.
    - name: Reload systemd
      ansible.builtin.systemd_service:
        daemon_reload: true

    # 2. Tell Ansible when the command has nothing to do.
    - name: Stamp the deploy time
      ansible.builtin.command: date > /srv/shop-api/DEPLOYED
      args:
        creates: /srv/shop-api/DEPLOYED

    # 3. Tell Ansible how to judge the result.
    - name: Check the application version
      ansible.builtin.command: /srv/shop-api/bin/version
      register: version_check
      changed_when: false
```

| Fix | Use when |
| --- | --- |
| A real module | There is one — check before reaching for `command` |
| `creates:` / `removes:` | The command produces or deletes a known path |
| `changed_when: false` | The command only *reads* something |
| `changed_when: <expression>` | You can judge from the output |

**`changed_when: false` is the right answer for every read-only command.** A version
check, a health probe, a `grep` — none of them change anything, and saying so stops
them triggering handlers.

**`command` versus `shell`:** `command` does not use a shell, so `>`, `|` and `&&`
do not work in it. The example above with `>` genuinely needs `shell`. Reach for
`command` first, because not having a shell means not having shell injection.

## Check mode and diff

```bash
$ ansible-playbook site.yml --check --diff

TASK [Write the nginx site configuration] **************************************
--- before: /etc/nginx/conf.d/shop-api.conf
+++ after: /etc/nginx/conf.d/shop-api.conf
@@ -1,4 +1,4 @@
 server {
-    listen 8080;
+    listen 9090;
     server_name shop.example.com;
 }
changed: [web-1]

TASK [Stamp the deploy time] ***************************************************
skipping: [web-1]

PLAY RECAP *********************************************************************
web-1   : ok=4    changed=1    unreachable=0    failed=0    skipped=1
```

**`--check --diff` together is the pairing worth remembering.** Check mode says
*what* would change; diff says *exactly how*. On a configuration change you are
nervous about, that is the difference between hoping and knowing.

**Notice the `command` task was skipped, not simulated.** Check mode cannot predict
an arbitrary command, so it declines to guess. This is another reason a playbook
full of `command` tasks is hard to work with: check mode cannot tell you much
about it.

## Controlling what runs

A playbook grows, and eventually you want to run part of it. Tags are how.

```yaml
    - name: Install nginx
      ansible.builtin.package:
        name: nginx
        state: present
      tags: [packages]

    - name: Write the nginx site configuration
      ansible.builtin.template:
        src: shop-api.conf.j2
        dest: /etc/nginx/conf.d/shop-api.conf
      tags: [config, nginx]

    - name: Deploy the application
      ansible.builtin.unarchive:
        src: "shop-api-{{ app_version }}.tar.gz"
        dest: /srv/shop-api
      tags: [deploy]
```

| Command | Does |
| --- | --- |
| `--tags config` | Run **only** tasks tagged `config` |
| `--tags config,deploy` | Run tasks with either tag |
| `--skip-tags packages` | Run everything **except** that tag |
| `--list-tags` | Print the tags in the playbook, run nothing |
| `--list-tasks` | Print the task list, run nothing |
| `--syntax-check` | Parse the playbook and stop |
| `--start-at-task 'name'` | Skip ahead to a named task |
| `--step` | Confirm each task interactively |

```bash
$ ansible-playbook site.yml --list-tags
playbook: site.yml

  play #1 (web): Configure the web servers	TAGS: []
      TASK TAGS: [config, deploy, nginx, packages]

$ ansible-playbook site.yml --list-tasks
playbook: site.yml

  play #1 (web): Configure the web servers	TAGS: []
    tasks:
      Install nginx	TAGS: [packages]
      Write the nginx site configuration	TAGS: [config, nginx]
      Deploy the application	TAGS: [deploy]

$ ansible-playbook site.yml --tags config --check --diff
```

**`--list-tags` and `--list-tasks` run nothing**, which makes them safe on a
playbook you have just inherited. They are the fastest way to find out what a
playbook does without reading it.

**`--tags` is also how a deploy becomes quick.** A full `site.yml` might take ten
minutes; `--tags deploy` takes thirty seconds, because it skips the package and
configuration work that has not changed.

**Two tags are special.** `always` runs even when you filter with `--tags`, and
`never` runs only when you ask for it explicitly:

```yaml
    - name: Check we are on the right host
      ansible.builtin.assert:
        that: ansible_distribution == 'Ubuntu'
      tags: [always]

    - name: Wipe and rebuild the database
      ansible.builtin.command: /srv/shop-api/bin/reset-db
      tags: [never, destructive]
```

**`tags: [never, destructive]` is the safe way to keep a dangerous task in a
playbook.** It cannot run by accident — only `--tags destructive` will reach it.

**`--start-at-task` is for resuming after a failure**, and it is a debugging tool
rather than a deploy tool: it skips everything before the named task, including
work that task might depend on. `--step` prompts before each task and is genuinely
useful the first time you run somebody else's playbook against a machine you care
about.

## Real-world scenarios

**"Every run says `changed` on the same tasks."**

They are `command` or `shell` tasks. Add `creates:`, `changed_when:`, or switch to
a real module — as measured above, that is nearly always the cause.

**"Our service restarts every time we run the playbook."**

A task that always reports changed is notifying the restart handler. Fix the task,
not the handler.

**"`ok=12 changed=0` — did it do anything?"**

It did exactly what it should. Twelve tasks checked the machine and found it
already correct. `changed=0` on a second run is success.

**"A file got mode 1517 instead of 755."**

`mode: 0755` was unquoted, so YAML read it as a number. Quote it: `'0755'`.

**"Check mode says a task will change something and it never does."**

Some modules report conservatively in check mode when they cannot fully inspect
the target. Pair it with `--diff` to see whether there is a real difference.

**"The playbook works on a new machine and fails on an existing one."**

Something on the existing machine differs from the assumption, and a non-idempotent
task is hiding it. Run with `--check --diff` to see what Ansible thinks is
different.

## Common mistakes

**Unquoted file modes.** `0755` is a number in YAML, not a permission.

**`command` where a module exists.** You lose idempotence and check mode together.

**Reading `ok` and `changed` as separate totals.** `changed` is a subset of `ok`.

**Treating `changed=0` as a failure.** On a second run it is the goal.

**`become: true` on the whole play.** Every task then runs as root, including the
ones that do not need it.

**Shell operators in a `command` task.** There is no shell, so `>` and `|` are
passed as literal arguments.

**Never running the playbook twice.** The second run is the only test of whether
the first one was written properly.

## Practice

A playbook has 14 tasks. The first run reports `ok=14 changed=9`. The second run
reports `ok=14 changed=3`, and the three are called *Reload nginx config*, *Check
disk space* and *Register with the load balancer*. Which of these is actually a
problem?

**All three are non-idempotent, but only two are defects.**

*Check disk space* is the easy one: it reads something and changes nothing, so
reporting `changed` is simply wrong. `changed_when: false` fixes it, and that
matters because as long as it reports changed it can trigger handlers for a task
that did nothing at all.

*Reload nginx config* is the expensive one. It is reloading on every run whether or
not the configuration changed — which means the fix is not on this task but on the
structure: make the config task notify a handler, and delete this task entirely.
That is page 72's subject, and it is the single most common Ansible restructuring.

*Register with the load balancer* is the interesting one, because it may be
**correct as written**. If registration is genuinely not inspectable — an API with
no "is it already registered" endpoint — then reporting `changed` every time is
honest rather than wrong. The question to ask is whether running it twice is
*harmful*, and if the answer is no, leave it and add a comment saying why.

**The general rule the second run gives you:** `changed` on a repeat run means
either the task cannot inspect its target, or it is not supposed to be a task at
all. Decide which before reaching for `changed_when`, because silencing a task
that should have been a handler just hides the restructuring you still need.
