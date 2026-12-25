---
title: Resolving Git merge conflicts — commands with examples
description: What the conflict markers mean, the commands that show you both sides, and how to finish or abandon a conflicted merge — with a real example of each.
kind: lesson
track: devops
block: B · Git
order: 11
runtime: git
version: git 2.47
tested: yes
reviewed: 2026-12-25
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

A conflict is Git asking you a question. Two branches changed the same lines.
Git cannot tell which is right, so it stops and asks. Nothing is broken and
nothing is lost.

Every session below was really run against a genuinely conflicted merge. The
commit names are real, and the same on every machine.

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
| `git status` | List which files are conflicted, and how to finish |
| `git status --short` | The same, as `UU` codes |
| `git show :1:<file>` | The common version both sides started from |
| `git show :2:<file>` | Your side of the conflict |
| `git show :3:<file>` | The incoming side |
| `git add <file>` | Mark a file as resolved |
| `git commit` | Finish the merge |
| `git merge --abort` | Cancel the merge and restore everything |

## How a conflict happens, and what Git then tells you

Two branches rewrote the same opening-hours line. Merging them leaves Git with
nothing to choose between:

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
git add index.html && git commit -q -m "Add the opening hours line"
git switch -q -c new-hours
printf '<h1>Riverside Books</h1>\n<p>Open 9am to 8pm, every day.</p>\n' > index.html
git commit -q -am "Update the opening hours"
git switch -q main
printf '<h1>Riverside Books</h1>\n<p>Open daily, 10:00-18:00 UTC.</p>\n' > index.html
git commit -q -am "Clarify the opening hours"
git merge new-hours
git status
git status --short
cat index.html
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
$ git add index.html && git commit -q -m "Add the opening hours line"
$ git switch -q -c new-hours
$ printf '<h1>Riverside Books</h1>\n<p>Open 9am to 8pm, every day.</p>\n' > index.html
$ git commit -q -am "Update the opening hours"
$ git switch -q main
$ printf '<h1>Riverside Books</h1>\n<p>Open daily, 10:00-18:00 UTC.</p>\n' > index.html
$ git commit -q -am "Clarify the opening hours"
$ git merge new-hours
Auto-merging index.html
CONFLICT (content): Merge conflict in index.html
Automatic merge failed; fix conflicts and then commit the result.
$ git status
On branch main
You have unmerged paths.
  (fix conflicts and run "git commit")
  (use "git merge --abort" to abort the merge)

Unmerged paths:
  (use "git add <file>..." to mark resolution)
	both modified:   index.html

no changes added to commit (use "git add" and/or "git commit -a")
$ git status --short
UU index.html
$ cat index.html
<h1>Riverside Books</h1>
<<<<<<< HEAD
<p>Open daily, 10:00-18:00 UTC.</p>
=======
<p>Open 9am to 8pm, every day.</p>
>>>>>>> new-hours
```

"Auto-merging" means Git tried. It combines changes to different parts of a file
perfectly well on its own. It stops only where two changes overlap.

During a conflict `git status` becomes a set of instructions. It names the state
(*unmerged paths*), the file, how to finish and how to give up. `UU` is the
short form, and it means **U**nmerged on both sides.

Git has written both versions into the file, divided by three markers:

| Marker | Meaning |
| --- | --- |
| `<<<<<<< HEAD` | Below this is **your** version — the branch you are standing on |
| `=======` | The dividing line between the two |
| `>>>>>>> new-hours` | Above this is the **incoming** version, from that branch |

The heading line is untouched, so only the overlapping part is in question.

:::warning
`HEAD` means "where I am standing", not "my branch". During a *rebase* you stand
on the branch being replayed onto. So `HEAD` is the **other** person's work, and
the incoming side is yours. Check `git status` before assuming.
:::

## git show :1: :2: :3: — see all three versions, then finish

**What it does.** Reading markers in a long file is unpleasant. Git keeps all
three versions separately, and prints each one on its own.

Once the file says what it should, `git add` tells Git you have dealt with it.
`git commit` then finishes the merge:

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
git add index.html && git commit -q -m "Add the opening hours line"
git switch -q -c new-hours
printf '<h1>Riverside Books</h1>\n<p>Open 9am to 8pm, every day.</p>\n' > index.html
git commit -q -am "Update the opening hours"
git switch -q main
printf '<h1>Riverside Books</h1>\n<p>Open daily, 10:00-18:00 UTC.</p>\n' > index.html
git commit -q -am "Clarify the opening hours"
git merge new-hours
git show :1:index.html
git show :2:index.html
git show :3:index.html
printf '<h1>Riverside Books</h1>\n<p>Open daily, 09:00-20:00 UTC.</p>\n' > index.html
git add index.html
git status --short
git commit --no-edit
git log --oneline --graph
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
$ git add index.html && git commit -q -m "Add the opening hours line"
$ git switch -q -c new-hours
$ printf '<h1>Riverside Books</h1>\n<p>Open 9am to 8pm, every day.</p>\n' > index.html
$ git commit -q -am "Update the opening hours"
$ git switch -q main
$ printf '<h1>Riverside Books</h1>\n<p>Open daily, 10:00-18:00 UTC.</p>\n' > index.html
$ git commit -q -am "Clarify the opening hours"
$ git merge new-hours
Auto-merging index.html
CONFLICT (content): Merge conflict in index.html
Automatic merge failed; fix conflicts and then commit the result.
$ git show :1:index.html
<h1>Riverside Books</h1>
<p>Open seven days a week.</p>
$ git show :2:index.html
<h1>Riverside Books</h1>
<p>Open daily, 10:00-18:00 UTC.</p>
$ git show :3:index.html
<h1>Riverside Books</h1>
<p>Open 9am to 8pm, every day.</p>
$ printf '<h1>Riverside Books</h1>\n<p>Open daily, 09:00-20:00 UTC.</p>\n' > index.html
$ git add index.html
$ git status --short
M  index.html
$ git commit --no-edit
[main 67980f8] Merge branch 'new-hours'
$ git log --oneline --graph
*   67980f8 Merge branch 'new-hours'
|\
| * a8999d0 Update the opening hours
* | faf917a Clarify the opening hours
|/
* 3d31850 Add the opening hours line
```

| Number | Which version |
| --- | --- |
| `:1:` | The common ancestor — what both sides started from |
| `:2:` | Your side (the `HEAD` half of the markers) |
| `:3:` | The incoming side |

The ancestor said "Open seven days a week". One person added times, the other
made the times precise and added a time zone. Neither was reverting the other,
so the right answer combines them. That is what the resolved line does.

The `UU` became `M ` once staged. That is how you know Git accepts the file as
resolved.

:::tip
`:1:` is the one people forget, and it is the most useful. Seeing where both
sides started tells you *what each person was trying to change*. That is the
information you actually need.
:::

:::note
In a rebase, the finishing command is `git rebase --continue` instead of
`git commit`.
:::

## git merge --abort — undo the whole thing

**What it does.** Puts everything back exactly as it was before the merge. This
is the escape hatch, and knowing it exists is what makes conflicts stop being
frightening.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
git add index.html && git commit -q -m "Add the opening hours line"
git switch -q -c new-hours
printf '<h1>Riverside Books</h1>\n<p>Open 9am to 8pm, every day.</p>\n' > index.html
git commit -q -am "Update the opening hours"
git switch -q main
printf '<h1>Riverside Books</h1>\n<p>Open daily, 10:00-18:00 UTC.</p>\n' > index.html
git commit -q -am "Clarify the opening hours"
git merge new-hours
git merge --abort
git status --short
cat index.html
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n<p>Open seven days a week.</p>\n' > index.html
$ git add index.html && git commit -q -m "Add the opening hours line"
$ git switch -q -c new-hours
$ printf '<h1>Riverside Books</h1>\n<p>Open 9am to 8pm, every day.</p>\n' > index.html
$ git commit -q -am "Update the opening hours"
$ git switch -q main
$ printf '<h1>Riverside Books</h1>\n<p>Open daily, 10:00-18:00 UTC.</p>\n' > index.html
$ git commit -q -am "Clarify the opening hours"
$ git merge new-hours
Auto-merging index.html
CONFLICT (content): Merge conflict in index.html
Automatic merge failed; fix conflicts and then commit the result.
$ git merge --abort
$ git status --short
$ cat index.html
<h1>Riverside Books</h1>
<p>Open daily, 10:00-18:00 UTC.</p>
```

`git status --short` printed nothing, which means a clean tree. The file is back
to your version with no trace of the merge. Use `git rebase --abort` for the
same effect during a rebase.

## Why it works — Git compares three versions, not two

Git does not compare your file against the other file. It compares both against
the version they **both started from** — the common ancestor, which is `:1:`
above. That is a three-way merge. It is why Git can combine most changes with no
help at all.

For each chunk of the file Git asks two questions. Only the last case is a
conflict:

| Did your side change it? | Did their side change it? | Result |
| --- | --- | --- |
| No | No | Keep it as it is |
| Yes | No | Take your change |
| No | Yes | Take their change |
| Yes | Yes, identically | Take it once |
| Yes | Yes, differently | **Conflict** |

Here is that on a six-line file. Both branches rewrote line 2, and only the
incoming branch touched line 6:

```git
git init -q shop-site && cd shop-site
printf 'Riverside Books\nOpen seven days a week\nNew and second-hand\nReading room upstairs\nCafe next door\nFree delivery\n' > about.txt
git add about.txt && git commit -q -m "Add the shop notes"
git switch -q -c new-hours
printf 'Riverside Books\nOpen 9am to 8pm, every day\nNew and second-hand\nReading room upstairs\nCafe next door\nFree delivery over 20 pounds\n' > about.txt
git commit -q -am "Update the hours and the delivery note"
git switch -q main
printf 'Riverside Books\nOpen daily, 10:00-18:00 UTC\nNew and second-hand\nReading room upstairs\nCafe next door\nFree delivery\n' > about.txt
git commit -q -am "Clarify the opening hours"
git merge new-hours
cat about.txt
```

```output
$ git init -q shop-site && cd shop-site
$ printf 'Riverside Books\nOpen seven days a week\nNew and second-hand\nReading room upstairs\nCafe next door\nFree delivery\n' > about.txt
$ git add about.txt && git commit -q -m "Add the shop notes"
$ git switch -q -c new-hours
$ printf 'Riverside Books\nOpen 9am to 8pm, every day\nNew and second-hand\nReading room upstairs\nCafe next door\nFree delivery over 20 pounds\n' > about.txt
$ git commit -q -am "Update the hours and the delivery note"
$ git switch -q main
$ printf 'Riverside Books\nOpen daily, 10:00-18:00 UTC\nNew and second-hand\nReading room upstairs\nCafe next door\nFree delivery\n' > about.txt
$ git commit -q -am "Clarify the opening hours"
$ git merge new-hours
Auto-merging about.txt
CONFLICT (content): Merge conflict in about.txt
Automatic merge failed; fix conflicts and then commit the result.
$ cat about.txt
Riverside Books
<<<<<<< HEAD
Open daily, 10:00-18:00 UTC
=======
Open 9am to 8pm, every day
>>>>>>> new-hours
New and second-hand
Reading room upstairs
Cafe next door
Free delivery over 20 pounds
```

Look at the last line. Only the incoming branch changed it, so their version was
taken with no question asked. Lines 3 to 5 were untouched by both and kept. Only
line 2, which both sides rewrote differently, became a conflict.

:::warning
Git works in **chunks of lines, not single lines**. Put the delivery change
directly beside the hours change and both land inside one conflict. No unchanged
line separates them, so nothing ends the chunk. The rules above are right; the
unit they apply to is a chunk.
:::

## What this looks like when it breaks

**You committed the markers.** The commonest real accident — the merge succeeds
and the broken text ships.

```bash
$ grep -rn '<<<<<<<' .
./index.html:2:<<<<<<< HEAD
```

:::tip
Run that before committing a resolution. Better, make it impossible. A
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

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Picking a side to make it go away | A colleague's intent is silently discarded | Read `:1:` first and find out what each side was changing |
| Leaving the markers in | Git commits `<<<<<<< HEAD` as ordinary text and it ships | `grep -rn '<<<<<<<' .`, or a pre-commit hook for the whole team |
| Resolving, then not testing | Two changes that each worked alone can break together | Run the tests after resolving, not after pushing |
| Assuming `HEAD` means "my branch" in a rebase | It is the branch being replayed **onto** — the other person's work | Check `git status` for "rebase in progress" |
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
left the hardback alone. Their side raised the hardback price and left the
paperback alone.

Neither change conflicts with the *intent* of the other. The two lines landed in
one conflict only because they sit next to each other. The answer keeps both
increases, and picking one side would throw away a real price change.

:::keypoints
- A conflict is a question, not a breakage — Git stops only where two changes overlap.
- `UU` in `git status --short` is the code to look for.
- `:1:` is the common ancestor and the most useful of the three versions: it shows what each side was *trying* to change.
- `HEAD` means "where I am standing", so during a **rebase** the `HEAD` side is the other person's work.
- Git decides in chunks of lines, so two nearby changes can land in one conflict.
- `git add` does not check for markers. Grep for `<<<<<<<` before you commit, or have CI do it.
- `git merge --abort` and `git rebase --abort` put everything back exactly as it was.
:::
