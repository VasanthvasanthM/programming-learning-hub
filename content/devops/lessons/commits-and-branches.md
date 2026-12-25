---
title: Git commits and branches — commands with examples
description: The eight Git commands you use every day — init, status, add, commit, log, diff, branch, switch — each with a plain explanation and a real session.
kind: lesson
track: devops
block: B · Git
order: 9
runtime: git
version: git 2.47
tested: yes
reviewed: 2026-12-25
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

These are the Git commands you use almost every day. Each section shows the
command, a real session, and the options worth knowing.

Every session below was really run. The commit names are real, and the same on
every machine. The examples pin the author and the clock, and the last section
explains why that works.

On this page you will learn how to:

- start a repository with `git init`
- read `git status`, and why staging exists at all
- save work with `git add` and `git commit`
- see the exact lines you changed with `git diff`
- create and switch branches

:::syntax
```bash
git add <file>
git commit -m "<message>"
git switch -c <branch>
```

Stage, then commit. `-c` on `switch` means "create it and move to it".
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `git init` | Turn the current folder into a Git repository |
| `git status` | Show what has changed and what is ready to save |
| `git add <file>` | Choose a change to include in the next commit |
| `git commit -m "..."` | Save everything you chose, with a message |
| `git log` | List the commits you have made |
| `git diff` | Show the exact lines that changed |
| `git branch` | List or delete branches |
| `git switch <branch>` | Move to another branch |

## Start a repository

**What it does.** `git init` creates a hidden `.git` folder. That folder is the
history. Your own files are not touched. Run it once per project.

```git
mkdir shop-site && cd shop-site
git init
printf '<h1>Riverside Books</h1>\n' > index.html
git status
```

```output
$ mkdir shop-site && cd shop-site
$ git init
Initialized empty Git repository in /home/ada/shop-site/.git/
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git status
On branch main

No commits yet

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	index.html

nothing added to commit but untracked files present (use "git add" to track)
```

**Untracked** is the word that matters. Git has never seen this file, so it
will not save it until you say so.

:::tip
Delete `.git` and you have an ordinary folder again. Nothing else on your
computer changes. Copying an existing project from a server? Use
`git clone <url>` instead — it runs `init` for you.
:::

## Stage, then commit

**What it does.** `git add` chooses what the next commit will contain.
`git commit` saves that choice. `git status` shows where you are and changes
nothing, so run it whenever you are unsure.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
printf 'h1 { color: teal; }\n' > styles.css
git status --short
git add index.html
git status --short
git commit -m "Add the home page"
git log --oneline
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ printf 'h1 { color: teal; }\n' > styles.css
$ git status --short
?? index.html
?? styles.css
$ git add index.html
$ git status --short
A  index.html
?? styles.css
$ git commit -m "Add the home page"
[main (root-commit) d88add6] Add the home page
 1 file changed, 1 insertion(+)
 create mode 100644 index.html
$ git log --oneline
d88add6 Add the home page
```

Watch `index.html` move. It starts as `??`, meaning untracked. It becomes `A `
once staged. Then it is gone, because it is saved.

`styles.css` never moved. The commit left it alone, and `1 file changed` says
so.

That gap between `add` and `commit` is the whole point. Two unrelated fixes can
become two readable commits instead of one muddled one.

`git status --short` prints two columns. The left column is the staging area and
the right column is your folder.

| Option | What it does |
| --- | --- |
| `git add <file>` | Stage one file |
| `git add .` | Stage everything in this folder and below |
| `git commit -m "..."` | Save the staged files, with a message |
| `git commit -a` | Stage all *tracked* files first, skipping `git add` |
| `git log --oneline` | One short line per commit, newest first |
| `git log --oneline -5` | Only the last five |

:::warning
`git commit -am` stages only files Git already tracks. A brand-new file is
untracked, so it is silently left out. That is the most common way somebody
thinks they saved work and did not.
:::

## See what changed

**What it does.** `git diff` shows your changes line by line. Which changes it
shows depends on one option, and that catches everyone once.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
printf '<p>Free delivery.</p>\n' >> index.html
git diff
git add index.html
git diff
git diff --staged
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ printf '<p>Free delivery.</p>\n' >> index.html
$ git diff
diff --git a/index.html b/index.html
index b23e4d6..49ae653 100644
--- a/index.html
+++ b/index.html
@@ -1 +1,2 @@
 <h1>Riverside Books</h1>
+<p>Free delivery.</p>
$ git add index.html
$ git diff
$ git diff --staged
diff --git a/index.html b/index.html
index b23e4d6..49ae653 100644
--- a/index.html
+++ b/index.html
@@ -1 +1,2 @@
 <h1>Riverside Books</h1>
+<p>Free delivery.</p>
```

A `+` line was added. A line starting with a space is unchanged context, so you
can see where the change sits.

:::note
The second `git diff` printed nothing, and the change had not vanished. Plain
`git diff` compares your folder with the staging area, and staging had just made
them match.
:::

| Command | Compares |
| --- | --- |
| `git diff` | Your folder against the staging area |
| `git diff --staged` | The staging area against the last commit |
| `git diff HEAD` | Your folder against the last commit, both at once |

## Branches

**What it does.** A branch is a label pointing at one commit. Creating one
copies nothing, which is why it is instant.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
git switch -c dark-mode
printf 'body { background: #111; }\n' > styles.css
git add styles.css && git commit -q -m "Add a dark theme"
ls
git switch main
ls
git branch
git branch -d dark-mode
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ git switch -c dark-mode
Switched to a new branch 'dark-mode'
$ printf 'body { background: #111; }\n' > styles.css
$ git add styles.css && git commit -q -m "Add a dark theme"
$ ls
index.html  styles.css
$ git switch main
Switched to branch 'main'
$ ls
index.html
$ git branch
  dark-mode
* main
$ git branch -d dark-mode
error: the branch 'dark-mode' is not fully merged
hint: If you are sure you want to delete it, run 'git branch -D dark-mode'
hint: Disable this message with "git config advice.forceDeleteBranch false"
```

Watch `styles.css` disappear. It was never deleted. It simply is not part of the
commit that `main` points at. This is the idea that makes Git click. **The files
in your folder are a view of whichever commit you are standing on.**

The `*` in `git branch` shows where you are.

The last command is Git protecting you. Lower-case `-d` refuses to delete a
branch whose work is not merged anywhere. Reach for `-D` only once you have read
the hint and really do mean it.

| Option | What it does |
| --- | --- |
| `git switch <branch>` | Move to an existing branch |
| `git switch -c <branch>` | Create a branch and move to it |
| `git branch` | List local branches |
| `git branch -d <name>` | Delete a branch that has been merged |
| `git branch -D <name>` | Delete it even if it has not been merged |

## Why it works — a commit is named after its own contents

Git builds a commit's name out of everything inside it. The files, the message,
the author and the time all go in. Change any one of them and the name changes
too.

Here is that happening. The first commit message has a typo, and `--amend`
fixes it:

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html
git commit -q -m "Add the home pag"
git log --oneline
git commit -q --amend -m "Add the home page"
git log --oneline
git cat-file -p HEAD
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html
$ git commit -q -m "Add the home pag"
$ git log --oneline
7f20785 Add the home pag
$ git commit -q --amend -m "Add the home page"
$ git log --oneline
d88add6 Add the home page
$ git cat-file -p HEAD
tree 704f80e95363eb799a0f4e03fdf69a227e421ad3
author Ada Lovelace <ada@example.com> 1772355600 +0000
committer Ada Lovelace <ada@example.com> 1772355600 +0000

Add the home page
```

One letter changed, and the commit went from `7f20785` to `d88add6`. The file
was identical in both.

`git cat-file -p` prints the object that name was built from. The message is
inside it, so a different message cannot keep the old name.

Notice that `d88add6` is the same name the earlier session produced. Same
contents, same name, on any computer in the world. That is what lets two people
work separately and still agree on what the history is.

Your own commits will not match, because Git stamps them with the current time.
Pin `GIT_AUTHOR_DATE` and `GIT_COMMITTER_DATE` to the values above and they
will.

So `--amend` cannot really edit a commit. It writes a new one and moves the
branch to it. The old one stays in the repository until Git tidies it away. That
is why losing work in Git is genuinely hard.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `git commit -am` with a new file | `-a` stages only tracked files, so the new one is silently skipped | `git add <file>` first |
| Expecting `git diff` to show staged changes | It prints nothing and the change looks lost | `git diff --staged`, or `git diff HEAD` for both |
| Thinking a branch holds your unsaved work | Uncommitted changes belong to no branch and follow you across | Commit before switching |
| Adding a tracked file to `.gitignore` | Ignore rules apply only to files Git does not already track | `git rm --cached <file>` and commit that |
| `git branch -D` when `-d` complains | You throw away commits that exist nowhere else | Read the hint, or check `git log <branch>` first |

## Practice

A project has one commit on `main`. What does this print, and which branch are
you on at the end?

```bash
$ git switch -c feature
$ printf 'a change\n' >> index.html
$ git switch main
$ git status --short
```

It prints ` M index.html`, and you end on `main`. The change was never
committed, so it belongs to no branch. It simply followed you across.

Now try it the other way round. Commit the change on `feature` first, then
switch to `main`. This time it disappears, because `main` points at a commit
that never contained it.

:::keypoints
- `git status` changes nothing — run it whenever you are unsure. **Untracked** means Git has never seen the file.
- Staging exists so that one afternoon's two unrelated fixes can become two readable commits.
- `git commit -am` stages only files Git already tracks, so a brand-new file is silently left out.
- Plain `git diff` compares your folder with the staging area; `--staged` compares the staging area with the last commit.
- A branch is a label pointing at a commit. Creating one copies nothing.
- A commit's name is built from its own contents, so `--amend` writes a **new** commit and moves the branch to it.
:::
