---
title: The Ansible modules you actually use
description: The eight modules that cover most real work, what each state value does, and which of those values quietly report changed on every single run.
kind: lesson
track: devops
block: I · Ansible
order: 69
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Most playbooks are built from package, file, copy, template, service, user, lineinfile and get_url. The state value you pass decides whether a task is idempotent, and latest, touch, restarted and reloaded all report changed every time by design.
faq:
  - question: Which state values break idempotence?
    answer: latest on package, touch on file, and restarted or reloaded on service. Each one is unconditional by design, so it reports changed on every run and will trigger any handler it notifies.
  - question: Is state latest a bad idea?
    answer: It is idempotent against a fixed set of upstream packages but not over time, because it changes the moment a new version is published. That makes your build depend on when it ran, which is rarely what you want on a server.
  - question: What is the difference between copy and template?
    answer: copy sends a file as it is, template renders it through Jinja2 first so variables and conditionals are substituted. If a file contains no variables, copy is simpler and does the same job.
  - question: Should I use apt or package?
    answer: package where the behaviour is the same on every distribution you manage, because it picks the right package manager. Use apt or dnf directly when you need an option only that manager has.
  - question: Why does lineinfile keep adding duplicate lines?
    answer: Because the regexp did not match the existing line, so Ansible appended a new one instead of replacing it. The regexp is what identifies the line to replace, and the line parameter is only what to write.
---

You could spend a long time reading the module index. In practice, most playbooks
are built from about eight modules, and the thing that actually decides whether
your playbook behaves well is the `state:` value you pass to them.

## The eight

| Module | What it manages |
| --- | --- |
| `package` | Installed packages, any distribution |
| `file` | Files, directories, links, permissions, ownership |
| `copy` | A file sent from the control machine as it is |
| `template` | A file rendered through Jinja2 first |
| `service` | Started, stopped, enabled at boot |
| `user` | Accounts and group membership |
| `lineinfile` | One line in an existing file |
| `get_url` | A file downloaded onto the target |

**`ansible.builtin.` is the full prefix** — `ansible.builtin.package`. The short name
works, and the full name is clearer in a repository someone else will read. Both
appear in real playbooks.

### Looking a module up, instead of guessing

Nobody remembers every option. `ansible-doc` is the command that answers it, and
it works offline against the version you actually have installed.

| Command | Does |
| --- | --- |
| `ansible-doc package` | Full documentation and examples |
| `ansible-doc -s package` | Just the options, as a YAML snippet to paste |
| `ansible-doc -l` | List every module available |
| `ansible-doc -l \| grep -i user` | Find the module for a job |
| `ansible-doc -t lookup file` | Documentation for a lookup, filter or other plugin type |

```bash
$ ansible-doc -s ansible.builtin.file
- name: Manage files and file properties
  ansible.builtin.file:
      path:                  # (required) Path to the file being managed.
      state:                 # absent, directory, file, hard, link, touch
      owner:                 # Name of the user that should own the file.
      group:                 # Name of the group that should own the file.
      mode:                  # The permissions the file should have.
      recurse:               # Recursively set the attributes of directories.
      src:                   # Path of the file to link to.

$ ansible-doc -l | grep -i "^ansible.builtin.s"
ansible.builtin.script           Runs a local script on a remote node
ansible.builtin.service          Manage services
ansible.builtin.service_facts    Return service state information
ansible.builtin.set_fact         Set host variable(s) and fact(s)
ansible.builtin.setup            Gathers facts about remote hosts
ansible.builtin.shell            Execute shell commands on targets
ansible.builtin.slurp            Slurps a file from remote nodes
ansible.builtin.stat             Retrieve file or filesystem status
```

**`-s` is the one you will use daily.** It prints the options as a skeleton you can
paste straight into a playbook, which is faster than scrolling the full page and
means you cannot mistype an option name.

**`ansible-doc -l | grep` is how you find out a module exists.** Before writing a
`command` task, search for a module that already does the job — as the rest of this
page shows, a real module gets you idempotence and check mode for free.

### `package` — software

```yaml
    - name: Install the web server and its tools
      ansible.builtin.package:
        name:
          - nginx
          - curl
        state: present
```

| Option | Does |
| --- | --- |
| `name` | One package, or a list |
| `state: present` | Install if missing. **The normal choice.** |
| `state: absent` | Remove if present |
| `state: latest` | Upgrade to the newest available |

**`package` picks the right package manager** — `apt` on Debian, `dnf` on Fedora —
so one task works across distributions. Use `apt` or `dnf` directly only when you
need an option that only they have.

### `file` — paths, permissions, ownership

```yaml
    - name: Create the application directory
      ansible.builtin.file:
        path: /srv/shop-api
        state: directory
        owner: shop
        group: shop
        mode: '0755'
```

| `state` | Does |
| --- | --- |
| `directory` | Create the directory, and parents |
| `absent` | Delete the path, recursively |
| `link` | Make a symbolic link, with `src` |
| `touch` | Create the file, or update its timestamp |
| `file` | **Only set attributes.** Does not create anything. |

**`state: file` does not create a file.** It adjusts permissions on a path that
already exists, and fails if it does not. Creating an empty file is `touch`, and
creating one with content is `copy`. This one surprises everybody once.

### `copy` and `template`

```yaml
    - name: Send the static error page
      ansible.builtin.copy:
        src: files/50x.html
        dest: /usr/share/nginx/html/50x.html
        mode: '0644'

    - name: Render the site configuration
      ansible.builtin.template:
        src: templates/shop-api.conf.j2
        dest: /etc/nginx/conf.d/shop-api.conf
        mode: '0644'
        validate: nginx -t -c %s
```

| Option | Does |
| --- | --- |
| `src` / `dest` | Source on the control machine, destination on the target |
| `content` | Inline content instead of `src`, for short files |
| `backup: true` | Keep a timestamped copy of what was replaced |
| `validate` | Check the new file before putting it in place |

**`validate` is the option worth knowing.** Ansible writes the file to a temporary
path, runs your command against it with `%s` replaced by that path, and only moves
it into place if the command succeeds. A bad nginx config then fails the task
instead of breaking nginx on the next reload.

**Use `copy` when the file has no variables in it.** `template` does the same job
plus rendering; if there is nothing to render, `copy` says so more clearly.

### `service` — running and enabled

```yaml
    - name: Start nginx and enable it at boot
      ansible.builtin.service:
        name: nginx
        state: started
        enabled: true
```

| `state` | Does |
| --- | --- |
| `started` | Start it if it is not running |
| `stopped` | Stop it if it is running |
| `restarted` | Stop and start, **always** |
| `reloaded` | Reload, **always** |

**`started` is not `restarted`.** `started` means "be running" and does nothing if
it already is. `restarted` means "restart now", every single run. Picking the
second when you meant the first is how a playbook ends up bouncing production on
every run.

**`enabled` and `state` are separate.** A service can be running but not enabled at
boot — meaning it survives until the next reboot and then quietly does not come
back. Set both.

### `user`

```yaml
    - name: Create the service account
      ansible.builtin.user:
        name: shop
        system: true
        shell: /usr/sbin/nologin
        groups: docker
        append: true
```

**`append: true` matters more than it looks.** Without it, `groups:` *replaces* the
user's group list, so a task meant to add one group silently removes every other.

### `lineinfile`

```yaml
    - name: Set the SSH port
      ansible.builtin.lineinfile:
        path: /etc/ssh/sshd_config
        regexp: '^#?Port '
        line: 'Port 2222'
        validate: sshd -t -f %s
```

| Option | Does |
| --- | --- |
| `regexp` | **Which line to replace** |
| `line` | What to write |
| `state: absent` | Remove matching lines |
| `insertafter` / `insertbefore` | Where to add it if absent |

**`regexp` is the identity of the line and `line` is only its new content.** If the
regexp does not match, Ansible appends `line` instead of replacing anything — which
is why a wrong regexp produces duplicate settings rather than an error. The
`^#?Port ` above deliberately matches the commented-out default too.

**`lineinfile` is for files you do not own.** For a file your playbook controls
entirely, use `template` — it is far easier to reason about one whole file than a
pile of line edits.

## Why it works — the state values that are never idempotent

Four `state` values are unconditional by design. They are not bugs and they are
not mistakes, but they report `changed` on every run, which means they trigger
handlers on every run.

The subtle one is `state: latest`. It *is* idempotent against a fixed set of
upstream packages — and stops being so the moment someone publishes a new version.
Here are the common states over three runs, with a new nginx released before the
second:

```python
# What the machine already has.
host = {"packages": {}, "paths": set(), "mtimes": {}, "services": {}}
upstream = {"nginx": "1.24.0"}        # newest version available today

def package(name, state):
    if state == "present":
        if name in host["packages"]:
            return "ok"
        host["packages"][name] = upstream[name]
        return "changed"
    if state == "latest":
        if host["packages"].get(name) == upstream[name]:
            return "ok"
        host["packages"][name] = upstream[name]
        return "changed"
    return "ok"

def file_(path, state, clock):
    if state == "directory":
        if path in host["paths"]:
            return "ok"
        host["paths"].add(path)
        return "changed"
    if state == "touch":
        host["mtimes"][path] = clock      # the timestamp always moves
        return "changed"
    return "ok"

def service(name, state):
    if state in ("restarted", "reloaded"):
        return "changed"                  # unconditional, by definition
    if host["services"].get(name) == state:
        return "ok"
    host["services"][name] = state
    return "changed"

tasks = [
    ("package  state=present",   lambda c: package("nginx", "present")),
    ("package  state=latest",    lambda c: package("nginx", "latest")),
    ("file     state=directory", lambda c: file_("/srv/shop-api", "directory", c)),
    ("file     state=touch",     lambda c: file_("/srv/shop-api/STAMP", "touch", c)),
    ("service  state=started",   lambda c: service("nginx", "started")),
    ("service  state=restarted", lambda c: service("nginx", "restarted")),
]

print(f"{'task':26} {'run 1':>8} {'run 2':>8} {'run 3':>8}   verdict")
print("-" * 74)

results = {name: [] for name, _ in tasks}
for run in (1, 2, 3):
    if run == 2:
        upstream["nginx"] = "1.26.1"      # upstream publishes a new version
    for name, action in tasks:
        results[name].append(action(run))

for name, runs in results.items():
    repeats = runs[1:].count("changed")   # changes after the first run
    if repeats == 0:
        verdict = "idempotent"
    elif repeats == len(runs) - 1:
        verdict = "NEVER idempotent"
    else:
        verdict = "changes when upstream does"
    print(f"{name:26} {runs[0]:>8} {runs[1]:>8} {runs[2]:>8}   {verdict}")

print()
never = [n for n, r in results.items() if r[1:].count("changed") == len(r) - 1]
print(f"{len(never)} task(s) report changed on every run:")
for name in never:
    print(f"  {name}")
print()
print("a task that always reports changed notifies its handlers on every")
print("run -- so these are the tasks that restart your service for no reason.")
```

```output
task                          run 1    run 2    run 3   verdict
--------------------------------------------------------------------------
package  state=present      changed       ok       ok   idempotent
package  state=latest            ok  changed       ok   changes when upstream does
file     state=directory    changed       ok       ok   idempotent
file     state=touch        changed  changed  changed   NEVER idempotent
service  state=started      changed       ok       ok   idempotent
service  state=restarted    changed  changed  changed   NEVER idempotent

2 task(s) report changed on every run:
  file     state=touch
  service  state=restarted

a task that always reports changed notifies its handlers on every
run -- so these are the tasks that restart your service for no reason.
```

**`state: latest` is the row to study.** It reported `ok` on run three and
`changed` on run two — not because your playbook changed, but because somebody
upstream published a package. That makes the behaviour of your playbook depend on
*when* it ran, which is a strange property for a file you keep in version control.

**Use `state: present` on servers and pin the version where it matters.** `latest`
is reasonable on a workstation and awkward on a fleet, because it guarantees that
two machines built a week apart are not running the same software.

**`touch` and `restarted` are never idempotent and that is their job.** The problem
is not using them, it is using them *by accident* — `restarted` where `started` was
meant, or `touch` to mark a deploy. Both will notify every handler, every run.

## Real-world scenarios

**"Our servers all have slightly different package versions."**

`state: latest`, plus machines built on different days. As measured above, that
task changes whenever upstream does. Switch to `present` and pin the versions you
care about.

**"`file` with `state: file` fails saying the path does not exist."**

That is correct behaviour — `state: file` only sets attributes. Use `touch` to
create an empty file or `copy` to create one with content.

**"Adding a user to the docker group removed them from everything else."**

`groups:` without `append: true` replaces the list rather than adding to it.

**"`lineinfile` added a second `Port` line instead of changing the first."**

The `regexp` did not match the existing line, so Ansible appended. The regexp
identifies the line; the `line` parameter is only what to write.

**"A bad config file took down nginx."**

Add `validate: nginx -t -c %s` to the `template` task. The file is checked before
it is moved into place, so the task fails instead of the service.

**"The service came back after a reboot and then stopped appearing."**

`state: started` without `enabled: true`. It was running, but not enabled at boot.

## Common mistakes

**`state: restarted` where `started` was meant.** It bounces the service every
run.

**`state: latest` on servers.** Your fleet drifts by build date.

**`state: file` expecting a file to be created.** It only sets attributes.

**`groups:` without `append: true`.** It replaces the user's groups.

**A `lineinfile` regexp that does not match.** You get duplicates, not an error.

**`template` without `validate` for a config that can break a service.** The
service finds out before you do.

**`state: started` without `enabled`.** It works until the next reboot.

## Practice

A playbook installs a monitoring agent with `state: latest`, writes its config
with `template`, and ends with `service: state=restarted`. It runs nightly from
cron. What will this playbook do over a month, and what would you change?

**It restarts the agent every night, thirty times, whether or not anything
changed.** `state: restarted` is unconditional, so the nightly run guarantees a
nightly restart — including a small gap in monitoring coverage each time, which is
a particularly unfortunate thing to schedule for a monitoring agent.

**It also upgrades the agent silently, on upstream's schedule rather than yours.**
`state: latest` changes whenever a new version is published, as the measurement
above shows. So a version that breaks your dashboards arrives on a random night,
on whichever machines happened to run after the release, which is the hardest
possible shape of problem to diagnose.

**Two changes fix both:**

```yaml
    - name: Install the monitoring agent
      ansible.builtin.package:
        name: monitoring-agent-1.8.4
        state: present

    - name: Write the agent configuration
      ansible.builtin.template:
        src: agent.conf.j2
        dest: /etc/monitoring-agent/agent.conf
      notify: Restart the monitoring agent

    - name: Ensure the agent is running
      ansible.builtin.service:
        name: monitoring-agent
        state: started
        enabled: true
```

Now the package changes when *you* change the version in the playbook, and the
restart happens only when the config file actually changed, because the handler
fires on the template task's `changed` result rather than on the calendar.

**The habit worth forming is to read every `state:` value as a question about
repeat runs.** "What does this do on the thirtieth consecutive run?" catches
`latest`, `restarted`, `reloaded` and `touch` before they reach a cron job, and
those four account for nearly every playbook that people are afraid to run during
working hours.
