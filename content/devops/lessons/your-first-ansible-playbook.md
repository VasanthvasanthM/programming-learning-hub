---
title: Your first Ansible playbook, and what idempotence means
description: Learn the parts of a playbook, how to read the PLAY RECAP line, and why running the same playbook twice should change nothing the second time.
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

A playbook is a file that says what you want.

Not the steps. The result.

You write "nginx is installed". You do not write "run the installer".

That difference is what makes a playbook safe to run again and again.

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
| `name` | A label, shown in the output |
| `hosts` | Which servers to run on |
| `become` | Run as root, using sudo |
| `vars` | Variables for this play |
| `tasks` | The list of things to make true |
| `gather_facts` | Collect server details first (default `true`) |

**Always quote file modes.** Write `mode: '0755'`, not `mode: 0755`.

Without quotes, YAML reads `0755` as a number. You get the wrong permissions, and
nothing warns you.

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

## Reading the recap

`ok=5 changed=4` means **five tasks**, not nine.

`changed` is part of `ok`, not separate from it. Four of the five tasks changed
something. The fifth was fact gathering.

| Column | Means |
| --- | --- |
| `ok` | Tasks that worked — **including** the changed ones |
| `changed` | How many of those actually changed something |
| `unreachable` | Could not connect |
| `failed` | Connected, but the task did not work |
| `skipped` | A `when` condition was false |

**So `changed=0` is good news, not bad.** It means the servers were already
correct.

## Why it works

A good module does three things:

1. Look at the server.
2. Compare it with what you asked for.
3. Act only if they differ.

So the second run should report `changed=0`.

That second run is also how you find broken tasks. Here is a play with eight
tasks, run twice:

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

Run 1 changed 7 things. Run 2 changed 2.

Those 2 will keep changing. Every run. Forever.

**Both of them are `command` tasks.** That is not a coincidence.

Ansible has no idea what `date > /srv/shop-api/DEPLOYED` does. It cannot look
inside a command. So it assumes something changed.

**Why this matters:** a `changed` result triggers handlers. A task that always
says `changed` restarts your service on every run — even when nothing changed.

That is how a safe playbook becomes one nobody wants to run during the day.

## The three fixes

```yaml
    # 1. Use a real module. Best answer when one exists.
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
| A real module | One exists. Check first. |
| `creates:` / `removes:` | The command makes or deletes a known file |
| `changed_when: false` | The command only **reads** something |
| `changed_when: <test>` | You can judge from the output |

**`changed_when: false` is right for anything read-only.** A version check, a
health probe, a `grep`. None of them change anything.

**`command` or `shell`?** `command` has no shell, so `>`, `|` and `&&` do not
work. Use `command` when you can — no shell means no shell injection.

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

Use these two together:

- `--check` tells you **what** would change.
- `--diff` tells you **exactly how**.

**Notice the `command` task was skipped.** Check mode cannot predict a command, so
it does not try.

## Controlling what runs

Playbooks grow. Tags let you run part of one.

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
| `--list-tags` | Show the tags. Runs nothing. |
| `--list-tasks` | Show the task list. Runs nothing. |
| `--syntax-check` | Check the file parses, then stop |
| `--start-at-task 'name'` | Skip ahead to a task |
| `--step` | Ask before each task |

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

**`--list-tags` and `--list-tasks` are safe.** They run nothing. Use them on any
playbook you did not write.

**Tags make deploys fast.** A full `site.yml` might take ten minutes.
`--tags deploy` takes thirty seconds.

### Two special tags

```yaml
    - name: Check we are on the right host
      ansible.builtin.assert:
        that: ansible_distribution == 'Ubuntu'
      tags: [always]

    - name: Wipe and rebuild the database
      ansible.builtin.command: /srv/shop-api/bin/reset-db
      tags: [never, destructive]
```

| Tag | Means |
| --- | --- |
| `always` | Runs even when you filter with `--tags` |
| `never` | Runs **only** if you name it explicitly |

**`never` is how you keep a dangerous task safe.** It cannot run by accident. Only
`--tags destructive` reaches it.

## Real-world scenarios

**"The same tasks say `changed` on every run."**

They are `command` or `shell` tasks. Add `creates:` or `changed_when:`.

**"Our service restarts on every run."**

A task that always says `changed` is notifying the handler. Fix the task.

**"`ok=12 changed=0` — did it do anything?"**

Yes. It checked twelve things and they were already correct. That is success.

**"A file got mode 1517 instead of 755."**

`mode: 0755` was unquoted. Write `mode: '0755'`.

**"Check mode says it will change something, and it never does."**

Some modules guess conservatively. Add `--diff` to see if there is a real
difference.

**"It works on a new server and fails on an old one."**

Something differs on the old server. Run `--check --diff` to see what.

## Common mistakes

- Unquoted file modes. `0755` is a number in YAML.
- Using `command` when a module exists. You lose idempotence and check mode.
- Reading `ok` and `changed` as separate totals. `changed` is part of `ok`.
- Thinking `changed=0` is a failure. On a second run it is the goal.
- `become: true` on the whole play. Everything then runs as root.
- Shell operators in a `command` task. There is no shell.
- Never running the playbook twice. That is the only real test.

## Practice

A playbook has 14 tasks.

- First run: `ok=14 changed=9`
- Second run: `ok=14 changed=3`

The three are *Reload nginx config*, *Check disk space*, and *Register with the
load balancer*.

Which are problems?

**Check disk space** — a defect. It only reads something, so `changed` is wrong.
Add `changed_when: false`.

**Reload nginx config** — a defect, and a bigger one. It reloads on every run,
even when the config did not change. The fix is not on this task: make the config
task notify a handler, then delete this one.

**Register with the load balancer** — maybe fine. If the API has no way to ask "am
I already registered?", then `changed` every time is honest. Ask whether running
it twice causes harm. If not, leave it and add a comment.

**The rule:** `changed` on a second run means either the task cannot inspect its
target, or it should have been a handler. Decide which before silencing it.
