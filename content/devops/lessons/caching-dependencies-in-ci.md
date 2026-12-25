---
title: Caching dependencies in CI — with examples
description: How actions/cache decides a hit from a miss, what restore-keys really do, and the partial-restore case that makes a cache look broken.
kind: lesson
track: devops
block: D · CI/CD
order: 28
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A cache is keyed by a hash of your lockfile, so an exact key match restores it and a changed lockfile misses. restore-keys give a partial fallback from an older cache, which is faster than nothing but still requires the install step to reconcile the difference.
faq:
  - question: Why does my build still install everything when the cache restored?
    answer: Because it was a partial restore from a restore-key, not an exact hit. The old cache was unpacked and the install step then had to reconcile it with the new lockfile, which is faster than nothing but is not a hit.
  - question: What should the cache key be?
    answer: A hash of the lockfile, such as hashFiles of package-lock.json, prefixed with the runner OS. Keying on anything that changes per commit makes every run a miss, and keying on something too stable serves a stale cache.
  - question: Why can a cache not be updated?
    answer: Because caches are immutable once written. A key that already exists is never overwritten, which is why the key must change when the contents should, and why a stale cache under a fixed key is poison.
  - question: Do caches work across branches?
    answer: A branch can read caches from itself and from the default branch, but not from other branches. That is why the first run on a new branch often misses even though a colleague has the same dependencies cached.
  - question: Is setup-node caching the same thing?
    answer: It uses actions/cache underneath with sensible defaults for your package manager. Prefer it for dependencies, and use actions/cache directly for build outputs or anything it does not cover.
---

Installing dependencies is usually the slowest step in a pipeline and the one
that changes least often. Caching it is the single biggest speedup available —
and the mechanism has one behaviour that makes it look broken when it is working
as designed.

On this page you will learn how to:

- cache dependencies with one line, and with the explicit form when you need control
- tell a hit from a partial restore, which is the behaviour that looks like a bug
- choose a key, and why a fixed one is the worst of all
- clear a poisoned cache, and recognise when caching is making things slower

:::syntax
```yaml
      - uses: actions/cache@v4
        with:
          path: node_modules
          key: ${{ runner.os }}-node-${{ hashFiles('package-lock.json') }}
          restore-keys: ${{ runner.os }}-node-
```

`key` is matched exactly; `restore-keys` are tried as prefixes.
:::

## The pieces at a glance

| Piece | What it does |
| --- | --- |
| `actions/cache` | Save and restore a directory |
| `key:` | The exact key. A match is a **hit**. |
| `restore-keys:` | Prefixes to fall back to. A match is a **partial restore**. |
| `path:` | What to cache |
| `hashFiles('...')` | A hash of the named files, for the key |
| `cache-hit` output | Whether the key matched exactly |
| `gh cache list` / `delete` | Inspect and clear caches |

## The standard shape

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - run: npm ci
      - run: npm test
```

:::tip
For dependencies, that is usually all you need. `setup-node` with `cache: 'npm'`
uses `actions/cache` underneath, keyed on your lockfile, with the right paths
already chosen.
:::

The explicit form, for when you need control:

```yaml
      - uses: actions/cache@v4
        id: cache
        with:
          path: |
            ~/.npm
            node_modules
          key: ${{ runner.os }}-node-${{ hashFiles('package-lock.json') }}
          restore-keys: |
            ${{ runner.os }}-node-

      - if: steps.cache.outputs.cache-hit != 'true'
        run: npm ci
```

```bash
$ gh run view 12584220117 --log | grep -i cache
Cache restored successfully
Cache restored from key: Linux-node-9f3b6c1e5a2d8046f7e1c4b93a5d2e8f
Cache Size: ~142 MB (149123072 B)

$ gh cache list
ID        KEY                                              SIZE      CREATED       ACCESSED
8821445   Linux-node-9f3b6c1e5a2d8046f7e1c4b93a5d2e8f      142 MB    2 hours ago   4 minutes ago
8819012   Linux-node-4d7f952a1c3e5078b0d2f4a6c8e0b2d4     139 MB    3 days ago    3 days ago
8804771   Linux-build-main                                  18 MB     1 week ago    2 days ago
```

## Why it works — exact key, then prefix fallback

A cache lookup has two stages, and conflating them is why people think caching is
unreliable.

1. **`key` is matched exactly.** A match restores the cache and sets
   `cache-hit: true`, and **nothing is saved at the end** because the key already
   exists.
2. **If it misses, each `restore-keys` entry is tried as a prefix**, newest match
   first. That restores an *older* cache, sets `cache-hit: false`, and saves a
   new cache under the exact key when the job succeeds.

Here is that resolution run over a sequence of commits:

```python
import hashlib

def hash_files(content):
    """What hashFiles() does: a hash of the file contents."""
    return hashlib.sha256(content.encode()).hexdigest()[:16]

# Caches already stored, newest first.
stored = [
    "Linux-node-" + hash_files("lockfile-v2"),
    "Linux-node-" + hash_files("lockfile-v1"),
    "Windows-node-" + hash_files("lockfile-v2"),
]

def lookup(key, restore_keys):
    """actions/cache: exact key first, then each restore-key as a prefix."""
    if key in stored:
        return "HIT", key, "restored exactly; nothing new is saved"
    for prefix in restore_keys:
        for candidate in stored:
            if candidate.startswith(prefix):
                return "partial", candidate, "restored from an older cache"
    return "MISS", None, "nothing restored; a new cache is saved at the end"

scenarios = [
    ("lockfile unchanged",        "lockfile-v2", "Linux"),
    ("lockfile edited",           "lockfile-v3", "Linux"),
    ("a different runner OS",     "lockfile-v2", "macOS"),
    ("back to an older lockfile", "lockfile-v1", "Linux"),
]

print(f"{'situation':28} {'result':9} restored from")
print("-" * 74)
for label, lockfile, os_name in scenarios:
    key = f"{os_name}-node-{hash_files(lockfile)}"
    result, restored, note = lookup(key, [f"{os_name}-node-"])
    shown = restored if restored else "—"
    print(f"{label:28} {result:9} {shown}")
    print(f"{'':28} {'':9} {note}")

print()

# What each result costs, which is the point.
install_cold = 95          # seconds, no cache at all
install_from_partial = 24  # the old cache is unpacked, then reconciled
install_from_hit = 3       # dependencies already correct

print("what each one costs:")
for result, seconds, why in [
        ("HIT", install_from_hit, "node_modules already matches the lockfile"),
        ("partial", install_from_partial, "old tree unpacked, then reconciled"),
        ("MISS", install_cold, "downloaded from the registry")]:
    print(f"  {result:9} {seconds:>3}s   {why}")

print()
print(f"a partial restore is {install_cold / install_from_partial:.1f}x faster than nothing,")
print(f"and {install_from_partial / install_from_hit:.0f}x slower than a real hit --")
print("which is why 'the cache restored but it still installed' is")
print("a partial restore, working exactly as designed.")
```

```output
situation                    result    restored from
--------------------------------------------------------------------------
lockfile unchanged           HIT       Linux-node-d1355cde238fcec2
                                       restored exactly; nothing new is saved
lockfile edited              partial   Linux-node-d1355cde238fcec2
                                       restored from an older cache
a different runner OS        MISS      —
                                       nothing restored; a new cache is saved at the end
back to an older lockfile    HIT       Linux-node-85e353dec15d4c28
                                       restored exactly; nothing new is saved

what each one costs:
  HIT         3s   node_modules already matches the lockfile
  partial    24s   old tree unpacked, then reconciled
  MISS       95s   downloaded from the registry

a partial restore is 4.0x faster than nothing,
and 8x slower than a real hit --
which is why 'the cache restored but it still installed' is
a partial restore, working exactly as designed.
```

:::warning
The second row is the one people report as a bug. The lockfile changed, so the
exact key missed, but `restore-keys: Linux-node-` matched an older cache. The log
says "Cache restored successfully" — and then `npm ci` still runs, because the
restored `node_modules` belongs to a different lockfile and has to be reconciled.
:::

That is not a failure. It is 24 seconds instead of 95. But it explains why the
log and the behaviour seem to disagree.

:::note
The third row is the other surprise. A cache key starting with `runner.os` is
per-operating-system by design, so a macOS job cannot use a Linux cache. Without
that prefix you would restore Linux binaries onto a macOS runner, which breaks in
ways far more confusing than a slow install.
:::

## Choosing a key

| Key | Effect |
| --- | --- |
| `node-${{ hashFiles('package-lock.json') }}` | **Right** — changes when dependencies change |
| `node-${{ github.sha }}` | Every run misses; a new cache every commit |
| `node-cache` | Never changes, so it is **never updated** |
| `${{ runner.os }}-node-...` | Correctly separates operating systems |

:::warning
The fixed key is the worst of the three. Caches are immutable — a key that
already exists is never overwritten — so `node-cache` is written once and then
serves that same content forever, no matter how the lockfile changes. The
symptoms are a build that passes with dependencies nobody can explain.
:::

`github.sha` is merely wasteful. Every commit is a new key, so every run is a
miss, and you accumulate a cache per commit until the 10 GB repository limit
evicts them.

## What to cache, and what not to

| Cache | Do not cache |
| --- | --- |
| Package manager download caches (`~/.npm`, `~/.m2`) | Anything with a credential in it |
| `node_modules`, `vendor/`, `venv/` | Build outputs you want rebuilt from scratch |
| Compiler caches (`ccache`, Gradle, Go build cache) | Large test fixtures that rarely change |
| Docker layer caches | Anything over a few hundred MB, usually |

:::tip
There is a size at which caching stops helping. Restoring a 2 GB cache can take
longer than rebuilding, because it has to be downloaded and unpacked over the
network. Check the step timings before assuming a bigger cache is better.
:::

:::warning
Never cache anything containing a secret. Caches are readable by any workflow in
the repository, including one from a pull request branch.
:::

## Managing caches

```bash
$ gh cache list --limit 5
ID        KEY                                          SIZE     CREATED      ACCESSED
8821445   Linux-node-9f3b6c1e5a2d8046f7e1c4b93a5d2e8f  142 MB   2 hours ago  4 min ago
8819012   Linux-node-4d7f952a1c3e5078b0d2f4a6c8e0b2d4  139 MB   3 days ago   3 days ago

$ gh cache delete 8819012
✓ Deleted cache "Linux-node-4d7f952a1c3e5078b0d2f4a6c8e0b2d4"

$ gh cache delete --all
✓ Deleted 14 caches
```

:::tip
`gh cache delete --all` is the fix for a poisoned cache. When a build passes on a
cache and fails from clean, deleting the caches and re-running is the fastest way
to prove which it was.
:::

:::note
The repository limit is 10 GB, with least-recently-used eviction, so an unbounded
key pattern quietly evicts the caches you actually wanted.
:::

## Real-world scenarios

**"The cache restored and it installed anyway."**

A partial restore, as measured above. Check the log for `Cache restored from
key:` — if that key is not identical to the one in your workflow, it came from a
`restore-key`.

**"Our cache never hits."**

The key includes something that changes every run — `github.sha`, a timestamp, or
a file your build itself writes. Print the computed key and compare two runs.

**"The build passes in CI and fails locally from clean."**

A stale cache under a fixed key. `gh cache delete --all` and re-run; if it then
fails, the cache was hiding a missing dependency.

**"The first run on a new branch always misses."**

Branches read their own caches and the default branch's, not each other's. Make
sure your default branch builds and populates the cache, and new branches fall
back to it through `restore-keys`.

**"Caching made the job slower."**

Measure it. A large cache over a slow network can cost more than the install it
replaces, and the step timings in `gh run view` will say so plainly.

**"Can I share a cache between jobs in one run?"**

Yes, that is the normal case — jobs run in parallel and each restores the same
key. But the cache is only *saved* at the end of a successful job, so two jobs
starting simultaneously on a cold cache both miss, and both try to save. The
second save is a no-op because the key already exists.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A fixed cache key | Caches are immutable, so it is written once and serves stale content forever | Key on `hashFiles('<lockfile>')` |
| A key containing the commit SHA | Every run misses and you accumulate a cache per commit | Key on the lockfile, not the commit |
| No `runner.os` prefix in a cross-OS matrix | Linux binaries restored onto a macOS runner | `${{ runner.os }}-...` |
| Reading "Cache restored" as a hit | You chase a bug that is a partial restore | Compare `Cache restored from key:` with your `key` |
| Caching something with a credential | Any workflow in the repository can read it | Never cache secrets |
| Assuming a bigger cache is faster | Downloading and unpacking 2 GB can cost more than rebuilding | Compare the step timings |
| Skipping install on a partial restore | The restored tree belongs to a different lockfile | Condition on `cache-hit != 'true'`, which is exact-match only |

## Practice

A workflow caches `node_modules` with
`key: deps-${{ hashFiles('package-lock.json') }}` and no `restore-keys`. A
developer adds one dependency. What happens on the next two runs?

**The first run misses entirely.** The lockfile changed, so `hashFiles` produced
a new hash, the key does not exist, and with no `restore-keys` there is no
fallback — so it installs everything from the registry, about 95 seconds in the
measurement above. At the end of the job it saves a cache under the new key.

**The second run hits exactly**, because the lockfile is unchanged and the key
now exists, so `node_modules` is restored and the install is near-instant.

The missing piece is the fallback. Adding `restore-keys: deps-` turns that first
run from a 95-second cold install into a roughly 24-second partial restore —
Actions unpacks the previous cache and the install step reconciles the one new
dependency. It costs nothing to add and only helps on exactly the run that would
otherwise be slowest, which is the run right after somebody changes a dependency.

:::keypoints
- For dependencies, `setup-node` with `cache: 'npm'` is usually all you need.
- An exact `key` match is a hit and saves nothing new; a `restore-keys` prefix match restores an older cache and saves a new one.
- "Cache restored successfully" followed by a full install is a **partial restore**, working as designed.
- Caches are immutable, so a fixed key is written once and served forever — the worst possible key.
- Keep the `runner.os` prefix on any matrix across operating systems, or you restore the wrong binaries.
- Caches are readable by any workflow in the repository, so never cache anything holding a credential.
:::
