---
title: Environment variables and secrets — commands with examples
description: Set a variable with export, load a .env file, and keep passwords out of your shell history, your logs and your Git repository.
kind: lesson
track: devops
block: A · Linux and networking
order: 8
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: An environment variable is a name and value that a program inherits from whatever started it. Use export NAME=value to set one and printenv to read it. Keep secrets out of the command line and out of Git, because both are readable by other users and permanent once committed.
faq:
  - question: What is the difference between NAME=value and export NAME=value?
    answer: Without export the variable exists only in your shell. With export it is passed on to any program you start. That is why a program cannot see a variable you set without export.
  - question: Why should I not pass a password on the command line?
    answer: Because the full command line of every process is readable by other users on the machine through ps, and your shell saves it in your history file. A file with permission 600 or a variable loaded from one is safer.
  - question: Is a .env file safe?
    answer: It is safe enough for local development if it is permission 600 and listed in .gitignore. It is not a secret manager — the value is plain text on disk, so production secrets belong somewhere with access control and an audit trail.
  - question: I committed a secret to Git. Is deleting it enough?
    answer: No. The old commit still contains it and anyone who cloned the repository has it. Treat the secret as public, rotate it immediately, and only then worry about rewriting history.
---

An environment variable is just a name and a value that a program inherits from
whatever started it. They are how configuration reaches a program without being
written into its code — and how secrets reach it without being written into Git.

On this page you will learn how to:

- set a variable for a shell, for one command, or from a file
- see why `export` is the word that decides whether a program can read it
- keep a secret out of `ps`, your shell history and the repository
- mask secrets in your own logs, which no amount of careful supply can fix

:::syntax
```bash
export NAME=value           # set it, and hand it to child processes
NAME=value command          # set it for one command only
set -a; source .env; set +a # load a whole file, exported
```

No spaces around the `=`. Without `export`, only the shell can see it.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `export NAME=value` | Set a variable and pass it to programs you start |
| `echo "$NAME"` | Print one variable |
| `printenv` | List every exported variable |
| `unset NAME` | Remove one |
| `NAME=value command` | Set it for one command only |
| `set -a; source .env; set +a` | Load a file of variables |

## export — set a variable

**What it does.** Creates a variable and marks it to be passed on to any
program you start from that shell.

```bash
$ export DATABASE_HOST=db.example.com
$ echo "$DATABASE_HOST"
db.example.com
$ printenv DATABASE_HOST
db.example.com
```

The word `export` is the part that matters, and leaving it off produces a
genuinely confusing bug:

```bash
$ DATABASE_PORT=5432
$ echo "$DATABASE_PORT"
5432
$ python -c "import os; print(os.environ.get('DATABASE_PORT'))"
None
```

Your shell can see it. The program cannot. Without `export` the variable lives
only in the shell itself and is never handed to child processes.

```bash
$ export DATABASE_PORT=5432
$ python -c "import os; print(os.environ.get('DATABASE_PORT'))"
5432
```

:::note
Variables are inherited, never sent back. A program cannot change your shell's
environment, which is why a script that calls `export` has no effect on the
terminal that ran it.
:::

## Setting a variable for one command

**What it does.** Putting `NAME=value` in front of a command sets it for that
command alone.

```bash
$ LOG_LEVEL=debug ./shop-api
[debug] starting with 4 workers
$ echo "$LOG_LEVEL"

```

The second `echo` prints nothing: the variable existed only for the duration of
that one command. This is the tidiest way to change one setting for one run.

## Loading a .env file

**What it does.** Keeps configuration in a file rather than in your shell
history. A `.env` file is just lines of `NAME=value`.

```bash
$ cat .env
DATABASE_HOST=db.example.com
DATABASE_PORT=5432
LOG_LEVEL=info
```

```bash
$ set -a
$ source .env
$ set +a
$ printenv DATABASE_HOST
db.example.com
```

`set -a` means "export everything that gets assigned from now on", so the whole
file is exported without writing `export` on every line, and `set +a` turns
that back off.

**Two rules for any `.env` file**, and both matter:

```bash
$ chmod 600 .env
$ echo ".env" >> .gitignore
```

| Rule | What it prevents |
| --- | --- |
| `chmod 600 .env` | Other accounts on the machine reading it |
| `.env` in `.gitignore` | The values reaching the repository and every clone |
| Commit `.env.example` instead | A colleague guessing which names to set |

:::tip
`.env.example` holds the *names* with empty or fake values, so somebody can set
up the project without receiving your credentials.
:::

## Why it works — a command line is public, a file is not

The most common way a secret leaks is not a hack. It is passing it as an
argument.

:::warning
The full command line of every running process is readable by every user on the
machine.
:::

```bash
$ ./shop-api --db-password=hunter2 &
[1] 4412
$ ps aux | grep shop-api
ada  4412  0.4  1.1  ./shop-api --db-password=hunter2
```

Any other account on that server can run `ps` and read it. Your shell has also
written it to `~/.bash_history`, where it stays for thousands of commands.

An environment variable avoids both. Here is the difference laid out, with the
ways each method can leak:

```python
# Every route a secret can escape by, and whether each method exposes it.
EXPOSURES = [
    ("visible in ps to other users",  "any account on the machine can read it"),
    ("saved in your shell history",   "stays in ~/.bash_history for months"),
    ("committed to Git",              "permanent, and in every clone"),
    ("printed in application logs",    "logs are usually shipped elsewhere"),
]

METHODS = {
    "--password=hunter2 on the command line": [True,  True,  False, False],
    "export DB_PASSWORD, set by hand":        [False, True,  False, False],
    "a .env file at 600, in .gitignore":      [False, False, False, False],
    "a .env file committed by accident":      [False, False, True,  False],
    "hard-coded in the source":               [False, False, True,  False],
}

print(f"{'how the secret is supplied':42} leaks")
print("-" * 78)
for method, flags in METHODS.items():
    leaks = [name for name, flag in zip([e[0] for e in EXPOSURES], flags) if flag]
    print(f"{method:42} {len(leaks)}")
    for leak in leaks:
        print(f"{'':42}   - {leak}")

print()
safe = [m for m, flags in METHODS.items() if not any(flags)]
print("leaks by no route above:", *safe, sep="\n  ")
print()
print("Note what the table cannot protect you from: a secret your own")
print("application prints into its logs leaks no matter how it arrived.")
```

```output
how the secret is supplied                 leaks
------------------------------------------------------------------------------
--password=hunter2 on the command line     2
                                             - visible in ps to other users
                                             - saved in your shell history
export DB_PASSWORD, set by hand            1
                                             - saved in your shell history
a .env file at 600, in .gitignore          0
a .env file committed by accident          1
                                             - committed to Git
hard-coded in the source                   1
                                             - committed to Git

leaks by no route above:
  a .env file at 600, in .gitignore

Note what the table cannot protect you from: a secret your own
application prints into its logs leaks no matter how it arrived.
```

The file at `600`, ignored by Git, is the only one of those five that leaks by
no route — and even it does not protect you from an application that prints the
value into its own logs. That last one is worth guarding against directly:

```python
SECRET_NAMES = ("PASSWORD", "TOKEN", "SECRET", "KEY", "CREDENTIAL")

def mask(value, keep=4):
    """Show enough to recognise a value, not enough to use it."""
    if len(value) <= keep:
        return "*" * len(value)
    return value[:keep] + "*" * (len(value) - keep)

settings = {
    "DATABASE_HOST": "db.example.com",
    "DATABASE_PORT": "5432",
    "LOG_LEVEL": "info",
    "DATABASE_PASSWORD": "pV8xQ2mL9tRw",
    "STRIPE_API_KEY": "sk_live_4Dt0lF2xQaJ9mB7v",
    "SESSION_SECRET": "9f3b7c1e5a2d8046",
}

print("configuration as it should appear in a log:\n")
for name, value in settings.items():
    secret = any(word in name.upper() for word in SECRET_NAMES)
    print(f"  {name:20} {mask(value) if secret else value}")
```

```output
configuration as it should appear in a log:

  DATABASE_HOST        db.example.com
  DATABASE_PORT        5432
  LOG_LEVEL            info
  DATABASE_PASSWORD    pV8x********
  STRIPE_API_KEY       sk_l********************
  SESSION_SECRET       9f3b************
```

Twenty lines, and your logs stop being a place credentials are found. Most
logging libraries have a filter that does this; the important part is deciding
*which names* count as secret before something is written rather than after.

## Keeping a secret out of your shell history

Two habits, both small:

```bash
$ read -s -p "Database password: " DB_PASSWORD
Database password:
$ export DB_PASSWORD
```

`read -s` takes the value without echoing it to the screen, and because it was
never typed as part of a command, it never reaches your history file.

```bash
$ export DB_PASSWORD="$(cat /run/secrets/db_password)"
```

Reading from a file keeps the value out of both the command line and the
history — the command itself contains only the path.

## What production actually uses

A `.env` file is fine for your own machine. For anything shared, the value
should come from a system that controls access and records who read it:

| Where it runs | What supplies the secret |
| --- | --- |
| Your laptop | A `.env` file at `600`, in `.gitignore` |
| A CI pipeline | The platform's encrypted secrets, injected as variables |
| A container | A mounted secret file, or the orchestrator's secret store |
| A cloud server | The provider's secret manager, fetched at startup |

The common thread is that the value is **never in the repository** and never in
a command line. How it arrives changes; that rule does not.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Leaving off `export` | The shell sees the variable, the program does not — it looks like the app ignoring its config | `export NAME=value` |
| A secret as a command-line argument | Visible in `ps` to every user on the machine, and saved in your history | Pass it in the environment, read from a file |
| Committing `.env` | The value is in the repository and in every clone, permanently | `.gitignore` it before the first commit; commit `.env.example` with names only |
| Thinking `git rm` undoes a leak | The value is still in the old commit | **Rotate the secret first**; rewriting history is secondary |
| `printenv` in a debug log | Dumps every credential the process holds | Mask values whose name contains `PASSWORD`, `TOKEN`, `SECRET`, `KEY` |
| Secrets in `.bashrc` | Every program you ever run inherits them, including things you install | Load them only where they are needed |

## Practice

You find this line in a deployment script that has been running for six months:

```bash
$ psql "postgresql://shop:hunter2@db.example.com:5432/shop" -c "SELECT 1"
```

What is wrong, and what is the first thing you do?

The password is in the command line, so it has been visible in `ps` to every
account on that server for six months, and it is in the shell history of every
machine that ran the script. If the script is in Git, it is also in the
repository history and in every clone.

**Rotate the password first.** Treat it as known — six months of exposure to
anyone with an account on the machine is not something you can reason away, and
every later step is pointless while the old value still works.

Then change how it is supplied. `psql` reads `PGPASSWORD` from the environment,
so the script becomes:

```bash
export PGPASSWORD="$(cat /run/secrets/shop_db_password)"
psql "postgresql://shop@db.example.com:5432/shop" -c "SELECT 1"
```

The command line now holds only a path and a username. Confirm the fix the same
way an attacker would check: run `ps aux | grep psql` while it is working and
make sure there is nothing to read.

:::keypoints
- Without `export`, the shell sees the variable and the program it starts does not.
- Variables are inherited downwards only — a script can never change the environment of the shell that ran it.
- The full command line of every process is readable by every account on the machine, so a secret must never be an argument.
- A `.env` file at `600` and in `.gitignore` is the only local method that leaks by no route; commit `.env.example` with names only.
- `git rm` does not undo a leak — rotate the secret first, rewrite history second.
- Mask by name (`PASSWORD`, `TOKEN`, `SECRET`, `KEY`) before anything is written, not after.
:::
