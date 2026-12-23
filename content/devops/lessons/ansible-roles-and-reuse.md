---
title: Ansible roles and reuse — structure and variables
description: The role directory layout, what each folder does automatically, and why putting a value in vars instead of defaults makes it impossible to override.
kind: lesson
track: devops
block: I · Ansible
order: 73
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A role is a fixed directory layout that Ansible loads by convention, so tasks, handlers, templates and variables are found without being referenced. The choice between defaults and vars decides whether anyone using the role can override a value.
faq:
  - question: What makes a directory a role?
    answer: The layout itself. Ansible looks for tasks, handlers, defaults, vars, templates, files and meta inside it, and loads whatever is present. Nothing registers a role anywhere.
  - question: Where should a role variable go?
    answer: defaults/main.yml for anything a caller might want to change, and vars/main.yml only for values the role depends on and nobody should override. The two directories sit at opposite ends of the precedence ladder.
  - question: What is the difference between roles and include_role?
    answer: The roles section runs before all tasks in the play. include_role runs where you put it, at that point in the task list, and import_role is the static equivalent that is parsed up front.
  - question: Do I need meta/main.yml?
    answer: Only to declare dependencies on other roles or metadata for sharing. A role works without it, and adding dependencies there makes them run automatically before the role, which can surprise people.
  - question: How do I pass variables to a role?
    answer: As parameters where you call it. Role parameters sit very high on the precedence ladder, above group and host variables, which is why they are the reliable way to configure a role per play.
---

By the third playbook you will want the same twenty tasks in two places. A role is
Ansible's answer: a directory with a fixed layout that Ansible loads by
convention, so nothing needs referencing by path.

## The layout

```text
roles/
└── shop_api/
    ├── defaults/main.yml     low-priority variables, meant to be overridden
    ├── vars/main.yml         high-priority variables, hard to override
    ├── tasks/main.yml        the tasks, loaded automatically
    ├── handlers/main.yml     the handlers
    ├── templates/            for the template module
    ├── files/                for the copy module
    └── meta/main.yml         dependencies and metadata
```

| Directory | Loaded as | You reference it as |
| --- | --- | --- |
| `tasks/main.yml` | The role's tasks | Automatic |
| `handlers/main.yml` | The role's handlers | `notify: <handler name>` |
| `defaults/main.yml` | Variables, lowest priority | By name |
| `vars/main.yml` | Variables, high priority | By name |
| `templates/` | — | `src: shop-api.conf.j2` |
| `files/` | — | `src: 50x.html` |
| `meta/main.yml` | Dependencies | Automatic |

**`templates/` and `files/` are searched automatically.** Inside a role, a
`template` task with `src: shop-api.conf.j2` finds
`roles/shop_api/templates/shop-api.conf.j2` with no path. That is why role tasks
are shorter than the same tasks in a playbook.

## Using a role

```yaml
- name: Configure the web servers
  hosts: web
  become: true

  roles:
    - role: shop_api
      app_port: 8080
      enable_tls: true

    - role: monitoring_agent
```

Or at a specific point in the task list:

```yaml
  tasks:
    - name: Stop taking traffic
      ansible.builtin.command: /usr/local/bin/drain

    - name: Deploy the application
      ansible.builtin.include_role:
        name: shop_api
      vars:
        app_port: 8080

    - name: Resume traffic
      ansible.builtin.command: /usr/local/bin/undrain
```

| Form | Runs |
| --- | --- |
| `roles:` section | **Before** every task in the play |
| `import_role` | Where you put it, parsed when the playbook loads |
| `include_role` | Where you put it, resolved at run time |

**The `roles:` section runs before your tasks, not in written order.** This catches
people out constantly: a `roles:` entry listed below a `pre_tasks`-looking task
block still runs first. If order matters, use `include_role` in `tasks:`, or put
the surrounding work in `pre_tasks` and `post_tasks`.

**`include_role` is the one to use when you are looping or conditioning**, because
it is resolved at run time. `import_role` is parsed up front, so `when` on it
applies to every task inside rather than to the inclusion.

## Why it works — `defaults` and `vars` sit at opposite ends

The two variable directories look like a stylistic choice and are not. They are at
opposite ends of the precedence ladder from the previous page, and choosing wrongly
decides whether anybody can use your role.

```python
# The relevant rungs, lowest priority first.
LADDER = [
    "role defaults/main.yml",
    "inventory group_vars",
    "inventory host_vars",
    "play vars:",
    "role vars/main.yml",
    "role parameters",
    "--extra-vars",
]

def winner(defined):
    """Ansible takes the highest rung that has a definition."""
    present = [rung for rung in LADDER if rung in defined]
    return present[-1] if present else None

# A caller tries four ways to override the role's app_port.
attempts = [
    ("group_vars/web.yml",       "inventory group_vars"),
    ("host_vars/web-3.yml",      "inventory host_vars"),
    ("play vars:",               "play vars:"),
    ("a role parameter",         "role parameters"),
]

for location in ("role defaults/main.yml", "role vars/main.yml"):
    print(f"the role defines app_port in {location}")
    print(f"  {'the caller overrides it in':30} {'result':>12}")
    for label, rung in attempts:
        who = winner({location, rung})
        result = "works" if who == rung else "IGNORED"
        print(f"  {label:30} {result:>12}")
    print()

# Which of the four work, in each case.
for location in ("role defaults/main.yml", "role vars/main.yml"):
    works = sum(1 for _, rung in attempts if winner({location, rung}) == rung)
    print(f"{location:26} -> {works} of {len(attempts)} overrides work")

print()
print("defaults/ is the LOWEST rung in the whole system, so everything beats it.")
print("vars/ sits above group_vars, host_vars and play vars, so a caller has")
print("almost no way to change it -- which is the entire difference.")
```

```output
the role defines app_port in role defaults/main.yml
  the caller overrides it in           result
  group_vars/web.yml                    works
  host_vars/web-3.yml                   works
  play vars:                            works
  a role parameter                      works

the role defines app_port in role vars/main.yml
  the caller overrides it in           result
  group_vars/web.yml                  IGNORED
  host_vars/web-3.yml                 IGNORED
  play vars:                          IGNORED
  a role parameter                      works

role defaults/main.yml     -> 4 of 4 overrides work
role vars/main.yml         -> 1 of 4 overrides work

defaults/ is the LOWEST rung in the whole system, so everything beats it.
vars/ sits above group_vars, host_vars and play vars, so a caller has
almost no way to change it -- which is the entire difference.
```

**Read the two blocks against each other.** With the value in `defaults/`, every
one of the four override attempts works. With the same value in `vars/`, three of
the four are silently ignored — the caller edits `group_vars/web.yml`, nothing
changes, and there is no error to search for.

**So the rule is simple and worth stating as a rule:** anything a user of your role
might reasonably want to change goes in `defaults/main.yml`. `vars/main.yml` is for
values the role's own tasks depend on and a caller must not break.

| Put in `defaults/` | Put in `vars/` |
| --- | --- |
| Ports, paths, versions, feature switches | Internal constants |
| Anything in your role's documentation | Package names that differ by platform |
| Anything with a sensible default | Values that would break the role if changed |

**Role parameters beat `vars/main.yml`**, which is the one escape hatch — so a
caller who knows about it can still override. But relying on that means every
consumer of your role needs to know which values are trapped, which is not a
documented interface so much as a shared secret.

## Platform differences

The common legitimate use of `vars/` is per-platform values:

```yaml
# roles/shop_api/tasks/main.yml
    - name: Load the variables for this platform
      ansible.builtin.include_vars: "{{ ansible_distribution }}.yml"

    - name: Install the dependencies
      ansible.builtin.package:
        name: "{{ shop_api_packages }}"
        state: present
```

```text
roles/shop_api/vars/
├── Ubuntu.yml      shop_api_packages: [python3-venv, libpq-dev]
└── Rocky.yml       shop_api_packages: [python3-devel, postgresql-devel]
```

**That is the right shape**, because the package names genuinely are not the
caller's business — they are facts about each distribution, and a caller
overriding them would just break the role.

## `meta/main.yml` and dependencies

```yaml
# roles/shop_api/meta/main.yml
dependencies:
  - role: common_base
  - role: nginx
    nginx_worker_processes: 4
```

**Dependencies run automatically, before the role, and only once per play.** They
are convenient and they hide execution order, which is why many teams avoid them
and call roles explicitly in the playbook instead. If somebody cannot work out why
`common_base` ran, `meta/main.yml` is where to look.

## The commands — `ansible-galaxy`

`ansible-galaxy` creates roles and installs ones other people wrote. It is the
only Ansible command you will use that is not `ansible` or `ansible-playbook`.

| Command | Does |
| --- | --- |
| `ansible-galaxy init <name>` | Create the whole directory layout, empty |
| `ansible-galaxy install -r requirements.yml` | Install the roles a project needs |
| `ansible-galaxy install -r requirements.yml -p roles/` | Install them into a chosen directory |
| `ansible-galaxy list` | Show what is installed, with versions |
| `ansible-galaxy remove <name>` | Remove an installed role |
| `ansible-galaxy collection install <name>` | Install a collection rather than a role |

### Starting a role

```bash
$ ansible-galaxy init shop_api
- Role shop_api was created successfully

$ find shop_api -type f | sort
shop_api/README.md
shop_api/defaults/main.yml
shop_api/files/.gitkeep
shop_api/handlers/main.yml
shop_api/meta/main.yml
shop_api/tasks/main.yml
shop_api/templates/.gitkeep
shop_api/tests/inventory
shop_api/tests/test.yml
shop_api/vars/main.yml
```

**`init` gets the layout right so you do not have to remember it.** Delete the
directories you are not using — an empty `vars/main.yml` is harmless, but a role
with seven empty folders is harder to read than one with three real ones.

### Installing other people's roles

```yaml
# requirements.yml
roles:
  - name: geerlingguy.postgresql
    version: 3.5.2

  - src: https://github.com/example/ansible-role-shop-api
    scm: git
    version: v2.1.0
    name: shop_api

collections:
  - name: community.general
    version: 9.4.0
```

```bash
$ ansible-galaxy install -r requirements.yml -p roles/
Starting galaxy role install process
- downloading role 'postgresql', owned by geerlingguy
- downloading role from https://github.com/geerlingguy/ansible-role-postgresql/archive/3.5.2.tar.gz
- extracting geerlingguy.postgresql to /home/bhargav/shop/roles/geerlingguy.postgresql
- geerlingguy.postgresql (3.5.2) was installed successfully

$ ansible-galaxy list -p roles/
# /home/bhargav/shop/roles
- geerlingguy.postgresql, 3.5.2
- shop_api, v2.1.0
```

**Pin a `version:` on every entry.** Without it `ansible-galaxy` installs whatever
is newest, which is the same irreproducibility problem as a floating library
version: two machines set up a month apart get different roles, and nothing in
your repository records which.

**Add `roles/` to your ignore file and commit `requirements.yml` instead.** The
requirements file is the source of truth; the downloaded roles are build output.

**`-p roles/` keeps them next to the playbook** rather than in a shared home
directory, so two projects on one machine cannot disagree about a role version.

## Real-world scenarios

**"Nobody can override a variable in our role."**

It is in `vars/main.yml`. As measured above, that beats group vars, host vars and
play vars. Move it to `defaults/main.yml`.

**"A role ran before the task that was supposed to prepare for it."**

The `roles:` section always runs before `tasks:`. Use `include_role` inside
`tasks:`, or move the preparation into `pre_tasks`.

**"`when` on `import_role` applied to every task inside it."**

That is what `import_role` does — it is static, so the condition is copied onto
each imported task. Use `include_role` if you want the condition to gate the
inclusion itself.

**"A template in our role is not found."**

Check it is in `templates/` and referenced by bare filename. A path relative to the
playbook will not resolve from inside a role.

**"An unexpected role keeps running."**

Something lists it in `meta/main.yml` as a dependency. Dependencies are invisible
from the playbook.

**"Two roles both set the same variable and we get the wrong one."**

Role parameters are per-invocation and `vars/main.yml` is global to the role.
Where two roles genuinely share a name, prefix your variables with the role name —
`shop_api_port` rather than `app_port`.

## Common mistakes

**Tunables in `vars/` instead of `defaults/`.** Callers cannot override them.

**Expecting the `roles:` section to run in written order.** It runs first.

**`when` on `import_role` expecting it to gate the inclusion.** It gates each
task.

**Unprefixed variable names.** Two roles both defining `app_port` will collide.

**Hidden dependencies in `meta/main.yml`.** Nobody reading the playbook can see
them.

**A path in a role's `template` src.** It is searched automatically from
`templates/`.

**No `defaults/main.yml` at all.** Every variable then has to be supplied, and the
role has no documented interface.

## Practice

You publish a role. A colleague reports that setting `shop_api_port` in
`group_vars/web.yml` has no effect, but setting it with `-e` works. Where is the
variable defined in your role, and what do you change?

**It is in `vars/main.yml`.** That is the only location consistent with both
observations: `vars/main.yml` beats `group_vars`, so the group file is ignored, and
`--extra-vars` beats `vars/main.yml`, so the command line works. The measurement
above shows exactly that pattern — three of four overrides ignored, with
extra-vars the survivor.

**Move it to `defaults/main.yml`.** That single change makes all four override
locations work, and it costs nothing: the value itself is identical, only the
directory differs.

**Do not fix it by telling your colleague to use `-e`.** That advice works and it
is a trap — it means every consumer of the role must know which variables are
trapped in `vars/` and which are not, and nothing in the role tells them. The next
person hits the same wall and the workaround spreads through deploy scripts, where
`-e` then silently overrides everything else as well.

**The useful mental model is that `defaults/` is your role's public interface and
`vars/` is its private state.** A value you documented is public and belongs in
`defaults/`; a package name that differs between Ubuntu and Rocky is private and
belongs in `vars/`. When you are unsure which a value is, ask whether you would
mention it in the role's documentation — if yes, it goes in `defaults/`.
