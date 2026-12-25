---
title: The pull request flow — Git commands with examples
description: clone, remote, push, fetch and pull explained with real examples, plus the branch-review-merge routine that nearly every software team runs on.
kind: lesson
track: devops
block: B · Git
order: 13
runtime: git
version: git 2.47
tested: yes
reviewed: 2026-12-25
answer: The routine is: branch off main, commit your work, push the branch, open a pull request, get it reviewed, then merge it and delete the branch. git fetch downloads new commits without touching your files, git pull downloads and combines them, and git push sends yours.
faq:
  - question: What is the difference between git fetch and git pull?
    answer: Fetch downloads new commits and updates your origin/main pointer, but leaves your own branch and files completely alone. Pull does a fetch and then merges or rebases those commits into your branch. Fetch is always safe to run.
  - question: What does the -u in git push -u origin branch do?
    answer: It links your local branch to the one on the server, so afterwards plain git push and git pull know where to go without being told. You only need it the first time you push a new branch.
  - question: What is origin?
    answer: Just a nickname for the server address, created for you by git clone. Nothing about it is special, and a repository can have several remotes with different names, which is how working with a fork is set up.
  - question: Why does my branch say it is ahead by 2 and behind by 1?
    answer: Because you have two commits the server does not have, and it has one you do not. Your copy of origin/main is only as fresh as your last fetch, so run git fetch before trusting those numbers.
  - question: Should I merge or rebase before opening a pull request?
    answer: Rebase onto the latest main while the branch is still only yours, so the reviewer reads a tidy branch that applies cleanly. Once a reviewer has pulled your branch, stop rebasing it and merge main into it instead.
---

Almost every software team works the same way. Nobody commits straight to
`main`. You branch, you push, someone reviews it, and then it gets merged. The
request to merge is called a **pull request** on GitHub and a **merge request**
on GitLab. They are the same thing.

Every session below was really run. In them `origin` is a folder next to the
project, not a web address. The examples therefore need no network.

A remote is just another repository. Everything else behaves as it does against
a real server. The output names a path where yours names a URL.

On this page you will learn how to:

- run the nine-step routine every team uses, including the two steps people skip
- link a branch to the server once, so `push` and `pull` need no arguments
- read "ahead", "behind" and "diverged", and why they can be a day out of date
- open a pull request that gets a real review rather than a rubber stamp

:::syntax
```bash
git switch -c <branch>
git push -u origin <branch>     # -u links the two, once
git push                        # every time after that
```

`-u` is needed the first time only. `git fetch` looks; `git pull` changes things.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `git clone <url>` | Copy a repository from a server onto your machine |
| `git remote -v` | Show the server addresses this repository knows |
| `git remote add origin <url>` | Point an existing local repository at a server |
| `git switch -c <branch>` | Start a branch for your work |
| `git push -u origin <branch>` | Send the branch and link it to the server |
| `git fetch` | Download new commits, change nothing of yours |
| `git status` | Say how far ahead or behind your branch is |
| `git pull` | Fetch, then combine the new commits into your branch |
| `git push` | Send your new commits |
| `git branch -vv` | Show which server branch each local branch tracks |
| `git branch -d <branch>` | Delete the local branch once it is merged |

## The routine, start to finish

```text
  1  git switch main && git pull        get up to date first
  2  git switch -c add-contact          branch for this piece of work
  3  ...edit, git add, git commit...    as many commits as you like
  4  git push -u origin add-contact     send the branch up
  5  open a pull request                on the website
  6  ...review comments, more commits, git push...
  7  merge the pull request             usually a button on the website
  8  git switch main && git pull        bring the merge down
  9  git branch -d add-contact          tidy up
```

:::warning
Steps 1 and 8 are the ones people skip. Skipping them is what produces branches
built on week-old code.
:::

## git clone and git push -u — get a copy, send a branch

**What it does.** `git clone` downloads a full copy of the repository. It also
sets up `origin`, pointing back at where the copy came from.

`git push -u` then uploads your branch and links the two together. Later
`git push` and `git pull` need no arguments.

```git
# origin.git stands in for the server, with one commit already on it
git init -q --bare origin.git
git init -q seed && cd seed
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
git remote add origin ../origin.git
git push -q -u origin main
cd ..
rm -r -f seed
git clone origin.git shop-site
cd shop-site
git remote -v
git branch -a
git switch -c add-contact
printf '<h1>Contact us</h1>\n' > contact.html
git add contact.html && git commit -m "Add a contact page"
git push -u origin add-contact
git branch -vv
```

```output
$ git init -q --bare origin.git
$ git init -q seed && cd seed
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ git remote add origin ../origin.git
$ git push -q -u origin main
$ cd ..
$ rm -r -f seed
$ git clone origin.git shop-site
Cloning into 'shop-site'...
done.
$ cd shop-site
$ git remote -v
origin	/home/ada/origin.git (fetch)
origin	/home/ada/origin.git (push)
$ git branch -a
* main
  remotes/origin/HEAD -> origin/main
  remotes/origin/main
$ git switch -c add-contact
Switched to a new branch 'add-contact'
$ printf '<h1>Contact us</h1>\n' > contact.html
$ git add contact.html && git commit -m "Add a contact page"
[add-contact a3d71b4] Add a contact page
 1 file changed, 1 insertion(+)
 create mode 100644 contact.html
$ git push -u origin add-contact
branch 'add-contact' set up to track 'origin/add-contact'.
To /home/ada/origin.git
 * [new branch]      add-contact -> add-contact
$ git branch -vv
* add-contact a3d71b4 [origin/add-contact] Add a contact page
  main        d88add6 [origin/main] Add the home page
```

The clone created `origin` for you, and `git branch -a` shows what came with
it. `remotes/origin/main` is Git's **record of where the server was** when you
last looked. That distinction matters in a moment.

After `-u`, `git branch -vv` shows the link in square brackets. Without it, plain
`git push` does not know where to send anything. That causes a very common
message:

```bash
$ git push
fatal: The current branch add-contact has no upstream branch.
To push the current branch and set the remote as upstream, use

    git push --set-upstream origin add-contact
```

It is telling you to add the `-u`. You only need it the first time.

:::note
A clone is a complete repository, not a checkout. All the history is on your
machine, which is why `git log` works with no network at all.
:::

## git fetch and git pull — look, then combine

**What it does.** `git fetch` downloads new commits and updates your
`origin/main` pointer. **It does not change your branch or any of your files.**
`git pull` is a fetch followed by a merge or a rebase into your current branch.

Here a colleague pushes an about page to `main` while you work on your branch:

```git
# origin.git stands in for the server; colleague is a second clone of it
git init -q --bare origin.git
git init -q seed && cd seed
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
git remote add origin ../origin.git
git push -q -u origin main
cd ..
rm -r -f seed
git clone -q origin.git shop-site
git clone -q origin.git colleague
cd shop-site
git switch -q -c add-contact
printf '<h1>Contact us</h1>\n' > contact.html
git add contact.html && git commit -q -m "Add a contact page"
git push -q -u origin add-contact
cd ../colleague
printf '<h1>About the shop</h1>\n' > about.html
git add about.html && git commit -q -m "Add an about page"
git push -q origin main
cd ../shop-site
git fetch
git status
git log --oneline --all --graph
git switch main
git pull
git log --oneline
```

```output
$ git init -q --bare origin.git
$ git init -q seed && cd seed
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ git remote add origin ../origin.git
$ git push -q -u origin main
$ cd ..
$ rm -r -f seed
$ git clone -q origin.git shop-site
$ git clone -q origin.git colleague
$ cd shop-site
$ git switch -q -c add-contact
$ printf '<h1>Contact us</h1>\n' > contact.html
$ git add contact.html && git commit -q -m "Add a contact page"
$ git push -q -u origin add-contact
$ cd ../colleague
$ printf '<h1>About the shop</h1>\n' > about.html
$ git add about.html && git commit -q -m "Add an about page"
$ git push -q origin main
$ cd ../shop-site
$ git fetch
From /home/ada/origin
   d88add6..d17f7fc  main       -> origin/main
$ git status
On branch add-contact
Your branch is up to date with 'origin/add-contact'.

nothing to commit, working tree clean
$ git log --oneline --all --graph
* a3d71b4 Add a contact page
| * d17f7fc Add an about page
|/
* d88add6 Add the home page
$ git switch main
Your branch is behind 'origin/main' by 1 commit, and can be fast-forwarded.
  (use "git pull" to update your local branch)
Switched to branch 'main'
$ git pull
Updating d88add6..d17f7fc
Fast-forward
 about.html | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 about.html
$ git log --oneline
d17f7fc Add an about page
d88add6 Add the home page
```

Read that carefully. `git fetch` reported a change to `origin/main`. Then
`git status` still said your branch was clean and up to date, because fetching
changed nothing of yours. The graph shows the fork: their commit on one line,
yours on the other.

Git also told you the situation when you switched branches. It knew you were
"behind by 1 commit" because the earlier fetch had downloaded the facts.

Set what the second half of a pull should do, once:

```bash
$ git config --global pull.rebase true
```

| Setting | What `git pull` does |
| --- | --- |
| `pull.rebase true` | Replays your commits on top, keeping history linear |
| `pull.ff only` | Refuses unless it is a fast-forward, so you choose |
| `pull.rebase false` | Merges, adding a merge commit each time |

:::tip
When someone says "pull the latest", `git fetch` first is almost always the
better move. You see what arrived before deciding what to do with it.
:::

## Reading "ahead" and "behind"

`git status` describes your branch relative to the server branch it tracks.

```text
  Your branch is ahead of 'origin/main' by 2 commits
      you have 2 commits the server does not       -> git push

  Your branch is behind 'origin/main' by 1 commit
      the server has 1 commit you do not           -> git pull

  Your branch and 'origin/main' have diverged,
  and have 2 and 1 different commits each
      both are true                                -> pull, then push
```

## Opening the pull request

The pull request itself lives on the website, not in Git. You push a branch and
then ask for it to be merged, usually with a button. GitHub's own `gh pr create`
does the same from a terminal, if you install it.

What makes a pull request easy to review is almost entirely in your hands:

| Habit | Why it works |
| --- | --- |
| Keep it small | A 40-line change gets a real review; a 2,000-line change gets "looks good to me" |
| One idea per branch | A typo fixed in passing belongs in a second pull request |
| Say what **and why** in the description | The diff already shows what changed; only you can explain why |
| Review your own diff first | You will find the stray debug line before anyone else does |

## Review comments, the merge, and tidying up

To answer a review comment, commit again and push. The pull request updates
itself. After the merge, bring it down and delete the branch:

```git
# the same two clones, with add-contact already pushed
git init -q --bare origin.git
git init -q seed && cd seed
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
git remote add origin ../origin.git
git push -q -u origin main
cd ..
rm -r -f seed
git clone -q origin.git shop-site
git clone -q origin.git colleague
cd shop-site
git switch -q -c add-contact
printf '<h1>Contact us</h1>\n' > contact.html
git add contact.html && git commit -q -m "Add a contact page"
git push -q -u origin add-contact
printf '<p>42 River Street</p>\n' >> contact.html
git commit -q -am "Add the shop address"
git push
cd ../colleague
git fetch -q
git merge --no-edit origin/add-contact
git push -q origin main
git push -q origin --delete add-contact
cd ../shop-site
git switch main
git pull
git branch -d add-contact
git fetch --prune
git branch -a
```

```output
$ git init -q --bare origin.git
$ git init -q seed && cd seed
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ git remote add origin ../origin.git
$ git push -q -u origin main
$ cd ..
$ rm -r -f seed
$ git clone -q origin.git shop-site
$ git clone -q origin.git colleague
$ cd shop-site
$ git switch -q -c add-contact
$ printf '<h1>Contact us</h1>\n' > contact.html
$ git add contact.html && git commit -q -m "Add a contact page"
$ git push -q -u origin add-contact
$ printf '<p>42 River Street</p>\n' >> contact.html
$ git commit -q -am "Add the shop address"
$ git push
To /home/ada/origin.git
   a3d71b4..b12da35  add-contact -> add-contact
$ cd ../colleague
$ git fetch -q
$ git merge --no-edit origin/add-contact
Updating d88add6..b12da35
Fast-forward
 contact.html | 2 ++
 1 file changed, 2 insertions(+)
 create mode 100644 contact.html
$ git push -q origin main
$ git push -q origin --delete add-contact
$ cd ../shop-site
$ git switch main
Your branch is up to date with 'origin/main'.
Switched to branch 'main'
$ git pull
From /home/ada/origin
   d88add6..b12da35  main       -> origin/main
Updating d88add6..b12da35
Fast-forward
 contact.html | 2 ++
 1 file changed, 2 insertions(+)
 create mode 100644 contact.html
$ git branch -d add-contact
Deleted branch add-contact (was b12da35).
$ git fetch --prune
From /home/ada/origin
 - [deleted]         (none)     -> origin/add-contact
$ git branch -a
* main
  remotes/origin/HEAD -> origin/main
  remotes/origin/main
```

The second `git push` took no `-u` and no branch name, because the tracking link
already exists.

The merge here is done from the second clone. That is what the website's merge
button does on the server.

Afterwards `git branch -d` deleted your local branch. Then `git fetch --prune`
deleted your copy of the server branch that no longer exists. Without `--prune`,
`git branch -a` keeps listing branches that were merged months ago.

:::warning
Do not force-push once a reviewer is looking at the branch. Rewriting the commits
they have already read loses their place and can hide their comments. Rebase
before review, not during it.
:::

## Why it works — your repository has two sets of branches

A branch name can mean something in **three** places, not two. Understanding that
removes most of the mystery around fetch, pull and "ahead by 2".

| Name | What it is | Changed by |
| --- | --- | --- |
| `main` | Your local branch | Your commits, merges and resets |
| `origin/main` | Your **record** of where the server was | `git fetch` and `git pull` only |
| `main` on the server | The actual server branch | Anyone's push |

`origin/main` is a cached note, not a live link. Here is what that means. Watch
the two `git status -sb` lines either side of the colleague's push:

```git
# origin.git stands in for the server; colleague is a second clone of it
git init -q --bare origin.git
git init -q seed && cd seed
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
git remote add origin ../origin.git
git push -q -u origin main
cd ..
rm -r -f seed
git clone -q origin.git shop-site
git clone -q origin.git colleague
cd shop-site
printf '<h1>Contact us</h1>\n' > contact.html
git add contact.html && git commit -q -m "Add a contact page"
git status -sb
cd ../colleague
printf '<h1>About the shop</h1>\n' > about.html
git add about.html && git commit -q -m "Add an about page"
git push -q origin main
cd ../shop-site
git status -sb
git fetch -q
git status -sb
git rev-list --left-right --count main...origin/main
```

```output
$ git init -q --bare origin.git
$ git init -q seed && cd seed
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ git remote add origin ../origin.git
$ git push -q -u origin main
$ cd ..
$ rm -r -f seed
$ git clone -q origin.git shop-site
$ git clone -q origin.git colleague
$ cd shop-site
$ printf '<h1>Contact us</h1>\n' > contact.html
$ git add contact.html && git commit -q -m "Add a contact page"
$ git status -sb
## main...origin/main [ahead 1]
$ cd ../colleague
$ printf '<h1>About the shop</h1>\n' > about.html
$ git add about.html && git commit -q -m "Add an about page"
$ git push -q origin main
$ cd ../shop-site
$ git status -sb
## main...origin/main [ahead 1]
$ git fetch -q
$ git status -sb
## main...origin/main [ahead 1, behind 1]
$ git rev-list --left-right --count main...origin/main
1	1
```

Those two lines are identical. **The server changed and nothing in your
repository did.** So Git reported the same thing both times. It was not wrong.
It was telling you the truth about the last information it had.

Only after `git fetch` does the answer become `[ahead 1, behind 1]`. The
`git rev-list` line shows where those numbers come from. Each side has one
commit the other does not.

That is the whole reason `git fetch` exists as a separate command. Being "up to
date" is a fact about your last fetch, not about the server.

## What this looks like when it breaks

**Someone pushed to your branch while you were working.**

```bash
$ git push
To /home/ada/origin.git
 ! [rejected]        add-contact -> add-contact (fetch first)
error: failed to push some refs to '/home/ada/origin.git'
hint: Updates were rejected because the remote contains work that you do
hint: not have locally. This is usually caused by another repository pushing
hint: to the same ref.
```

Here `git pull` really is the right answer. The server has commits you want.

**You cannot authenticate.**

```bash
$ git push
git@github.com: Permission denied (publickey).
fatal: Could not read from remote repository.

Please make sure you have the correct access rights
and the repository exists.
```

This is an SSH key problem, not a Git problem. `ssh -T git@github.com` tests the
key on its own, which tells you which half to fix.

**The merge button is greyed out.** The branch is usually out of date, or a check
is failing. Update it:

```bash
$ git switch add-contact
$ git fetch
$ git rebase origin/main
$ git push --force-with-lease
```

:::warning
Use `--force-with-lease`, never plain `--force`. It refuses if someone else
pushed to the branch since your last fetch.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Branching from a stale `main` | The pull request shows other people's changes and the reviewer cannot tell what is yours | `git switch main && git pull` first, every time |
| One enormous pull request | It gets approved without being read, and is hard to revert | Several small ones, one idea per branch |
| Force-pushing during review | Comments are hidden and the reviewer loses their place | Rebase **before** review, add commits during it |
| Confusing `origin/main` with `main` | You trust a cached note as if it were live | Only `fetch` and `pull` update `origin/main` |
| Never deleting merged branches | `git branch -a` lists dozens and nobody knows which are live | `git branch -d` plus `git fetch --prune` |
| Pushing with no `-u` | `fatal: The current branch has no upstream branch` | `git push -u origin <branch>` once |

## Practice

You are on `add-contact` and `git status` says "Your branch is up to date with
'origin/add-contact'". A colleague tells you they pushed a fix to that same
branch ten minutes ago. Who is right?

Both of you. `git status` compares your branch with your *local copy* of
`origin/add-contact`. That copy was last updated when you fetched. Their push
changed the server, not your repository.

Run `git fetch` and look again. The status will then say you are behind by one
commit. This is why `git fetch` is worth running before any statement about being
up to date. It costs nothing, changes none of your work, and turns a stale answer
into a current one.

:::keypoints
- Always `git switch main && git pull` before branching, and again after the merge.
- A clone is a complete repository, which is why `git log` works with no network.
- `origin/main` is your **note** about the server, updated only by `fetch` and `pull`. Nothing local changes it.
- "Up to date" is a statement about your last fetch, not about the server.
- `git fetch` changes none of your work, so it is always safe to run first.
- Small pull requests get reviewed; large ones get approved. Rebase before review, add commits during it.
:::
