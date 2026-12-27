---
title: Bash scripting basics — commands with examples
description: Write a shell script that fails loudly instead of silently — variables, conditions, loops, exit codes, and the three-line header every script needs.
kind: lesson
track: devops
block: A · Linux and networking
order: 4
runtime: bash
version: bash 5.2
tested: yes
reviewed: 2026-12-27
answer: A bash script is a file of commands with a #!/usr/bin/env bash line at the top, made executable with chmod +x. Start every script with set -euo pipefail so it stops on the first error instead of carrying on with bad data, and always quote your variables.
faq:
  - question: What does set -euo pipefail do?
    answer: The e stops the script on the first failing command, the u stops it on an undefined variable, and pipefail makes a pipeline fail if any stage fails rather than only the last. Together they turn silent wrong behaviour into a loud stop.
  - question: Why must I quote my variables?
    answer: Because without quotes bash splits the value on spaces and expands any wildcards in it. A filename with a space becomes two arguments, which is how rm commands have deleted the wrong things.
  - question: What is the difference between the dollar-bracket form and backticks?
    answer: They both run a command and give you its output, but the dollar-bracket form can be nested and is easier to read. Backticks are the old form and there is no reason to use them in new scripts.
  - question: Why does my script work when I run it but not from cron?
    answer: Because cron runs with almost no environment, a different PATH and a different working directory. Use absolute paths, set the variables you need inside the script, and never rely on your shell profile being loaded.
---

A shell script is just a file of commands. What separates a script you can rely
on from one that corrupts data at three in the morning is mostly three lines at
the top and the habit of quoting variables.

On this page you will learn how to:

- write and run a script, and what the three header lines buy you
- quote variables so a filename with a space cannot delete the wrong thing
- capture command output, test a condition and loop over files
- report success or failure in the only way cron and CI read

:::syntax
```bash
#!/usr/bin/env bash
set -euo pipefail
```

Every script starts with these two lines. The first says what runs the file,
the second says "stop when something is wrong".
:::

## The pieces at a glance

| Piece | What it does |
| --- | --- |
| `#!/usr/bin/env bash` | Says which program runs this file |
| `set -euo pipefail` | Stop on errors instead of carrying on |
| `"$variable"` | Use a variable, safely quoted |
| `$(command)` | Capture a command's output |
| `if [[ ... ]]; then` | Run something conditionally |
| `for x in ...; do` | Loop over a list |
| `exit <number>` | Finish, and say whether it worked |

## Your first script

**What it does.** Three lines of header, then ordinary commands.

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "Backing up the shop database"
```

Make it executable and run it:

```bash
$ chmod +x backup.sh
$ ./backup.sh
Backing up the shop database
```

The first line is called the shebang. `#!/usr/bin/env bash` finds bash wherever
it is installed, which is more portable than hard-coding `/bin/bash`.

**Without `chmod +x` you get the error everyone meets first:**

```bash
$ ./backup.sh
bash: ./backup.sh: Permission denied
```

## set -euo pipefail — the most important line

**What it does.** Changes bash from "carry on regardless" to "stop when
something is wrong". Put it in every script you write.

Here is why it matters. Without it:

```bash
#!/usr/bin/env bash

cd /var/backups/shop
rm -rf ./old
echo "Cleaned up"
```

```bash
$ ./clean.sh
./clean.sh: line 3: cd: /var/backups/shop: No such file or directory
Cleaned up
```

:::warning
Read that carefully. The `cd` **failed**, bash carried on anyway, and
`rm -rf ./old` ran in whatever directory you happened to be in. The script then
cheerfully reported success. That is the shape of most shell-script disasters.
:::

With the header:

```bash
#!/usr/bin/env bash
set -euo pipefail

cd /var/backups/shop
rm -rf ./old
echo "Cleaned up"
```

```bash
$ ./clean.sh
./clean.sh: line 4: cd: /var/backups/shop: No such file or directory
$ echo $?
1
```

It stopped at the failing line, never ran the `rm`, and reported failure.

| Flag | What it does | The problem it prevents |
| --- | --- | --- |
| `-e` | Exit on the first command that fails | Carrying on after a failed `cd` |
| `-u` | Exit if you use an unset variable | `rm -rf "$DIR/"` when `DIR` is empty |
| `-o pipefail` | A pipeline fails if any stage fails | A failed download piped into a counter |

**`-u` deserves its own example**, because the failure is so destructive:

```bash
$ cat risky.sh
#!/usr/bin/env bash
rm -rf "$TARGET_DIR/"
$ ./risky.sh
# TARGET_DIR was never set, so this ran: rm -rf "/"
```

With `set -u` the same script stops immediately:

```bash
$ ./risky.sh
./risky.sh: line 2: TARGET_DIR: unbound variable
```

## Variables, and why quoting matters

**What it does.** `name=value` sets a variable — **no spaces around the `=`** —
and `"$name"` uses it.

```bash
#!/usr/bin/env bash
set -euo pipefail

site="Riverside Books"
backup_dir="/var/backups"

echo "Backing up: $site"
echo "Writing to: $backup_dir"
```

```bash
$ ./backup.sh
Backing up: Riverside Books
Writing to: /var/backups
```

Now the quoting lesson, which is the single most common bug in shell scripts:

```bash
$ file="my report.pdf"
$ ls $file
ls: cannot access 'my': No such file or directory
ls: cannot access 'report.pdf': No such file or directory
$ ls "$file"
my report.pdf
```

Unquoted, bash split the value on the space and passed **two** arguments.
Quoted, it passed one. Imagine that with `rm` instead of `ls`.

:::warning
The rule: always write `"$variable"`, every time, unless you specifically want
the splitting.
:::

## Capturing output

**What it does.** `$(...)` runs a command and gives you its output as text.

```bash
#!/usr/bin/env bash
set -euo pipefail

today=$(date +%Y-%m-%d)
file_count=$(find /var/www/shop-site -type f | wc -l)

echo "Date: $today"
echo "Files on the site: $file_count"
```

```bash
$ ./report.sh
Date: 2026-03-01
Files on the site: 14
```

:::tip
Use `$(...)`, not backticks — it nests, and it reads better.
:::

## if — make a decision

**What it does.** Runs something only when a test passes. Use `[[ ... ]]` in
bash; it is safer than the older `[ ... ]`.

```bash
#!/usr/bin/env bash
set -euo pipefail

backup="/var/backups/shop-2026-03-01.sql"

if [[ -f "$backup" ]]; then
    echo "Backup exists, $(du -h "$backup" | cut -f1) in size"
else
    echo "No backup found" >&2
    exit 1
fi
```

```bash
$ ./check.sh
Backup exists, 4.2M in size
```

The tests you will use constantly:

| Test | True when |
| --- | --- |
| `-f "$path"` | It is a file |
| `-d "$path"` | It is a directory |
| `-z "$value"` | The value is empty |
| `-n "$value"` | The value is not empty |
| `"$a" == "$b"` | Two strings are equal |
| `"$n" -gt 10` | A number is greater than 10 |

:::note
`>&2` sends the message to standard error instead of standard output, so error
text does not end up inside a file or a pipeline that was collecting results.
:::

## for — loop over a list

**What it does.** Repeats commands for each item.

```bash
#!/usr/bin/env bash
set -euo pipefail

for site in shop blog docs; do
    echo "Checking $site"
done
```

```bash
$ ./check-all.sh
Checking shop
Checking blog
Checking docs
```

Looping over files needs care, because of the splitting problem above:

```bash
for file in /var/log/*.log; do
    echo "Rotating $file"
done
```

Use the glob directly, as above. Do **not** write `for file in $(ls *.log)` —
that goes back through word splitting and breaks on any filename with a space.

## Exit codes — how a script reports success

**What it does.** Every command finishes with a number: `0` means success and
anything else means failure. `$?` holds the last one.

```bash
$ ls /var/www
shop-site
$ echo $?
0
$ ls /var/nothing
ls: cannot access '/var/nothing': No such file or directory
$ echo $?
2
```

Your script should do the same, because whatever runs it — cron, a pipeline, a
monitoring check — judges it only by that number.

```bash
#!/usr/bin/env bash
set -euo pipefail

if ! curl -fsS https://shop.example.com/health > /dev/null; then
    echo "Health check failed" >&2
    exit 1
fi

echo "Healthy"
exit 0
```

:::warning
A script that prints "ERROR" and exits `0` is a script that CI will call
successful. The message is for humans; the exit code is for machines, and only
the exit code is read automatically.
:::

## Why it works — bash stops only if you ask it to

Bash was designed as an interactive shell, where carrying on after a failed
command is sensible: you typed something wrong, you fix it, you continue. A
*script* needs the opposite behaviour, and `set -e` is how you ask for it.

The difference is easiest to see counted out. Take a five-step backup where the
first step fails:

Here are five steps where the first one fails, run for real. First without
`set -e`:

```shell
#!/usr/bin/env bash
# A five-step backup, WITHOUT set -e. Step 1 fails.
echo "step 1: cd into the data directory"
cd /no/such/directory
echo "step 2: archive"
echo "step 3: upload"
echo "step 4: verify"
echo "step 5: delete yesterday's archive"
echo "exit code will be:"
```

```output
step 1: cd into the data directory
example.sh: line 4: cd: /no/such/directory: No such file or directory
step 2: archive
step 3: upload
step 4: verify
step 5: delete yesterday's archive
exit code will be:
$ echo $?
0
```

Steps 2 to 5 all ran after the failure, and the script reported **exit code
0**. Cron, CI and monitoring read only that number, so this is a backup that
is reported as succeeding every night while doing nothing.

The same script with `set -euo pipefail` at the top:

```shell
#!/usr/bin/env bash
set -euo pipefail
# The same five steps, WITH set -e.
echo "step 1: cd into the data directory"
cd /no/such/directory
echo "step 2: archive"
echo "step 3: upload"
echo "step 4: verify"
echo "step 5: delete yesterday's archive"
```

```output
step 1: cd into the data directory
example.sh: line 5: cd: /no/such/directory: No such file or directory
$ echo $?
1
```

It stops at the failure and exits **1**. Nothing after step 1 ran, and the
exit code now matches what happened.

:::note
The `$ echo $?` lines are added by the harness that captured this, because
the exit code is the whole point and a transcript ending at the last line of
output would not show it. Everything above them is what bash printed.
:::

What each flag does:

| Flag | Effect |
| --- | --- |
| `set -e` | Stop at the first command that fails |
| `set -u` | Treat an unset variable as an error, instead of an empty string |
| `set -o pipefail` | A pipeline fails if **any** stage fails, not just the last |

:::warning
`set -e` has exceptions worth knowing. A command in an `if` test, anything
followed by `||`, and every stage of a pipeline except the last are all
allowed to fail silently. `pipefail` fixes the pipeline case; the others are
deliberate, because a test that cannot fail would be useless.
:::

Four of the five steps ran on a false assumption, and the script still reported
success. `set -e` turns that into a stop at step one with a failure code.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `set -euo pipefail` | A failed `cd` is ignored and every later line runs in the wrong directory | Put both header lines in every script |
| Unquoted `$file` | The value splits on spaces into several arguments — the bug behind "it deleted the wrong thing" | `"$file"`, every time |
| Spaces around `=` | `name = value` runs a command called `name` | `name=value` |
| Printing an error and exiting `0` | Cron, CI and monitoring all record a success | `exit 1` on failure, and send the message with `>&2` |
| Assuming your environment exists | Cron and CI load no shell profile, so `PATH` and aliases are absent | Absolute paths, and `${VAR:-default}` |
| Parsing `ls` | Any filename with a space breaks the loop | `for f in *.log`, or `find` |

## Practice

This backup script runs nightly from cron and has been "succeeding" for a
month, but there are no backup files. What is wrong?

```bash
#!/usr/bin/env bash

cd $BACKUP_DIR
pg_dump shop > shop-$(date +%F).sql
echo "Backup complete"
```

Three faults, and they combine into silence. `BACKUP_DIR` is not set under
cron, so `cd $BACKUP_DIR` is just `cd` — which succeeds and moves to the home
directory. There is no `set -euo pipefail`, so even a failing `pg_dump` would
not stop the script. And `pg_dump` is probably not on cron's `PATH` at all, yet
`echo "Backup complete"` still runs and the script still exits 0, so cron
reports success every night.

The fixed version states its assumptions and stops when they are wrong:

```bash
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/shop}"
cd "$BACKUP_DIR"
/usr/bin/pg_dump shop > "shop-$(date +%F).sql"
echo "Backup complete"
```

`${BACKUP_DIR:-/var/backups/shop}` supplies a default rather than trusting the
environment, the path to `pg_dump` is absolute, and the header means any
failure stops the script with a non-zero exit code that cron will actually
report.

:::keypoints
- `#!/usr/bin/env bash` plus `set -euo pipefail` are the two lines that separate a reliable script from a dangerous one.
- `-e` stops on failure, `-u` catches an unset variable before `rm -rf "$DIR/"` becomes `rm -rf /`, `pipefail` catches a failing stage mid-pipeline.
- Always write `"$variable"`. Unquoted, bash splits the value on spaces and passes several arguments.
- `name=value` takes **no spaces** around the `=`.
- Capture output with `$(...)`, never backticks; loop over a glob, never over `ls`.
- Only the exit code is read automatically — printing "ERROR" and exiting `0` reports success.
:::
