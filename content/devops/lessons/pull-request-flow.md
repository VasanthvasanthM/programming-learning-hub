---
title: The pull request flow — Git commands with examples
description: clone, remote, push, fetch and pull explained with real examples, plus the branch-review-merge routine that nearly every software team runs on.
kind: lesson
track: devops
block: B · Git
order: 13
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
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

Almost every software team works the same way: nobody commits straight to
`main`. You branch, you push, someone reviews it, and then it gets merged. The
request to merge is called a **pull request** on GitHub and a **merge request**
on GitLab; they are the same thing.

This page walks that routine with real examples. In them, `origin` is a folder
next to the project rather than a web address, so that the examples can run with
no network. Everything else behaves exactly as it does against a real server.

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
  5  open a pull request                on the website, or with gh pr create
  6  ...review comments, more commits, git push...
  7  merge the pull request             usually a button on the website
  8  git switch main && git pull        bring the merge down
  9  git branch -d add-contact          tidy up
```

:::warning
Steps 1 and 8 are the ones people skip, and skipping them is what produces
branches built on week-old code.
:::

## git clone — get a copy

**What it does.** Downloads a full copy of the repository, creates a folder for
it, and sets up `origin` pointing back at where it came from. You run it once
per project.

```bash
$ git clone origin.git shop-site
Cloning into 'shop-site'...
done.
$ cd shop-site
```

With a real server the address is a URL, and the output shows the download
progress:

```bash
$ git clone git@github.com:riverside/shop-site.git
Cloning into 'shop-site'...
remote: Enumerating objects: 128, done.
remote: Counting objects: 100% (128/128), done.
remote: Compressing objects: 100% (74/74), done.
remote: Total 128 (delta 51), reused 118 (delta 46), pack-reused 0
Receiving objects: 100% (128/128), 24.17 KiB | 1.51 MiB/s, done.
Resolving deltas: 100% (51/51), done.
```

:::note
A clone is a complete repository, not a checkout. All the history is on your
machine, which is why `git log` works with no network at all.
:::

## git remote — see where the server is

**What it does.** Lists the nicknames your repository has for server addresses.
`git clone` creates one called `origin` for you.

```bash
$ git remote
origin
$ git remote -v
origin	/home/ada/origin.git (fetch)
origin	/home/ada/origin.git (push)
$ git branch -a
* main
  remotes/origin/HEAD -> origin/main
  remotes/origin/main
```

There is nothing magic about the name `origin` — it is a nickname you could
change. The `remotes/origin/main` entry is Git's **record of where the server
was last time you checked**. That distinction matters in a moment.

| Command | What it does |
| --- | --- |
| `git remote -v` | List remotes with their addresses |
| `git remote add <name> <url>` | Add another one, such as `upstream` for a fork |
| `git remote set-url origin <url>` | Change where `origin` points |
| `git remote show origin` | Ask the server what branches it has |

## git push -u — send your branch

**What it does.** Uploads your branch to the server. The `-u` also links the two
together, so that later `git push` and `git pull` need no arguments.

```bash
$ git switch -c add-contact
Switched to a new branch 'add-contact'
$ printf '<h1>Contact us</h1>\n' > contact.html
$ git add .
$ git commit -m "Add a contact page"
[add-contact b8eac9a] Add a contact page
 1 file changed, 1 insertion(+)
 create mode 100644 contact.html
$ git push -u origin add-contact
branch 'add-contact' set up to track 'origin/add-contact'
To /home/ada/origin.git
 * [new branch]      add-contact -> add-contact
```

Now the link exists, and `git branch -vv` shows it:

```bash
$ git branch -vv
* add-contact b8eac9a [origin/add-contact] Add a contact page
  main        7cc7af1 [origin/main] Add the opening hours line
```

The name in square brackets is the branch on the server that this local branch
tracks. Without it, plain `git push` does not know where to send anything —
which is the cause of this very common message:

```bash
$ git push
fatal: The current branch add-contact has no upstream branch.
To push the current branch and set the remote as upstream, use

    git push --set-upstream origin add-contact
```

It is telling you to add the `-u`. You only need it the first time.

## git fetch — look without touching

**What it does.** Downloads new commits from the server and updates your
`origin/main` pointer. **It does not change your branch or any of your files**,
which makes it the safest way to find out what has happened.

A colleague has pushed an about page to `main` in the meantime:

```bash
$ git fetch
From /home/ada/origin
   7cc7af1..9efc9fa  main       -> origin/main
$ git status
On branch add-contact
Your branch is up to date with 'origin/add-contact'.

nothing to commit, working tree clean
$ git log --oneline --all --graph
* b8eac9a Add a contact page
| * 9efc9fa Add an about page
|/
* 7cc7af1 Add the opening hours line
* d88add6 Add the home page
```

Read that carefully. `git fetch` reported a change to `origin/main`, and
`git status` still says your branch is clean and up to date — because fetching
genuinely changed nothing of yours. The graph now shows the fork: their commit
on one line, yours on the other.

:::tip
When someone says "pull the latest", `git fetch` first is almost always the
better move. You see what arrived before deciding what to do with it.
:::

## git pull — fetch and combine

**What it does.** A `git fetch` followed by a merge or a rebase into your
current branch.

```bash
$ git switch main
Your branch is behind 'origin/main' by 1 commit, and can be fast-forwarded.
  (use "git pull" to update your local branch)
Switched to branch 'main'
$ git pull
Updating 7cc7af1..9efc9fa
Fast-forward
 about.html | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 about.html
$ git log --oneline
9efc9fa Add an about page
7cc7af1 Add the opening hours line
d88add6 Add the home page
```

Notice Git told you the situation when you switched branches — "behind by 1
commit, and can be fast-forwarded" — because the earlier fetch had already
downloaded the facts.

Set what the second half of a pull should do, once:

```bash
$ git config --global pull.rebase true
```

| Setting | What `git pull` does |
| --- | --- |
| `pull.rebase true` | Replays your commits on top, keeping history linear |
| `pull.ff only` | Refuses unless it is a fast-forward, so you choose |
| `pull.rebase false` | Merges, adding a merge commit each time |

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

:::warning
Those numbers are measured against your *local copy* of `origin/main`, which is
only as fresh as your last `git fetch`. If you have not fetched for a day, "up
to date" means "up to date as of yesterday".
:::

## Opening the pull request

The pull request itself lives on the website, not in Git. You push a branch and
then ask for it to be merged. From the command line, GitHub's own tool does it:

```bash
$ gh pr create --title "Add a contact page" --body "Adds contact.html with the shop address."
Creating pull request for add-contact into main in riverside/shop-site

https://github.com/riverside/shop-site/pull/42
$ gh pr status
Current branch
  #42  Add a contact page [add-contact]
   - Checks passing - Review required
```

What makes a pull request easy to review is almost entirely in your hands:

| Habit | Why it works |
| --- | --- |
| Keep it small | A 40-line change gets a real review; a 2,000-line change gets "looks good to me" |
| One idea per branch | A typo fixed in passing belongs in a second pull request |
| Say what **and why** in the description | The diff already shows what changed; only you can explain why |
| Review your own diff first | You will find the stray debug line before anyone else does |

## Responding to review comments

Just commit more and push again — the pull request updates itself.

```bash
$ printf '<p>42 River Street</p>\n' >> contact.html
$ git commit -am "Add the shop address"
[add-contact 4a1c7f2] Add the shop address
 1 file changed, 1 insertion(+)
$ git push
To /home/ada/origin.git
   b8eac9a..4a1c7f2  add-contact -> add-contact
```

No `-u` this time, and no branch name needed, because the tracking link already
exists.

:::warning
Do not force-push once a reviewer is looking at the branch. Rewriting the
commits they have already read loses their place and can hide their comments.
Rebase before review, not during it.
:::

## After the merge, tidy up

```bash
$ git switch main
$ git pull
$ git branch -d add-contact
Deleted branch add-contact (was 4a1c7f2).
$ git fetch --prune
```

`--prune` deletes your local copies of server branches that no longer exist, so
`git branch -a` stops listing branches that were merged and removed months ago.

## Why it works — your repository has two sets of branches

The confusing part of working with a server is that there are **three** places a
branch name can mean something, not two. Understanding that removes most of the
mystery around fetch, pull and "ahead by 2".

| Name | What it is | Changed by |
| --- | --- | --- |
| `main` | Your local branch | Your commits, merges and resets |
| `origin/main` | Your **record** of where the server was | `git fetch` and `git pull` only |
| `main` on the server | The actual server branch | Anyone's push |

`origin/main` is a cached note, not a live link. Here is what that means for the
"ahead and behind" numbers, worked out the way Git works them out — by counting
commits each side has that the other does not:

```python
# Commit history as a chain, exactly as Git stores it.
parent = {
    "d88add6": None,
    "7cc7af1": "d88add6",
    "9efc9fa": "7cc7af1",      # a colleague's commit, on the server
    "b8eac9a": "7cc7af1",      # your commit, on your branch
    "4a1c7f2": "b8eac9a",      # your second commit
}

def history(commit):
    """Every commit reachable from here, the way git log walks back."""
    seen, at = set(), commit
    while at is not None:
        seen.add(at)
        at = parent[at]
    return seen

def compare(mine, theirs):
    """git status counts commits each side has that the other does not."""
    ahead = history(mine) - history(theirs)
    behind = history(theirs) - history(mine)
    return len(ahead), len(behind)

cases = [
    ("before anyone pushed",      "b8eac9a", "7cc7af1"),
    ("after they pushed, before you fetched", "b8eac9a", "7cc7af1"),
    ("after you fetched",         "b8eac9a", "9efc9fa"),
    ("after your second commit",  "4a1c7f2", "9efc9fa"),
]

print(f"{'situation':40} {'ahead':>5} {'behind':>7}   git status says")
print("-" * 86)
for label, mine, origin_main in cases:
    ahead, behind = compare(mine, origin_main)
    if ahead and behind:
        says = f"diverged, {ahead} and {behind} different commits"
    elif ahead:
        says = f"ahead by {ahead}"
    elif behind:
        says = f"behind by {behind}"
    else:
        says = "up to date"
    print(f"{label:40} {ahead:>5} {behind:>7}   {says}")
```

```output
situation                                ahead  behind   git status says
--------------------------------------------------------------------------------------
before anyone pushed                         1       0   ahead by 1
after they pushed, before you fetched        1       0   ahead by 1
after you fetched                            1       1   diverged, 1 and 1 different commits
after your second commit                     2       1   diverged, 2 and 1 different commits
```

Look at rows one and two. **The server changed and nothing in your repository
did**, so Git reported exactly the same thing both times. It was not wrong — it
was telling you the truth about the last information it had. That is the whole
reason `git fetch` exists as a separate command, and why "up to date" is a
statement about your last fetch rather than about the server.

## What this looks like when it breaks

**You pushed a branch with no tracking link.**

```bash
$ git push
fatal: The current branch add-contact has no upstream branch.
To push the current branch and set the remote as upstream, use

    git push --set-upstream origin add-contact
```

Copy the command it gives you. That is all it wants.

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

Here `git pull` really is the right answer: the server has commits you want.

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

**The merge button is greyed out.** The branch is usually out of date, or a
check is failing. Update it:

```bash
$ git switch add-contact
$ git fetch
$ git rebase origin/main
$ git push --force-with-lease
```

:::warning
Use `--force-with-lease`, never plain `--force`: it refuses if someone else
pushed to the branch since your last fetch.
:::

## Troubleshooting

| Symptom | Likely cause | Command that confirms it |
| --- | --- | --- |
| `no upstream branch` | The branch was never pushed with `-u` | `git branch -vv` shows no bracket |
| `! [rejected] (fetch first)` | The server has commits you lack | `git fetch && git status` |
| `! [rejected] (non-fast-forward)` | You rewrote pushed history | `git log --oneline origin/<branch>..<branch>` |
| `Permission denied (publickey)` | SSH key not set up for this account | `ssh -T git@github.com` |
| "up to date" but a colleague disagrees | You have not fetched recently | `git fetch` then look again |
| `git branch -a` lists deleted branches | Stale remote-tracking refs | `git fetch --prune` |
| The pull request shows unrelated files | The branch started from stale `main` | `git log --oneline main..HEAD` |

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
`origin/add-contact`, and that copy was last updated when you fetched. Their
push changed the server, not your repository.

Run `git fetch` and look again — the status will then say you are behind by one
commit. This is also why `git fetch` is worth running before any statement about
being up to date: it costs nothing, changes none of your work, and turns a
stale answer into a current one.

:::keypoints
- Always `git switch main && git pull` before branching, and again after the merge.
- A clone is a complete repository, which is why `git log` works with no network.
- `origin/main` is your **note** about the server, updated only by `fetch` and `pull`. Nothing local changes it.
- "Up to date" is a statement about your last fetch, not about the server.
- `git fetch` changes none of your work, so it is always safe to run first.
- Small pull requests get reviewed; large ones get approved. Rebase before review, add commits during it.
:::
