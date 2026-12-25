---
title: Ansible loops, conditions and handlers
description: How loop and when work together, why handlers run once at the end, and the failure that stops your handlers firing at all.
kind: lesson
track: devops
block: I · Ansible
order: 72
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A handler runs once at the end of a play, only if a task that notified it actually reported changed. That is what makes a restart happen when configuration changes and not otherwise, and it is also why a failure later in the play can stop the handler running at all.
faq:
  - question: Why did my handler not run?
    answer: Either no notifying task reported changed, or the play failed before reaching the end. Handlers run after all tasks, so a failure on a later task means the handler never fires unless force-handlers is set.
  - question: Does notifying a handler twice run it twice?
    answer: No. A handler runs once per play no matter how many tasks notify it, which is exactly what you want when several config files all need the same service restarted.
  - question: In what order do handlers run?
    answer: In the order they are defined in the handlers section, not the order they were notified. That trips people up when one handler must run before another, and listen is the usual way to control it.
  - question: How do I loop over a dictionary?
    answer: Use the dict2items filter to turn it into a list of key and value pairs. Looping directly over a dictionary is not supported, and that filter is the standard way around it.
  - question: What is the difference between when and failed_when?
    answer: when decides whether the task runs at all and reports skipped if false. failed_when decides whether a task that already ran counts as a failure, which is how you handle a command whose exit code does not mean what Ansible assumes.
---

Three directives do most of the work in a real playbook:

- `loop` repeats a task
- `when` decides if it runs
- `notify` saves work for the end

Handlers are the one that changes how you write playbooks.

On this page you will learn how to:

- repeat a task with `loop`, and recognise when the module takes a list instead
- write a `when` condition — the one place that takes no curly braces
- notify a handler, and see why it runs once, at the end
- stop a later failure throwing away handlers that were already queued
- decide for yourself what counts as `changed` and what counts as `failed`

:::syntax
```yaml
    - name: <a task that changes something>
      <module>:
        <parameter>: <value>
      notify: <handler name>

  handlers:
    - name: <handler name>
      ansible.builtin.service:
        name: <service>
        state: reloaded
```

The two names must match exactly. The handler runs once, at the end, and only if
the task reported `changed`.
:::

## At a glance

| Directive | Does |
| --- | --- |
| `loop:` | Repeat the task for each item |
| `loop_control:` | Tidy up the loop output |
| `when:` | Run only if the condition is true |
| `register:` | Save the result into a variable |
| `notify:` | Queue a handler, if this task changed |
| `handlers:` | Tasks that run **once, at the end** |
| `changed_when:` | Decide what counts as a change |
| `failed_when:` | Decide what counts as a failure |

## `loop`

```yaml
    - name: Install the build tools
      ansible.builtin.package:
        name: "{{ item }}"
        state: present
      loop:
        - git
        - make
        - gcc

    - name: Create the service directories
      ansible.builtin.file:
        path: "{{ item.path }}"
        state: directory
        mode: "{{ item.mode }}"
      loop:
        - { path: /srv/shop-api,      mode: '0755' }
        - { path: /srv/shop-api/logs, mode: '0750' }
      loop_control:
        label: "{{ item.path }}"
```

:::tip
Add `loop_control.label` whenever you loop over dictionaries. Without it Ansible
prints the whole dictionary on every pass, and a six-item loop fills the screen.
:::

:::warning
Many modules take a list directly, and that is faster. The first example above is
better written as one task with `name: [git, make, gcc]` — one round trip instead
of three. Loop only when the module genuinely needs one item at a time.
:::

| Loop over | Use |
| --- | --- |
| A list | `loop: "{{ my_list }}"` |
| A dictionary | `loop: "{{ my_dict \| dict2items }}"`, then `item.key` / `item.value` |
| Nested lists | `loop: "{{ a \| product(b) \| list }}"` |
| Earlier results | `loop: "{{ earlier.results }}"` |

## `when`

```yaml
    - name: Install the Debian-only package
      ansible.builtin.package:
        name: apt-transport-https
        state: present
      when: ansible_distribution == 'Ubuntu'

    - name: Check whether the application is deployed
      ansible.builtin.stat:
        path: /srv/shop-api/current
      register: deployed

    - name: Run the first-time setup
      ansible.builtin.command: /srv/shop-api/bin/setup
      when: not deployed.stat.exists
```

A `when` condition takes no curly braces:

```yaml
when: ansible_distribution == 'Ubuntu'            # correct
when: "{{ ansible_distribution == 'Ubuntu' }}"    # works, but warns
```

:::warning
`when` is already an expression, so the braces are redundant and Ansible warns
about them. This is the opposite of the rule everywhere else in a playbook, which
is exactly why it keeps catching people.
:::

A list of conditions is combined with AND — every one must be true:

```yaml
      when:
        - ansible_distribution == 'Ubuntu'
        - ansible_distribution_major_version | int >= 22
```

:::warning
A skipped task is not a failure. It prints `skipping:` and the play carries on, so
a condition that quietly stops matching gives you a successful run that did less
than you think. Read the `skipped` count in the recap.
:::

## Why it works

A handler is a task with three rules:

1. It runs only if something notified it.
2. It runs **once**, however many tasks notified it.
3. It runs **after all the tasks**, not where it was notified.

That design has one purpose: restart the service if any of its config changed —
once, after all of it has changed.

Here is a play with three config tasks and two handlers, in five situations:

```python
# handlers, in the order they are DEFINED -- which is the order they run in.
HANDLERS = ["Reload nginx", "Restart shop-api"]

def play(task_results, fails_at=None, force_handlers=False):
    """task_results: list of (task name, result, [handlers notified])."""
    notified, log, failed = [], [], False
    for index, (name, result, notifies) in enumerate(task_results):
        if failed:
            log.append((name, "never ran"))
            continue
        if index == fails_at:
            log.append((name, "FAILED"))
            failed = True
            continue
        log.append((name, result))
        if result == "changed":
            for handler in notifies:
                if handler not in notified:      # notifying twice runs once
                    notified.append(handler)
    run_handlers = (not failed) or force_handlers
    fired = [h for h in HANDLERS if h in notified] if run_handlers else []
    return log, notified, fired

tasks_all_changed = [
    ("Write nginx.conf",    "changed", ["Reload nginx"]),
    ("Write shop-api.conf", "changed", ["Reload nginx", "Restart shop-api"]),
    ("Write the unit file", "changed", ["Restart shop-api"]),
    ("Ensure it is running", "ok",     []),
]
tasks_none_changed = [(n, "ok", h) for n, _, h in tasks_all_changed]
tasks_one_changed = [
    ("Write nginx.conf",    "ok",      ["Reload nginx"]),
    ("Write shop-api.conf", "changed", ["Reload nginx", "Restart shop-api"]),
    ("Write the unit file", "ok",      ["Restart shop-api"]),
    ("Ensure it is running", "ok",     []),
]

situations = [
    ("first run: everything changed",  tasks_all_changed, None,  False),
    ("second run: nothing changed",    tasks_none_changed, None, False),
    ("one config file edited",         tasks_one_changed, None,  False),
    ("a later task fails",             tasks_all_changed, 3,     False),
    ("same, with force_handlers",      tasks_all_changed, 3,     True),
]

for label, tasks, fails_at, force in situations:
    log, notified, fired = play(tasks, fails_at, force)
    print(label)
    for name, result in log:
        print(f"  {result:10} {name}")
    print(f"  notified: {notified if notified else 'nothing'}")
    print(f"  HANDLERS RUN: {fired if fired else 'none'}")
    print()

print("three things to notice:")
print("  1. 'Reload nginx' was notified twice in run 1 and ran once.")
print("  2. nothing changed in run 2, so no handler ran at all.")
print("  3. a failure before the end threw away handlers that were already")
print("     notified -- the config changed and the service was never reloaded.")
```

```output
first run: everything changed
  changed    Write nginx.conf
  changed    Write shop-api.conf
  changed    Write the unit file
  ok         Ensure it is running
  notified: ['Reload nginx', 'Restart shop-api']
  HANDLERS RUN: ['Reload nginx', 'Restart shop-api']

second run: nothing changed
  ok         Write nginx.conf
  ok         Write shop-api.conf
  ok         Write the unit file
  ok         Ensure it is running
  notified: nothing
  HANDLERS RUN: none

one config file edited
  ok         Write nginx.conf
  changed    Write shop-api.conf
  ok         Write the unit file
  ok         Ensure it is running
  notified: ['Reload nginx', 'Restart shop-api']
  HANDLERS RUN: ['Reload nginx', 'Restart shop-api']

a later task fails
  changed    Write nginx.conf
  changed    Write shop-api.conf
  changed    Write the unit file
  FAILED     Ensure it is running
  notified: ['Reload nginx', 'Restart shop-api']
  HANDLERS RUN: none

same, with force_handlers
  changed    Write nginx.conf
  changed    Write shop-api.conf
  changed    Write the unit file
  FAILED     Ensure it is running
  notified: ['Reload nginx', 'Restart shop-api']
  HANDLERS RUN: ['Reload nginx', 'Restart shop-api']

three things to notice:
  1. 'Reload nginx' was notified twice in run 1 and ran once.
  2. nothing changed in run 2, so no handler ran at all.
  3. a failure before the end threw away handlers that were already
     notified -- the config changed and the service was never reloaded.
```

Read the five situations as one table:

| Situation | Handlers notified | Handlers that run | Why |
| --- | --- | --- | --- |
| Everything changed | Both, one of them twice | Both, once each | A handler runs once per play however often it is notified |
| Nothing changed | None | None | No task reported `changed`, so nothing was queued |
| One config file edited | Both | Both | That single task notifies both handlers |
| A later task fails | Both | **None** | The play never reached the handler section |
| The same, with `force_handlers` | Both | Both | The queue is flushed even after a failure |

The first row is the whole point of handlers: three config files can all ask for
the same restart and get exactly one. The second row is the contrast with a plain
`service: state=restarted` task, which bounces the service whether anything
changed or not.

:::warning
The fourth row is the dangerous one. Two config files were rewritten, both
handlers were queued, and then a later task failed — so the handlers never ran.
The machine is now in the worst available state: **new** configuration on disk,
**old** configuration in the running process. The next restart, for any reason at
all, picks up changes nobody is expecting.
:::

The fifth row is the fix, and it is one line on the play:

```yaml
- name: Configure the web servers
  hosts: web
  force_handlers: true
  tasks:
    ...
```

Now the handlers run even though the play failed.

:::note
Handlers run in the order they are *defined*, not the order they were notified.
*Reload nginx* ran first in every situation above simply because it is first in
the `handlers:` section.
:::

## Writing handlers

```yaml
  handlers:
    - name: Reload nginx
      ansible.builtin.service:
        name: nginx
        state: reloaded

    - name: Restart shop-api
      ansible.builtin.service:
        name: shop-api
        state: restarted
```

The handler's `name` is its ID. So `notify: Reload nginx` must match it exactly.

:::warning
A typo in a `notify` name means the handler never runs. Ansible does warn you, but
only once the play has ended — by which time the configuration is on disk and the
service was never reloaded.
:::

### `listen` — one notify, several handlers

```yaml
  handlers:
    - name: Reload nginx
      ansible.builtin.service: { name: nginx, state: reloaded }
      listen: web stack changed

    - name: Restart shop-api
      ansible.builtin.service: { name: shop-api, state: restarted }
      listen: web stack changed
```

Now `notify: web stack changed` fires both.

:::tip
Your tasks no longer need to know which services exist. That is how a role offers
a restart without exposing its internals — and how you add a second service to the
stack later without editing every task that notifies it.
:::

## `changed_when` and `failed_when`

```yaml
    - name: Check the application health
      ansible.builtin.command: curl -fsS localhost:8080/health
      register: health
      changed_when: false
      failed_when: health.rc != 0 or 'ok' not in health.stdout

    - name: Apply the database migration
      ansible.builtin.command: /srv/shop-api/bin/migrate
      register: migrate
      changed_when: "'Applied' in migrate.stdout"
```

| Directive | Answers |
| --- | --- |
| `when` | Should this task run at all? |
| `changed_when` | Did it change anything? |
| `failed_when` | Does this count as a failure? |

:::tip
The migration example is the pattern worth copying. The tool prints `Applied 3
migrations` or `Nothing to apply`, so testing its output is what makes the task
honest — and means any handler it notifies fires only when something really
changed.
:::

## The commands

| Command | Does |
| --- | --- |
| `--force-handlers` | Run queued handlers even though the play failed |
| `--tags` / `--skip-tags` | Filter tasks. Handlers still fire from what ran. |
| `-v` | Show each result, including why `when` skipped a task |
| `--check` | See which handlers would fire |
| `--start-at-task 'name'` | Skip ahead — also skips earlier notifications |

```bash
$ ansible-playbook site.yml --force-handlers

TASK [Write shop-api.conf] *****************************************************
changed: [web-1]

TASK [Ensure it is running] ****************************************************
fatal: [web-1]: FAILED! => {"msg": "Unable to start service shop-api"}

RUNNING HANDLER [Reload nginx] *************************************************
changed: [web-1]

PLAY RECAP *********************************************************************
web-1   : ok=2    changed=2    unreachable=0    failed=1
```

The handler ran **after** the failure. That is the point.

Note the recap still says `failed=1`. Forcing handlers does not pretend the play
worked. It just stops the server being left half-configured.

:::tip
Put `force_handlers: true` in the play itself for anything that configures a
running service. Keep the command-line flag for one-off runs of somebody else's
playbook, where you cannot edit the file.
:::

### Why did `when` skip my task?

```bash
$ ansible-playbook site.yml -v

TASK [Install the Debian-only package] ******************************************
skipping: [db-1] => {"changed": false, "false_condition": "ansible_distribution == 'Ubuntu'", "skip_reason": "Conditional result was False"}
```

:::tip
`false_condition` names the exact expression that came out false. On a task with
three conditions, that one field saves you from guessing which.
:::

## Real-world scenarios

**"The config changed but the service was never reloaded."**

A later task failed, so the play stopped before the handlers. Add
`force_handlers: true`.

**"Our service restarts on every run."**

A task that always reports `changed` is notifying the handler. Fix the task.

**"I notified the same handler four times and it ran once."**

Correct. That is the design.

**"My handler runs before one it depends on."**

Handlers run in definition order. Reorder the `handlers:` section.

**"`when` with braces gives a warning."**

Drop the `{{ }}`. It is already an expression.

**"A loop over a dictionary fails."**

Add `| dict2items`, then use `item.key` and `item.value`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `force_handlers` on a play that configures a running service | A later failure leaves new configuration on disk and the old one in the running process | `force_handlers: true` on the play |
| A typo in a `notify` name | The handler never runs, and the warning only appears when the play ends | Copy the handler's `name` exactly, or group handlers behind a `listen` name |
| Expecting handlers in notification order | A handler runs before the one it depends on | They run in definition order — reorder the `handlers:` section |
| `{{ }}` around a `when` condition | It works but warns, because `when` is already an expression | Write the bare expression: `when: ansible_distribution == 'Ubuntu'` |
| Looping where the module accepts a list | Three round trips where one would do | `name: [git, make, gcc]` in a single task |
| No `loop_control.label` on a dictionary loop | Ansible prints the whole dictionary on every pass and the output is unreadable | `loop_control: {label: "{{ item.path }}"}` |
| A `state: restarted` task where a handler belongs | The service is bounced on every run, changed or not | Notify a handler from the task that writes the config |
| Checking a handler's result in the same play | The check runs before the handler, so it tests the old process | Put the verification in a second play |

## Practice

A playbook writes three config files. Each notifies *Restart the application*.

The last task is a health check. It fails, because the application is still
running the old config.

What is wrong?

**The health check runs too early.**

Handlers run *after* all tasks. So when the check runs, the config files are on
disk and the application has not restarted yet.

The check asks "is the new config live?" before anything made it live. It fails on
every run where the config changed — exactly backwards.

:::warning
It causes a second, worse problem too. The failed check fails the play, and the
failure comes before the handler section, so the restart never happens at all.
That is the fourth row of the table above: new config on disk, old process
running.
:::

**The fix is a second play:**

```yaml
- name: Configure the web servers
  hosts: web
  force_handlers: true
  tasks: [ ... ]
  handlers: [ ... ]

- name: Verify the web servers
  hosts: web
  tasks:
    - name: Check the application health
      ansible.builtin.uri:
        url: "http://{{ ansible_default_ipv4.address }}:8080/health"
        status_code: 200
      retries: 5
      delay: 3
```

:::tip
Anything that checks the result of a handler cannot live in the same play as that
handler. Configure in one play, verify in the next.
:::

:::keypoints
- A handler runs only if a notifying task reported `changed`, once per play, after every task.
- Handlers run in the order they are **defined**, not the order they were notified.
- A failure before the end of the play throws the whole handler queue away — `force_handlers: true` is the fix.
- A `notify` name that does not match a handler name fails silently until the play ends.
- `when` is already an expression, so it takes no `{{ }}`; a list of conditions means AND.
- A skipped task is not a failure, so a condition that stops matching gives you a successful run that did less.
- Anything that checks the result of a handler belongs in a second play, because handlers have not run yet in the first.
:::
