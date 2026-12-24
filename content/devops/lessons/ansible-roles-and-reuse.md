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

By your third playbook you will want the same twenty tasks in two places.

A role is a folder with a fixed layout. Ansible finds everything inside it
automatically.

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

| Folder | Holds | You reference it as |
| --- | --- | --- |
| `tasks/main.yml` | The tasks | Automatic |
| `handlers/main.yml` | The handlers | `notify: <handler name>` |
| `defaults/main.yml` | Variables, lowest priority | By name |
| `vars/main.yml` | Variables, high priority | By name |
| `templates/` | Template files | `src: shop-api.conf.j2` |
| `files/` | Plain files | `src: 50x.html` |
| `meta/main.yml` | Dependencies | Automatic |

**No paths needed inside a role.** A `template` task with
`src: shop-api.conf.j2` finds `roles/shop_api/templates/shop-api.conf.j2` on its
own.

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

Or at a specific point in your task list:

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
| `import_role` | Where you put it, read when the file loads |
| `include_role` | Where you put it, worked out at run time |

**Watch out: the `roles:` section runs first.** Not in the order you wrote things.

If order matters, use `include_role` inside `tasks:`, or put the setup work in
`pre_tasks`.

**Use `include_role` with loops or conditions.** `import_role` is static, so a
`when` on it applies to every task inside, not to the inclusion.

## Why it works

`defaults/` and `vars/` look like a style choice. They are not.

They sit at **opposite ends** of the precedence ladder. Picking wrongly decides
whether anyone can use your role.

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

Compare the two blocks.

- Value in `defaults/` → **4 of 4** overrides work.
- Value in `vars/` → **1 of 4** works.

With `vars/`, the caller edits `group_vars/web.yml`, nothing happens, and there is
no error to search for.

**The rule:** anything a user of your role might want to change goes in
`defaults/main.yml`.

| Put in `defaults/` | Put in `vars/` |
| --- | --- |
| Ports, paths, versions, feature switches | Internal constants |
| Anything you documented | Package names that differ by platform |
| Anything with a sensible default | Values that would break the role |

Role parameters do beat `vars/main.yml`. That is the one escape hatch.

But relying on it means every user has to know which values are trapped — and
nothing in the role tells them.

## Platform differences

This is the good use of `vars/`:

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

Package names are not the caller's business. They are facts about each Linux
version. Overriding them would just break the role.

## `meta/main.yml` and dependencies

```yaml
# roles/shop_api/meta/main.yml
dependencies:
  - role: common_base
  - role: nginx
    nginx_worker_processes: 4
```

Dependencies run automatically, before the role, once per play.

They are convenient and they hide the order of things. Many teams skip them and
list roles in the playbook instead.

**If somebody cannot work out why a role ran, look in `meta/main.yml`.**

## The commands — `ansible-galaxy`

`ansible-galaxy` creates roles and installs ones other people wrote.

| Command | Does |
| --- | --- |
| `ansible-galaxy init <name>` | Create the folder layout, empty |
| `ansible-galaxy install -r requirements.yml` | Install the roles you need |
| `ansible-galaxy install -r requirements.yml -p roles/` | Install into a chosen folder |
| `ansible-galaxy list` | Show what is installed, with versions |
| `ansible-galaxy remove <name>` | Remove one |
| `ansible-galaxy collection install <name>` | Install a collection |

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

`init` gets the layout right so you do not have to remember it.

Delete the folders you are not using. Three real folders read better than seven
empty ones.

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

**Always pin a `version:`.** Without it you get whatever is newest. Two machines
set up a month apart get different roles, and nothing records which.

**Commit `requirements.yml`, ignore `roles/`.** The requirements file is the
source of truth. The downloaded roles are build output.

**Use `-p roles/`** to keep them next to the playbook. Two projects on one machine
then cannot disagree about a version.

## Real-world scenarios

**"Nobody can override a variable in our role."**

It is in `vars/main.yml`. Move it to `defaults/main.yml`.

**"A role ran before the task meant to prepare for it."**

The `roles:` section always runs first. Use `include_role` in `tasks:` instead.

**"`when` on `import_role` applied to every task inside."**

That is what `import_role` does. Use `include_role` to gate the inclusion itself.

**"A template in our role is not found."**

Check it is in `templates/` and referenced by bare filename, with no path.

**"An unexpected role keeps running."**

Something lists it in `meta/main.yml`. Dependencies are invisible from the
playbook.

**"Two roles set the same variable."**

Prefix your variables with the role name — `shop_api_port`, not `app_port`.

## Common mistakes

- Tunables in `vars/` instead of `defaults/`. Callers cannot override them.
- Expecting the `roles:` section to run in written order. It runs first.
- `when` on `import_role` expecting it to gate the inclusion.
- Unprefixed variable names. Two roles will collide.
- Hidden dependencies in `meta/main.yml`.
- A path in a role's `template` src. It is found automatically.
- No `defaults/main.yml`. The role then has no documented interface.

## Practice

You publish a role.

A colleague says setting `shop_api_port` in `group_vars/web.yml` does nothing —
but setting it with `-e` works.

Where is the variable defined?

**In `vars/main.yml`.** That is the only place that fits both facts:

- `vars/main.yml` beats `group_vars`, so the group file is ignored.
- `--extra-vars` beats `vars/main.yml`, so the command line works.

That is exactly the pattern measured above: 1 of 4 overrides working.

**Move it to `defaults/main.yml`.** All four override locations then work. The
value is identical; only the folder changes.

**Do not tell your colleague to use `-e` instead.** That works, and it is a trap.
Every user then has to know which variables are trapped, and `-e` in a deploy
script silently overrides everything else too.

**The model to keep:**

- `defaults/` is your role's **public interface**
- `vars/` is its **private state**

Unsure which? Ask whether you would mention the value in the role's
documentation. If yes, it belongs in `defaults/`.
