---
title: Design an LRU cache
description: A hash map for lookup and a doubly linked list for order, both O(1). Why sentinel nodes remove every null check, and what a read has to do to the list.
kind: lesson
track: lld
block: Design problems
order: 42
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Use a hash map from key to list node for constant-time lookup, and a doubly linked list for recency order so a node can be unlinked and re-inserted in constant time. The detail that catches people is that a successful read must also reorder the list.
faq:
  - question: Why a doubly linked list rather than a single one?
    answer: Because eviction removes from the back and a read moves a node from the middle to the front. Unlinking a node in constant time needs its predecessor, and only a doubly linked list has it without a scan.
  - question: Why sentinel head and tail nodes?
    answer: They remove every special case. With sentinels, unlinking and inserting never touch a null pointer and never need an if for the empty, single-element or last-element case, which is where hand-written list code goes wrong.
  - question: Does a get change the cache?
    answer: Yes, and that is the part most often forgotten. A read makes a key most recently used, so get mutates the ordering. A cache whose get is read-only is not an LRU cache.
  - question: What is the usual extension question?
    answer: Make it thread-safe, or switch the policy to LFU. The first exposes that every operation including get is a write; the second asks whether the eviction policy was separable from the storage.
---

A hash map gives constant-time lookup; a doubly linked list gives recency order.
Two structures, each doing the thing it is good at.

On this page you will learn:

- why a successful **read** must also reorder the list
- why the list must be doubly linked, and what sentinels remove
- why every operation here is a write, including `get`
- what striping buys, and what it quietly stops being

:::syntax
```python
map:  dict[key, Node]        # O(1) lookup — the node, not the value
list: head <-> ... <-> tail  # recency order, newest at the front
```

The map holds the *node*; everything else lives on the node. Split the value
into the map and the key into the list and a read needs both structures to agree
about two things.
:::

| What is actually graded | The answer |
| --- | --- |
| Whether `get` reorders | It must. A cache whose `get` is read-only is not an LRU cache — it evicts the key it just served |
| Why doubly linked | Eviction removes from the back and a read moves a node from the middle; unlinking in constant time needs the predecessor |
| Why sentinel head and tail | They remove every special case: no null pointers, and no `if` for empty, single-element or last-element |
| Whether a reader-writer lock works | No. `get` is a write — and this is the mistake that looks the most like good engineering |

:::note
`put` returns the evicted key rather than discarding it. A cache in front of a
write-back store has to know what it just threw away, and a signature returning
`None` gives the caller nowhere to learn it.
:::

## Clarify first

| Ask | Why it matters |
| --- | --- |
| What has to be O(1)? | Both `get` and `put`, almost always. That requirement is what forces the two data structures |
| Is the capacity in entries or in bytes? | Entries keeps it simple. Bytes means each entry has a size and eviction loops until there is room |
| Does a read count as a use? | Yes for LRU — and confirming it out loud is worth doing, because it is the behaviour candidates forget to implement |
| Thread-safe? | Ask. It is the extension question, and the answer changes whether `get` can be called concurrently at all |

## Entities and relationships

```text
  +-------------------------+
  |        LruCache         |
  +-------------------------+
  | capacity: int           |
  | by_key: {key -> Node}   |---------+   O(1) lookup
  | head, tail (SENTINELS)  |         |
  +-------------------------+         v
  | get(key)   -> value     |   +------------------------------+
  | put(key, value)         |   |            Node              |
  | _unlink(node)           |   +------------------------------+
  | _push_front(node)       |   | key, value                   |
  +-------------------------+   | prev -> Node, next -> Node   |
                                +------------------------------+

   head <-> [ MRU ] <-> [ ... ] <-> [ LRU ] <-> tail
     ^                                            ^
     sentinel: never holds data                   sentinel
```

The two sentinels are not an optimisation, they are what makes the list code
correct without branches. Every real node has a `prev` and a `next` that are
never `None`, so `_unlink` and `_push_front` are four assignments each with no
conditionals — and no empty-list, single-node or last-node special case to get
wrong.

## Why it works — two structures, each doing the thing it is good at

A hash map finds a key in constant time and knows nothing about order. A doubly
linked list maintains order and reorders in constant time but cannot find
anything. Pointing the map at the list's nodes gives both properties at once, and
that pairing is the entire idea.

```python
class Node:
    __slots__ = ("key", "value", "prev", "next")

    def __init__(self, key, value) -> None:
        self.key = key
        self.value = value
        self.prev: "Node | None" = None
        self.next: "Node | None" = None


class LruCache:
    """O(1) get and put: a dict for lookup, a doubly linked list for order."""

    def __init__(self, capacity: int) -> None:
        if capacity <= 0:
            raise ValueError("capacity must be positive")
        self.capacity = capacity
        self._by_key: dict[object, Node] = {}
        # Sentinels: they hold no data and remove every null check below.
        self._head = Node(None, None)          # most recently used side
        self._tail = Node(None, None)          # least recently used side
        self._head.next = self._tail
        self._tail.prev = self._head

    def _unlink(self, node: Node) -> None:
        node.prev.next = node.next
        node.next.prev = node.prev

    def _push_front(self, node: Node) -> None:
        node.prev = self._head
        node.next = self._head.next
        self._head.next.prev = node
        self._head.next = node

    def get(self, key):
        """A read is a use: it moves the key to the front."""
        node = self._by_key.get(key)
        if node is None:
            return None
        self._unlink(node)
        self._push_front(node)
        return node.value

    def put(self, key, value):
        """Returns the evicted key, or None if nothing was evicted."""
        node = self._by_key.get(key)
        if node is not None:
            node.value = value
            self._unlink(node)
            self._push_front(node)
            return None

        evicted = None
        if len(self._by_key) == self.capacity:
            victim = self._tail.prev               # the real LRU node
            self._unlink(victim)
            del self._by_key[victim.key]
            evicted = victim.key

        fresh = Node(key, value)
        self._by_key[key] = fresh
        self._push_front(fresh)
        return evicted

    def keys_mru_first(self) -> list:
        out = []
        node = self._head.next
        while node is not self._tail:
            out.append(node.key)
            node = node.next
        return out


cache = LruCache(3)
for key, value in [("a", 1), ("b", 2), ("c", 3)]:
    cache.put(key, value)
print("after a b c:", cache.keys_mru_first())

print("get a:", cache.get("a"), "->", cache.keys_mru_first())
print("evicted:", cache.put("d", 4), "->", cache.keys_mru_first())
print("get b:", cache.get("b"))
print("update c:", cache.put("c", 33), "->", cache.keys_mru_first())
print("evicted:", cache.put("e", 5), "->", cache.keys_mru_first())

try:
    LruCache(0)
except ValueError as error:
    print("rejected:", error)
```

```output
after a b c: ['c', 'b', 'a']
get a: 1 -> ['a', 'c', 'b']
evicted: b -> ['d', 'a', 'c']
get b: None
update c: None -> ['c', 'd', 'a']
evicted: a -> ['e', 'c', 'd']
rejected: capacity must be positive
```

Follow the second and third lines together, because they are the test an
interviewer actually runs.

After `a`, `b`, `c` the order is `c, b, a` — `a` is the least recently used and is
next to go. Then `get("a")` returns 1 **and moves `a` to the front**, so the order
becomes `a, c, b`. Now `b` is at the back. When `d` arrives and the cache is full,
the key evicted is `b`, not `a`.

That is the whole point of the problem. A cache whose `get` does not reorder would
have evicted `a` — the key that had just been read, and therefore the key most
likely to be read again. The `get b: None` line confirms it: `b` really is gone.

Two smaller behaviours matter too. `put("c", 33)` on an existing key updated the
value and moved it to the front without evicting anything, and the next insertion
then evicted `a` rather than `c`. And a capacity of zero is refused up front —
without that guard, the first `put` looks for a victim in an empty list and
corrupts the sentinels.

One honest note: Python ships `functools.lru_cache` and `collections.OrderedDict`
with `move_to_end`, and real code should use them. The hand-written version is
what interviews ask for, because the question is whether you can reason about the
two structures and the pointer surgery.

## Key method signatures

```text
  LruCache.get(key) -> value | None            # mutates the ordering
  LruCache.put(key, value) -> evicted_key | None
  LruCache._unlink(node) -> None               # 2 assignments, no branches
  LruCache._push_front(node) -> None           # 4 assignments, no branches
  EvictionPolicy.victim(cache) -> key          # see the extension question
```

`put` returning the evicted key rather than discarding it is a small decision with
real value: a cache in front of a write-back store has to know what it just threw
away, and a signature returning `None` gives the caller nowhere to learn it.

## Concurrency concerns

| The concern | The answer |
| --- | --- |
| Is `get` a read? | No — **every operation is a write.** Say this first: a reader mutates the linked list, so two concurrent `get` calls corrupt it exactly as two `put` calls would |
| What lock | One lock around the whole cache is the correct first answer. The critical section is a handful of pointer assignments, held for nanoseconds. Resist anything cleverer until measurement justifies it |
| Striping | N independent shards, each with its own lock and list, scales nearly linearly — and the eviction order becomes per-shard rather than global, so it is no longer a true LRU. State that trade rather than hiding it |
| What production actually does | Approximate LRU: sample a few keys and evict the oldest of them, avoiding a global order under contention altogether. Mentioning it shows you know the exact structure is the interview answer, not the production one |

## The same design in Java

```java
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class LruCacheDemo {

    static final class Node {
        final Object key;
        Object value;
        Node prev;
        Node next;

        Node(Object key, Object value) {
            this.key = key;
            this.value = value;
        }
    }

    static final class LruCache {
        private final int capacity;
        private final Map<Object, Node> byKey = new HashMap<>();
        private final Node head = new Node(null, null);   // most recently used
        private final Node tail = new Node(null, null);   // least recently used

        LruCache(int capacity) {
            if (capacity <= 0) {
                throw new IllegalArgumentException("capacity must be positive");
            }
            this.capacity = capacity;
            head.next = tail;
            tail.prev = head;
        }

        private void unlink(Node node) {
            node.prev.next = node.next;
            node.next.prev = node.prev;
        }

        private void pushFront(Node node) {
            node.prev = head;
            node.next = head.next;
            head.next.prev = node;
            head.next = node;
        }

        /** A read is a use: it moves the key to the front. */
        Object get(Object key) {
            Node node = byKey.get(key);
            if (node == null) { return null; }
            unlink(node);
            pushFront(node);
            return node.value;
        }

        /** Returns the evicted key, or null if nothing was evicted. */
        Object put(Object key, Object value) {
            Node node = byKey.get(key);
            if (node != null) {
                node.value = value;
                unlink(node);
                pushFront(node);
                return null;
            }

            Object evicted = null;
            if (byKey.size() == capacity) {
                Node victim = tail.prev;
                unlink(victim);
                byKey.remove(victim.key);
                evicted = victim.key;
            }

            Node fresh = new Node(key, value);
            byKey.put(key, fresh);
            pushFront(fresh);
            return evicted;
        }

        List<Object> keysMruFirst() {
            List<Object> out = new ArrayList<>();
            for (Node node = head.next; node != tail; node = node.next) {
                out.add(node.key);
            }
            return out;
        }
    }

    public static void main(String[] args) {
        LruCache cache = new LruCache(3);
        cache.put("a", 1);
        cache.put("b", 2);
        cache.put("c", 3);
        System.out.println("after a b c: " + cache.keysMruFirst());

        System.out.println("get a: " + cache.get("a") + " -> " + cache.keysMruFirst());
        System.out.println("evicted: " + cache.put("d", 4) + " -> " + cache.keysMruFirst());
        System.out.println("get b: " + cache.get("b"));
        System.out.println("update c: " + cache.put("c", 33) + " -> " + cache.keysMruFirst());
        System.out.println("evicted: " + cache.put("e", 5) + " -> " + cache.keysMruFirst());

        try {
            new LruCache(0);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

```output
after a b c: [c, b, a]
get a: 1 -> [a, c, b]
evicted: b -> [d, a, c]
get b: null
update c: null -> [c, d, a]
evicted: a -> [e, c, d]
rejected: capacity must be positive
```

Same eviction order, same reordering on read. Worth knowing for a Java interview:
`LinkedHashMap` has an access-ordered mode and a `removeEldestEntry` hook, so a
production LRU is about six lines —

```text
  new LinkedHashMap<K, V>(capacity, 0.75f, true) {
      protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
          return size() > capacity;
      }
  }
```

— and the `true` is the access-order flag that makes `get` reorder. Say that you
know it exists, then write the explicit version, because the question is about
the structures rather than the library.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A `get` that does not reorder | The defining mistake: the cache evicts the key it just served | A read makes a key most recently used, so `get` moves its node to the front |
| A singly linked list | Unlinking from the middle becomes a scan, so `get` is no longer constant time | Doubly linked, so the predecessor is already to hand |
| No sentinels | Null checks everywhere, and the empty and single-element cases are where the pointer bugs live | Sentinel head and tail: no branches in unlink or push-front |
| Forgetting to delete the evicted key from the map | The list shrinks and the map does not, so the cache leaks and eventually serves a node no longer in the list | Evict from both structures in one step |
| Storing the value in the map and the key in the list | A read now needs both structures to agree about two things | Put the node in the map and everything else on the node |
| A reader-writer lock | `get` is a write, so concurrent reads corrupt the list | One lock, or shards — never a reader-writer lock |

## The extension question

**"Change it to evict the least frequently used key instead."**

Start by saying what is wrong with the obvious answer: a count per key plus "scan
for the lowest" is not constant time, and a heap makes `get` logarithmic.

The constant-time structure is a **list of frequency buckets, each holding its own
LRU list.** The map points at a node as before, but each node also knows its
frequency, and the cache keeps a pointer to the lowest frequency currently in use.
A `get` moves the node from bucket `f` to bucket `f + 1`, creating that bucket if
needed; eviction takes the LRU node from the lowest bucket. Every step is pointer
assignment, so both operations stay O(1).

The second half of a complete answer is that LFU has a flaw LRU does not: **a key
that was popular once is hard to dislodge.** A page that trended last month keeps
a frequency of ten thousand and outlives keys being read right now. Real systems
fix it by ageing the counts periodically, or by counting within a window, and
mentioning that is what distinguishes someone who has implemented a cache from
someone who has memorised a structure.

The design question underneath — and the reason this is the extension asked — is
whether eviction was separable in the first place. If `put` reaches into
`tail.prev` directly, as the code above does, swapping the policy means editing
the cache. An `EvictionPolicy` with `record_access(node)` and `victim()` would
have made LFU a new class, which is the open/closed principle applied to the one
place in this design where change was predictable.

:::keypoints
- A hash map from key to *node*, plus a doubly linked list for recency: each structure does the thing it is good at.
- A successful `get` reorders the list. A cache whose read does nothing evicts the key it just served.
- The list must be doubly linked, because unlinking a node from the middle in constant time needs its predecessor.
- Sentinel head and tail nodes remove every null check and every special case.
- Evict from the map and the list together, or the cache leaks and then serves a node that is no longer linked.
- Every operation is a write, so a reader-writer lock is wrong: use one lock, and reach for shards only when measurement says so.
:::
