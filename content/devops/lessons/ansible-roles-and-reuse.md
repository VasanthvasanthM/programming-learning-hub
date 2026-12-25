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

On this page you will learn how to:

- lay out a role so Ansible finds its tasks, handlers and templates on its own
- choose between the `roles:` section, `import_role` and `include_role`
- put a variable in `defaults/` or `vars/` deliberately rather than by habit
- keep platform differences inside the role, where they belong
- install and pin somebody else's role with `ansible-galaxy`

:::syntax
```yaml
- name: <what this play does>
  hosts: <host-pattern>
  roles:
    - role: <role_name>
      <role_variable>: <value>
```

Naming the role is the whole of the wiring. The folder layout does the rest.
:::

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

:::note
No paths are needed inside a role. A `template` task with
`src: shop-api.conf.j2` finds `roles/shop_api/templates/shop-api.conf.j2` on its
own, and writing the path out is what breaks it.
:::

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

:::warning
The `roles:` section runs **first** — before every task in the play, not in the
order you wrote things down. If order matters, use `include_role` inside `tasks:`,
or move the preparation into `pre_tasks`.
:::

:::tip
Reach for `include_role` whenever a loop or a condition is involved.
`import_role` is static, so a `when` on it is copied onto every task inside the
role rather than deciding whether the role runs at all.
:::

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

Compare the two blocks:

| Variable defined in | Overrides that work | What a caller experiences |
| --- | --- | --- |
| `defaults/main.yml` | **4 of 4** | Every normal way of setting a value works |
| `vars/main.yml` | **1 of 4** | Only `--extra-vars` has any effect |

:::warning
With the value in `vars/`, the caller edits `group_vars/web.yml`, nothing happens,
and there is no error message to search for. The file is read and discarded. That
is the single most common reason a role is called unusable.
:::

So: anything a user of your role might want to change goes in `defaults/main.yml`.

| Put in `defaults/` | Put in `vars/` |
| --- | --- |
| Ports, paths, versions, feature switches | Internal constants |
| Anything you documented | Package names that differ by platform |
| Anything with a sensible default | Values that would break the role |

:::note
Role parameters do beat `vars/main.yml`, and that is the one escape hatch. But
relying on it means every user has to know which values are trapped, and nothing
in the role tells them.
:::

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

Dependencies run automatically, before the role, once per play. They are
convenient, and they hide the order of things — which is why many teams skip them
and list roles in the playbook instead.

:::warning
When somebody cannot work out why a role ran at all, `meta/main.yml` is the place
to look. A dependency is completely invisible from the playbook that triggered it.
:::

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

:::tip
Delete the folders you are not using. Three real folders read better than seven
empty ones, and an empty `vars/main.yml` invites somebody to put something in it.
:::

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

:::warning
Always pin a `version:`. Without one you get whatever is newest at the moment you
install, so two machines set up a month apart end up with different roles and
nothing records which.
:::

:::tip
Commit `requirements.yml` and ignore `roles/` — the requirements file is the
source of truth and the downloaded roles are build output. Install with
`-p roles/` so they sit next to the playbook, and two projects on one machine can
then never disagree about a version.
:::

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

| Mistake | What happens | The fix |
| --- | --- | --- |
| Tunables in `vars/` instead of `defaults/` | Callers cannot override them from `group_vars`, `host_vars` or play `vars:`, and get no error either | Move anything you would document into `defaults/main.yml` |
| Expecting the `roles:` section to run in written order | Every role runs before every task in the play, including the task meant to prepare for it | `include_role` inside `tasks:`, or move the setup into `pre_tasks` |
| `when` on `import_role`, expecting it to gate the inclusion | The condition is copied onto every task inside the role instead | Use `include_role`, which is evaluated at run time |
| Unprefixed variable names | Two roles that both define `app_port` quietly fight over it | Prefix with the role name: `shop_api_port` |
| Hidden dependencies in `meta/main.yml` | A role runs that the playbook never mentions, and nobody can find why | List roles in the playbook, or read `meta/main.yml` first when debugging |
| A path in a role's `template` `src:` | The lookup fails, because the path is already relative to `templates/` | Bare filename: `src: shop-api.conf.j2` |
| No `defaults/main.yml` at all | The role has no documented interface, so callers guess at variable names | Put every tunable there, with a sensible default |
| No pinned `version:` in `requirements.yml` | Two machines set up a month apart get different roles, and nothing records which | Pin every role and collection, and commit the file |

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

:::warning
Do not tell your colleague to use `-e` instead. It works, and it is a trap. Every
user then has to know which variables are stuck, and an `-e` left in a deploy
script silently overrides everything else as well.
:::

The model worth keeping:

| Folder | What it is | Test |
| --- | --- | --- |
| `defaults/` | The role's **public interface** | Would you mention the value in the role's documentation? |
| `vars/` | The role's **private state** | Would overriding it simply break the role? |

:::keypoints
- A role is a directory layout and nothing more — Ansible loads whichever of those folders exist, by convention.
- Inside a role, `src:` takes a bare filename: `templates/` and `files/` are searched for you.
- `defaults/` is the lowest rung of the entire precedence ladder; `vars/` sits near the top.
- Treat `defaults/` as the role's public interface and `vars/` as its private state.
- The `roles:` section runs before every task in the play, whatever order you wrote things in.
- `when` on `import_role` applies to every task inside it — use `include_role` to gate the inclusion itself.
- Pin a `version:` for every role in `requirements.yml`, commit that file, and ignore `roles/`.
:::
