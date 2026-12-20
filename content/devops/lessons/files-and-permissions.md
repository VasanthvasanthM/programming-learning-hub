---
title: Linux files and permissions — commands with examples
description: Read the permission string from ls -l, change it with chmod, and change the owner with chown. The few commands you need, each with an example.
kind: lesson
track: devops
block: A · Linux and networking
order: 1
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Every file has three permission groups — owner, group and everyone else — each with read, write and execute. ls -l shows them, chmod changes them, and chown changes who owns the file. The number 644 means the owner can read and write, and everyone else can only read.
faq:
  - question: What does 644 actually mean?
    answer: Three digits, one per group — owner, group, others. Each digit adds up read as 4, write as 2 and execute as 1. So 644 is read plus write for the owner, and read only for the group and for everyone else.
  - question: Why does my script say Permission denied when I run it?
    answer: Because it is not marked executable. Run chmod +x script.sh and look for an x in the ls -l output. The file being readable is not enough to run it.
  - question: Should I use 777 to fix a permission problem?
    answer: No. 777 lets anyone on the machine read, change and run the file, which turns one small problem into a security hole. Work out which group actually needs access and give it only that.
  - question: What is the difference between chmod and chown?
    answer: chmod changes what can be done with a file. chown changes who owns it. If the right person cannot read a file, check the owner first, because permissions are applied according to who you are.
---

Every file on Linux records who may read it, change it and run it. Four
commands cover almost everything you will ever need, and the only tricky part
is reading the permission string — which takes about two minutes to learn.

## The commands at a glance

| Command | What it does |
| --- | --- |
| `ls -l` | List files with their permissions and owner |
| `chmod <mode> <file>` | Change what can be done with a file |
| `chown <user>:<group> <file>` | Change who owns a file |
| `stat <file>` | Show the permissions as both letters and numbers |

## ls -l — read the permissions

**What it does.** Lists files in long form, so you can see the permissions,
the owner and the size.

```bash
$ ls -l
total 20
-rw-r--r-- 1 ada  staff   612 Mar  1 09:00 index.html
-rwxr-xr-x 1 ada  staff  1204 Mar  1 09:00 deploy.sh
drwxr-xr-x 3 ada  staff    96 Mar  1 09:00 images
-rw------- 1 ada  staff   227 Mar  1 09:00 secrets.env
```

The first column is the part worth learning. Read it in four pieces:

```text
   -  rwx  r-x  r-x
   |   |    |    |
   |   |    |    +--  others: everyone else on the machine
   |   |    +-------  group:  members of the file's group
   |   +------------  owner:  the user who owns it
   +----------------  type:   - a file, d a directory, l a link
```

Each group of three is always in the same order — **r**ead, **w**rite,
e**x**ecute — and a dash means that permission is absent.

So from the listing above:

- `index.html` is `rw-r--r--`: the owner can read and change it, everyone else
  can only read it. That is the normal setting for a web page.
- `deploy.sh` is `rwxr-xr-x`: the same, plus everyone can run it.
- `secrets.env` is `rw-------`: only the owner can even read it. That is what a
  file holding a password should look like.

| Letter | On a file | On a directory |
| --- | --- | --- |
| `r` | Read the contents | List what is inside |
| `w` | Change the contents | Create or delete files inside |
| `x` | Run it as a program | Enter it, and reach files inside |

**The one that surprises people.** On a directory, `x` means "go into it". A
directory with `r` but no `x` lets you list the names inside but not open any
of them.

## The numbers: what 644 means

Each permission has a value, and you add them up for each group.

| Permission | Value |
| --- | --- |
| read | 4 |
| write | 2 |
| execute | 1 |

So `rw-` is 4 + 2 = **6**, `r-x` is 4 + 1 = **5**, and `r--` is just **4**. Put
the three groups side by side and you get the familiar three-digit number.

Here is the conversion both ways, so you can check any mode you meet:

```python
def to_text(mode):
    """644 -> rw-r--r--"""
    letters = ""
    for digit in f"{mode:03o}":          # one octal digit per group
        value = int(digit)
        letters += "r" if value & 4 else "-"
        letters += "w" if value & 2 else "-"
        letters += "x" if value & 1 else "-"
    return letters

def to_number(letters):
    """rw-r--r-- -> 644"""
    total = ""
    for group in (letters[0:3], letters[3:6], letters[6:9]):
        value = 0
        value += 4 if group[0] == "r" else 0
        value += 2 if group[1] == "w" else 0
        value += 1 if group[2] == "x" else 0
        total += str(value)
    return total

print("the modes you will actually meet:\n")
common = {
    0o644: "a normal file: owner edits, everyone reads",
    0o755: "a script or directory: everyone may run or enter it",
    0o600: "a secret: only the owner can even read it",
    0o700: "a private directory, such as ~/.ssh",
    0o777: "everyone can do everything -- almost always wrong",
}
for mode, meaning in common.items():
    print(f"  {mode:03o}  {to_text(mode)}  {meaning}")

print("\nand back again:")
for letters in ["rw-r--r--", "rwxr-xr-x", "rw-------"]:
    print(f"  {letters} -> {to_number(letters)}")
```

```output
the modes you will actually meet:

  644  rw-r--r--  a normal file: owner edits, everyone reads
  755  rwxr-xr-x  a script or directory: everyone may run or enter it
  600  rw-------  a secret: only the owner can even read it
  700  rwx------  a private directory, such as ~/.ssh
  777  rwxrwxrwx  everyone can do everything -- almost always wrong

and back again:
  rw-r--r-- -> 644
  rwxr-xr-x -> 755
  rw------- -> 600
```

Those five cover the great majority of real cases. `644` for files, `755` for
things you run and for directories, `600` for anything secret.

## chmod — change the permissions

**What it does.** Sets the permissions on a file. You can give it the number,
or say what to add and remove.

```bash
$ ls -l deploy.sh
-rw-r--r-- 1 ada  staff  1204 Mar  1 09:00 deploy.sh
$ ./deploy.sh
bash: ./deploy.sh: Permission denied
$ chmod +x deploy.sh
$ ls -l deploy.sh
-rwxr-xr-x 1 ada  staff  1204 Mar  1 09:00 deploy.sh
$ ./deploy.sh
Deploying...
```

That is the most common permission problem there is, and `chmod +x` is the
whole fix. The `x` now appears in all three groups.

Both styles work, and most people use both:

```bash
$ chmod 600 secrets.env        # set it exactly
$ chmod u+w notes.txt          # add write, for the owner only
$ chmod go-rwx private/        # remove everything, for group and others
$ chmod -R 755 scripts/        # apply to a folder and everything in it
```

| Part | Meaning |
| --- | --- |
| `u` `g` `o` `a` | user (owner), group, others, all |
| `+` `-` `=` | add, remove, set exactly |
| `-R` | Apply to everything inside a directory too |

**Careful with `-R`.** `chmod -R 755` on a project makes every file executable,
including images and configuration. For a directory tree you usually want
directories at `755` and files at `644`, which is two commands rather than one.

## chown — change the owner

**What it does.** Changes which user and group owns a file. Permissions are
applied according to *who you are*, so the owner matters as much as the mode.

```bash
$ ls -l app.log
-rw-r--r-- 1 root  root  8822 Mar  1 09:00 app.log
$ sudo chown ada:staff app.log
$ ls -l app.log
-rw-r--r-- 1 ada  staff  8822 Mar  1 09:00 app.log
```

Before, the file was owned by `root`, so `ada` fell into the "others" group and
could only read it. After, `ada` is the owner and can write to it as well —
with no change to the permission string at all.

```bash
$ sudo chown -R app:app /var/www/shop-site    # a whole tree
$ sudo chown :staff report.csv                # just the group
```

**You usually need `sudo`.** Giving a file away is a privileged action, because
otherwise anyone could dump files into someone else's name.

## stat — see both forms at once

**What it does.** Shows the permissions as letters and as a number together,
which saves converting in your head.

```bash
$ stat -c '%A %a %U:%G %n' secrets.env
-rw------- 600 ada:ada secrets.env
```

Handy inside a script when you want to check a file is locked down before using
it.

## Why it works — Linux checks one group, not all three

When you open a file, Linux does **not** combine the three groups. It picks
exactly one and uses only that:

```text
  Are you the owner?               -> use the owner's three letters. Stop.
  Otherwise, are you in the group? -> use the group's three letters. Stop.
  Otherwise                        -> use the others' three letters.
```

That "stop" is the part that catches people, and it leads to a result that
looks impossible: a file can be readable by *everyone else* and unreadable by
*you*.

```bash
$ ls -l report.csv
----r--r-- 1 ada  staff  120 Mar  1 09:00 report.csv
$ whoami
ada
$ cat report.csv
cat: report.csv: Permission denied
```

`ada` owns the file. The owner group is `---`, so that is the rule applied, and
the matching `r--` for others is never even looked at. Being the owner is not a
privilege here — it just decides which three letters apply to you.

This is also why `chown` can fix a problem that `chmod` cannot, and why the
first question about any permission error is "who owns it?" rather than "what
is the mode?".

## Common mistakes

**Reaching for `chmod 777`.** It makes the file writable by every account on
the machine, including whatever is running your web server. It turns a small
access problem into a security problem, and it is almost never the real fix.

**Using `chmod -R 755` on a whole project.** Every image, stylesheet and
configuration file becomes executable. Set directories and files separately.

**Forgetting `x` on directories.** Without it, nobody can enter the directory,
so files inside are unreachable no matter how open their own permissions are.

**Checking the mode but not the owner.** Linux applies one group only. If the
wrong user owns the file, the mode may be irrelevant.

**Leaving a secret at `644`.** Anything holding a password, token or private
key should be `600`. SSH refuses to use a key that is readable by others, and
it is right to.

## Practice

A colleague reports that the web server returns "403 Forbidden" for one page.
You look at the file:

```bash
$ ls -l /var/www/shop-site/contact.html
-rw-rw---- 1 ada  staff  612 Mar  1 09:00 contact.html
```

The web server runs as the user `www-data`, which is not in the `staff` group.
What is wrong, and what do you run?

`www-data` is not the owner and not in the group, so the **others** rule
applies — and others have `---`, no access at all. The mode is `660`.

The fix is `chmod 644 contact.html`, which gives others read access. Resist
`chmod 777`: the server only needs to *read* the page, and write access to a
served file is exactly what an attacker wants. If several files are affected,
putting `www-data` in the right group and leaving the mode at `640` is tidier
still, because then the file stays unreadable to everyone else on the machine.
