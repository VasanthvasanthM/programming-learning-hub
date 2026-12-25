---
title: Design an in-memory key-value store
description: Expiry computed on read rather than swept by a job, why an active sweeper is still needed, and how an append-only log makes an in-memory store survive a restart.
kind: lesson
track: lld
block: Design problems
order: 43
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A key past its deadline must read as absent whether or not any cleanup has run, so expiry is a comparison on read. A sweeper is still needed, but only to reclaim memory for keys nobody reads — never for correctness. Durability comes from an append-only log that is periodically rewritten from current state.
faq:
  - question: Why expire lazily on read instead of with a timer per key?
    answer: A timer per key costs a timer per key, and millions of keys means millions of timers. Comparing a deadline on read is one subtraction, costs nothing when the key is never read again, and cannot be wrong because a job did not run.
  - question: If reads expire keys, why sweep at all?
    answer: Memory. A key nobody ever reads again is logically gone but still occupying space, so a sampling sweeper reclaims it. The sweeper is an optimisation, not part of correctness — that distinction is the point.
  - question: How does an in-memory store survive a restart?
    answer: Append every write to a log, and replay it on start-up. The log grows without bound, so it is periodically rewritten from the current state, which is smaller because it contains no overwritten or deleted keys.
  - question: What is the usual extension question?
    answer: Making the store distributed, which turns key lookup into consistent hashing and raises replication. Or eviction under a memory limit, which is the LRU problem arriving on top of expiry.
---

A key past its deadline must read as absent whether or not any cleanup has run.
So expiry is a comparison on read, and the sweeper exists only to reclaim
memory.

On this page you will learn:

- why expiry is arithmetic rather than an event, and why a timer per key does not scale
- why a sweeper is still needed, and why it is never part of correctness
- why `get` is a write here too, for a different reason than in the LRU cache
- what an append-only log buys, and why compaction must never happen in place

:::syntax
```python
def get(self, key: str) -> str | None:
    entry = self._data.get(key)
    if entry is None:
        return None
    if entry.deadline is not None and entry.deadline <= self._clock.now():
        del self._data[key]          # lazy expiry: the read does the work
        return None
    return entry.value
```

One subtraction on read. It costs nothing when the key is never read again, and
it cannot be wrong because a job did not run.
:::

| Mechanism | What it is for | Is correctness allowed to depend on it? |
| --- | --- | --- |
| Lazy expiry on read | Making an expired key read as absent | **Yes** — this is the invariant |
| The sweeper | Reclaiming memory for keys nobody reads again | No. It is an optimisation |
| The append-only log | Surviving a restart | Yes, for durability |
| Compaction | Stopping the log growing without bound | No — and it must never block writes |

| What is actually graded | The answer |
| --- | --- |
| Where expiry lives | On the read path, as a deadline comparison — never in a job alone |
| Why not a timer per key | A million keys means a million timers |
| How a restart is survived | Append every write to a log and replay it on start-up |
| What goes into the snapshot | Absolute deadlines, never relative TTLs |

## Clarify first

| Ask | Why it matters |
| --- | --- |
| Is there a size limit, or only expiry? | Two different mechanisms: expiry is a deadline per key, a memory limit needs an eviction policy. Candidates often build one and get asked about the other |
| Must it survive a restart? | Decides whether the log exists at all |
| Are values opaque bytes or typed structures? | Opaque keeps it simple; typed means a command per type and a much larger surface |
| Single node? | Say yes, and name the distributed version as the extension |
| What should a read of an expired key return? | Absent, not stale — and that is the invariant the whole design protects |

## Entities and relationships

```text
  +---------------------------+        +------------------------+
  |      KeyValueStore        |o-- 1   |     <<Protocol>>       |
  +---------------------------+------->|        Clock           |
  | data: {key -> Entry}      |        | now() -> float         |
  | log: [command]            |        +------------------------+
  | set(key, value, ttl)      |             ^            ^
  | get(key)                  |      SystemClock      FakeClock
  | delete(key)               |
  | ttl(key)                  |        +------------------------+
  | sweep()    <- memory only |        |        Entry           |
  | compact()  <- log only    |*-- 0..*+------------------------+
  +---------------------------+------->| value                  |
                                       | expires_at: float|None |
                                       +------------------------+
```

`Clock` being an injected Protocol is not ceremony. Everything on this page
depends on time passing, and a store that reads the system clock internally
cannot be tested for expiry without actually waiting — which is why the example
below can prove the behaviour at all.

Note which methods are marked. `sweep` affects memory only and `compact` affects
the log only; neither can change what `get` returns. If either could, the design
would be wrong.

## Why it works — expiry is arithmetic, not an event

```python
from dataclasses import dataclass


@dataclass
class FakeClock:
    now: float = 0.0

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


@dataclass
class Entry:
    value: str
    expires_at: float | None


class KeyValueStore:
    def __init__(self, clock) -> None:
        self._data: dict[str, Entry] = {}
        self._log: list[str] = []
        self._clock = clock

    # --- writes ------------------------------------------------------
    def set(self, key: str, value: str, ttl: float | None = None) -> None:
        expires_at = None if ttl is None else self._clock() + ttl
        self._data[key] = Entry(value, expires_at)
        self._log.append(
            f"SET {key} {value}" if ttl is None else f"SET {key} {value} EX {ttl:g}"
        )

    def delete(self, key: str) -> bool:
        existed = self._live(key) is not None
        self._data.pop(key, None)
        if existed:
            self._log.append(f"DEL {key}")
        return existed

    # --- reads -------------------------------------------------------
    def _live(self, key: str) -> Entry | None:
        """A key past its deadline is absent, whether or not anything swept."""
        entry = self._data.get(key)
        if entry is None:
            return None
        if entry.expires_at is not None and entry.expires_at <= self._clock():
            del self._data[key]
            return None
        return entry

    def get(self, key: str) -> str | None:
        entry = self._live(key)
        return None if entry is None else entry.value

    def ttl(self, key: str) -> float | None:
        entry = self._live(key)
        if entry is None or entry.expires_at is None:
            return None
        return entry.expires_at - self._clock()

    def keys_in_memory(self) -> list[str]:
        """Includes expired-but-not-yet-reclaimed keys, on purpose."""
        return sorted(self._data)

    def log(self) -> list[str]:
        return list(self._log)

    # --- maintenance: neither of these can change what get() returns ---
    def sweep(self) -> list[str]:
        """Active expiry. Reclaims memory for keys nobody reads."""
        now = self._clock()
        dead = [
            key for key, entry in self._data.items()
            if entry.expires_at is not None and entry.expires_at <= now
        ]
        for key in dead:
            del self._data[key]
        return sorted(dead)

    def compact(self) -> list[str]:
        """Rewrite the log from current state: no overwrites, no deletes."""
        self._log = [
            f"SET {key} {entry.value}" if entry.expires_at is None
            else f"SET {key} {entry.value} EXAT {entry.expires_at:g}"
            for key, entry in sorted(self._data.items())
        ]
        return list(self._log)


clock = FakeClock()
store = KeyValueStore(clock)

store.set("session:1", "ama", ttl=30)
store.set("config:theme", "dark")
store.set("session:2", "bo", ttl=90)

print("get session:1 ->", store.get("session:1"))
print("ttl session:1 ->", store.ttl("session:1"))
print("ttl config:theme ->", store.ttl("config:theme"))

clock.advance(60)
print("after 60s, session:1 ->", store.get("session:1"))
print("after 60s, session:2 ->", store.get("session:2"))
print("after 60s, config:theme ->", store.get("config:theme"))

store.set("session:3", "cem", ttl=5)
clock.advance(10)
print("still in memory:", store.keys_in_memory())
print("swept:", store.sweep())
print("after sweep:", store.keys_in_memory())

print("delete config:theme ->", store.delete("config:theme"))
print("delete missing ->", store.delete("nope"))
print("log:", store.log())
print("compacted:", store.compact())
```

```output
get session:1 -> ama
ttl session:1 -> 30.0
ttl config:theme -> None
after 60s, session:1 -> None
after 60s, session:2 -> bo
after 60s, config:theme -> dark
still in memory: ['config:theme', 'session:2', 'session:3']
swept: ['session:3']
after sweep: ['config:theme', 'session:2']
delete config:theme -> True
delete missing -> False
log: ['SET session:1 ama EX 30', 'SET config:theme dark', 'SET session:2 bo EX 90', 'SET session:3 cem EX 5', 'DEL config:theme']
compacted: ['SET session:2 bo EXAT 90']
```

Four things in that output are the design.

**`session:1` read as absent after 60 seconds with nothing having swept.** No
timer fired, no job ran, no thread existed. The key had a deadline of 30 and the
clock said 60, and that comparison is the entire expiry mechanism. This is the
same rule as the cinema seat hold, and it is the one that makes correctness
independent of operations.

**`still in memory` shows `session:3` after it had expired.** Expired and
reclaimed are different states. `session:3` was logically gone — a `get` would
have returned `None` — and was still occupying memory because nobody had asked
for it. That is exactly the gap `sweep` exists to close, and seeing both states
in one run is what makes the distinction concrete.

**`sweep` returned only `session:3`.** It did not touch `session:2`, whose
deadline is 90 and whose clock reads 70, nor `config:theme`, which has no
deadline. A sweeper that cannot distinguish those is a sweeper that deletes live
data.

**`compact` turned five log lines into one.** The log is the durability mechanism:
replaying `SET`, `SET`, `SET`, `SET`, `DEL` reproduces the state exactly, which is
why it can be appended to cheaply on every write. But it grows for ever, and four
of those five commands are now irrelevant — `session:1` expired, `session:3` was
swept, `config:theme` was deleted. Rewriting from current state is smaller,
replays faster, and produces the same store.

Notice the form the compacted line takes: `EXAT 90`, an absolute deadline, not
`EX 90`, a relative one. Writing a relative TTL into a snapshot would reset every
key's clock on restart, so a key with two seconds left would come back with
ninety. That is the subtle bug in this problem, and it only appears after a
restart — which is to say, in production.

## Key method signatures

```text
  KeyValueStore.set(key: str, value: str, ttl: float | None) -> None
  KeyValueStore.get(key: str) -> str | None        # expires lazily
  KeyValueStore.ttl(key: str) -> float | None      # None = no deadline
  KeyValueStore.delete(key: str) -> bool           # whether it existed
  KeyValueStore.sweep() -> list[str]               # memory only
  KeyValueStore.compact() -> list[str]             # log only
  Clock.now() -> float
```

`ttl` returning `None` for both "no such key" and "no deadline" is a deliberate
simplification worth flagging in an interview; a real API separates them, because
a client needs to tell "gone" from "permanent".

`delete` returning a boolean rather than nothing is what makes it idempotent and
observable: the second delete reports `False` and appends nothing to the log,
which is why replaying the log twice is safe.

## Concurrency concerns

| The concern | The answer |
| --- | --- |
| What lock | A single lock, or a single thread, is the right starting point. Redis is famously single-threaded for its command loop, because each command is microseconds of work on in-memory data — the lock would cost more than the operation |
| Is `get` a read? | No. Lazy expiry means the read path deletes keys, so it mutates the map — the LRU cache's trap arriving for a different reason, with the same consequence: a reader-writer lock is wrong |
| The sweeper | Must be incremental. Scanning every key blocks the store for the length of the scan; sample a small random batch, delete the expired ones, and repeat more often if the sample was mostly expired |
| Writing the log | The slow part of a write — appending to a file is orders of magnitude slower than the map update. Flushing every command is durable and slow; once a second is fast and loses up to a second. That is the operator's trade, not the library's |
| Compaction | Rewrite into a new file while still appending to the old one, then swap. Doing it in place is how a store loses everything at the one moment it is most vulnerable |

## The same design in Java

```java
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public class KeyValueStoreDemo {

    interface Clock {
        double now();
    }

    static final class FakeClock implements Clock {
        private double now = 0.0;
        public double now() { return now; }
        void advance(double seconds) { now += seconds; }
    }

    static final class Entry {
        final String value;
        final Double expiresAt;          // null means no deadline

        Entry(String value, Double expiresAt) {
            this.value = value;
            this.expiresAt = expiresAt;
        }
    }

    /** Matches Python's %g: 30.0 prints as 30, so both pages agree. */
    static String num(double value) {
        return value == Math.rint(value) ? String.valueOf((long) value)
                                         : String.valueOf(value);
    }

    static final class KeyValueStore {
        private final Map<String, Entry> data = new LinkedHashMap<>();
        private final List<String> log = new ArrayList<>();
        private final Clock clock;

        KeyValueStore(Clock clock) { this.clock = clock; }

        void set(String key, String value, Double ttl) {
            Double expiresAt = ttl == null ? null : clock.now() + ttl;
            data.put(key, new Entry(value, expiresAt));
            log.add(ttl == null ? "SET " + key + " " + value
                                : "SET " + key + " " + value + " EX " + num(ttl));
        }

        boolean delete(String key) {
            boolean existed = live(key) != null;
            data.remove(key);
            if (existed) { log.add("DEL " + key); }
            return existed;
        }

        /** A key past its deadline is absent, whether or not anything swept. */
        private Entry live(String key) {
            Entry entry = data.get(key);
            if (entry == null) { return null; }
            if (entry.expiresAt != null && entry.expiresAt <= clock.now()) {
                data.remove(key);
                return null;
            }
            return entry;
        }

        String get(String key) {
            Entry entry = live(key);
            return entry == null ? null : entry.value;
        }

        Double ttl(String key) {
            Entry entry = live(key);
            if (entry == null || entry.expiresAt == null) { return null; }
            return entry.expiresAt - clock.now();
        }

        List<String> keysInMemory() { return new ArrayList<>(new TreeMap<>(data).keySet()); }

        List<String> log() { return new ArrayList<>(log); }

        /** Active expiry. Reclaims memory for keys nobody reads. */
        List<String> sweep() {
            double now = clock.now();
            List<String> dead = new ArrayList<>();
            for (Map.Entry<String, Entry> row : data.entrySet()) {
                Entry entry = row.getValue();
                if (entry.expiresAt != null && entry.expiresAt <= now) {
                    dead.add(row.getKey());
                }
            }
            dead.forEach(data::remove);
            dead.sort(String::compareTo);
            return dead;
        }

        /** Rewrite the log from current state: no overwrites, no deletes. */
        List<String> compact() {
            log.clear();
            for (Map.Entry<String, Entry> row : new TreeMap<>(data).entrySet()) {
                Entry entry = row.getValue();
                log.add(entry.expiresAt == null
                    ? "SET " + row.getKey() + " " + entry.value
                    : "SET " + row.getKey() + " " + entry.value
                      + " EXAT " + num(entry.expiresAt));
            }
            return new ArrayList<>(log);
        }
    }

    public static void main(String[] args) {
        FakeClock clock = new FakeClock();
        KeyValueStore store = new KeyValueStore(clock);

        store.set("session:1", "ama", 30.0);
        store.set("config:theme", "dark", null);
        store.set("session:2", "bo", 90.0);

        System.out.println("get session:1 -> " + store.get("session:1"));
        System.out.println("ttl session:1 -> " + store.ttl("session:1"));
        System.out.println("ttl config:theme -> " + store.ttl("config:theme"));

        clock.advance(60);
        System.out.println("after 60s, session:1 -> " + store.get("session:1"));
        System.out.println("after 60s, session:2 -> " + store.get("session:2"));
        System.out.println("after 60s, config:theme -> " + store.get("config:theme"));

        store.set("session:3", "cem", 5.0);
        clock.advance(10);
        System.out.println("still in memory: " + store.keysInMemory());
        System.out.println("swept: " + store.sweep());
        System.out.println("after sweep: " + store.keysInMemory());

        System.out.println("delete config:theme -> " + store.delete("config:theme"));
        System.out.println("delete missing -> " + store.delete("nope"));
        System.out.println("log: " + store.log());
        System.out.println("compacted: " + store.compact());
    }
}
```

```output
get session:1 -> ama
ttl session:1 -> 30.0
ttl config:theme -> null
after 60s, session:1 -> null
after 60s, session:2 -> bo
after 60s, config:theme -> dark
still in memory: [config:theme, session:2, session:3]
swept: [session:3]
after sweep: [config:theme, session:2]
delete config:theme -> true
delete missing -> false
log: [SET session:1 ama EX 30, SET config:theme dark, SET session:2 bo EX 90, SET session:3 cem EX 5, DEL config:theme]
compacted: [SET session:2 bo EXAT 90]
```

Same behaviour throughout, including the absolute `EXAT` in the compacted log.

One Java detail worth copying: `Double` rather than `double` for `expiresAt`, so
that "no deadline" is `null` rather than a sentinel like `-1` or
`Double.MAX_VALUE`. Sentinels in a numeric field are how a key ends up expiring in
the year 292 million, and the boxed type makes the absence explicit and
type-checked. The cost is that `entry.expiresAt <= clock.now()` unboxes, so the
null check genuinely has to come first — which the code does, and which is the
kind of ordering a `NullPointerException` teaches you once.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expiry only in a background job | Correctness depends on a cron entry, and a stopped sweeper serves stale data indefinitely | Compare the deadline on read; the sweeper is for memory only |
| A timer per key | A million keys means a million timers | One subtraction, on read |
| Reading the system clock inside the store | Expiry becomes untestable without sleeping, so it stays untested | Inject a `Clock` |
| Writing relative TTLs into the snapshot | Every key's clock resets on restart — and the bug appears only after a restart, which is the worst time to find it | Store absolute deadlines |
| A reader-writer lock | `get` deletes expired keys, so it is a write | One lock, or move expiry off the read path |
| Compacting in place | A crash mid-rewrite loses the data the rewrite existed to protect | Write a new file, then swap |
| Treating a delete of a missing key as an error | Replaying the log twice breaks | `delete` returns whether it existed, appends nothing when it did not, and is therefore idempotent |

## The extension question

**"Now run it across twenty machines."**

Key lookup becomes a routing decision, and the first half of the answer is how
keys map to nodes. Plain modulo of the hash by the node count moves nearly every
key when a node is added or removed, so the answer is **consistent hashing** —
nodes and keys both placed on a ring, each key owned by the next node clockwise,
so adding a node moves only the keys in one arc. Virtual nodes smooth the
distribution, because a handful of random points on a ring is not an even split.

The second half is what the extension really tests: **expiry and replication
interact badly.** If each replica expires keys by its own clock, two replicas
disagree about whether a key exists, and the disagreement is invisible until a
client reads the wrong one. The standard fix is that only the primary expires a
key, and it propagates an explicit delete to the replicas — so expiry becomes a
write that replicates, rather than a local calculation. The lazy read-path check
stays as a safety net on the replicas, but it must not be the mechanism, because
clocks drift.

Worth closing with the honest trade: the single-node design on this page is
correct and simple precisely because one clock and one map agree with each other
by definition. Every distributed version gives that up, and the question is only
what you get in return.

:::keypoints
- Expiry is arithmetic on read, so an expired key is absent whether or not any job has run.
- The sweeper reclaims memory for keys nobody reads again. It is an optimisation, never part of correctness.
- A timer per key does not survive a few million keys; a deadline comparison costs one subtraction.
- `get` deletes expired keys, so it is a write — the same reader-writer-lock trap as the LRU cache, for a different reason.
- Durability is an append-only log replayed on start-up, with the flush interval left to the operator.
- Store absolute deadlines, never relative TTLs, or every key's clock resets on restart.
:::
