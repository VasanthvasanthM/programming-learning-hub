---
title: Resolving Git merge conflicts — commands with examples
description: What the conflict markers mean, the commands that show you both sides, and how to finish or abandon a conflicted merge — with a real example of each.
kind: lesson
track: devops
block: B · Git
order: 11
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A conflict happens when two branches changed the same lines, so Git cannot choose. It writes both versions into the file between markers and stops. You edit the file to what it should be, remove the markers, run git add to mark it resolved, then git commit. git merge --abort undoes the whole thing.
faq:
  - question: Does a conflict mean I did something wrong?
    answer: No. It means two people edited the same lines and Git is refusing to guess which is right. It is Git asking a question, not reporting a fault, and answering it is normal everyday work.
  - question: What do HEAD and the branch name in the markers mean?
    answer: The part under the HEAD marker is the version on the branch you are standing on. The part under the other name is the version coming in from the branch you are merging. In a rebase these are swapped, which catches people out.
  - question: How do I undo a merge that went wrong?
    answer: While the conflict is still unresolved, git merge --abort restores everything exactly as it was. If you already committed the merge, git reset --hard HEAD~1 removes it, as long as you have not pushed.
  - question: Do I have to pick one side?
    answer: No, and usually you should not. The right answer is often a combination of both, or something new that satisfies the intent of each change. Taking one side wholesale is how a colleague's work quietly disappears.
  - question: Why did the same conflict appear again during a rebase?
    answer: Because a rebase replays your commits one at a time, so a file that several of your commits touched can conflict on each of them. Turning on git config rerere.enabled true makes Git remember your resolution and reuse it.
---

A conflict is Git asking you a question. Two branches changed the same lines, it
cannot tell which is right, so it stops and asks. Nothing is broken and nothing
is lost.

Every command below has a plain description and a real example, taken from an
actual conflicted merge.

On this page you will learn how to:

- find the conflicted files and read what `git status` is telling you
- read the three conflict markers, and which side is which
- print all three versions cleanly, including the ancestor most people forget
- finish a merge, or abandon it with nothing left behind

:::syntax
```bash
git status                 # which files, and how to finish or abort
git show :1:<file>         # the version both sides started from
git add <file>             # mark one file resolved
git commit                 # finish the merge
```

Edit, `add`, `commit`. `git merge --abort` undoes all of it.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `git status` | List which files are conflicted |
| `git status --short` | The same, as `UU` codes |
| `git diff --diff-filter=U --name-only` | Just the conflicted filenames, for scripts |
| `git show :1:<file>` | The common version both sides started from |
| `git show :2:<file>` | Your side of the conflict |
| `git show :3:<file>` | The incoming side |
| `git add <file>` | Mark a file as resolved |
| `git commit` | Finish the merge |
| `git merge --abort` | Cancel the merge and restore everything |
| `git checkout --ours <file>` | Take your version of the whole file |
| `git checkout --theirs <file>` | Take the incoming version of the whole file |

## How a conflict happens

Two branches edited the same line of the same file.

```bash
$ git switch -c new-hours
Switched to a new branch 'new-hours'
$ printf '<h1>Riverside Books</h1>\n<p>Open 9am to 8pm, every day.</p>\n' > index.html
$ git commit -am "Update the opening hours"
[new-hours a82a1f0] Update the opening hours
 1 file changed, 1 insertion(+), 1 deletion(-)
$ git switch main
Switched to branch 'main'
$ printf '<h1>Riverside Books</h1>\n<p>Open daily, 10:00-18:00 UTC.</p>\n' > index.html
$ git commit -am "Clarify the opening hours"
[main 303be8f] Clarify the opening hours
 1 file changed, 1 insertion(+), 1 deletion(-)
```

Both branches rewrote the opening-hours line. Now merge them:

```bash
$ git merge new-hours
Auto-merging index.html
CONFLICT (content): Merge conflict in index.html
Automatic merge failed; fix conflicts and then commit the result.
```

:::note
"Auto-merging" means Git tried. It combines changes to different parts of a file
perfectly well on its own. It only stops when two changes overlap.
:::

## git status — find out where you are

**What it does.** During a conflict, `git status` becomes a set of
instructions. Read it rather than panicking.

```bash
$ git status
On branch main
You have unmerged paths.
  (fix conflicts and run "git commit")
  (use "git merge --abort" to abort the merge)

Unmerged paths:
  (use "git add <file>..." to mark resolution)
	both modified:   index.html

no changes added to commit (use "git add" and/or "git commit -a")
```

It tells you the state (*unmerged paths*), the file (`index.html`), how to
finish (`git add` then `git commit`) and how to give up (`git merge --abort`).

```bash
$ git status --short
UU index.html
```

`UU` means **U**nmerged on both sides. That is the code to look for when a
project has hundreds of files and you only want the broken ones.

```bash
$ git diff --name-only --diff-filter=U
index.html
```

That last one prints only the filenames, which is what you want when there are
twelve conflicts and you are feeding them to an editor.

## Reading the conflict markers

Git has written both versions into the file:

```bash
$ cat index.html
<h1>Riverside Books</h1>
<<<<<<< HEAD
<p>Open daily, 10:00-18:00 UTC.</p>
=======
<p>Open 9am to 8pm, every day.</p>
>>>>>>> new-hours
```

Three markers, and they divide the file into two versions:

| Marker | Meaning |
| --- | --- |
| `<<<<<<< HEAD` | Below this is **your** version — the branch you are standing on |
| `=======` | The dividing line between the two |
| `>>>>>>> new-hours` | Above this is the **incoming** version, from that branch |

The lines above and below the markers are untouched, so only the overlapping
part is in question.

:::warning
`HEAD` means "where I am standing", not "my branch". During a *rebase* you are
standing on the branch being replayed onto, so `HEAD` is the **other** person's
work and the incoming side is yours. Check `git status` before assuming.
:::

## git show :1: :2: :3: — see all three versions cleanly

**What it does.** Reading markers in a long file is unpleasant. Git keeps all
three versions separately, and you can print each one on its own.

```bash
$ git show :1:index.html
<h1>Riverside Books</h1>
<p>Open seven days a week.</p>
$ git show :2:index.html
<h1>Riverside Books</h1>
<p>Open daily, 10:00-18:00 UTC.</p>
$ git show :3:index.html
<h1>Riverside Books</h1>
<p>Open 9am to 8pm, every day.</p>
```

| Number | Which version |
| --- | --- |
| `:1:` | The common ancestor — what both sides started from |
| `:2:` | Your side (the `HEAD` half of the markers) |
| `:3:` | The incoming side |

:::tip
`:1:` is the one people forget, and it is the most useful. Seeing where both
sides started tells you *what each person was trying to change*, which is the
information you actually need to resolve well.
:::

Here the ancestor said "Open seven days a week". One person added times, the
other made the times precise and added a time zone. Neither was reverting the
other, so the right answer combines them.

## git add and git commit — finish the merge

**What it does.** You edit the file so it says what it should, delete all three
marker lines, and then `git add` tells Git you have dealt with it.

```bash
$ printf '<h1>Riverside Books</h1>\n<p>Open daily, 09:00-20:00 UTC.</p>\n' > index.html
$ git add index.html
$ git status --short
M  index.html
$ git commit --no-edit
[main f5f7bd7] Merge branch 'new-hours'
$ git log --oneline --graph
*   f5f7bd7 Merge branch 'new-hours'
|\
| * a82a1f0 Update the opening hours
* | 303be8f Clarify the opening hours
|/
* 7cc7af1 Add the opening hours line
* d88add6 Add the home page
```

The `UU` became `M ` once staged — that is how you know Git accepts the file as
resolved. Note the resolved line keeps *both* intentions: the times from one
branch, the precision and time zone from the other.

:::note
In a rebase, the finishing command is `git rebase --continue` instead of
`git commit`.
:::

## git merge --abort — undo the whole thing

**What it does.** Puts everything back exactly as it was before the merge. This
is the escape hatch, and knowing it exists is what makes conflicts stop being
frightening.

```bash
$ git merge new-hours
Auto-merging index.html
CONFLICT (content): Merge conflict in index.html
Automatic merge failed; fix conflicts and then commit the result.
$ git merge --abort
$ git status --short
$ cat index.html
<h1>Riverside Books</h1>
<p>Open 10:00-18:00 UTC.</p>
```

Clean status, original file, no trace. Use `git rebase --abort` for the same
effect during a rebase.

:::tip
If you already committed the merge and want it gone, `git reset --hard HEAD~1`
removes it — safe as long as you have not pushed it.
:::

## git checkout --ours and --theirs — take one side

**What it does.** Replaces the whole file with one side, rather than editing it
by hand. Useful for generated files, lock files and binaries, where merging
line by line is meaningless.

```bash
$ git checkout --theirs index.html
Updated 1 path from the index
$ cat index.html
<h1>Riverside Books</h1>
<p>Open 9am to 8pm.</p>
```

| Command | Keeps |
| --- | --- |
| `git checkout --ours <file>` | Your version — the branch you are on |
| `git checkout --theirs <file>` | The incoming version |

:::warning
Use this sparingly. It throws away the other side of the file completely,
including changes that had nothing to do with the conflict. For a hand-written
source file it is almost always the wrong tool — and remember the labels are
reversed during a rebase.
:::

## Why it works — Git compares three versions, not two

Git does not compare your file against the other file. It compares both against
the version they **both started from** — the common ancestor, which is `:1:`
above. That is called a three-way merge, and it is why Git can combine most
changes with no help at all.

For each chunk of the file Git asks two questions, and only the last case is a
conflict:

| Did your side change it? | Did their side change it? | Result |
| --- | --- | --- |
| No | No | Keep it as it is |
| Yes | No | Take your change |
| No | Yes | Take their change |
| Yes | Yes, identically | Take it once |
| Yes | Yes, differently | **Conflict** |

So a conflict is specifically the case where both sides moved away from the
ancestor in different directions. Here is a small three-way merge implemented
line by line, so you can watch those rules decide:

```python
def three_way_merge(ancestor, ours, theirs):
    """Merge line by line, the way Git merges chunk by chunk."""
    merged, conflicts = [], 0

    for base, mine, yours in zip(ancestor, ours, theirs):
        if mine == yours:                 # we agree, even if we both changed it
            merged.append(mine)
        elif base == mine:                # only they changed it
            merged.append(yours)
        elif base == yours:               # only I changed it
            merged.append(mine)
        else:                             # both changed it, differently
            conflicts += 1
            merged.append("<<<<<<< HEAD")
            merged.append(mine)
            merged.append("=======")
            merged.append(yours)
            merged.append(">>>>>>> new-hours")

    return merged, conflicts

ancestor = ["<h1>Riverside Books</h1>",
            "<p>Open seven days a week.</p>",
            "<p>Free delivery.</p>"]
ours     = ["<h1>Riverside Books</h1>",
            "<p>Open daily, 10:00-18:00 UTC.</p>",
            "<p>Free delivery.</p>"]
theirs   = ["<h1>Riverside Books</h1>",
            "<p>Open 9am to 8pm, every day.</p>",
            "<p>Free delivery over 20.</p>"]

merged, conflicts = three_way_merge(ancestor, ours, theirs)

print(f"{conflicts} conflict(s), and the rest merged on its own:\n")
for line in merged:
    print(" ", line)
```

```output
1 conflict(s), and the rest merged on its own:

  <h1>Riverside Books</h1>
  <<<<<<< HEAD
  <p>Open daily, 10:00-18:00 UTC.</p>
  =======
  <p>Open 9am to 8pm, every day.</p>
  >>>>>>> new-hours
  <p>Free delivery over 20.</p>
```

Notice what the merge did on its own. Line 1 was untouched by both, so it was
kept. Line 3 was changed only by them, so their version was taken with no
question asked. **Only line 2, which both sides rewrote differently, became a
conflict.** That is the whole of Git's merging logic, and it is why a conflict
is narrow: it is always just the overlap.

## What this looks like when it breaks

**You committed the markers.** The commonest real accident — the merge
succeeds and the broken text ships.

```bash
$ grep -rn '<<<<<<<' .
./index.html:2:<<<<<<< HEAD
```

:::tip
Run that before committing a resolution. Better, make it impossible: a
pre-commit hook or a CI step that greps for `<<<<<<<` catches it for the whole
team, forever.
:::

**You tried to commit without staging.**

```bash
$ git commit -m "Fix the conflict"
U	index.html
error: Committing is not possible because you have unmerged files.
hint: Fix them up in the work tree, and then use 'git add/rm <file>'
hint: as appropriate to mark resolution and make the commit.
fatal: Exiting because of an unresolved conflict.
```

Git will not let you commit a half-resolved merge. `git add` the file first.

**You tried to switch branches mid-conflict.**

```bash
$ git switch main
error: Your local changes to the following files would be overwritten by checkout:
	index.html
Please commit your changes or stash them before you switch branches.
Aborting
```

Finish the merge or abort it. You cannot walk away from it half-done.

## Troubleshooting

| Symptom | Likely cause | Command that confirms it |
| --- | --- | --- |
| `Committing is not possible` | A conflicted file is not staged | `git status --short` shows `UU` |
| `<<<<<<<` appears in a running app | Markers were committed | `grep -rn '<<<<<<<' .` |
| `--theirs` gave you the wrong side | You are in a rebase, where it is reversed | `git status` says "rebase in progress" |
| The same conflict appears repeatedly | A rebase replays several commits | `git config rerere.enabled true` |
| A whole file conflicts, every line | Line endings differ between the branches | `git diff --stat` shows every line changed |
| `deleted by us` / `deleted by them` | One side deleted the file, the other edited it | `git status` names which; `git rm` or `git add` to decide |
| Conflict in a lock file or build output | A generated file is tracked | Regenerate it, then consider ignoring it |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Picking a side to make it go away | `--theirs` silently discards your colleague's intent | Read `:1:` first and find out what each side was changing |
| Leaving the markers in | Git commits `<<<<<<< HEAD` as ordinary text and it ships | `grep -rn '<<<<<<<' .`, or a pre-commit hook for the whole team |
| Resolving, then not testing | Two changes that each worked alone can break together | Run the tests after resolving, not after pushing |
| Assuming `--ours` means "my branch" in a rebase | It means the branch being replayed **onto** — the other person's work | Check `git status` for "rebase in progress" |
| Letting a branch run for weeks | Conflicts grow with the distance between branches | Bring `main` in regularly: several trivial conflicts beat one enormous one |
| Committing without staging | `error: Committing is not possible because you have unmerged files` | `git add` each resolved file |

## Practice

You run `git merge new-pricing` and get a conflict in `prices.txt`. Before
editing anything, you run:

```bash
$ git show :1:prices.txt
paperback 9
hardback 19
$ git show :2:prices.txt
paperback 10
hardback 19
$ git show :3:prices.txt
paperback 9
hardback 21
```

What should the resolved file be?

```text
paperback 10
hardback 21
```

Compare each line with the ancestor. Your side raised the paperback price and
left the hardback alone; their side raised the hardback price and left the
paperback alone. Neither change conflicts with the *intent* of the other — the
two lines only landed in one conflict because they sit next to each other. The
answer keeps both increases. Taking `--ours` or `--theirs` here would silently
throw away a real price change, which is exactly the kind of mistake that
reaches production.

:::keypoints
- A conflict is a question, not a breakage — Git stops only where two changes overlap.
- `UU` in `git status --short` is the code to look for; `--diff-filter=U` lists just the filenames.
- `:1:` is the common ancestor and the most useful of the three versions: it shows what each side was *trying* to change.
- `HEAD` means "where I am standing", so during a **rebase** `--ours` is the other person's work.
- `git add` does not check for markers. Grep for `<<<<<<<` before you commit, or have CI do it.
- `git merge --abort` and `git rebase --abort` put everything back exactly as it was.
:::
