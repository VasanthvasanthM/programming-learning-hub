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

Ansible has hundreds of modules. You will use about eight.

What really matters is the `state:` value you give them. That is what decides
whether your playbook is safe to run again.

On this page you will learn how to:

- reach for the eight modules that cover most real work
- look an option up offline with `ansible-doc -s`
- read a `state:` value and know what it does on the thirtieth run
- tell `copy` from `template`, and `started` from `restarted`
- recognise the four `state:` values that report `changed` every single time

:::syntax
```yaml
- name: <what this task does>
  ansible.builtin.<module>:
    <parameter>: <value>
    state: <present | absent | directory | started | ...>
```

One module per task. The `state:` value decides whether it is safe to run again.
:::

## The eight

| Module | What it manages |
| --- | --- |
| `package` | Installed packages, any Linux |
| `file` | Files, folders, links, permissions |
| `copy` | Send a file as it is |
| `template` | Send a file with variables filled in |
| `service` | Started, stopped, enabled at boot |
| `user` | Accounts and groups |
| `lineinfile` | One line inside a file |
| `get_url` | Download a file to the server |

You can write `package` or `ansible.builtin.package`. Both work. The long form is
clearer for other people reading your code.

## Looking a module up

Nobody remembers every option. `ansible-doc` tells you, offline.

| Command | Does |
| --- | --- |
| `ansible-doc package` | Full docs and examples |
| `ansible-doc -s package` | Just the options, ready to paste |
| `ansible-doc -l` | List every module |
| `ansible-doc -l \| grep -i user` | Find a module for a job |
| `ansible-doc -t lookup file` | Docs for a lookup or filter |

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

:::tip
Use `-s` daily. It hands you a skeleton to paste, so you cannot mistype an option
name. And search the list before writing a `command` task — a real module gives
you idempotence and check mode at no cost.
:::

## `package` — software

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
| `state: present` | Install if missing. **Use this.** |
| `state: absent` | Remove if present |
| `state: latest` | Upgrade to the newest version |

`package` picks the right tool for you — `apt` on Debian, `dnf` on Fedora. One
task works everywhere.

Use `apt` or `dnf` directly only if you need an option only they have.

## `file` — paths and permissions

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
| `directory` | Create the folder, and any parents |
| `absent` | Delete it |
| `link` | Make a symlink, with `src` |
| `touch` | Create the file, or bump its timestamp |
| `file` | **Only sets permissions.** Creates nothing. |

:::warning
`state: file` does not create a file. It only changes permissions on something
that already exists, and fails if it does not. Use `touch` for an empty file and
`copy` or `template` for one with content.
:::

## `copy` and `template`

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
| `src` / `dest` | Where from, where to |
| `content` | Inline text instead of a file |
| `backup: true` | Keep a copy of what was replaced |
| `validate` | Test the file before installing it |

:::tip
`validate` is worth learning. Ansible writes the file somewhere temporary, runs
your command against it — `%s` is the temporary path — and installs it only if
the command passes. A broken nginx config then fails the task instead of
breaking nginx.
:::

Which of the two to use comes down to one question:

| | `copy` | `template` |
| --- | --- | --- |
| Sends the file | As it is, byte for byte | Rendered through Jinja2 first |
| `{{ variables }}` in the file | Arrive literally | Substituted |
| Conditionals and loops in the file | No | Yes |
| Source lives in | `files/` | `templates/`, named `.j2` |
| Reach for it when | The file has no variables | The file has even one |

## `service` — running and enabled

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
| `restarted` | Stop and start. **Always.** |
| `reloaded` | Reload. **Always.** |

:::warning
`started` is not `restarted`. `started` means "be running" and does nothing if it
already is; `restarted` means "restart now", on every single run. Picking the
wrong one is how a playbook bounces production nightly.
:::

:::tip
Set `enabled: true` as well. A service can be running and not enabled at boot —
it works perfectly until the next reboot, and then quietly does not come back.
:::

## `user`

```yaml
    - name: Create the service account
      ansible.builtin.user:
        name: shop
        system: true
        shell: /usr/sbin/nologin
        groups: docker
        append: true
```

| Option | Does |
| --- | --- |
| `name` | The account name |
| `system: true` | A system account, with no home directory by default |
| `shell` | Login shell — `/usr/sbin/nologin` for a service account |
| `groups` | Supplementary groups |
| `append: true` | **Add** to the groups rather than replacing them |
| `state: absent` | Remove the account |

:::warning
Do not forget `append: true`. Without it, `groups:` *replaces* every group the
user belongs to, so a task meant to add one group silently removes all the
others.
:::

## `lineinfile`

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
| `state: absent` | Delete matching lines |
| `insertafter` / `insertbefore` | Where to put it if missing |

:::warning
`regexp` is what finds the line; `line` is only the text to write. If the regexp
matches nothing, Ansible **adds** your line rather than replacing one, so a wrong
regexp gives you two conflicting settings and no error at all. The `^#?Port `
above matches the commented-out default too, which is exactly the point.
:::

:::tip
Use `lineinfile` only on files you do not own. When your playbook controls the
whole file, render it with `template` — one readable file beats ten scattered
line edits.
:::

## Why it works

Four `state` values always report `changed`. By design, not by mistake.

The sneaky one is `state: latest`. It looks idempotent — until someone publishes a
new version.

Here are the common states over three runs. A new nginx comes out before run 2:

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

Look at the `state: latest` row. It changed on run 2 and not on run 3. Your
playbook did not change — someone upstream published a package. So the playbook
now behaves differently depending on *when* you run it, which is a strange
property for a file you keep in version control.

Here is every common `state:` value, judged by that one question:

| Module and state | Second run | Why |
| --- | --- | --- |
| `package: present` | `ok` | The package is there or it is not |
| `package: absent` | `ok` | Likewise, in reverse |
| `package: latest` | `ok`, until upstream publishes | Compared against a moving target |
| `file: directory` | `ok` | The directory exists or it does not |
| `file: absent` | `ok` | Nothing left to delete |
| `file: link` | `ok` | The link points where you said |
| `file: touch` | **`changed`** | The timestamp moves every time, by design |
| `copy` / `template` | `ok` | Content is compared by checksum |
| `service: started` | `ok` | Already running, nothing to do |
| `service: stopped` | `ok` | Already stopped |
| `service: restarted` | **`changed`** | Unconditional, by definition |
| `service: reloaded` | **`changed`** | Unconditional, by definition |

:::tip
Use `state: present` on servers, and pin the version when it matters. `latest` is
fine on your own machine and awkward across a fleet, where two machines built a
week apart end up running different software.
:::

:::warning
`touch`, `restarted` and `reloaded` are never idempotent, and that is their job.
The danger is reaching for them by accident — `restarted` when you meant
`started`, or `touch` to record that a deploy happened. Both notify every handler
they are attached to, on every run.
:::

## Real-world scenarios

**"Our servers all have slightly different versions."**

`state: latest`, plus servers built on different days. Switch to `present`.

**"`state: file` fails saying the path does not exist."**

That is correct. `state: file` only sets permissions. Use `touch` or `copy`.

**"Adding a user to the docker group removed their other groups."**

Missing `append: true`.

**"`lineinfile` added a second `Port` line."**

The `regexp` did not match, so Ansible added a new line instead of replacing one.

**"A bad config file took down nginx."**

Add `validate: nginx -t -c %s` to the `template` task.

**"The service stopped coming back after reboots."**

`state: started` without `enabled: true`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `state: restarted` where you meant `started` | The service is bounced on every run, taking a short outage with it each time | `state: started` means "be running"; restart from a handler when something changed |
| `state: latest` on servers | The fleet drifts by build date — two machines built a week apart run different software | `state: present`, and pin the version when it matters |
| `state: file` expecting a file to appear | The task fails, because that state only sets permissions on something already there | `touch` for an empty file, `copy` or `template` for one with content |
| `groups:` without `append: true` | Every other group the user belonged to is removed | Add `append: true` whenever you mean "also in this group" |
| A `lineinfile` `regexp` that does not match | A second copy of the setting is appended, and nothing reports an error | Make the `regexp` match the existing line, commented-out form included |
| `template` without `validate` on a config that can break a service | A syntax error is written to disk and the service falls over on reload | `validate: nginx -t -c %s`, or whatever the service's own check is |
| `state: started` without `enabled` | The service runs now and does not come back after the next reboot | Set `enabled: true` alongside it |
| `lineinfile` on a file your playbook fully controls | Ten scattered line edits that nobody can read as a whole | Render the whole file with `template` |

## Practice

A playbook:

1. Installs a monitoring agent with `state: latest`
2. Writes its config with `template`
3. Ends with `service: state=restarted`

It runs nightly from cron. What happens over a month?

**It restarts the agent 30 times.** `state: restarted` is unconditional, so every
nightly run restarts it — a small gap in monitoring each night, which is an
unfortunate thing to schedule for a monitoring agent.

**It also upgrades itself on upstream's schedule.** `state: latest` changes when a
new version appears. A version that breaks your dashboards arrives on a random
night, on whichever servers ran after the release.

Fix both:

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

Now the version changes when **you** change it. And the restart happens only when
the config file actually changed.

:::tip
Read every `state:` value and ask "what does this do on the thirtieth run?" That
one question catches `latest`, `restarted`, `reloaded` and `touch` before they
reach a server.
:::

:::keypoints
- Eight modules — `package`, `file`, `copy`, `template`, `service`, `user`, `lineinfile`, `get_url` — cover most real work.
- The `state:` value, not the module, is what decides whether a task is idempotent.
- `latest`, `touch`, `restarted` and `reloaded` report `changed` every run by design, and notify handlers every run with it.
- `state: present` on servers; `latest` makes the result depend on the day you ran it.
- `state: file` only sets permissions — it creates nothing and fails if the path is missing.
- `groups:` without `append: true` replaces every group the user was in.
- A `lineinfile` whose `regexp` misses appends a duplicate line rather than failing.
:::
