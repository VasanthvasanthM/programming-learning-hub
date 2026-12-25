---
title: Git tags and releases — commands with examples
description: How to mark a version with git tag, the real difference between a lightweight and an annotated tag, and how to push, read and delete tags safely.
kind: lesson
track: devops
block: B · Git
order: 14
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A tag is a permanent name for one commit, used to mark a released version. Use git tag -a v1.0 -m "message" for a real release, because an annotated tag stores who made it and why. Tags are not pushed by default, so you must run git push origin v1.0 as a separate step.
faq:
  - question: What is the difference between a tag and a branch?
    answer: A branch moves forward every time you commit. A tag never moves. That is the whole point of a tag, because it has to still mean the same commit when someone reads it in two years.
  - question: Should I use an annotated or a lightweight tag?
    answer: Annotated for anything you publish. It is a real object that stores who tagged it, when and why, and it can be signed. A lightweight tag is just a name with none of that, which is fine for a private bookmark.
  - question: Why did my tag not appear on the server after I pushed?
    answer: Because git push does not send tags. You have to push them yourself with git push origin v1.0, or push them all with git push --tags. This surprises nearly everyone the first time.
  - question: What does v1.0-1-g4d724aa mean?
    answer: It is the output of git describe. It means one commit after the tag v1.0, at commit 4d724aa. The g stands for git. It is a handy version string to stamp into a build so you know exactly what was built.
  - question: Can I move a tag that points at the wrong commit?
    answer: You can force it locally, but do not do it once the tag is published. Anyone who already has it keeps the old one, so the same version name means two different things on two machines. Publish a new version instead.
---

A tag is a permanent name for one commit. Branches move every time you commit;
a tag never moves. That is what makes tags right for marking released versions:
`v1.4.0` has to still mean the same code when somebody reads it in two years.

Every command below has a plain description and a real example.

On this page you will learn how to:

- tell a lightweight tag from an annotated one, and why only one is fit to publish
- stamp a build with `git describe`, including the `-dirty` marker
- push and delete tags, which are separate from pushing commits
- number a release, and sort versions without picking the wrong one

:::syntax
```bash
git tag -a v1.0 -m "First public release"
git push origin v1.0
```

`-a` makes it annotated. The push is a separate step, every time.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `git tag` | List the tags in this repository |
| `git tag -n` | List them with their messages |
| `git tag <name>` | Create a lightweight tag on the current commit |
| `git tag -a <name> -m "..."` | Create an annotated tag — use this for releases |
| `git tag -a <name> <commit>` | Tag an older commit |
| `git show <tag>` | Show the tag and the commit it points at |
| `git describe --tags` | Build a version string from the nearest tag |
| `git push origin <tag>` | Send one tag to the server |
| `git push --tags` | Send all of them |
| `git tag -d <name>` | Delete a tag locally |
| `git push origin --delete <tag>` | Delete it on the server too |

## Two kinds of tag

**What it does.** There are two, and the difference is not cosmetic.

```bash
$ git tag v0.9
$ git tag -a v1.0 -m "First public release"
$ git tag
v0.9
v1.0
```

They look identical in the list. They are not:

```bash
$ git cat-file -t v0.9
commit
$ git cat-file -t v1.0
tag
```

A **lightweight** tag (`v0.9`) is just a name pointing straight at a commit —
Git says its type is `commit`, because there is nothing else to it. An
**annotated** tag (`v1.0`) is a real stored object of its own:

```bash
$ git cat-file -p v1.0
object 7cc7af1d24cd58d48c623ff55d228f0807e2d544
type commit
tag v1.0
tagger Ada Lovelace <ada@example.com> 1772355600 +0000

First public release
```

It records **who** tagged it, **when**, and **why**. That is why it is the right
choice for anything you publish — and it is the only kind that can be signed.

| | Lightweight | Annotated |
| --- | --- | --- |
| Stores who created it | No | Yes |
| Stores a date | No | Yes |
| Stores a message | No | Yes |
| Can be signed | No | Yes |
| Shown by `git describe` by default | No | Yes |
| Good for | A private bookmark | Any released version |

The clearest demonstration is `git tag -n`, which prints each tag with its
message:

```bash
$ git tag -n
v0.1            The very first page
v0.9            Add the opening hours line
v1.0            First public release
```

:::warning
Look at `v0.9`. It has no message of its own, so Git fell back to showing the
**commit's** message. Anyone skim-reading that list would think `v0.9` was
annotated and described as "Add the opening hours line", which is simply the
commit it happens to sit on.
:::

:::tip
Rule of thumb: if it leaves your machine, use `-a`.
:::

## git show — read a tag

**What it does.** Shows the tag's own information, then the commit it points at.

```bash
$ git show v1.0 --stat --no-patch
tag v1.0
Tagger: Ada Lovelace <ada@example.com>
Date:   Sun Mar 1 09:00:00 2026 +0000

First public release

commit 7cc7af1d24cd58d48c623ff55d228f0807e2d544
Author: Ada Lovelace <ada@example.com>
Date:   Sun Mar 1 09:00:00 2026 +0000

    Add the opening hours line
```

Two blocks: the tag, then the commit. The dates can differ — you might tag a
release weeks after the commit was written — and `--no-patch` leaves out the
file changes so you can read just the header.

## git log --decorate — see tags in the history

**What it does.** Marks which commits carry tags and branches.

```bash
$ git log --oneline --decorate
4d724aa (HEAD -> main) Add an about page
7cc7af1 (tag: v1.0, tag: v0.9) Add the opening hours line
d88add6 Add the home page
```

:::note
Two tags on one commit is perfectly normal. The commit does not know about
them — tags point at commits, never the other way round.
:::

## git tag -a <commit> — tag something older

**What it does.** Tags a commit other than the one you are standing on. Useful
when you realise a week later that a particular commit was the release.

```bash
$ git tag -a v0.1 -m "The very first page" HEAD~2
$ git log --oneline --decorate --all
4d724aa (HEAD -> main) Add an about page
d88add6 (tag: v0.1) Add the home page
7cc7af1 (tag: v1.0, tag: v0.9) Add the opening hours line
```

The tag was added to a commit two steps back without moving `HEAD` or changing
anything else.

## git describe — a version string for your build

**What it does.** Produces a readable name for the current commit, based on the
nearest tag behind it.

```bash
$ git describe --tags
v1.0
```

Exactly on the tag, you get the tag. Make one more commit and it changes:

```bash
$ git describe --tags
v1.0-1-g4d724aa
```

Read that as three parts: **`v1.0`** is the nearest tag, **`-1`** is one commit
since it, and **`-g4d724aa`** is the current commit (`g` for git).

This is the single most useful command here for real work. Stamping it into
your build means a running program can tell you precisely which commit it came
from:

```bash
$ VERSION=$(git describe --tags --always --dirty)
$ echo $VERSION
v1.0-1-g4d724aa
```

| Option | What it adds |
| --- | --- |
| `--tags` | Also consider lightweight tags, not only annotated ones |
| `--always` | Fall back to a commit name when there are no tags at all |
| `--dirty` | Append `-dirty` if the folder has uncommitted changes |

:::tip
`--dirty` matters more than it looks: it is how you find out that the build
being debugged was made from code nobody ever committed.
:::

## git push — tags are not pushed by default

**What it does.** Nothing, unless you ask. This surprises everyone once.

```bash
$ git push
Everything up-to-date
$ git push origin v1.0
To github.com:riverside/shop-site.git
 * [new tag]         v1.0 -> v1.0
```

Your commits were already there; the tag was not. Push one tag by name, or all
of them at once:

```bash
$ git push --tags
To github.com:riverside/shop-site.git
 * [new tag]         v0.1 -> v0.1
 * [new tag]         v0.9 -> v0.9
```

:::warning
Prefer pushing tags by name. `--tags` sends every tag you have, including
private bookmarks and any mistakes you have not cleaned up yet.
:::

## git tag -d — delete a tag

**What it does.** Removes a tag. Local and server are two separate steps, as
always with tags.

```bash
$ git tag -d v0.9
Deleted tag 'v0.9' (was 7cc7af1)
$ git push origin --delete v0.9
To github.com:riverside/shop-site.git
 - [deleted]         v0.9
```

:::warning
Think before deleting a published tag. Anyone who already fetched it still has
it, and anything that pinned that version — a package manager, a deployment
script, a container image — may now break. For a release that turned out to be
wrong, publishing `v0.9.1` is nearly always better than deleting `v0.9`.
:::

## Version numbers, and choosing the next one

Most projects number releases `MAJOR.MINOR.PATCH`, which is called semantic
versioning. The rules are short:

| Part | Increase it when | Example |
| --- | --- | --- |
| MAJOR | You broke something that used to work | 1.4.2 → 2.0.0 |
| MINOR | You added a feature, nothing broke | 1.4.2 → 1.5.0 |
| PATCH | You fixed a bug, nothing else changed | 1.4.2 → 1.4.3 |

The parts to the right reset to zero. That matters because version numbers are
**not decimal numbers** — `1.10.0` is newer than `1.9.0`, which is why sorting
them as text puts them in the wrong order.

```python
def parse(version):
    """v1.10.0 -> (1, 10, 0). Comparing these tuples sorts versions correctly."""
    return tuple(int(part) for part in version.lstrip("v").split("."))

def next_version(current, change):
    """Apply the semantic versioning rules to pick the next number."""
    major, minor, patch = parse(current)
    if change == "breaking":
        return f"v{major + 1}.0.0"
    if change == "feature":
        return f"v{major}.{minor + 1}.0"
    return f"v{major}.{minor}.{patch + 1}"

print("choosing the next version from v1.4.2")
for change in ["breaking", "feature", "fix"]:
    print(f"  a {change:9} change -> {next_version('v1.4.2', change)}")

tags = ["v1.9.0", "v1.10.0", "v1.2.0", "v1.10.1"]

print("\nsorted as text (what a naive script does):")
print("  ", sorted(tags))
print("sorted as versions (what you want):")
print("  ", sorted(tags, key=parse))
print()
newest_as_text = sorted(tags)[-1]
newest_real = sorted(tags, key=parse)[-1]
print("newest by text sorting:   ", newest_as_text)
print("actually newest:          ", newest_real)
print("a script sorting as text picks the wrong release:",
      newest_as_text != newest_real)
```

```output
choosing the next version from v1.4.2
  a breaking  change -> v2.0.0
  a feature   change -> v1.5.0
  a fix       change -> v1.4.3

sorted as text (what a naive script does):
   ['v1.10.0', 'v1.10.1', 'v1.2.0', 'v1.9.0']
sorted as versions (what you want):
   ['v1.2.0', 'v1.9.0', 'v1.10.0', 'v1.10.1']

newest by text sorting:    v1.9.0
actually newest:           v1.10.1
a script sorting as text picks the wrong release: True
```

That last line is a real bug, not a theoretical one. Any deployment script that
picks "the latest tag" by sorting strings will quietly choose `v1.9.0` over
`v1.10.1` the moment a project reaches version 1.10 — and it will have been
working perfectly up to that point. Sort by the parsed numbers, or use
`git tag --sort=version:refname`, which does it properly:

```bash
$ git tag --sort=version:refname
v1.2.0
v1.9.0
v1.10.0
v1.10.1
v2.0.0
```

## Why it works — a tag is a name that never moves

Both tags and branches are just files under `.git/refs/` holding a commit name.
The difference is entirely in what Git does to them:

| | Where it lives | When it changes |
| --- | --- | --- |
| Branch | `.git/refs/heads/main` | Every commit you make while on it |
| Tag | `.git/refs/tags/v1.0` | Never, unless you force it |
| Annotated tag | `.git/refs/tags/v1.0` | Points at a tag object, which points at the commit |

So "tagging a release" costs the same as making a branch — a few bytes — and
the permanence is a rule Git enforces rather than anything expensive.

This is also why a tag survives everything that happens to branches afterwards.
Delete the branch, rebase it, rewrite it: the tag still points at the exact
commit that was released, and that commit cannot be garbage-collected while
something points at it. A tag is the one thing in Git that is genuinely
permanent by design.

## What this looks like when it breaks

**The tag exists on your machine and nowhere else.**

```bash
$ git push
Everything up-to-date
```

Your commits went; the tag did not. `git push origin v1.0`.

**The tag name is already taken.**

```bash
$ git tag -a v1.0 -m "Second attempt"
fatal: tag 'v1.0' already exists
```

Git is protecting the promise that a tag means one commit. If it really is
wrong and unpublished, `git tag -d v1.0` first. If it is published, release a
new version instead.

**Someone force-moved a published tag.**

```bash
$ git fetch
 ! [rejected]        v1.0       -> v1.0  (would clobber existing tag)
```

Git refuses to silently change what a tag means on your machine. This is the
mess that follows from moving a published tag: two machines now disagree about
what `v1.0` is, and someone has to decide which is right.

**`git describe` cannot find anything.**

```bash
$ git describe
fatal: No names found, cannot describe anything.
```

There are no annotated tags in the history. Add `--tags` to include lightweight
ones, or `--always` to fall back to a commit name.

## Troubleshooting

| Symptom | Likely cause | Command that confirms it |
| --- | --- | --- |
| The tag is missing on the server | `git push` does not send tags | `git ls-remote --tags origin` |
| `tag 'v1.0' already exists` | The name is in use | `git show v1.0` says what it points at |
| `would clobber existing tag` | Someone moved a published tag | `git ls-remote --tags origin` versus `git tag -n` |
| `No names found, cannot describe` | No annotated tags in the history | `git tag -n` lists what exists |
| A deploy picked an older release | Tags sorted as text | `git tag --sort=version:refname` |
| `git tag -n` messages look wrong | They are lightweight, so it shows commit messages | `git cat-file -t <tag>` prints `commit` |
| A tag points at a commit on no branch | The branch was deleted after tagging | `git branch --contains <tag>` is empty |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A lightweight tag for a release | No author, date, message or signature, and `git describe` ignores it | `git tag -a` for anything public |
| Forgetting tags are not pushed | The commits arrive, the release marker does not | `git push origin <tag>`, every time |
| Moving a published tag | One version name means two different things on two machines | Publish `v0.9.1` instead of redefining `v0.9` |
| Sorting versions as text | A deploy script picks `v1.9.0` over `v1.10.1` the moment you reach 1.10 | `git tag --sort=version:refname` |
| Tagging a commit on no branch | Legal, and very confusing a year later | Check with `git branch --contains <tag>` |
| Deleting a published tag | Anything that pinned that version may break | Release a new patch version instead |

## Practice

You tagged `v1.2.0`, pushed the commits, and your deployment pipeline reports
"no such tag". What happened, and what do you run?

`git push` sent your commits but not the tag — tags are never included
automatically. Confirm what the server actually has:

```bash
$ git ls-remote --tags origin
```

If `v1.2.0` is not listed, `git push origin v1.2.0` fixes it. That is also the
reason release pipelines are usually triggered by the tag being pushed rather
than by the commit: pushing the tag is a deliberate act, and it is the moment
you are genuinely saying "this one is the release".

:::keypoints
- A branch moves with every commit; a tag never moves. That permanence is the point.
- An annotated tag (`-a`) records who, when and why, and is the only kind that can be signed. If it leaves your machine, use `-a`.
- `git push` never sends tags. `git push origin <tag>` is a separate step.
- `git describe --tags --always --dirty` turns the history into a version string a running program can report.
- `MAJOR.MINOR.PATCH`: break, add, fix. The parts to the right reset to zero.
- Version numbers are not text — `v1.10.0` is newer than `v1.9.0`. Use `git tag --sort=version:refname`.
:::
