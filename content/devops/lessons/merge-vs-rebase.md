---
title: Git merge vs rebase — commands with examples
description: git merge, git rebase and git pull explained side by side, each with a real example, so you can see what the history looks like after every one.
kind: lesson
track: devops
block: B · Git
order: 10
runtime: git
version: git 2.47
tested: yes
reviewed: 2026-12-25
answer: git merge joins two branches with one new commit that has two parents, keeping both histories as they happened. git rebase replays your commits on top of the other branch, so they become new commits with new names and the history is one straight line. Merge records what happened; rebase tidies it up.
faq:
  - question: Should I use merge or rebase?
    answer: Rebase your own branch while nobody else has pulled it, to keep it up to date with main. Then merge it in when the work is done. The one firm rule is never to rebase a branch other people already have.
  - question: Why did all my commit names change after a rebase?
    answer: Because a commit name is built partly from the commit before it. Replaying your work onto a new base creates new commits with the same changes but different names. Your old commits are still in git reflog.
  - question: What does fast-forward mean?
    answer: It means the branch you merged into had no new commits of its own, so Git simply moved the branch label forward to your commits. Nothing had to be combined, so no merge commit was created and no conflict was possible.
  - question: Are merge commits bad?
    answer: No. A merge commit is how Git records that two lines of work joined, and many tools rely on it. What people dislike is dozens of pointless merge commits created by repeatedly running git pull, which is a habit problem rather than a merge problem.
  - question: What does git pull actually do?
    answer: It runs git fetch to download new commits, then either merges or rebases them into your branch. Because the second half is a choice, set it once with git config pull.rebase true or git config pull.ff only, rather than letting it surprise you.
---

Sooner or later this happens. You work on a branch for two days, and meanwhile a
colleague adds things to `main`. Your branch is now out of date. `git merge` and
`git rebase` are the two ways to deal with it.

Every session below was really run. The commit names are real, and the same on
every machine. The examples pin the author and the clock.

On this page you will learn how to:

- see the one difference between merge and rebase, in a picture
- read a fast-forward, a merge commit and a replayed commit
- set `git pull` so it stops surprising you
- recover from a rebase you had already pushed

:::syntax
```bash
git merge <branch>          # run from the branch receiving the work
git rebase <branch>         # run from the branch being replayed
git rebase --abort          # cancel, and put everything back
```

Merge adds a commit. Rebase renames yours.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `git merge <branch>` | Bring another branch into yours, keeping both histories |
| `git rebase <branch>` | Replay your commits on top of another branch |
| `git rebase --abort` | Cancel a rebase and put everything back |
| `git pull` | Fetch the latest commits and combine them into your branch |
| `git pull --rebase` | The same, but replay your work on top instead of merging |
| `git push --force-with-lease` | Push rewritten history, but refuse if someone else pushed |

## The difference in one picture

```text
WHERE YOU START

                 D   add-contact      <- your work
                /
  A---B---C----E     main             <- your colleague's work

AFTER git merge add-contact   (run while on main)

                 D-------.
                /         \
  A---B---C----E-----------M   main
                               M is new, and has TWO parents.
                               D keeps its original name.

AFTER git rebase main         (run while on add-contact)

  A---B---C---E---D*   add-contact
                      D* makes the same change as D,
                      but it is a NEW commit with a NEW name.
```

:::note
The star on `D*` is the whole difference. Keep it in mind and nothing else here
is confusing.
:::

## git merge — when only your branch moved

**What it does.** Brings another branch into the one you are on. If your branch
has no commits of its own, there is nothing to combine. Git just moves the label
forward, and that is a **fast-forward**.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
git switch -c add-contact
printf '<h1>Contact us</h1>\n' > contact.html
git add contact.html && git commit -m "Add a contact page"
git switch main
git merge add-contact
git log --oneline --graph
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ git switch -c add-contact
Switched to a new branch 'add-contact'
$ printf '<h1>Contact us</h1>\n' > contact.html
$ git add contact.html && git commit -m "Add a contact page"
[add-contact a3d71b4] Add a contact page
 1 file changed, 1 insertion(+)
 create mode 100644 contact.html
$ git switch main
Switched to branch 'main'
$ git merge add-contact
Updating d88add6..a3d71b4
Fast-forward
 contact.html | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 contact.html
$ git log --oneline --graph
* a3d71b4 Add a contact page
* d88add6 Add the home page
```

No merge commit was created and no conflict was possible. The history is a
straight line. This is why `git pull` is usually silent and instant — most of
the time it is a fast-forward.

## git merge — when both sides moved

Now the real situation. Your colleague adds an about page to `main` while you
add the contact page on your branch.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
git switch -q -c add-contact
printf '<h1>Contact us</h1>\n' > contact.html
git add contact.html && git commit -q -m "Add a contact page"
git switch -q main
printf '<h1>About the shop</h1>\n' > about.html
git add about.html && git commit -q -m "Add an about page"
git log --oneline --graph --all
git merge add-contact --no-edit
git log --oneline --graph
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ git switch -q -c add-contact
$ printf '<h1>Contact us</h1>\n' > contact.html
$ git add contact.html && git commit -q -m "Add a contact page"
$ git switch -q main
$ printf '<h1>About the shop</h1>\n' > about.html
$ git add about.html && git commit -q -m "Add an about page"
$ git log --oneline --graph --all
* a3d71b4 Add a contact page
| * d17f7fc Add an about page
|/
* d88add6 Add the home page
$ git merge add-contact --no-edit
Merge made by the 'ort' strategy.
 contact.html | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 contact.html
$ git log --oneline --graph
*   36c97f4 Merge branch 'add-contact'
|\
| * a3d71b4 Add a contact page
* | d17f7fc Add an about page
|/
* d88add6 Add the home page
```

Read the first drawing. The history splits into two lines after `d88add6`. That
fork is what merge and rebase each handle differently.

Git created one new commit, `36c97f4`, that joins the two lines. Two things to
notice:

- Your commit `a3d71b4` **still has the same name**. Merging changed nothing
  that already existed; it only added one commit on top.
- The merge commit has **two parents**, which is how Git records that two lines
  of work joined here. Every ordinary commit has one.

`ort` is the name of the algorithm Git used to combine the files. `--no-edit`
accepts the default message instead of opening an editor.

## git rebase — the same situation, replayed

**What it does.** Takes the commits that are only on your branch. Applies their
changes one at a time on top of another branch.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
git switch -q -c add-contact
printf '<h1>Contact us</h1>\n' > contact.html
git add contact.html && git commit -q -m "Add a contact page"
git switch -q main
printf '<h1>About the shop</h1>\n' > about.html
git add about.html && git commit -q -m "Add an about page"
git switch add-contact
git log --oneline
git rebase main
git log --oneline --graph
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ git switch -q -c add-contact
$ printf '<h1>Contact us</h1>\n' > contact.html
$ git add contact.html && git commit -q -m "Add a contact page"
$ git switch -q main
$ printf '<h1>About the shop</h1>\n' > about.html
$ git add about.html && git commit -q -m "Add an about page"
$ git switch add-contact
Switched to branch 'add-contact'
$ git log --oneline
a3d71b4 Add a contact page
d88add6 Add the home page
$ git rebase main
Rebasing (1/1)
Successfully rebased and updated refs/heads/add-contact.
$ git log --oneline --graph
* cd4378d Add a contact page
* d17f7fc Add an about page
* d88add6 Add the home page
```

Compare the two `git log` outputs. Your commit was **`a3d71b4` before** and is
**`cd4378d` after**. Same message, same change, different commit.

Nothing was edited. A new commit was written on top of `main`. Your branch now
points at that one instead.

The history is a straight line. Merging into `main` is now a fast-forward, and
adds no merge commit at all. That straight line is what people mean by a "clean
history". It is the whole appeal of rebasing.

| Option | What it does |
| --- | --- |
| `git rebase main` | Replay your branch on top of `main` |
| `git rebase --abort` | Cancel and restore everything exactly as it was |
| `git rebase --continue` | Carry on after you have fixed a conflict |

:::tip
`git rebase --abort` is what makes rebasing far less frightening than it looks.
Whatever state you end up in, that puts it back.
:::

## git pull — fetch and combine in one step

**What it does.** Two commands in one. `git fetch` downloads new commits from the
server, then Git combines them into your branch. That second half is a choice,
and leaving it unset is why `git pull` surprises people.

Set the behaviour once, per machine, and stop thinking about it:

```bash
$ git config --global pull.rebase true
```

| Setting | What `git pull` then does |
| --- | --- |
| `pull.rebase true` | Replays your commits on top — keeps history linear |
| `pull.ff only` | Refuses unless it is a fast-forward, so you decide |
| `pull.rebase false` | Merges, creating a merge commit each time (the old default) |

:::tip
`pull.ff only` is the best setting while you are learning. It never does
anything clever behind your back. It stops and tells you the branches have
diverged, and you choose merge or rebase yourself.
:::

## Why it works — a commit knows the commit before it

Why can Git not simply *move* your commit onto the new base? Because a commit's
name is built from its contents. The commit before it is part of those contents.
Move it and the name has to change, so it is not the same commit any more.

Rebase therefore does the only thing possible. It takes the *change* your commit
made. Then it applies that to the new base and writes a new commit.

`git range-diff` compares two versions of a branch change by change. An `=`
means the change is identical:

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
git switch -q -c add-contact
printf '<h1>Contact us</h1>\n' > contact.html
git add contact.html && git commit -q -m "Add a contact page"
git switch -q main
printf '<h1>About the shop</h1>\n' > about.html
git add about.html && git commit -q -m "Add an about page"
git switch -q add-contact
git rebase main
git range-diff main add-contact@{1} add-contact
git cat-file -t add-contact@{1}
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ git switch -q -c add-contact
$ printf '<h1>Contact us</h1>\n' > contact.html
$ git add contact.html && git commit -q -m "Add a contact page"
$ git switch -q main
$ printf '<h1>About the shop</h1>\n' > about.html
$ git add about.html && git commit -q -m "Add an about page"
$ git switch -q add-contact
$ git rebase main
Rebasing (1/1)
Successfully rebased and updated refs/heads/add-contact.
$ git range-diff main add-contact@{1} add-contact
1:  a3d71b4 = 1:  cd4378d Add a contact page
$ git cat-file -t add-contact@{1}
commit
```

That `=` line is the whole mechanism. `a3d71b4` and `cd4378d` make the identical
change, and they are different commits.

`add-contact@{1}` is where your branch pointed before the rebase. Git still
answers for it with `commit`, so the old one was not deleted.

So "rebase rewrites history" does not mean your work changed. It means its
identity did. Every later commit names the one before it, so rewriting one
commit renames every commit after it.

## Side by side

| | `git merge` | `git rebase` |
| --- | --- | --- |
| New commits created | One merge commit | One per commit replayed |
| Existing commits | Untouched | All get new names |
| Shape of history | A fork that joins | A straight line |
| Safe on a branch others have pulled | Yes | **No** |
| Conflicts to fix | Once | Possibly once per replayed commit |
| Force-push needed afterwards | No | Yes, if you had already pushed |

Rebase while the branch is yours alone, to keep it up to date with `main`. Merge
when the work is finished and going in. On a three-commit branch merging
tomorrow, skip the rebase and just merge it.

:::warning
Never rebase a branch someone else has pulled. This is the one firm rule. They
are holding commits that no longer exist. Their next `git pull` creates a mess
somebody has to untangle by hand.
:::

## What this looks like when it breaks

**You rebased a branch you had already pushed.**

```bash
$ git push origin add-contact
To github.com:riverside/shop-site.git
 ! [rejected]        add-contact -> add-contact (non-fast-forward)
error: failed to push some refs to 'github.com:riverside/shop-site.git'
hint: Updates were rejected because the tip of your current branch is behind
hint: its remote counterpart. If you want to integrate the remote changes,
hint: use 'git pull' before pushing again.
```

:::warning
The hint is wrong for this situation. Following it merges the old commits back
in and leaves you with every commit twice. After a rebase you meant to do, the
right command is `git push --force-with-lease`.
:::

`--force-with-lease` refuses if somebody else has pushed to that branch since you
last fetched. Plain `--force` overwrites their work without asking. There is
almost never a good reason to use it.

**A rebase stopped halfway.**

```bash
$ git rebase main
Auto-merging index.html
CONFLICT (content): Merge conflict in index.html
error: could not apply 9c1f0a2... Add opening hours
Resolve all conflicts manually, mark them as resolved with
"git add/rm <conflicted_files>", then run "git rebase --continue".
You can instead skip this commit: run "git rebase --skip".
To abort and get back to the state before "git rebase", run "git rebase --abort".
Could not apply 9c1f0a2... Add opening hours
```

Nothing is broken. You are part-way through a rebase. Fix the file, `git add` it
and run `git rebase --continue` — or run `git rebase --abort` to undo the whole
thing. The next lesson covers resolving the conflict itself.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Rebasing a shared branch | Everyone who pulled it holds commits that no longer exist | Rebase before you share, merge after |
| `git pull` with no configured behaviour | It merges, quietly adding a merge commit every time | `git config --global pull.ff only` while learning |
| Treating `--force` as `--force-with-lease` | Plain `--force` destroys a colleague's commits without asking | Always `--force-with-lease` |
| Taking "ours" during a rebase | The labels are reversed — *ours* is the branch you replay **onto** | Read the conflict carefully; "ours" often throws away your own work |
| Rebasing a branch nobody will read | Risk and effort spent on a three-commit branch merging tomorrow | Merge it and move on |
| Following the push hint after a rebase | `git pull` merges the old commits back and you get everything twice | `git push --force-with-lease` |

## Practice

A colleague pushed a branch called `new-pricing`. You pulled it and added one
commit of your own. They then rebased `new-pricing` and force-pushed it. What
happens if you run `git pull` now?

A plain `git pull` fetches their rewritten branch and **merges** it into your
copy. Your copy still has the original commits. You end up with both the old and
the replayed version of every commit.

What you want is `git pull --rebase`, which replays only your own commit on top
of their new branch. Check what that is first with
`git log --oneline origin/new-pricing..new-pricing`. Whatever it lists exists
only on your machine.

:::keypoints
- Merge keeps every existing commit and adds one with two parents. Rebase writes new commits with new names.
- A fast-forward happens when your branch has no commits of its own, so there is nothing to combine.
- A commit's name includes the commit before it, which is why a replayed commit cannot keep its old name.
- Rebase while the branch is yours alone; merge when the work is finished and shared.
- Never rebase a branch someone else has pulled — their next `git pull` duplicates every commit.
- `--force-with-lease` refuses if somebody else pushed; plain `--force` overwrites their work silently.
:::
