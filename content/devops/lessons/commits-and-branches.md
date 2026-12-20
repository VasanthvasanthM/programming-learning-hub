---
title: Git commits and branches — commands with examples
description: The eight Git commands you use every day — init, status, add, commit, log, diff, branch, switch — each with a plain explanation and a real example.
kind: lesson
track: devops
block: B · Git
order: 9
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Use git init to start, git status to see what changed, git add to choose what to save, git commit to save it, and git log to look back. A branch is a movable label on a commit, so git branch creates one and git switch moves you onto it. Those eight commands cover almost all daily Git work.
faq:
  - question: Which Git commands do I actually need to learn first?
    answer: Eight of them. init, status, add, commit, log, diff, branch and switch cover nearly everything you do in a normal day. Everything else is for a situation you can look up when you reach it.
  - question: What is the difference between git add and git commit?
    answer: git add chooses what goes into the next save. git commit makes the save. The gap between them is deliberate, so you can save two unrelated fixes as two separate commits instead of one muddled one.
  - question: What is the difference between git switch and git checkout?
    answer: git switch only changes branches and git restore only restores files. git checkout does both jobs depending on its arguments, which confused people for years, so it was split into two clearer commands. Prefer switch and restore.
  - question: Why does Git say nothing added to commit but untracked files present?
    answer: Because Git only saves what you staged with git add. A brand-new file is not staged yet, so there is nothing to save, even though you can see the file sitting in your folder.
  - question: Is a branch a copy of my files?
    answer: No. A branch is one tiny file holding a single commit name, which is why making one is instant and costs 41 bytes. Switching branches just changes which commit your folder is showing you.
---

These are the Git commands you will use almost every day. Each one below has a
plain description, the options worth knowing, and a real example you can follow.

The examples all build the same small bookshop website, so they fit together if
you read them in order. Every command was really run and the output is what Git
printed — only the commit names will differ on your machine.

## The commands at a glance

| Command | What it does |
| --- | --- |
| `git init` | Turn the current folder into a Git repository |
| `git status` | Show what has changed and what is ready to save |
| `git add <file>` | Choose a change to include in the next commit |
| `git commit -m "..."` | Save everything you chose, with a message |
| `git log` | List the commits you have made |
| `git diff` | Show the exact lines that changed |
| `git branch` | List, create or delete branches |
| `git switch <branch>` | Move to another branch |

## git init — start tracking a folder

**What it does.** Creates a hidden `.git` folder, which is where Git keeps all
its history. Your own files are not touched. Run it once per project.

```bash
$ mkdir shop-site && cd shop-site
$ git init
Initialized empty Git repository in /home/ada/shop-site/.git/
```

**Tip.** Delete `.git` and you simply have an ordinary folder again — nothing
else on your computer changes. And if you are copying an existing project from
a server, use `git clone <url>` instead; it runs `init` for you.

## git status — see what changed

**What it does.** Answers "where am I and what is waiting?" It is the safest
command in Git — it changes nothing — so run it whenever you are unsure.

```bash
$ git status
On branch main
nothing to commit, working tree clean
```

Now edit one file and create another, and run it again:

```bash
$ git status
On branch main
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   index.html

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	contact.html

no changes added to commit (use "git add" and/or "git commit -a")
```

Two different words for two different situations. **Modified** means Git
already looks after this file and you changed it. **Untracked** means Git has
never seen this file and will not save it until you say so.

The short form is what most people use once they are comfortable:

```bash
$ git status --short
 M index.html
?? contact.html
$ git add index.html
$ git status --short
M  index.html
?? contact.html
```

`--short` prints two columns: the first is the staging area, the second is your
folder. Notice the `M` moved from the right column to the left when the file
was staged.

| Code | Meaning |
| --- | --- |
| `??` | Untracked — Git does not look after this file yet |
| `A ` | New file, staged and ready to save |
| ` M` | Changed in your folder, not staged |
| `M ` | Changed and staged |
| `MM` | Staged, then changed again afterwards |

## git add — choose what goes in the next commit

**What it does.** Puts a change into the **staging area**, which is the list of
things your next commit will contain. It does not save anything yet.

```bash
$ git status --short
 M index.html
?? contact.html
?? styles.css
$ git add index.html
$ git status --short
M  index.html
?? contact.html
?? styles.css
$ git add .
$ git status --short
A  contact.html
M  index.html
A  styles.css
```

| Option | What it does |
| --- | --- |
| `git add <file>` | Stage one file |
| `git add .` | Stage everything in the current folder and below |
| `git add *.css` | Stage files matching a pattern |
| `git add -p` | Go through your changes chunk by chunk and pick |

**Why does this extra step exist?** So you can choose. If you fixed two
unrelated things this afternoon, stage and commit them separately, and your
history stays readable. `git add -p` is the tool for exactly that — it walks
through each chunk of your changes and asks whether to include it.

## git commit — save a snapshot

**What it does.** Saves everything currently staged as one permanent snapshot,
with your message attached.

```bash
$ git commit -m "Add the delivry line"
[main 0a7cc63] Add the delivry line
 1 file changed, 1 insertion(+)
$ git log --oneline
0a7cc63 Add the delivry line
7cc7af1 Add the opening hours line
d88add6 Add the home page
```

Spotted the typo in the message? Fix the most recent commit with `--amend`:

```bash
$ git commit --amend -m "Add the delivery line"
[main 4d7f952] Add the delivery line
 Date: Sun Mar 1 09:00:00 2026 +0000
 1 file changed, 1 insertion(+)
$ git log --oneline
4d7f952 Add the delivery line
7cc7af1 Add the opening hours line
d88add6 Add the home page
```

Look closely: the commit name changed from `0a7cc63` to `4d7f952`. `--amend`
did not edit the old commit — it wrote a new one and moved the branch to it.
That matters, and the next section explains why.

| Option | What it does |
| --- | --- |
| `-m "message"` | Give the message on the command line |
| `-a` | Stage all *tracked* files first, skipping `git add` |
| `--amend` | Replace the last commit instead of adding one |

**The one trap.** `git commit -am` only stages files Git already tracks. A
brand-new file is untracked, so it is silently left out. This is the most
common way a beginner thinks they saved something and did not. If you created a
file, always `git add` it.

## git log — look at the history

**What it does.** Lists commits, newest first.

```bash
$ git log --oneline
b8eac9a Add a contact page
7cc7af1 Add the opening hours line
d88add6 Add the home page
$ git log --oneline -2
b8eac9a Add a contact page
7cc7af1 Add the opening hours line
```

With `--stat` you also see which files each commit touched:

```bash
$ git log --stat -1
commit b8eac9a9a212efb0d69f8c32cba914227cbe6a68
Author: Ada Lovelace <ada@example.com>
Date:   Sun Mar 1 09:00:00 2026 +0000

    Add a contact page

 contact.html | 1 +
 1 file changed, 1 insertion(+)
```

| Option | What it does |
| --- | --- |
| `--oneline` | One short line per commit |
| `-5` | Only the last five |
| `--stat` | Also list the files each commit changed |
| `--graph` | Draw the branch lines |
| `--author="Ada"` | Only commits by one person |
| `-- <file>` | Only commits that touched that file |

**Tip.** `git log -- index.html` is the fastest way to answer "when did this
file last change, and why?" — the `--` tells Git that what follows is a
filename, not a branch.

## git diff — see the exact lines that changed

**What it does.** Shows your changes line by line. Which changes it shows
depends on one option, and this catches everyone once.

```bash
$ git diff
diff --git a/index.html b/index.html
index 56554e4..9a22992 100644
--- a/index.html
+++ b/index.html
@@ -1,2 +1,3 @@
 <h1>Riverside Books</h1>
 <p>Open seven days a week.</p>
+<p>Free delivery.</p>
```

A `+` line was added, a `-` line was removed, and a line starting with a space
is unchanged context so you can see where the change sits.

Now stage the file and run the same command again:

```bash
$ git add index.html
$ git diff
$ git diff --staged
diff --git a/index.html b/index.html
index 56554e4..9a22992 100644
--- a/index.html
+++ b/index.html
@@ -1,2 +1,3 @@
 <h1>Riverside Books</h1>
 <p>Open seven days a week.</p>
+<p>Free delivery.</p>
```

**`git diff` printed nothing.** Not because your change vanished, but because
plain `git diff` compares your folder with the staging area — and they now
match. `--staged` compares the staging area with your last commit, which is
where your change now sits.

| Command | Compares |
| --- | --- |
| `git diff` | Your folder against the staging area |
| `git diff --staged` | The staging area against the last commit |
| `git diff HEAD` | Your folder against the last commit (both at once) |
| `git diff main` | Your branch against another branch |
| `git diff --stat` | Just a summary of files and line counts |

## git branch — list, create and delete branches

**What it does.** A branch is a label pointing at a commit, so you can work on
something without disturbing the main version.

```bash
$ git branch
* main
$ git branch dark-mode
$ git branch -v
  dark-mode 7cc7af1 Add the opening hours line
* main      7cc7af1 Add the opening hours line
```

The `*` shows where you are. Both branches point at the same commit, because
creating a branch copies nothing at all.

Renaming and deleting:

```bash
$ git branch -m dark-mode dark-theme
$ git branch
  dark-theme
* main
$ git branch -d dark-theme
Deleted branch dark-theme (was 7cc7af1).
```

| Option | What it does |
| --- | --- |
| `git branch` | List local branches |
| `git branch <name>` | Create a branch, without moving to it |
| `git branch -v` | List them with their latest commit |
| `git branch -d <name>` | Delete a branch that has been merged |
| `git branch -D <name>` | Delete it even if it has not been merged |
| `git branch -m <old> <new>` | Rename a branch |

**The safety net.** Lower-case `-d` refuses to delete a branch whose work is
not merged anywhere:

```bash
$ git branch -d experiment
error: the branch 'experiment' is not fully merged
hint: If you are sure you want to delete it, run 'git branch -D experiment'
```

That is Git protecting you from throwing away commits. Only reach for `-D` once
you have read the hint and really do mean it.

## git switch — move between branches

**What it does.** Moves you to another branch and updates the files in your
folder to match it.

```bash
$ git switch -c dark-mode
Switched to a new branch 'dark-mode'
$ ls
index.html  styles.css
$ git switch main
Switched to branch 'main'
$ ls
index.html
$ git switch -
Switched to branch 'dark-mode'
```

Watch `styles.css` disappear and come back. It was never deleted — it simply is
not part of the commit that `main` points at. This is the idea that makes Git
click: **the files in your folder are a view of whichever commit you are
standing on.**

| Option | What it does |
| --- | --- |
| `git switch <branch>` | Move to an existing branch |
| `git switch -c <branch>` | Create a branch and move to it in one step |
| `git switch -` | Go back to the branch you were on before |

**Tip.** `git switch -` is the Git equivalent of `cd -`, and it saves a
surprising amount of typing when you are jumping between two branches.

## Why it works — a commit is named after its own contents

One thing explains both `--amend` changing the commit name and why rewriting
shared history causes trouble: **Git builds the name of a commit from
everything inside it** — the files, the message, the author, the time and the
commit before it. Change any of those and you get a different commit.

Here is that tested on real repositories, each built identically apart from the
one thing being changed:

```python
import os, subprocess, tempfile

# Git normally stamps a commit with the current time, which is why your commit
# names never match anyone else's. Pinning the clock here means the ONLY
# difference between these repositories is the thing each one is testing.
ENV = {**os.environ,
       "GIT_AUTHOR_DATE": "2026-03-01T09:00:00+0000",
       "GIT_COMMITTER_DATE": "2026-03-01T09:00:00+0000"}

def commit_name(message, page, author="Ada Lovelace"):
    """Build a one-commit repository and return the commit's name."""
    repo = tempfile.mkdtemp()
    cfg = ["git", "-c", f"user.name={author}", "-c", "user.email=ada@example.com",
           "-c", "init.defaultBranch=main", "-c", "core.autocrlf=false"]
    run = lambda *a: subprocess.run(cfg + list(a), cwd=repo, env=ENV,
                                    capture_output=True, text=True)
    run("init", "-q")
    with open(os.path.join(repo, "index.html"), "w", newline="\n") as handle:
        handle.write(page)
    run("add", ".")
    run("commit", "-q", "-m", message)
    return run("rev-parse", "HEAD").stdout.strip()

PAGE = "<h1>Riverside Books</h1>\n"
original = commit_name("Add the home page", PAGE)

tests = {
    "exactly the same again": commit_name("Add the home page", PAGE),
    "message spelled differently": commit_name("Add the homepage", PAGE),
    "one letter of the page changed": commit_name("Add the home page",
                                                  "<h1>Riverside books</h1>\n"),
    "a different author": commit_name("Add the home page", PAGE, "Alan Turing"),
}

print("A commit name is", len(original), "characters long.\n")
for label, result in tests.items():
    print(f"{label:32} -> {'same commit' if result == original else 'a DIFFERENT commit'}")
```

```output
A commit name is 40 characters long.

exactly the same again           -> same commit
message spelled differently      -> a DIFFERENT commit
one letter of the page changed   -> a DIFFERENT commit
a different author               -> a DIFFERENT commit
```

The same inputs always produce the same name, on any computer in the world —
that is what lets two people work separately and still agree on what the
history is. But change anything at all, even one letter of a message, and it
becomes a different commit.

So you cannot really edit a commit. `--amend` writes a new one and moves the
branch to it. The old one stays in the repository until Git tidies it away,
which is why it is genuinely hard to lose work in Git.

## Common mistakes

**Using `git commit -am` for a new file.** `-a` only stages files Git already
tracks, so anything new is silently skipped. Run `git add` for new files.

**Expecting `git diff` to show staged changes.** Once you have run `git add`,
plain `git diff` goes quiet. Use `git diff --staged`, or `git diff HEAD` to see
both at once.

**Thinking a branch holds your unsaved work.** It holds one commit name.
Uncommitted changes belong to no branch, which is why they follow you when you
switch between branches.

**Adding a file to `.gitignore` and expecting it to disappear.** Ignore rules
only apply to files Git is not already tracking. Run `git rm --cached <file>`
and commit that first.

**Reaching for `git branch -D` when `-d` complains.** The complaint is
information: that branch has commits that exist nowhere else. Merge it, or
check what is on it with `git log <branch>`, before forcing the delete.

## Practice

A project has one commit on `main`. What does this print, and which branch are
you on at the end?

```bash
$ git switch -c feature
$ printf 'a change\n' >> index.html
$ git switch main
$ git status --short
```

It prints ` M index.html`, and you end up on `main`. The change was never
committed, so it belongs to no branch — it just followed you across, because
your folder is shared and is not owned by a branch.

Now try it the other way round: commit the change on `feature` first, then
switch to `main`. This time it disappears, because `main` points at a commit
that never contained it. Running that one experiment teaches more than any
diagram.
