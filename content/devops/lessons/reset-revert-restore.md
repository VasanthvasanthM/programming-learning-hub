---
title: Git reset vs revert vs restore — undo with examples
description: Four ways to undo in Git — restore, reset, revert and stash — with a real example of each, and a clear rule for which one is safe to use when.
kind: lesson
track: devops
block: B · Git
order: 12
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Use git restore to throw away changes in your files, git reset to move your branch and unmake commits, and git revert to undo a commit by adding a new one that cancels it. Restore and reset are for work you have not pushed; revert is the only safe way to undo something other people already have.
faq:
  - question: What is the real difference between reset and revert?
    answer: Reset removes commits by moving the branch label backwards, so the history changes. Revert keeps the commit and adds a new one that cancels its changes, so the history grows. Reset is for private work, revert is for shared work.
  - question: Will git reset --hard delete my work?
    answer: Yes, that is exactly what it does. Committed work can still be recovered from git reflog for a couple of weeks, but changes you never committed are gone for good. Run git stash first if you are unsure.
  - question: What is the difference between reset --soft, --mixed and --hard?
    answer: All three move the branch. Soft leaves your changes staged, mixed leaves them in your files but unstaged, and hard throws them away entirely. Mixed is the default when you type git reset with no option.
  - question: How do I undo a git reset --hard?
    answer: Run git reflog, find the line showing where the branch was before the reset, and run git reset --hard HEAD@{1} or the commit name. This works because Git records every move of HEAD for about 90 days.
  - question: What does git stash do?
    answer: It puts your uncommitted changes aside, leaving your files as they were at the last commit, and git stash pop brings them back. Use it when you need to switch branches quickly without committing half-finished work.
---

Four commands undo four different things in Git, and mixing them up is how
people lose work. This page shows each one on a real repository so you can see
precisely what it touched.

:::warning
The one rule to carry away: `restore` and `reset` are for work only you have.
`revert` is the only safe undo for work other people already pulled.
:::

On this page you will learn how to:

- choose between `restore`, `reset`, `revert` and `stash` from one question
- tell `--soft`, `--mixed` and `--hard` apart, and which one destroys work
- recover a commit you reset away, using the reflog
- undo something already pushed without breaking anyone else's copy

:::syntax
```bash
git restore <file>          # discard an edit
git reset --soft HEAD~1     # unmake the last commit, keep the work
git revert <commit>         # cancel a commit with a new one
```

`restore` touches files, `reset` moves the branch, `revert` adds a commit.
:::

## The commands at a glance

| Command | What it undoes |
| --- | --- |
| `git restore <file>` | Changes in your file, back to the last commit |
| `git restore --staged <file>` | Takes a file out of staging, keeping the edit |
| `git reset --soft HEAD~1` | Removes the last commit, keeps everything staged |
| `git reset HEAD~1` | Removes the last commit, keeps the changes unstaged |
| `git reset --hard HEAD~1` | Removes the last commit **and** the changes |
| `git revert <commit>` | Adds a new commit that cancels an old one |
| `git stash` | Puts uncommitted changes aside for later |
| `git stash pop` | Brings them back |
| `git reflog` | Shows every move of `HEAD`, so you can get back |

## Which one do I want?

```text
Is the work already pushed, or does anyone else have it?
 |
 |-- YES -> git revert <commit>
 |            Adds a cancelling commit. Nobody's history breaks.
 |
 +-- NO  -> What do you want to undo?
              |
              |-- an edit to a file         -> git restore <file>
              |-- a git add                 -> git restore --staged <file>
              |-- the last commit, keep work-> git reset --soft HEAD~1
              |-- the last commit and work  -> git reset --hard HEAD~1
              +-- nothing, I just need it out of the way for ten minutes
                                            -> git stash
```

## git restore — throw away a change to a file

**What it does.** Overwrites a file in your folder with the version from the
last commit. The edit is gone immediately, with nothing to recover.

```bash
$ git status --short
 M index.html
$ git restore index.html
$ git status --short
$ cat index.html
<h1>Riverside Books</h1>
<p>Open seven days a week.</p>
```

The typo is gone and the file is back to its committed state.

:::warning
There is no undo for this. The change was never committed, so Git has no copy
of it.
:::

| Command | What it does |
| --- | --- |
| `git restore <file>` | Discard changes to that file |
| `git restore .` | Discard changes to everything in this folder |
| `git restore --source=HEAD~2 <file>` | Get the version from two commits back |

## git restore --staged — unstage without losing the edit

**What it does.** Takes a file out of the staging area but leaves your edit
alone. This is the opposite of `git add`, and it is completely safe.

```bash
$ git add index.html
$ git status --short
M  index.html
$ git restore --staged index.html
$ git status --short
 M index.html
```

Watch the `M` move from the left column to the right. The change is still
there — it is simply no longer queued for the next commit.

:::tip
This is the command Git itself suggests in `git status`. Older guides say
`git reset HEAD <file>`, which does the same thing; `restore --staged` was added
because the old spelling made people think they were resetting their whole
branch.
:::

## git reset — move the branch backwards

**What it does.** Moves your branch label to an earlier commit. The commits
after it are no longer on the branch. What happens to the *changes* in them
depends on which of three options you pass — and this is the part worth
learning properly.

```text
                 the three places again

  --soft    moves the branch only
            changes stay STAGED
                                              working  staging  commits
  --mixed   moves the branch, clears staging    kept     cleared   moved
            changes stay in your FILES
                                              working  staging  commits
  --hard    moves the branch, clears both        WIPED    cleared   moved
            changes are DESTROYED
```

**`--soft`** — unmake the commit, keep everything ready to re-commit. This is
what you want when you committed too early, or want to split one commit into
two.

```bash
$ git log --oneline
4d7f952 Add the delivery line
7cc7af1 Add the opening hours line
d88add6 Add the home page
$ git reset --soft HEAD~1
$ git log --oneline
7cc7af1 Add the opening hours line
d88add6 Add the home page
$ git status --short
M  index.html
```

The commit is gone from the history, and the work is sitting staged and ready.

**`--mixed`** is the default, so plain `git reset` does this. It also empties
the staging area, leaving your changes in your files:

```bash
$ git reset HEAD
Unstaged changes after reset:
M	index.html
$ git status --short
 M index.html
```

**`--hard`** throws the changes away as well:

```bash
$ git log --oneline
4d7f952 Add the delivery line
7cc7af1 Add the opening hours line
d88add6 Add the home page
$ git reset --hard HEAD~1
HEAD is now at 7cc7af1 Add the opening hours line
$ git log --oneline
7cc7af1 Add the opening hours line
d88add6 Add the home page
$ git status --short
$ cat index.html
<h1>Riverside Books</h1>
<p>Open seven days a week.</p>
```

Clean status, and the delivery line is gone from the file.

:::warning
This is the only Git command in daily use that destroys work. Pause before you
type it.
:::

## git reflog — the safety net

**What it does.** Records every move of `HEAD`, including the ones that removed
commits. It is how you undo a reset.

```bash
$ git log --oneline
1a74a38 Add the work in progress line
7cc7af1 Add the opening hours line
d88add6 Add the home page
$ git reset --hard HEAD~1
HEAD is now at 7cc7af1 Add the opening hours line
$ git log --oneline
7cc7af1 Add the opening hours line
d88add6 Add the home page
$ git reflog -3
7cc7af1 HEAD@{0}: reset: moving to HEAD~1
1a74a38 HEAD@{1}: commit: Add the work in progress line
7cc7af1 HEAD@{2}: reset: moving to HEAD
```

`HEAD@{1}` is where the branch was *before* the reset. Point the branch back at
it:

```bash
$ git reset --hard HEAD@{1}
HEAD is now at 1a74a38 Add the work in progress line
$ git log --oneline
1a74a38 Add the work in progress line
7cc7af1 Add the opening hours line
d88add6 Add the home page
$ cat index.html
<h1>Riverside Books</h1>
<p>Open seven days a week.</p>
<p>Half finished...</p>
```

The commit is back, with its content. This is the single most reassuring command
in Git — learn it before you need it.

:::note
The reflog only covers things that were **committed**. A `--hard` reset over
changes you never committed leaves nothing to find, and entries expire after
about ninety days by default.
:::

## git revert — undo in public, safely

**What it does.** Creates a *new* commit that makes the opposite change. The
original commit stays in the history, so nobody else's copy breaks.

```bash
$ git log --oneline
74c045a Add the price list
7cc7af1 Add the opening hours line
d88add6 Add the home page
$ git revert HEAD --no-edit
[main d2ff03b] Revert "Add the price list"
 Date: Sun Mar 1 09:00:00 2026 +0000
 1 file changed, 2 deletions(-)
 delete mode 100644 prices.txt
$ git log --oneline
d2ff03b Revert "Add the price list"
74c045a Add the price list
7cc7af1 Add the opening hours line
d88add6 Add the home page
$ ls
index.html
```

Look at the history: **both commits are there**. `74c045a` added the price list
and `d2ff03b` removed it. The file is gone from the folder, and the record of
what happened is intact.

That is exactly what you want on a shared branch. Everyone who already pulled
`74c045a` still has it, and their next pull simply brings them the cancelling
commit too. Nobody has to do anything.

| Option | What it does |
| --- | --- |
| `git revert <commit>` | Revert one commit, opening an editor for the message |
| `git revert --no-edit <commit>` | Use the default message |
| `git revert -m 1 <merge>` | Revert a merge, keeping the first parent's side |
| `git revert --no-commit <commit>` | Stage the reversal without committing it |

:::tip
Reverting a merge commit needs `-m 1` to say which side to keep, because Git
cannot tell on its own which parent was the main line.
:::

## git stash — put it aside for ten minutes

**What it does.** Saves your uncommitted changes, resets your files to the last
commit, and lets you bring them back later. The usual reason is an urgent fix on
another branch.

```bash
$ git status --short
 M index.html
$ git stash
Saved working directory and index state WIP on main: 7cc7af1 Add the opening hours line
$ git status --short
$ cat index.html
<h1>Riverside Books</h1>
<p>Open seven days a week.</p>
```

Your folder is clean, so you can switch branches freely. When you come back:

```bash
$ git stash list
stash@{0}: WIP on main: 7cc7af1 Add the opening hours line
$ git stash pop
On branch main
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   index.html

no changes added to commit (use "git add" and/or "git commit -a")
Dropped refs/stash@{0} (7911a9d)
$ git status --short
 M index.html
```

| Command | What it does |
| --- | --- |
| `git stash` | Put changes aside |
| `git stash -u` | Include untracked files too |
| `git stash list` | See what you have stashed |
| `git stash pop` | Bring the newest back and remove it from the list |
| `git stash apply` | Bring it back but keep it in the list |
| `git stash drop` | Throw one away |

:::warning
`git stash` ignores untracked files unless you pass `-u`. People stash, switch
branch, and find their new file followed them across — because it was never
stashed at all.
:::

## Why it works — undo is just moving a label

Almost everything here is one mechanism. A branch is a label pointing at a
commit, and the commits themselves are never edited. So:

- **`reset`** moves the label. The commits it skipped still exist in the
  repository; they are just not reachable by that branch name any more. That is
  why the reflog can bring them back.
- **`revert`** does not move the label at all. It adds a commit in front.
- **`restore`** does not touch commits — it copies a file out of one.

"Reachable" is the key word, and it is worth seeing concretely. Here is a tiny
model of the same thing: commits are stored by name, a branch is just a name
pointing at one, and a reset only changes what the branch points at.

```python
# A repository as Git really stores it: objects that never change, and labels.
commits = {
    "d88add6": {"message": "Add the home page",        "parent": None},
    "7cc7af1": {"message": "Add the opening hours",    "parent": "d88add6"},
    "74c045a": {"message": "Add the price list",       "parent": "7cc7af1"},
}
branches = {"main": "74c045a"}
reflog = []

def reachable(tip):
    """Walk backwards from a commit, the way git log does."""
    chain, at = [], tip
    while at is not None:
        chain.append(at)
        at = commits[at]["parent"]
    return chain

def reset(branch, to):
    reflog.append((branches[branch], f"reset: moving to {to}"))
    branches[branch] = to

def revert(branch, undo):
    new = "d2ff03b"
    commits[new] = {"message": f'Revert "{commits[undo]["message"]}"',
                    "parent": branches[branch]}
    reflog.append((branches[branch], f"revert: {undo}"))
    branches[branch] = new

print("git log shows:      ", reachable(branches["main"]))
print("objects stored:     ", len(commits))

reset("main", "7cc7af1")
print("\nafter git reset --hard HEAD~1")
print("git log shows:      ", reachable(branches["main"]))
print("objects stored:     ", len(commits), "<- 74c045a still exists, just unreachable")

reset("main", reflog[-1][0])
print("\nafter git reset --hard HEAD@{1}")
print("git log shows:      ", reachable(branches["main"]), "<- recovered")

revert("main", "74c045a")
print("\nafter git revert 74c045a")
print("git log shows:      ", reachable(branches["main"]))
print("74c045a is still in the history:", "74c045a" in reachable(branches["main"]))
```

```output
git log shows:       ['74c045a', '7cc7af1', 'd88add6']
objects stored:      3

after git reset --hard HEAD~1
git log shows:       ['7cc7af1', 'd88add6']
objects stored:      3 <- 74c045a still exists, just unreachable

after git reset --hard HEAD@{1}
git log shows:       ['74c045a', '7cc7af1', 'd88add6'] <- recovered

after git revert 74c045a
git log shows:       ['d2ff03b', '74c045a', '7cc7af1', 'd88add6']
74c045a is still in the history: True
```

Three things that output makes concrete. A `reset` never deleted anything — the
object count stayed the same, which is exactly why the reflog could recover it.
A `revert` left the original commit **in** the history and added one in front.
And `git log` only ever shows you what is reachable from the label, which is why
a reset makes commits appear to vanish when they have not.

## What this looks like when it breaks

**You reset a branch you had already pushed.**

```bash
$ git push
To github.com:riverside/shop-site.git
 ! [rejected]        main -> main (non-fast-forward)
error: failed to push some refs to 'github.com:riverside/shop-site.git'
```

The server has commits your branch no longer does. This is exactly the situation
`revert` exists to avoid. Force-pushing `main` to fix it will break the history
for everyone who has pulled.

**Reverting a merge without saying which side.**

```bash
$ git revert 7960a18
error: commit 7960a18 is a merge but no -m option was given.
fatal: revert failed
```

Add `-m 1` to keep the main line.

**Restoring a file you had not committed.**

```bash
$ git restore config.yml
$ git reflog
# nothing about config.yml — it was never committed
```

There is nothing to find. The reflog records commits, not edits. This is the
one genuine way to lose work in Git, and `git stash` is the habit that prevents
it.

## Troubleshooting

| Symptom | Likely cause | Command that confirms it |
| --- | --- | --- |
| `! [rejected] (non-fast-forward)` after a reset | You removed commits the server still has | `git log --oneline HEAD..origin/main` |
| A commit disappeared | A reset moved the branch past it | `git reflog` lists where it was |
| `commit is a merge but no -m option` | Reverting a merge commit | `git show --no-patch <commit>` shows two parents |
| Changes came back after switching branches | They were never committed or stashed | `git status --short` |
| An untracked file was not stashed | `git stash` skips untracked by default | `git stash -u` next time |
| `error: pathspec ... did not match` | You reset a file that is not tracked | `git ls-files <file>` prints nothing |
| Work is gone after `reset --hard` | It was never committed | `git fsck --lost-found` for dangling commits only |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `reset` on a shared branch | Your history disagrees with everyone else's and the push is rejected | `git revert` for anything already pushed |
| `git reset --hard` out of habit | The one everyday command that destroys work | `git stash` — equally clean, and it keeps a copy |
| Thinking reverting a revert is wrong | Nothing is wrong; you get the change back | Revert it again; the history reads honestly |
| Expecting the reflog to recover uncommitted work | It records commits only, so there is nothing to find | Commit or stash before experimenting |
| Forgetting `-u` with stash | Untracked files are not stashed and follow you across branches | `git stash -u` |
| Reverting a merge with no `-m` | `error: commit ... is a merge but no -m option was given` | `git revert -m 1 <merge>` to keep the main line |

## Practice

You committed a change to `prices.txt`, pushed it, and then realise the prices
are wrong. A colleague has already pulled. Which command do you use, and why not
the others?

`git revert <commit>` is the only correct answer. `reset` would remove the
commit from your branch, but your colleague still has it — your next push is
rejected, and force-pushing would break their repository. `restore` does not
touch commits at all, so it cannot undo something already committed.

`revert` adds a new commit that puts the prices back. Your colleague simply
pulls, gets the cancelling commit, and nothing on their machine has to be fixed
by hand. The history then honestly records that the wrong prices were published
and corrected, which is usually information somebody will want later.

:::keypoints
- `restore` and `reset` are for work only you have. `revert` is the only safe undo for work others pulled.
- `--soft` keeps the work staged, `--mixed` (the default) keeps it in your files, `--hard` destroys it.
- A reset deletes nothing — it moves a label, which is exactly why `git reflog` can put it back.
- The reflog records **commits**, so nothing you never committed is in it.
- `git revert` leaves the original commit in the history and adds a cancelling one in front.
- `git stash` gets your folder as clean as `reset --hard` does, and keeps a copy. Pass `-u` for untracked files.
:::
