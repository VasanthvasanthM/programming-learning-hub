---
title: Git reset vs revert vs restore — undo with examples
description: Four ways to undo in Git — restore, reset, revert and stash — with a real example of each, and a clear rule for which one is safe to use when.
kind: lesson
track: devops
block: B · Git
order: 12
runtime: git
version: git 2.47
tested: yes
reviewed: 2026-12-25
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
people lose work. Every session below was really run, so you can see precisely
what each one touched.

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

## git restore — throw away an edit, or unstage one

**What it does.** Plain `git restore` overwrites a file with the version from
the last commit. With `--staged` it takes the file out of staging instead and
leaves your edit alone.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
git add index.html && git commit -q -m "Add the opening hours line"
printf '<h1>Riverside Bokos</h1>\n<p>Open seven days a week.</p>\n' > index.html
git status --short
git restore index.html
git status --short
cat index.html
printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n<p>Free delivery.</p>\n' > index.html
git add index.html
git status --short
git restore --staged index.html
git status --short
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
$ git add index.html && git commit -q -m "Add the opening hours line"
$ printf '<h1>Riverside Bokos</h1>\n<p>Open seven days a week.</p>\n' > index.html
$ git status --short
 M index.html
$ git restore index.html
$ git status --short
$ cat index.html
<h1>Riverside Books</h1>
<p>Open seven days a week.</p>
$ printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n<p>Free delivery.</p>\n' > index.html
$ git add index.html
$ git status --short
M  index.html
$ git restore --staged index.html
$ git status --short
 M index.html
```

The typo is gone and the file is back to its committed state. Then watch the `M`
move from the left column to the right. That is `--staged` undoing a `git add`.
The change is still there, just no longer queued for the next commit.

:::warning
There is no undo for plain `git restore`. The change was never committed, so Git
has no copy of it. `--staged` is completely safe.
:::

:::tip
`restore --staged` is what `git status` itself suggests. Older guides say
`git reset HEAD <file>`, which does the same thing. The newer spelling exists
because the old one suggested you were resetting your whole branch.
:::

## git reset — move the branch backwards

**What it does.** Moves your branch label to an earlier commit. The commits
after it are no longer on the branch. What happens to the *changes* in them
depends on which of three options you pass:

| Option | Your files | Staging area | Commits |
| --- | --- | --- | --- |
| `--soft` | kept | kept, still staged | moved off the branch |
| `--mixed` (the default) | kept | cleared | moved off the branch |
| `--hard` | **wiped** | cleared | moved off the branch |

Here are all three in one go. `--soft` leaves the work staged, plain `reset`
unstages it, and `--hard` destroys it:

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
git add index.html && git commit -q -m "Add the opening hours line"
printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n<p>Free delivery.</p>\n' > index.html
git commit -q -am "Add the delivery line"
git log --oneline
git reset --soft HEAD~1
git log --oneline
git status --short
git reset
git status --short
git reset --hard HEAD
git status --short
cat index.html
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
$ git add index.html && git commit -q -m "Add the opening hours line"
$ printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n<p>Free delivery.</p>\n' > index.html
$ git commit -q -am "Add the delivery line"
$ git log --oneline
fdb60fe Add the delivery line
3d31850 Add the opening hours line
$ git reset --soft HEAD~1
$ git log --oneline
3d31850 Add the opening hours line
$ git status --short
M  index.html
$ git reset
Unstaged changes after reset:
M	index.html
$ git status --short
 M index.html
$ git reset --hard HEAD
HEAD is now at 3d31850 Add the opening hours line
$ git status --short
$ cat index.html
<h1>Riverside Books</h1>
<p>Open seven days a week.</p>
```

Follow the status codes. `M ` after `--soft` means staged and ready to
re-commit. That is what you want when you committed too early. ` M` after plain
`reset` means the work is still in your file.

Then `--hard` printed nothing at all, and the delivery line is gone from the
file.

:::warning
`git reset --hard` is the only Git command in daily use that destroys work.
Pause before you type it.
:::

## git reflog — the safety net

**What it does.** Records every move of `HEAD`, including the ones that removed
commits. It is how you undo a reset.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
git add index.html && git commit -q -m "Add the opening hours line"
printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n<p>Half finished...</p>\n' > index.html
git commit -q -am "Add the work in progress line"
git log --oneline
git reset --hard HEAD~1
git log --oneline
git cat-file -t ORIG_HEAD
git reflog -3
git reset --hard HEAD@{1}
git log --oneline
cat index.html
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
$ git add index.html && git commit -q -m "Add the opening hours line"
$ printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n<p>Half finished...</p>\n' > index.html
$ git commit -q -am "Add the work in progress line"
$ git log --oneline
67e6634 Add the work in progress line
3d31850 Add the opening hours line
$ git reset --hard HEAD~1
HEAD is now at 3d31850 Add the opening hours line
$ git log --oneline
3d31850 Add the opening hours line
$ git cat-file -t ORIG_HEAD
commit
$ git reflog -3
3d31850 HEAD@{0}: reset: moving to HEAD~1
67e6634 HEAD@{1}: commit: Add the work in progress line
3d31850 HEAD@{2}: commit (initial): Add the opening hours line
$ git reset --hard HEAD@{1}
HEAD is now at 67e6634 Add the work in progress line
$ git log --oneline
67e6634 Add the work in progress line
3d31850 Add the opening hours line
$ cat index.html
<h1>Riverside Books</h1>
<p>Open seven days a week.</p>
<p>Half finished...</p>
```

`git log` stopped listing `67e6634`, and `git cat-file -t ORIG_HEAD` still
answered `commit`. The reset removed the commit from the branch and not from the
repository.

`HEAD@{1}` is where the branch was *before* the reset. Resetting to it brings the
commit back with its content. This is the single most reassuring command in
Git — learn it before you need it.

:::note
The reflog only covers things that were **committed**. A `--hard` reset over
changes you never committed leaves nothing to find. Entries also expire after
about ninety days by default.
:::

## git revert — undo in public, safely

**What it does.** Creates a *new* commit that makes the opposite change. The
original commit stays in the history, so nobody else's copy breaks.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
git add index.html && git commit -q -m "Add the opening hours line"
printf 'paperback 10\nhardback 21\n' > prices.txt
git add prices.txt && git commit -q -m "Add the price list"
git log --oneline
git revert HEAD --no-edit
git log --oneline
ls
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
$ git add index.html && git commit -q -m "Add the opening hours line"
$ printf 'paperback 10\nhardback 21\n' > prices.txt
$ git add prices.txt && git commit -q -m "Add the price list"
$ git log --oneline
44298c8 Add the price list
3d31850 Add the opening hours line
$ git revert HEAD --no-edit
[main d07efea] Revert "Add the price list"
 Date: Sun Mar 1 09:00:00 2026 +0000
 1 file changed, 2 deletions(-)
 delete mode 100644 prices.txt
$ git log --oneline
d07efea Revert "Add the price list"
44298c8 Add the price list
3d31850 Add the opening hours line
$ ls
index.html
```

Look at the history. **Both commits are there.** `44298c8` added the price list
and `d07efea` removed it. The file is gone from the folder, and the record of
what happened is intact.

That is exactly what you want on a shared branch. Everyone who already pulled
`44298c8` still has it. Their next pull brings them the cancelling commit too,
and nobody has to do anything.

`--no-edit` accepts the default message. Without it, Git opens an editor.

## git stash — put it aside for ten minutes

**What it does.** Saves your uncommitted changes and resets your files to the
last commit. You bring them back later. The usual reason is an urgent fix on
another branch.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
git add index.html && git commit -q -m "Add the opening hours line"
printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n<p>Half finished...</p>\n' > index.html
git status --short
git stash
git status --short
cat index.html
git stash list
git stash pop
git status --short
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
$ git add index.html && git commit -q -m "Add the opening hours line"
$ printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n<p>Half finished...</p>\n' > index.html
$ git status --short
 M index.html
$ git stash
Saved working directory and index state WIP on main: 3d31850 Add the opening hours line
$ git status --short
$ cat index.html
<h1>Riverside Books</h1>
<p>Open seven days a week.</p>
$ git stash list
stash@{0}: WIP on main: 3d31850 Add the opening hours line
$ git stash pop
On branch main
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   index.html

no changes added to commit (use "git add" and/or "git commit -a")
Dropped refs/stash@{0} (52b07272bc202806f19148a312df664e50bc5ba5)
$ git status --short
 M index.html
```

Your folder went as clean as `reset --hard` would have left it. Then the work
came back. That is the whole argument for stashing instead.

| Command | What it does |
| --- | --- |
| `git stash` | Put changes aside |
| `git stash -u` | Include untracked files too |
| `git stash list` | See what you have stashed |
| `git stash pop` | Bring the newest back and remove it from the list |

:::warning
`git stash` ignores untracked files unless you pass `-u`. People stash, switch
branch, and find their new file followed them across. It was never stashed at
all.
:::

## Why it works — undo is just moving a label

Almost everything here is one mechanism. A branch is a label pointing at a
commit, and the commits themselves are never edited. So:

- **`reset`** moves the label. The commits it skipped still exist in the
  repository, and are simply not reachable by that branch name any more. That is
  why the reflog can bring them back.
- **`revert`** does not move the label at all. It adds a commit in front.
- **`restore`** does not touch commits. It copies a file out of one.

"Reachable" is the key word, and the reflog session above proves it. After
`git reset --hard HEAD~1`, `git log` stopped listing `67e6634`, and
`git cat-file -t ORIG_HEAD` still answered `commit`. Nothing was deleted.

`git log` only ever shows what is reachable from a label. That is why a reset
makes commits appear to vanish when they have not. And it is why `git revert` is
the safe undo: it never moves a label anyone else is following.

## What this looks like when it breaks

**You reset a branch you had already pushed.**

```bash
$ git push
To github.com:riverside/shop-site.git
 ! [rejected]        main -> main (non-fast-forward)
error: failed to push some refs to 'github.com:riverside/shop-site.git'
```

The server has commits your branch no longer does. This is exactly the situation
`revert` exists to avoid. Force-pushing `main` to fix it would break the history
for everyone who has pulled.

**Restoring a file you had not committed.**

```bash
$ git restore config.yml
$ git reflog
# nothing about config.yml — it was never committed
```

There is nothing to find. The reflog records commits, not edits. This is the one
genuine way to lose work in Git. `git stash` is the habit that prevents it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `reset` on a shared branch | Your history disagrees with everyone else's and the push is rejected | `git revert` for anything already pushed |
| `git reset --hard` out of habit | The one everyday command that destroys work | `git stash` — equally clean, and it keeps a copy |
| Thinking reverting a revert is wrong | Nothing is wrong; you get the change back | Revert it again; the history reads honestly |
| Expecting the reflog to recover uncommitted work | It records commits only, so there is nothing to find | Commit or stash before experimenting |
| Forgetting `-u` with stash | Untracked files are not stashed and follow you across branches | `git stash -u` |
| `git restore` on an edit you wanted | Plain `restore` has no undo at all | Stash instead when you are unsure |

## Practice

You committed a change to `prices.txt`, pushed it, and then realise the prices
are wrong. A colleague has already pulled. Which command do you use, and why not
the others?

`git revert <commit>` is the only correct answer. `reset` would remove the commit
from your branch, but your colleague still has it. Your next push is rejected,
and force-pushing would break their repository. `restore` does not touch commits
at all, so it cannot undo something already committed.

`revert` adds a new commit that puts the prices back. Your colleague pulls and
gets the cancelling commit. Nothing on their machine has to be fixed by hand.
The history then records honestly that the wrong prices were published and
corrected.

:::keypoints
- `restore` and `reset` are for work only you have. `revert` is the only safe undo for work others pulled.
- `--soft` keeps the work staged, `--mixed` (the default) keeps it in your files, `--hard` destroys it.
- A reset deletes nothing — it moves a label, which is exactly why `git reflog` can put it back.
- The reflog records **commits**, so nothing you never committed is in it.
- `git revert` leaves the original commit in the history and adds a cancelling one in front.
- `git stash` gets your folder as clean as `reset --hard` does, and keeps a copy. Pass `-u` for untracked files.
:::
