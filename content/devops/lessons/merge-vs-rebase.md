---
title: Git merge vs rebase — commands with examples
description: git merge, git rebase and git pull explained side by side, each with a real example, so you can see what the history looks like after every one.
kind: lesson
track: devops
block: B · Git
order: 10
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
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

Sooner or later this happens: you work on a branch for two days, and meanwhile a
colleague adds things to `main`. Your branch is now out of date. `git merge` and
`git rebase` are the two ways to deal with it.

Each command below has a plain description and a real example, so you can see
exactly what the history looked like afterwards.

## The commands at a glance

| Command | What it does |
| --- | --- |
| `git merge <branch>` | Bring another branch into yours, keeping both histories |
| `git merge --no-ff <branch>` | Force a merge commit even when a fast-forward is possible |
| `git rebase <branch>` | Replay your commits on top of another branch |
| `git rebase --abort` | Cancel a rebase and put everything back |
| `git rebase -i <branch>` | Reorder, squash or reword commits while replaying |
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

The star on `D*` is the whole difference. Keep it in mind and nothing else here
is confusing.

## git merge — when only your branch moved

**What it does.** Brings another branch into the one you are on. If the branch
you are standing on has no commits of its own, there is nothing to combine, so
Git just moves the label forward. That is a **fast-forward**.

```bash
$ git switch -c add-contact
Switched to a new branch 'add-contact'
$ printf '<h1>Contact us</h1>\n' > contact.html
$ git add .
$ git commit -m "Add a contact page"
[add-contact b8eac9a] Add a contact page
 1 file changed, 1 insertion(+)
 create mode 100644 contact.html
$ git switch main
Switched to branch 'main'
$ git merge add-contact
Updating 7cc7af1..b8eac9a
Fast-forward
 contact.html | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 contact.html
$ git log --oneline --graph
* b8eac9a Add a contact page
* 7cc7af1 Add the opening hours line
* d88add6 Add the home page
```

No merge commit was created, no conflict was possible, and the history is a
straight line. This is why `git pull` is usually silent and instant — most of
the time it is a fast-forward.

**Tip.** Use `git merge --no-ff` if you want a merge commit anyway, so that the
branch is visible in the history as a group of related commits. Many teams
require this for exactly that reason.

## git merge — when both sides moved

Now the real situation. Your colleague adds an about page to `main` while you
add the contact page on your branch.

```bash
$ git log --oneline --graph --all
* b8eac9a Add a contact page
| * 4d724aa Add an about page
|/
* 7cc7af1 Add the opening hours line
* d88add6 Add the home page
```

Read that small drawing: the history splits into two lines after `7cc7af1`.
That fork is what merge and rebase each handle differently.

```bash
$ git merge add-contact --no-edit
Merge made by the 'ort' strategy.
 contact.html | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 contact.html
$ git log --oneline --graph
*   7960a18 Merge branch 'add-contact'
|\
| * b8eac9a Add a contact page
* | 4d724aa Add an about page
|/
* 7cc7af1 Add the opening hours line
* d88add6 Add the home page
```

Git created one new commit, `7960a18`, that joins the two lines. Two things to
notice:

- Your commit `b8eac9a` **still has the same name**. Merging changed nothing
  that already existed; it only added one commit on top.
- The merge commit has **two parents**, which is how Git records that two lines
  of work joined here. Every ordinary commit has one.

`ort` in the output is just the name of the algorithm Git used to combine the
files. `--no-edit` accepts the default message instead of opening an editor.

## git rebase — the same situation, replayed

**What it does.** Takes the commits that are only on your branch, and applies
their changes one at a time on top of another branch.

```bash
$ git switch add-contact
Switched to branch 'add-contact'
$ git log --oneline
b8eac9a Add a contact page
7cc7af1 Add the opening hours line
d88add6 Add the home page
$ git rebase main
Rebasing (1/1)
Successfully rebased and updated refs/heads/add-contact.
$ git log --oneline --graph
* 2381df0 Add a contact page
* 4d724aa Add an about page
* 7cc7af1 Add the opening hours line
* d88add6 Add the home page
```

Compare the two `git log` outputs carefully. Your commit was **`b8eac9a`
before** and is **`2381df0` after**. Same message, same change, different
commit. Nothing was edited — a new commit was written on top of `main`, and your
branch now points at that one instead.

The history is a straight line, so merging into `main` is now a fast-forward and
adds no merge commit at all:

```bash
$ git switch main
Switched to branch 'main'
$ git merge add-contact
Updating 4d724aa..2381df0
Fast-forward
 contact.html | 1 +
 1 file changed, 1 insertion(+)
$ git log --oneline --graph
* 2381df0 Add a contact page
* 4d724aa Add an about page
* 7cc7af1 Add the opening hours line
* d88add6 Add the home page
```

That straight line is what people mean by a "clean history", and it is the whole
appeal of rebasing.

| Option | What it does |
| --- | --- |
| `git rebase main` | Replay your branch on top of `main` |
| `git rebase --abort` | Cancel and restore everything exactly as it was |
| `git rebase --continue` | Carry on after you have fixed a conflict |
| `git rebase --skip` | Drop the commit Git is stuck on |
| `git rebase -i main` | Choose to squash, reorder or reword as you replay |

**Tip.** `git rebase --abort` is the command that makes rebasing far less
frightening than it looks. Whatever state you end up in, that puts it back.

## git pull — fetch and combine in one step

**What it does.** Two commands in one: `git fetch` downloads new commits from
the server, then Git combines them into your branch. That second half is a
choice, and leaving it unset is why `git pull` surprises people.

```bash
$ git pull
remote: Enumerating objects: 5, done.
remote: Counting objects: 100% (5/5), done.
remote: Total 3 (delta 1), reused 3 (delta 1), pack-reused 0
Unpacking objects: 100% (3/3), 324 bytes | 324.00 KiB/s, done.
From github.com:riverside/shop-site
   7cc7af1..4d724aa  main       -> origin/main
Updating 7cc7af1..4d724aa
Fast-forward
 about.html | 1 +
 1 file changed, 1 insertion(+)
```

Set the behaviour once, per machine, and stop thinking about it:

```bash
$ git config --global pull.rebase true
```

| Setting | What `git pull` then does |
| --- | --- |
| `pull.rebase true` | Replays your commits on top — keeps history linear |
| `pull.ff only` | Refuses unless it is a fast-forward, so you decide |
| `pull.rebase false` | Merges, creating a merge commit each time (the old default) |

**Tip.** `pull.ff only` is the best setting while you are learning. It never
does anything clever behind your back — it stops and tells you the branches have
diverged, and you then choose merge or rebase yourself.

## Why it works — a commit knows the commit before it

Why can Git not simply *move* your commit onto the new base? Because a commit's
name is built from its contents, and the commit before it is part of those
contents. Move it and the name has to change — so it is not the same commit any
more.

Rebase therefore does the only thing possible: it takes the *change* your commit
made, applies it to the new base, and writes a new commit. Here is that measured
on a real repository, before and after a rebase.

```python
import os, subprocess, tempfile

ENV = {**os.environ,
       "GIT_AUTHOR_DATE": "2026-03-01T09:00:00+0000",
       "GIT_COMMITTER_DATE": "2026-03-01T09:00:00+0000"}
CFG = ["git", "-c", "user.name=Ada Lovelace", "-c", "user.email=ada@example.com",
       "-c", "init.defaultBranch=main", "-c", "core.autocrlf=false"]

repo = tempfile.mkdtemp()

def git(*args):
    return subprocess.run(CFG + list(args), cwd=repo, env=ENV,
                          capture_output=True, text=True).stdout.strip()

def write(name, text):
    with open(os.path.join(repo, name), "w", newline="\n") as handle:
        handle.write(text)

git("init", "-q")                                   # a shared starting point
write("index.html", "<h1>Riverside Books</h1>\n")
git("add", ".")
git("commit", "-q", "-m", "Add the home page")

git("switch", "-q", "-c", "add-contact")            # your work
write("contact.html", "<h1>Contact us</h1>\n")
git("add", ".")
git("commit", "-q", "-m", "Add a contact page")

git("switch", "-q", "main")                         # a colleague's work
write("about.html", "<h1>About the shop</h1>\n")
git("add", ".")
git("commit", "-q", "-m", "Add an about page")
git("switch", "-q", "add-contact")

name_before = git("rev-parse", "HEAD")
parent_before = git("rev-parse", "HEAD~1")
change_before = git("show", "HEAD", "--format=", "--patch")

git("rebase", "main")

print("message after the rebase:", git("log", "-1", "--format=%s"))
print()
print("the commit before it changed: ", parent_before != git("rev-parse", "HEAD~1"))
print("so the commit name changed:   ", name_before != git("rev-parse", "HEAD"))
print("but the change it makes is identical:",
      change_before == git("show", "HEAD", "--format=", "--patch"))
print()
print("the old commit is still in the repository:",
      git("cat-file", "-t", name_before) == "commit")
```

```output
message after the rebase: Add a contact page

the commit before it changed:  True
so the commit name changed:    True
but the change it makes is identical: True

the old commit is still in the repository: True
```

The change is identical and the name is different. That is what "rebase rewrites
history" really means — not that your work changed, but that its identity did.
And because every later commit names the one before it, rewriting one commit
renames every commit after it too.

## Side by side

| | `git merge` | `git rebase` |
| --- | --- | --- |
| New commits created | One merge commit | One per commit replayed |
| Existing commits | Untouched | All get new names |
| Shape of history | A fork that joins | A straight line |
| Records when the work was combined | Yes | No, the original dates are kept |
| Safe on a branch others have pulled | Yes | **No** |
| Conflicts to fix | Once | Possibly once per replayed commit |
| Force-push needed afterwards | No | Yes, if you had already pushed |

## Which to use

**While the branch is yours alone, rebase onto `main` to stay up to date.** The
branch stays short and readable, and the final merge is trivial.

**When the work is finished, merge it into `main`.** The merge commit records
when it was integrated, which is genuinely useful when something breaks later and
you are reading the history to find out what changed and when.

**Never rebase a branch someone else has pulled.** This is the one firm rule.
They are holding commits that no longer exist, and their next `git pull` creates
a mess somebody has to untangle by hand.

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

**The hint is wrong for this situation.** Following it merges the old commits
back in and leaves you with every commit twice. After a rebase you meant to do,
the right command is:

```bash
$ git push --force-with-lease origin add-contact
```

`--force-with-lease` refuses if somebody else has pushed to that branch since you
last fetched. Plain `--force` overwrites their work without asking, so there is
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

**The two branches have nothing in common.**

```bash
$ git merge other-project
fatal: refusing to merge unrelated histories
```

They share no commit at all, usually because one repository was created
separately. `--allow-unrelated-histories` overrides it, but check first that you
really do mean to join two unrelated projects.

## Troubleshooting

| Symptom | Likely cause | Command that confirms it |
| --- | --- | --- |
| `! [rejected] (non-fast-forward)` | You rewrote history you had pushed | `git log --oneline origin/<branch>..<branch>` |
| Every commit appears twice | You merged after someone else rebased | `git log --oneline --graph` shows two parallel lines |
| The same conflict keeps returning | Each replayed commit touches that file | `git rebase --show-current-patch` |
| `there is already a rebase-merge directory` | An earlier rebase was never finished | `git status` says "rebase in progress" |
| The merge created no merge commit | It was a fast-forward | `git merge --no-ff` forces one |
| A change vanished after a rebase | A conflict was resolved by dropping it | `git range-diff @{1}...HEAD` |
| `refusing to merge unrelated histories` | The branches share no common commit | `git merge-base <branch> main` prints nothing |

## Common mistakes

**Rebasing a shared branch.** Everyone who pulled it now holds commits that no
longer exist. Rebase before you share; merge after.

**Running `git pull` without deciding what it should do.** By default it merges,
quietly adding a merge commit every time. Set `pull.rebase` or `pull.ff` once and
the surprise goes away.

**Treating `--force` and `--force-with-lease` as the same thing.** The first can
silently destroy a colleague's commits. The second checks first.

**Taking "ours" during a rebase.** The labels are reversed from what you expect:
in a rebase, *ours* is the branch you are replaying onto and *theirs* is your own
commit. Taking "ours" often throws away your own work.

**Rebasing a branch nobody will ever read.** Rewriting history costs time and
carries risk. A three-commit branch being merged tomorrow needs neither.

## Practice

A colleague pushed a branch called `new-pricing`. You pulled it and added one
commit of your own. They then tell you they rebased `new-pricing` and
force-pushed it. What happens if you run `git pull` now?

A plain `git pull` fetches their rewritten branch and **merges** it into your
copy. Your copy still has the original commits, so you end up with both the old
and the replayed version of every commit, joined by a merge commit — the
duplicated history described above.

What you want is `git pull --rebase`, which replays only your own commit on top
of their new branch. If your commit is not worth keeping,
`git reset --hard origin/new-pricing` adopts their version outright. Check which
situation you are in first with
`git log --oneline origin/new-pricing..new-pricing` — whatever that lists is the
work that exists only on your machine.
