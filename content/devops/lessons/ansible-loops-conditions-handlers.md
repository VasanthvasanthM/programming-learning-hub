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

Three directives turn a list of tasks into something that behaves sensibly:
`loop` repeats a task, `when` decides whether it runs, and `notify` with
`handlers` defers work until the end.

Handlers are the one that changes how you write playbooks, and they are built
entirely on the `changed` result from the previous page.

## At a glance

| Directive | Does |
| --- | --- |
| `loop:` | Repeat the task for each item |
| `loop_control:` | Rename the loop variable, label the output |
| `when:` | Run the task only if the condition is true |
| `register:` | Capture the result into a variable |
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

**`loop_control.label` controls what the output prints.** Without it, a loop over
dictionaries prints the whole dictionary on every iteration, which makes a long
playbook's output unreadable. With it you get one clean line per item.

**Many modules take a list directly, and that is faster.** The first example above
is better written as a single task with `name: [git, make, gcc]` — `package`
installs them in one transaction rather than three round trips. Loop when the
module needs one item at a time; pass a list when it accepts one.

| Loop over | Use |
| --- | --- |
| A list | `loop: "{{ my_list }}"` |
| A dictionary | `loop: "{{ my_dict \| dict2items }}"`, then `item.key` / `item.value` |
| Nested lists | `loop: "{{ a \| product(b) \| list }}"` |
| Registered results | `loop: "{{ earlier.results }}"` |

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

**`when` does not use braces.** It is already a Jinja2 expression, so
`when: ansible_distribution == 'Ubuntu'` is correct and
`when: "{{ ansible_distribution == 'Ubuntu' }}"` works but produces a warning.
This is the opposite of everywhere else in a playbook, which is why it keeps
catching people.

**A list of conditions means AND:**

```yaml
      when:
        - ansible_distribution == 'Ubuntu'
        - ansible_distribution_major_version | int >= 22
```

**A skipped task is not a failure.** It reports `skipping:` and the play continues
— which, as with everything else in this track, means a condition that silently
stops matching produces a successful run that does less than you think.

## Why it works — handlers fire on change, once, at the end

A handler is a task that only runs if something notified it, runs **once** however
many times it was notified, and runs **after all the tasks** rather than where it
was notified.

That design exists for one reason: you want the service restarted if any of its
configuration changed, exactly once, after all of it has changed.

Here is a play with three config tasks and two handlers, run in five situations:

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

**The first situation shows the deduplication.** Two different tasks notified
*Reload nginx* and it ran once. That is the whole point: three configuration files
can all notify the same restart without restarting three times.

**The second situation is the one that makes playbooks safe to re-run.** Nothing
changed, so nothing was notified, so no handler ran. The service was not touched.
Compare that with a plain `service: state=restarted` task, which would have
restarted it anyway.

**The fourth situation is the one that bites in production.** Two config files were
rewritten, both handlers were queued — and then a later task failed, so the play
stopped and **the handlers never ran**. The machine is now in the worst possible
state: new configuration on disk, old configuration in the running process. A
later restart for any reason will pick up changes nobody is expecting.

**`--force-handlers` or `force_handlers: true` is the fix**, and the fifth situation
shows it: the handlers run despite the failure, so the on-disk and in-memory
configuration agree again.

```yaml
- name: Configure the web servers
  hosts: web
  force_handlers: true
  tasks:
    ...
```

**Handlers run in the order they are *defined*, not notified.** In the output above
*Reload nginx* ran before *Restart shop-api* in every case, because that is the
order of the `handlers:` section. If one must precede another, the definition order
is where you control it.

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

**The handler's `name` is its identifier**, so `notify: Reload nginx` must match it
exactly. A typo means the handler silently never runs — Ansible does warn about an
undefined handler, but only at the point the play ends.

**`listen` decouples the name from the notification:**

```yaml
  handlers:
    - name: Reload nginx
      ansible.builtin.service: { name: nginx, state: reloaded }
      listen: web stack changed

    - name: Restart shop-api
      ansible.builtin.service: { name: shop-api, state: restarted }
      listen: web stack changed
```

Now `notify: web stack changed` fires both, and tasks do not need to know which
services exist. This is how roles expose a restart without naming their internals.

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
| `failed_when` | Should this count as a failure? |

**`changed_when` on a migration is the useful pattern.** A migration tool prints
`Applied 3 migrations` or `Nothing to apply`, and testing the output means the
handler fires only when something really changed.

## The commands for handlers and conditions

| Command | Does |
| --- | --- |
| `--force-handlers` | Run queued handlers even though the play failed |
| `--tags` / `--skip-tags` | Filter tasks; handlers still fire from what ran |
| `-v` | Show each task's result, including why `when` skipped it |
| `--check` | See which tasks would change, so which handlers would fire |
| `--start-at-task 'name'` | Skip ahead, which also skips the notifications before it |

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

**Note the handler ran *after* the failure.** That is the whole point of the flag,
and the recap still reports `failed=1` — forcing handlers does not pretend the play
succeeded, it just stops the machine being left with new config and an old process.

**`--force-handlers` on the command line and `force_handlers: true` in the play do
the same thing.** Put it in the play for anything that configures a running
service, and keep the flag for the one-off case where you are re-running somebody
else's playbook.

**`-v` is how you see why a `when` skipped something:**

```bash
$ ansible-playbook site.yml -v

TASK [Install the Debian-only package] ******************************************
skipping: [db-1] => {"changed": false, "false_condition": "ansible_distribution == 'Ubuntu'", "skip_reason": "Conditional result was False"}
```

**`false_condition` names the exact expression that failed.** On a task with three
conditions in a list, that tells you which one — which is otherwise guesswork.

## Real-world scenarios

**"The config file changed but the service was never reloaded."**

A later task failed, so the play stopped before the handlers. Add
`force_handlers: true`. As measured above, this leaves new config on disk and old
config in memory, which is worse than either.

**"Our service restarts on every run."**

A task that always reports `changed` is notifying the handler — usually a `command`
or a `state: restarted`. Fix the task, not the handler.

**"I notified the same handler from four tasks and it ran once."**

Correct, and intentional. That is the deduplication the design exists for.

**"My handler runs before another one that it depends on."**

Handlers run in definition order, not notification order. Reorder the `handlers:`
section.

**"`when` with braces produces a warning."**

`when` is already an expression. Drop the `{{ }}`.

**"A loop over a dictionary fails."**

Use `| dict2items`, then `item.key` and `item.value`.

## Common mistakes

**No `force_handlers` on a play that configures a running service.** A late failure
leaves config and process disagreeing.

**A typo in a `notify` name.** The handler silently never runs.

**Expecting handlers in notification order.** It is definition order.

**`{{ }}` around a `when` condition.** It already is an expression.

**Looping where the module accepts a list.** Three round trips instead of one.

**No `loop_control.label` on a dictionary loop.** The output becomes unreadable.

**A `state: restarted` task where a handler belongs.** It restarts
unconditionally, every run.

## Practice

A playbook writes three config files, each notifying *Restart the application*,
then runs a health check as its last task. The health check fails because the
application is still running the old configuration. What is wrong with this
playbook?

**The health check is in the wrong place, and it is testing something that cannot
be true yet.** Handlers run *after* all tasks, so at the moment the health check
executes, the three config files are on disk and the application has not been
restarted. The check is asking "is the new configuration live?" before anything
has made it live. It would fail on every run where the configuration changed, and
pass on every run where it did not — precisely backwards.

**It is also now causing a second, worse problem.** Because the health check fails,
the play fails, and the failure comes before the handler section — so the restart
never happens at all. Every changed run leaves the machine with new config on disk
and the old process running, which the measurement above shows as the fourth
situation.

**The fix is to move the check into a second play**, so that the first play's
handlers have run before the check begins:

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

**The general rule worth extracting: anything that verifies the effect of a handler
cannot live in the same play as the handler.** Handlers are the last thing a play
does, so a verification task in that play always runs too early. A second play is
the clean separation, and `force_handlers` on the first one means the restart
happens even when something else goes wrong.
