---
title: Git tags and releases — commands with examples
description: How to mark a version with git tag, the real difference between a lightweight and an annotated tag, and how to push, read and delete tags safely.
kind: lesson
track: devops
block: B · Git
order: 14
runtime: git
version: git 2.47
tested: yes
reviewed: 2026-12-25
answer: A tag is a permanent name for one commit, used to mark a released version. Use git tag -a v1.0 -m "message" for a real release, because an annotated tag stores who made it and why. Tags are not pushed by default, so you must run git push origin v1.0 as a separate step.
faq:
  - question: What is the difference between a lightweight and an annotated tag?
    answer: A lightweight tag is only a name pointing at a commit. An annotated tag is a stored object that also records who tagged it, when and why, and it is the only kind that can be signed. Use git tag -a for anything you publish.
  - question: Why did my tag not appear on GitHub?
    answer: Because git push does not send tags. You have to push them deliberately with git push origin v1.0, or git push --tags to send all of them at once. This catches almost everyone the first time.
  - question: Can I move a tag to a different commit?
    answer: Technically yes, with git tag -f, but do not do it once the tag is published. Anyone who already fetched it keeps the old meaning, so one version name then refers to two different commits on two machines.
  - question: What does v1.0-1-g4d724aa mean?
    answer: It is git describe output. v1.0 is the nearest tag behind you, -1 means one commit has happened since it, and g4d724aa is the current commit with g for git. It is the ideal string to stamp into a build.
  - question: How do I sort version tags correctly?
    answer: Use git tag --sort=version:refname. Plain git tag sorts as text, which puts v1.10.0 before v1.2.0 because the character 1 comes before 2. Any script picking the latest tag by text order breaks when a project reaches 1.10.
---

A tag is a permanent name for one commit. Branches move every time you commit; a
tag never moves. That is what makes tags right for marking released versions.
`v1.4.0` has to still mean the same code when somebody reads it in two years.

Every session below was really run. The commit names are real, and the same on
every machine.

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
| `git describe` | Build a version string from the nearest tag |
| `git push origin <tag>` | Send one tag to the server |
| `git tag -d <name>` | Delete a tag locally |
| `git push origin --delete <tag>` | Delete it on the server too |
| `git tag --sort=version:refname` | List tags in true version order |

## Two kinds of tag

**What it does.** There are two kinds, and the difference is not cosmetic. They
look identical in the list, and Git says they are different types:

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
printf '<p>Open seven days a week.</p>\n' >> index.html
git commit -q -am "Add the opening hours line"
git tag v0.9
git tag -a v1.0 -m "First public release"
git tag
git cat-file -t v0.9
git cat-file -t v1.0
git cat-file -p v1.0
git tag -n
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ printf '<p>Open seven days a week.</p>\n' >> index.html
$ git commit -q -am "Add the opening hours line"
$ git tag v0.9
$ git tag -a v1.0 -m "First public release"
$ git tag
v0.9
v1.0
$ git cat-file -t v0.9
commit
$ git cat-file -t v1.0
tag
$ git cat-file -p v1.0
object 7cc7af1d24cd58d48c623ff55d228f0807e2d544
type commit
tag v1.0
tagger Ada Lovelace <ada@example.com> 1772355600 +0000

First public release
$ git tag -n
v0.9            Add the opening hours line
v1.0            First public release
```

A **lightweight** tag (`v0.9`) is just a name pointing straight at a commit. Git
says its type is `commit`, because there is nothing else to it.

An **annotated** tag (`v1.0`) is a stored object of its own. `git cat-file -p`
prints it: it records **who** tagged it, **when**, and **why**. That makes it the
right choice for anything you publish. It is also the only kind that can be
signed.

| | Lightweight | Annotated |
| --- | --- | --- |
| Stores who created it | No | Yes |
| Stores a date | No | Yes |
| Stores a message | No | Yes |
| Can be signed | No | Yes |
| Shown by `git describe` by default | No | Yes |
| Good for | A private bookmark | Any released version |

:::warning
Look at the last two lines of that output. `v0.9` has no message of its own, so
`git tag -n` fell back to showing the **commit's** message. Anyone skim-reading
would think `v0.9` was annotated. That text is simply the commit it sits on.
:::

:::tip
Rule of thumb: if it leaves your machine, use `-a`.
:::

## Reading a tag, and tagging an older commit

**What it does.** `git show` prints the tag's own information and then the commit
it points at. `git tag -a <commit>` tags a commit other than the one you are
standing on. That is useful when you realise a week later which commit was the
release.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
printf '<p>Open seven days a week.</p>\n' >> index.html
git commit -q -am "Add the opening hours line"
git tag -a v1.0 -m "First public release"
printf '<h1>About the shop</h1>\n' > about.html
git add about.html && git commit -q -m "Add an about page"
git show v1.0 --no-patch
git tag -a v0.1 -m "The very first page" HEAD~2
git log --oneline --decorate
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ printf '<p>Open seven days a week.</p>\n' >> index.html
$ git commit -q -am "Add the opening hours line"
$ git tag -a v1.0 -m "First public release"
$ printf '<h1>About the shop</h1>\n' > about.html
$ git add about.html && git commit -q -m "Add an about page"
$ git show v1.0 --no-patch
tag v1.0
Tagger: Ada Lovelace <ada@example.com>
Date:   Sun Mar 1 09:00:00 2026 +0000

First public release

commit 7cc7af1d24cd58d48c623ff55d228f0807e2d544
Author: Ada Lovelace <ada@example.com>
Date:   Sun Mar 1 09:00:00 2026 +0000

    Add the opening hours line
$ git tag -a v0.1 -m "The very first page" HEAD~2
$ git log --oneline --decorate
4d724aa (HEAD -> main) Add an about page
7cc7af1 (tag: v1.0) Add the opening hours line
d88add6 (tag: v0.1) Add the home page
```

Two blocks come out of `git show`: the tag, then the commit. The dates can
differ, because you might tag a release weeks after the commit was written.
`--no-patch` leaves out the file changes so you can read just the header.

The `v0.1` tag was added two commits back without moving `HEAD` or changing
anything else. `git log --decorate` then marks which commits carry tags.

:::note
The commit does not know about its tags. Tags point at commits, never the other
way round. That is why two tags on one commit is perfectly normal.
:::

## git describe — a version string for your build

**What it does.** Produces a readable name for the current commit, based on the
nearest tag behind it.

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
printf '<p>Open seven days a week.</p>\n' >> index.html
git commit -q -am "Add the opening hours line"
git tag -a v1.0 -m "First public release"
git describe
printf '<h1>About the shop</h1>\n' > about.html
git add about.html && git commit -q -m "Add an about page"
git describe
printf '<p>Half finished...</p>\n' >> about.html
git describe --dirty
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ printf '<p>Open seven days a week.</p>\n' >> index.html
$ git commit -q -am "Add the opening hours line"
$ git tag -a v1.0 -m "First public release"
$ git describe
v1.0
$ printf '<h1>About the shop</h1>\n' > about.html
$ git add about.html && git commit -q -m "Add an about page"
$ git describe
v1.0-1-g4d724aa
$ printf '<p>Half finished...</p>\n' >> about.html
$ git describe --dirty
v1.0-1-g4d724aa-dirty
```

Exactly on the tag, you get the tag. One commit later it changes to
`v1.0-1-g4d724aa`. Read that as three parts. **`v1.0`** is the nearest tag and
**`-1`** is one commit since it. **`-g4d724aa`** is the current commit, with `g`
for git.

This is the most useful command here for real work. Stamp it into your build, and
a running program can name its own commit.

| Option | What it adds |
| --- | --- |
| `--tags` | Also consider lightweight tags, not only annotated ones |
| `--always` | Fall back to a commit name when there are no tags at all |
| `--dirty` | Append `-dirty` if the folder has uncommitted changes |

:::tip
`--dirty` matters more than it looks. It tells you the build being debugged came
from code nobody ever committed.
:::

## Pushing and deleting tags

**What it does.** Nothing, unless you ask. `git push` never sends tags, and this
surprises everyone once. Deleting is two steps for the same reason.

```git
# origin.git stands in for the server
git init -q --bare origin.git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
git remote add origin ../origin.git
git push -q -u origin main
git tag -a v1.0 -m "First public release"
git push
git push origin v1.0
git ls-remote --tags origin
git tag -d v1.0
git push origin --delete v1.0
git ls-remote --tags origin
```

```output
$ git init -q --bare origin.git
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ git remote add origin ../origin.git
$ git push -q -u origin main
$ git tag -a v1.0 -m "First public release"
$ git push
Everything up-to-date
$ git push origin v1.0
To ../origin.git
 * [new tag]         v1.0 -> v1.0
$ git ls-remote --tags origin
663286855d42e4140cfddcc5639db29959f35972	refs/tags/v1.0
d88add65f12e934e36d4cf08184aa35d6fc4f885	refs/tags/v1.0^{}
$ git tag -d v1.0
Deleted tag 'v1.0' (was 6632868)
$ git push origin --delete v1.0
To ../origin.git
 - [deleted]         v1.0
$ git ls-remote --tags origin
```

`git push` said "Everything up-to-date" because the commits were already there.
The tag was not, and it went only when named.

`git ls-remote --tags origin` is how you check what the server really has. It
lists an annotated tag twice: the tag object, and `^{}` for the commit it points
at. After the delete it prints nothing at all.

:::warning
`git push --tags` sends every tag you have, including private bookmarks and
mistakes you have not cleaned up. Push tags by name instead.
:::

:::warning
Think before deleting a *published* tag. Anyone who already fetched it still has
it. Anything that pinned that version may now break: a package manager, a
deployment script, a container image.

For a release that went wrong, publishing `v0.9.1` beats deleting `v0.9`.
:::

## Version numbers, and sorting them

Most projects number releases `MAJOR.MINOR.PATCH`, which is called semantic
versioning. The rules are short:

| Part | Increase it when | Example |
| --- | --- | --- |
| MAJOR | You broke something that used to work | 1.4.2 → 2.0.0 |
| MINOR | You added a feature, nothing broke | 1.4.2 → 1.5.0 |
| PATCH | You fixed a bug, nothing else changed | 1.4.2 → 1.4.3 |

The parts to the right reset to zero. That matters because version numbers are
**not decimal numbers**. `1.10.0` is newer than `1.9.0`, so sorting them as text
puts them in the wrong order. Plain `git tag` sorts as text:

```git
git init -q shop-site && cd shop-site
printf '<h1>Riverside Books</h1>\n' > index.html
git add index.html && git commit -q -m "Add the home page"
git tag -a v1.2.0 -m "Release 1.2.0"
git tag -a v1.9.0 -m "Release 1.9.0"
git tag -a v1.10.0 -m "Release 1.10.0"
git tag -a v1.10.1 -m "Release 1.10.1"
git tag -a v2.0.0 -m "Release 2.0.0"
git tag
git tag --sort=version:refname
```

```output
$ git init -q shop-site && cd shop-site
$ printf '<h1>Riverside Books</h1>\n' > index.html
$ git add index.html && git commit -q -m "Add the home page"
$ git tag -a v1.2.0 -m "Release 1.2.0"
$ git tag -a v1.9.0 -m "Release 1.9.0"
$ git tag -a v1.10.0 -m "Release 1.10.0"
$ git tag -a v1.10.1 -m "Release 1.10.1"
$ git tag -a v2.0.0 -m "Release 2.0.0"
$ git tag
v1.10.0
v1.10.1
v1.2.0
v1.9.0
v2.0.0
$ git tag --sort=version:refname
v1.2.0
v1.9.0
v1.10.0
v1.10.1
v2.0.0
```

Look at the first list. `git tag` put `v1.10.0` and `v1.10.1` *before* `v1.2.0`,
because the character `1` comes before `2`. By that order, "the one before
`v2.0.0`" is `v1.9.0` rather than `v1.10.1`.

That is a real bug, not a theoretical one. A deployment script that picks a
release by sorting strings breaks the moment a project reaches version 1.10. It
will have worked perfectly until then.

`--sort=version:refname` compares the numbers instead, and puts them in the order
a human would.

## Why it works — a tag is a name that never moves

Both tags and branches are just files under `.git/refs/` holding a commit name.
The difference is entirely in what Git does to them:

| | Where it lives | When it changes |
| --- | --- | --- |
| Branch | `.git/refs/heads/main` | Every commit you make while on it |
| Tag | `.git/refs/tags/v1.0` | Never, unless you force it |
| Annotated tag | `.git/refs/tags/v1.0` | Points at a tag object, which points at the commit |

That last row is what `git cat-file -t` reported at the top of this page. A
lightweight tag answers `commit` because the file holds a commit name directly.
An annotated tag answers `tag` because the file holds the name of a tag object.
That object holds the commit.

So tagging a release costs the same as making a branch: a few bytes. The
permanence is a rule Git enforces, not anything expensive.

This is also why a tag survives everything that happens to branches afterwards.
Delete the branch, rebase it, rewrite it. The tag still points at the commit
that was released. That commit cannot be tidied away while something points at
it.

## What this looks like when it breaks

**The tag name is already taken.**

```bash
$ git tag -a v1.0 -m "Second attempt"
fatal: tag 'v1.0' already exists
```

Git is protecting the promise that a tag means one commit. If it really is wrong
and unpublished, `git tag -d v1.0` first. If it is published, release a new
version instead.

**Someone force-moved a published tag.**

```bash
$ git fetch
 ! [rejected]        v1.0       -> v1.0  (would clobber existing tag)
```

Git refuses to silently change what a tag means on your machine. This is the mess
that follows from moving a published tag. Two machines now disagree about what
`v1.0` is, and someone has to decide which is right.

**`git describe` cannot find anything.**

```bash
$ git describe
fatal: No names found, cannot describe anything.
```

There are no annotated tags in the history. Add `--tags` to include lightweight
ones, or `--always` to fall back to a commit name.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A lightweight tag for a release | No author, date, message or signature, and `git describe` ignores it | `git tag -a` for anything public |
| Forgetting tags are not pushed | The commits arrive, the release marker does not | `git push origin <tag>`, every time |
| Moving a published tag | One version name means two different things on two machines | Publish `v0.9.1` instead of redefining `v0.9` |
| Sorting versions as text | A deploy script picks `v1.9.0` over `v1.10.1` the moment you reach 1.10 | `git tag --sort=version:refname` |
| Trusting `git tag -n` on a lightweight tag | It shows the commit's message, which looks like a tag message | `git cat-file -t <tag>` prints `commit` |
| Deleting a published tag | Anything that pinned that version may break | Release a new patch version instead |

## Practice

You tagged `v1.2.0`, pushed the commits, and your deployment pipeline reports
"no such tag". What happened, and what do you run?

`git push` sent your commits but not the tag. Tags are never included
automatically. Confirm what the server actually has:

```bash
$ git ls-remote --tags origin
```

If `v1.2.0` is not listed, `git push origin v1.2.0` fixes it.

That is also why release pipelines are triggered by the tag being pushed rather
than by the commit. Pushing the tag is a deliberate act. It is the moment you
genuinely say "this one is the release".

:::keypoints
- A branch moves with every commit; a tag never moves. That permanence is the point.
- An annotated tag (`-a`) records who, when and why, and is the only kind that can be signed. If it leaves your machine, use `-a`.
- `git push` never sends tags. `git push origin <tag>` is a separate step.
- `git cat-file -t` tells the two kinds apart: `commit` for lightweight, `tag` for annotated.
- `git describe` turns the nearest tag into a build stamp, and `--dirty` catches uncommitted code.
- Plain `git tag` sorts as text, so it puts `v1.10.0` before `v1.2.0`. Use `--sort=version:refname`.
:::
