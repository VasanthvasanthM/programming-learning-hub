---
title: Ansible variables and the precedence ladder
description: Where to define a variable, which definition wins when several apply, and why extra-vars beating everything is both the fix and the trap.
kind: lesson
track: devops
block: I · Ansible
order: 70
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Ansible resolves a variable by taking the highest-priority definition, not by merging them. Role defaults sit at the bottom, group and host variables in the middle, role vars and set_fact near the top, and extra-vars on the command line beats everything.
faq:
  - question: Which variable definition wins?
    answer: The highest one on the precedence ladder. Extra-vars passed on the command line always win, role defaults always lose, and most confusion happens in the middle where group and host variables sit.
  - question: Why does my group_vars value not take effect?
    answer: Something higher is also defining it — usually a play vars block or a role vars file. Both of those beat group variables, so the group value is loaded and then discarded.
  - question: What is the difference between defaults and vars in a role?
    answer: defaults is the lowest priority in the whole system and is meant to be overridden. vars is near the top and is very hard to override, so put tunables in defaults and internal constants in vars.
  - question: If a host is in two groups that both set a variable, which applies?
    answer: A child group beats its parent. For two groups at the same level Ansible merges them in alphabetical order, so the later name wins, which means renaming a group can silently change a value.
  - question: How do I see where a variable came from?
    answer: Run the debug module on it with increased verbosity, or use the ansible-inventory command with the host flag to print the resolved variables for one machine before any play runs.
---

You can define a variable in a dozen places. Often several apply at once.

Ansible does not merge them. It picks **one** and throws the rest away.

Knowing which one wins is most of what makes Ansible variables confusing.

## Where variables live

| Place | Example | Use for |
| --- | --- | --- |
| `defaults/main.yml` in a role | `app_port: 8080` | A default, meant to be changed |
| `group_vars/all.yml` | `ntp_server: ...` | Settings for every server |
| `group_vars/web.yml` | `app_port: 8080` | Settings for one group |
| `host_vars/web-3.yml` | `app_port: 8081` | One server that differs |
| `vars:` in a play | `app_port: 9090` | This play only |
| `vars_files:` | a file of variables | Shared between plays |
| `vars/main.yml` in a role | `app_user: shop` | Internal to the role |
| `set_fact` | worked out at run time | Values you calculate |
| `--extra-vars` | `-e app_port=7000` | A deliberate one-off |

```text
group_vars/
├── all.yml              applies to every host
├── web.yml              applies to the web group
└── production.yml       applies to the production group
host_vars/
└── web-3.yml            applies to web-3 only
```

**The folder names are fixed.** Put `group_vars/web.yml` next to your inventory and
every server in `web` picks it up. You do not reference it anywhere.

## Why it works

Ansible's official list has 22 levels. You will meet about nine.

They are strictly ordered. The highest one wins. The rest are discarded.

Here is the ladder, adding one level at a time:

```python
# Low priority first. This is the subset of Ansible's 22-level list that
# ordinary playbooks actually hit.
LADDER = [
    ("role defaults/main.yml",  8080),
    ("group_vars/all.yml",      8000),
    ("group_vars/web.yml",      8081),
    ("host_vars/web-3.yml",     8082),
    ("play vars:",              9090),
    ("play vars_files:",        9091),
    ("role vars/main.yml",      9200),
    ("set_fact",                9300),
    ("--extra-vars",            7000),
]

print("adding one definition at a time, lowest priority first:")
print()
print(f"{'highest rung now defined':30} {'app_port':>9} {'definitions':>12}   beaten")
print("-" * 76)

for depth in range(1, len(LADDER) + 1):
    defined = LADDER[:depth]
    winner, value = defined[-1]          # the highest rung defined so far wins
    print(f"{winner:30} {value:>9} {depth:>12}   {depth - 1}")

print()
# Now the question people actually ask: I set it in group_vars, why is it ignored?
present = ["group_vars/web.yml", "play vars:", "role vars/main.yml"]
applicable = [(name, value) for name, value in LADDER if name in present]
winner, value = applicable[-1]
print("a real playbook that defines app_port in three places:")
for name, v in applicable:
    mark = "WINS" if name == winner else "loaded, then discarded"
    print(f"  {name:28} = {v:<6} {mark}")
print()
print(f"effective value: {value}")
print(f"the group_vars value is read and thrown away, which is why editing")
print("it appears to do nothing at all.")

print()
# Two groups at the same level, both defining it.
print("a host in two sibling groups that both define app_port:")
sibling_groups = {"webservers": 8081, "staging": 8085}
# Same-depth groups are merged in alphabetical order, so the later name wins.
chosen = sorted(sibling_groups)[-1]
for group in sorted(sibling_groups):
    print(f"  group_vars/{group + '.yml':18} = {sibling_groups[group]:<6}"
          f" {'WINS (later alphabetically)' if group == chosen else ''}")
print(f"effective value: {sibling_groups[chosen]}")
print("renaming either group can change which one wins.")
```

```output
adding one definition at a time, lowest priority first:

highest rung now defined        app_port  definitions   beaten
----------------------------------------------------------------------------
role defaults/main.yml              8080            1   0
group_vars/all.yml                  8000            2   1
group_vars/web.yml                  8081            3   2
host_vars/web-3.yml                 8082            4   3
play vars:                          9090            5   4
play vars_files:                    9091            6   5
role vars/main.yml                  9200            7   6
set_fact                            9300            8   7
--extra-vars                        7000            9   8

a real playbook that defines app_port in three places:
  group_vars/web.yml           = 8081   loaded, then discarded
  play vars:                   = 9090   loaded, then discarded
  role vars/main.yml           = 9200   WINS

effective value: 9200
the group_vars value is read and thrown away, which is why editing
it appears to do nothing at all.

a host in two sibling groups that both define app_port:
  group_vars/staging.yml        = 8085
  group_vars/webservers.yml     = 8081   WINS (later alphabetically)
effective value: 8081
renaming either group can change which one wins.
```

Look at the last row of the first table.

`--extra-vars` wins with **7000** — the lowest number on the list.

**Precedence is about where you wrote the value, never about the value itself.**

### "I changed group_vars and nothing happened"

That is the middle block. Three places define `app_port`:

- `group_vars/web.yml` = 8081 → read, then thrown away
- play `vars:` = 9090 → read, then thrown away
- `vars/main.yml` = 9200 → **wins**

Nothing warns you. The group value is simply discarded.

### Two groups, same level

The last block is the quiet one.

A server is in `staging` and `webservers`. Both set `app_port`. The winner is
decided by **alphabetical order of the group name**.

Not by which is more specific. Not by which came first.

Rename `staging` to `stage` and the winner changes — with no edit to any variable
file.

## The two rules

**1. Put tunables in `defaults/`, not `vars/`.**

| In a role | Priority | Put there |
| --- | --- | --- |
| `defaults/main.yml` | **Lowest of all** | Anything a caller may want to change |
| `vars/main.yml` | Very high | Internal constants nobody should change |

`defaults/` is the bottom of the whole ladder. That is exactly what you want for
something people should be able to override.

**2. Give each variable one home.**

Most confusion is one variable defined at three levels by three people over two
years. If it belongs to a group, it lives in `group_vars` and nowhere else.

## Seeing where a value came from

```bash
$ ansible-inventory --host web-3
{
    "app_port": 8082,
    "ansible_host": "10.0.3.14",
    "environment_name": "production"
}
```

This runs nothing. It just shows what the inventory gives that server.

**It does not show play vars or role vars.** Those do not exist until a play runs.

```yaml
    - name: Show the value and where we are
      ansible.builtin.debug:
        var: app_port
        verbosity: 1
```

`verbosity: 1` means this prints only when you pass `-v`. You can leave it in the
playbook forever without cluttering normal runs.

## `set_fact` and `register`

```yaml
    - name: Find the installed version
      ansible.builtin.command: /srv/shop-api/bin/version
      register: version_output
      changed_when: false

    - name: Keep it as a variable
      ansible.builtin.set_fact:
        app_version: "{{ version_output.stdout | trim }}"
```

| | Lives for |
| --- | --- |
| `register` | That server, the rest of the play |
| `set_fact` | That server, the rest of the run |

**Both are per-server.** `set_fact` on `web-1` defines nothing on `web-2`.

Need a value everywhere? Calculate it once with `run_once: true`, or put it in
`group_vars`.

## `--extra-vars` always wins

```bash
$ ansible-playbook site.yml -e app_port=7000
$ ansible-playbook site.yml -e @overrides.yml
```

Nothing overrides extra-vars. Not even `set_fact`.

That makes it right for a one-off — a maintenance run, a quick test. And wrong for
anything routine.

**The trap: it wins silently.** A deploy script with `-e app_env=staging` left in
it beats every file in your repository. Reading the variable files will never
explain why.

**When a value makes no sense, check the command line before the files.**

## Secrets — `ansible-vault`

Some variables are passwords. Vault encrypts them so they can live in git.

An encrypted `group_vars/web.yml` is still `group_vars` — same rung on the ladder.

| Command | Does |
| --- | --- |
| `ansible-vault create secrets.yml` | Make a new encrypted file |
| `ansible-vault edit secrets.yml` | Decrypt, edit, re-encrypt |
| `ansible-vault view secrets.yml` | Print it without editing |
| `ansible-vault encrypt vars.yml` | Encrypt a file you already have |
| `ansible-vault decrypt vars.yml` | Back to plain text |
| `ansible-vault rekey secrets.yml` | Change the password |
| `ansible-vault encrypt_string 'value' --name 'db_password'` | Encrypt one value |

```bash
$ ansible-vault encrypt_string 'hunter2-not-a-real-password' --name 'db_password'
db_password: !vault |
          $ANSIBLE_VAULT;1.1;AES256
          39353464636431623664383164323362623862323966383637353963346233
          6162373464363164373738363633393864383739316635390a386433393635
          3764386132373862663164623161366335383564653332313737643135390a
Encryption successful

$ ansible-playbook site.yml --ask-vault-pass
Vault password:

$ ansible-playbook site.yml --vault-password-file ~/.vault_pass
```

**Use `encrypt_string`.** It encrypts one value, so the rest of the file stays
readable. Encrypt the whole file and every change becomes an unreviewable diff.

**`--vault-password-file` is for scheduled runs.** No prompt. But that file is now
the secret — keep it out of the repository.

**Vault protects the repository, not the server.** Anyone who can run the playbook
can read every secret in it, because the playbook has to decrypt them to work.

## Real-world scenarios

**"I changed `group_vars/web.yml` and nothing happened."**

Something higher defines it too — a play `vars:` block or a role's `vars/main.yml`.

**"Two servers get different ports from the same playbook."**

One has a `host_vars` file. That beats `group_vars`, which is what it is for.

**"We renamed a group and a setting changed."**

Two groups at the same level both defined it. The winner is alphabetical.

**"Nobody can override a variable in our role."**

It is in `vars/main.yml`. Move it to `defaults/main.yml`.

**"A value is wrong and it is in no variable file."**

Check the command line for `-e`.

**"`set_fact` was undefined on another server."**

Facts are per-server. The task only ran where it ran.

## Common mistakes

- Tunables in `vars/` instead of `defaults/`. Nobody can override them.
- Defining one variable at three levels. Only the top one applies.
- Expecting Ansible to merge values. It picks one.
- Assuming the more specific group wins. Same-level groups go alphabetically.
- Leaving `-e` in a deploy script. It silently beats everything.
- Expecting `set_fact` to apply everywhere. It is per-server.
- Debugging by reading only the files. Check `ansible-inventory` and the command
  line.

## Practice

A role has `defaults/main.yml` with `app_port: 8080`.

A team adds `group_vars/web.yml` with `app_port: 8081`. It works.

Six months later someone adds `vars/main.yml` to the role with `app_port: 8080`,
"to document the default".

What happens?

**Every web server goes back to 8080.** `vars/main.yml` sits near the top of the
ladder, `group_vars` sits in the middle. The role's new file wins everywhere.

**Why it is hard to find:** `group_vars/web.yml` still says 8081, and is still
being loaded. Even `ansible-inventory --host web-1` reports 8081 — because that
command only reads *inventory* variables, and role vars do not exist yet.

So the tool you reach for shows the value you expect, while the playbook uses a
different one.

**The fix is to delete the new file.** Documenting a default is a fine idea.
`vars/main.yml` is the wrong place for it — the default was already in
`defaults/main.yml`.

**The rule to adopt:** every variable gets one home, chosen when you create it.
Override from a layer above, never by adding a second definition.
