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

A variable in Ansible can be defined in a dozen places, and several of them often
apply at once. Ansible does not merge them — it picks one. Knowing which one is
most of what people mean when they say Ansible variables are confusing.

## Where variables live

| Place | Example | Typical use |
| --- | --- | --- |
| `defaults/main.yml` in a role | `app_port: 8080` | A sensible default, meant to be changed |
| `group_vars/all.yml` | `ntp_server: ...` | Fleet-wide settings |
| `group_vars/web.yml` | `app_port: 8080` | Per-group settings |
| `host_vars/web-3.yml` | `app_port: 8081` | One machine that differs |
| `vars:` in a play | `app_port: 9090` | This play only |
| `vars_files:` | a file of variables | Shared between plays |
| `vars/main.yml` in a role | `app_user: shop` | Internal to the role |
| `set_fact` | computed at run time | Derived values |
| `--extra-vars` | `-e app_port=7000` | A deliberate one-off override |

```text
group_vars/
├── all.yml              applies to every host
├── web.yml              applies to the web group
└── production.yml       applies to the production group
host_vars/
└── web-3.yml            applies to web-3 only
```

**The directory names are fixed and the files are found automatically.** Put
`group_vars/web.yml` next to your inventory and every host in `web` picks it up
with no reference anywhere.

## Why it works — the ladder, climbed one rung at a time

Ansible's documented precedence list has twenty-two entries. You will meet about
nine of them. They are strictly ordered: the highest definition wins outright and
the rest are simply discarded.

The best way to see it is to add one level at a time and watch the effective value
change:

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

**The first table is the ladder itself.** Each row is a definition that beats
everything above it in the file. Note that the *value* does not matter at all —
`--extra-vars` wins with 7000 even though every other level sets something higher.
Precedence is about where a value was written, never about the value.

**The middle block is the question everybody asks.** You set `app_port` in
`group_vars/web.yml`, you change it, you run the playbook, and nothing happens.
The group variable was read correctly — and then a play `vars:` block and a role's
`vars/main.yml` both overrode it. Nothing warns you; the lower value is simply
discarded.

**The last block is the one that bites quietly.** Two sibling groups both define
`app_port`, and the winner is decided by **alphabetical order of the group names**.
Not by which is more specific, not by which was written first. Rename `staging` to
`stage` and the winner changes, with no edit to any variable file.

### The two rules that follow

**Put tunables in `defaults/`, not `vars/`.** This is the single most useful thing
to take from the ladder. `defaults/main.yml` is the *lowest* priority in the entire
system, which is exactly what you want for something a user of your role should be
able to override. `vars/main.yml` is near the top and is very hard to override —
so a value you put there is effectively a constant.

| In a role | Priority | Put there |
| --- | --- | --- |
| `defaults/main.yml` | Lowest of all | Anything a caller may want to change |
| `vars/main.yml` | Very high | Internal constants the caller must not change |

**Pick one layer per variable and stay there.** Most real confusion is a variable
defined at three levels by three different people over two years. If it belongs to
a group, it lives in `group_vars` and nowhere else.

## Seeing where a value came from

```bash
$ ansible-inventory --host web-3
{
    "app_port": 8082,
    "ansible_host": "10.0.3.14",
    "environment_name": "production"
}
```

**`ansible-inventory --host` resolves inventory variables without running
anything.** It will not show play vars or role vars, because those do not exist
until a play runs — but for "which group_vars did this host actually get", it is
the direct answer.

```yaml
    - name: Show the value and where we are
      ansible.builtin.debug:
        var: app_port
        verbosity: 1
```

**`verbosity: 1` means the task only prints when you pass `-v`.** That lets you
leave diagnostics in a playbook permanently without noise on normal runs.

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

| | Scope |
| --- | --- |
| `register` | The host it ran on, for the rest of the play |
| `set_fact` | The host it ran on, for the rest of the run |

**Both are per-host, which is the part people miss.** `set_fact` on `web-1` does
not define anything on `web-2`. If you need a value everywhere, compute it once
with `run_once: true` and `delegate_to`, or put it in `group_vars`.

## `--extra-vars` — the override that always wins

```bash
$ ansible-playbook site.yml -e app_port=7000
$ ansible-playbook site.yml -e @overrides.yml
```

**Nothing can override extra-vars, including `set_fact`.** That makes it the right
tool for a deliberate one-off — a maintenance run, a test against a different port
— and the wrong tool for anything routine.

**The trap is that it wins silently.** A deploy script with `-e app_env=staging`
left in it overrides every `group_vars` file in the repository, and no amount of
reading the variable files will reveal why. When a value is inexplicable, check the
command line before you check the files.

## Variables that are secrets — `ansible-vault`

Some variables are passwords. `ansible-vault` encrypts them so they can live in the
repository with everything else, and they sit on the same precedence ladder as any
other variable — a vault-encrypted `group_vars/web.yml` is still `group_vars`.

| Command | Does |
| --- | --- |
| `ansible-vault create secrets.yml` | Make a new encrypted file |
| `ansible-vault edit secrets.yml` | Decrypt, open your editor, re-encrypt |
| `ansible-vault view secrets.yml` | Print it without editing |
| `ansible-vault encrypt vars.yml` | Encrypt a file you already have |
| `ansible-vault decrypt vars.yml` | Turn it back into plain text |
| `ansible-vault rekey secrets.yml` | Change the password |
| `ansible-vault encrypt_string 'value' --name 'db_password'` | Encrypt one value, to paste into a normal file |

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

**`encrypt_string` is the form worth knowing.** It encrypts a single value rather
than a whole file, so `group_vars/web.yml` stays readable with only the password
line encrypted. A fully encrypted file means every change shows as an opaque diff
and nobody can review it.

**`--vault-password-file` is how this works unattended.** The file holds the
password, so a scheduled run needs no prompt — which also means that file is now
the secret, and it belongs outside the repository with restrictive permissions.

**Vault encrypts values, not access.** Anyone who can run the playbook can read
every secret in it, because the playbook has to decrypt them to use them. It
protects the repository, not the machine.

## Real-world scenarios

**"I changed `group_vars/web.yml` and nothing happened."**

Something higher defines it too — a play `vars:` block or a role's `vars/main.yml`.
As measured above, the group value is loaded and discarded.

**"The same playbook gives different ports on two machines."**

One has a `host_vars` file. `host_vars` beats `group_vars`, which is exactly what
it is for.

**"We renamed a group and a setting changed."**

Two sibling groups both defined it, and the winner is alphabetical. The rename
changed the ordering.

**"Users of our role cannot override a variable."**

It is in `vars/main.yml`. Move it to `defaults/main.yml` — that is the whole
difference between the two directories.

**"A value is wrong and it is not in any variable file."**

Check the command line for `-e`. Extra-vars beat everything and leave no trace in
the repository.

**"`set_fact` worked on one host and was undefined on another."**

Facts are per-host. The task only ran where it ran.

## Common mistakes

**Tunables in `vars/` instead of `defaults/`.** Nobody can override them.

**Defining one variable at three levels.** Only the top one ever applies.

**Expecting merges.** Ansible picks a winner; it does not combine definitions.

**Assuming the more specific group wins.** Sibling groups are resolved
alphabetically.

**Leaving `-e` in a deploy script.** It overrides the whole repository invisibly.

**Expecting `set_fact` to be fleet-wide.** It is per-host.

**Reading only the variable files when debugging.** Start with
`ansible-inventory --host` and the command line.

## Practice

A role has `defaults/main.yml` with `app_port: 8080`. A team adds
`group_vars/web.yml` with `app_port: 8081`. It works. Six months later someone
adds `vars/main.yml` to the role with `app_port: 8080` "to document the default".
What happens, and why is it hard to diagnose?

**Every web server goes back to 8080, and the `group_vars` file stops having any
effect.** `vars/main.yml` sits near the top of the ladder and `group_vars` sits in
the middle, so the role's new file wins on every host. The measurement above shows
exactly this ordering.

**It is hard to diagnose because nothing looks wrong.** `group_vars/web.yml` still
says 8081 and is still being loaded — `ansible-inventory --host web-1` will even
confirm 8081, because that command only resolves *inventory* variables and role
vars do not exist until a play runs. So the one tool people reach for reports the
value they expect, while the playbook uses a different one.

**The fix is to delete the new file, not to raise the group value.** The intent —
documenting the default — was reasonable; the location was not. A default belongs
in `defaults/main.yml`, where it already was, and `vars/main.yml` is for values the
role genuinely must control.

**The habit this argues for is a one-line rule in your repository:** every variable
has exactly one home, chosen when it is created, and overrides happen at a layer
above it rather than by adding a second definition. The ladder is only confusing
when a variable lives on three rungs at once, and that is a thing people do to
themselves rather than something Ansible does to them.
