---
title: Iterator: walking a collection without exposing it
description: Separating the traversal from the collection. The one-shot trap that catches everyone — a generator and a Java stream are empty the second time you use them.
kind: lesson
track: lld
block: Patterns
order: 28
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: An iterator lets callers walk a collection without knowing how it stores things, and lets one collection offer several traversals. The trap worth knowing is reusability — an iterable gives a fresh iterator each time, while a generator or a stream is consumed and is empty on the second pass.
faq:
  - question: What is the difference between an iterable and an iterator?
    answer: An iterable can produce an iterator, as many times as asked. An iterator is one position in one traversal and is used up as it advances. A list is an iterable; the thing a for loop makes from it is an iterator.
  - question: Why is my generator empty the second time?
    answer: Because a generator is an iterator, not an iterable factory. Iterating it advances it to the end, and there is nothing left. If you need a second pass, call the generator function again or keep the result in a list.
  - question: Why not just return the internal list?
    answer: Because the caller can then change it, and the collection can never change how it stores anything. Returning an iterator gives read access without giving away either the data or the representation.
  - question: What happens if the collection changes during iteration?
    answer: In Python, a dictionary raises RuntimeError and a list silently skips elements. In Java most collections raise ConcurrentModificationException, though not always — the observer page shows a common case where it does not.
---

An iterator lets callers walk a collection without knowing how it stores things,
and lets one collection offer several traversals.

On this page you will learn:

- the difference between an iterable and an iterator, and why it is the whole page
- why a generator or a stream is empty the second time you use it
- why separating the *position* from the collection is what makes nested loops possible
- when laziness is the point, and when it is a bug waiting to happen

:::syntax
```python
class Playlist:
    def __iter__(self):                 # ITERABLE: a fresh position each call
        return iter(self._tracks)

def rotated(playlist):
    yield from ...                      # ITERATOR: it *is* the position, used once
```

An object with `__iter__` can be walked many times. A function that returns an
iterator can be walked once.
:::

| Which have you got? | Iterable | Iterator |
| --- | --- | --- |
| What it is | Something that can produce a position | One position, in one traversal |
| Reusable? | Yes — a new iterator every time it is asked | No: advancing it uses it up |
| Examples | A list, a `Playlist`, anything with `__iter__` | A generator, a Java `Stream`, `list.__iter__()`'s result |
| Second pass gives | The full traversal again | Nothing — silently, in Python and with an `Iterator` in Java |

| Problem it solves | When to use it | When not to |
| --- | --- | --- |
| Callers that must know how a collection stores its data, and a collection that can only be walked by one caller at a time because it owns the position | You want read access without handing over the data or freezing the representation | You are hand-writing `__next__` when a generator would do — unless the result must be reusable |

## One collection, two traversals, and a trap

```python
from dataclasses import dataclass, field
from typing import Iterator


@dataclass
class Playlist:
    """The list stays private. Callers get traversals, not the data."""

    _tracks: list[str] = field(default_factory=list)

    def add(self, track: str) -> None:
        self._tracks.append(track)

    def __iter__(self) -> Iterator[str]:
        return iter(self._tracks)          # a FRESH iterator every time

    def __len__(self) -> int:
        return len(self._tracks)

    def starting_at(self, index: int) -> Iterator[str]:
        """A second traversal order, as a generator: lazy and one-shot."""
        for offset in range(len(self._tracks)):
            yield self._tracks[(index + offset) % len(self._tracks)]


playlist = Playlist()
for track in ("alpha", "beta", "gamma"):
    playlist.add(track)

print("iterable, pass one: ", list(playlist))
print("iterable, pass two: ", list(playlist))

rotated = playlist.starting_at(1)
print("generator, pass one:", list(rotated))
print("generator, pass two:", list(rotated))
```

```output
iterable, pass one:  ['alpha', 'beta', 'gamma']
iterable, pass two:  ['alpha', 'beta', 'gamma']
generator, pass one: ['beta', 'gamma', 'alpha']
generator, pass two: []
```

The last line is the one that catches people. Nothing raised. The second pass
produced an empty list, and code that counts something on a first pass and sums it
on a second gets a correct count and a total of zero.

## Why it works — traversal is separated from storage

Two things are being separated, and it is worth naming both.

**The caller stops knowing how the data is stored.** `Playlist` could switch from
a list to a deque, a database cursor, or a file read line by line, and no `for`
loop over it changes. That is the same benefit the repository page describes, at
a smaller scale.

**The collection stops owning the position.** This is the part the name points
at. A collection that offered `first()` and `next()` could only be walked by one
caller at a time, because the position would live on the collection. An iterator
is a *separate object holding the position*, so two loops over the same playlist
can run at once, nested, without interfering.

That second property is exactly what the one-shot trap violates. Compare:

```text
  ITERABLE  (Playlist)        __iter__ builds a NEW position each call
      list(playlist)  -> iterator A -> exhausted, discarded
      list(playlist)  -> iterator B -> full traversal again

  ITERATOR  (generator)       IS the position; there is only ever one
      list(rotated)   -> advances it to the end
      list(rotated)   -> already at the end, yields nothing
```

The rule that follows is short enough to memorise: **a function that returns an
iterator can be used once; an object with `__iter__` can be used many times.** If
you are writing something callers will iterate more than once, return a
collection or make the object iterable — do not hand back a generator.

The reason generators exist anyway is that laziness is sometimes the whole point:
`starting_at` on a playlist of a million tracks produces values as asked rather
than building a second million-element list, and a traversal over a file or a
network cursor could not be materialised at all.

:::warning
A function that returns an iterator can be used once. If callers will iterate
more than once, return a list or a tuple, or make the object iterable — do not
hand back a generator. The failure is silent: a first pass that counts correctly
and a second that totals zero.
:::

## The same two behaviours in Java

```java
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.stream.Stream;

public class PlaylistIteration {

    static final class Playlist implements Iterable<String> {
        private final List<String> tracks = new ArrayList<>();

        void add(String track) { tracks.add(track); }

        /** A fresh iterator every time, so the playlist is reusable. */
        public Iterator<String> iterator() { return tracks.iterator(); }

        /** A second traversal order, written by hand to show the mechanics. */
        Iterator<String> startingAt(int index) {
            return new Iterator<>() {
                private int seen = 0;

                public boolean hasNext() { return seen < tracks.size(); }

                public String next() {
                    String track = tracks.get((index + seen) % tracks.size());
                    seen++;
                    return track;
                }
            };
        }
    }

    static List<String> drain(Iterator<String> iterator) {
        List<String> out = new ArrayList<>();
        while (iterator.hasNext()) { out.add(iterator.next()); }
        return out;
    }

    public static void main(String[] args) {
        Playlist playlist = new Playlist();
        for (String track : List.of("alpha", "beta", "gamma")) { playlist.add(track); }

        List<String> passOne = new ArrayList<>();
        for (String track : playlist) { passOne.add(track); }
        List<String> passTwo = new ArrayList<>();
        for (String track : playlist) { passTwo.add(track); }
        System.out.println("iterable, pass one:  " + passOne);
        System.out.println("iterable, pass two:  " + passTwo);

        Iterator<String> rotated = playlist.startingAt(1);
        System.out.println("iterator, pass one:  " + drain(rotated));
        System.out.println("iterator, pass two:  " + drain(rotated));

        Stream<String> stream = playlist.tracks.stream();
        System.out.println("stream, pass one:    " + stream.toList());
        try {
            stream.toList();
        } catch (IllegalStateException e) {
            System.out.println("stream, pass two:    " + e.getMessage());
        }
    }
}
```

```output
iterable, pass one:  [alpha, beta, gamma]
iterable, pass two:  [alpha, beta, gamma]
iterator, pass one:  [beta, gamma, alpha]
iterator, pass two:  []
stream, pass one:    [alpha, beta, gamma]
stream, pass two:    stream has already been operated upon or closed
```

Java draws the same line and is louder about it. Reusing an exhausted `Iterator`
gives an empty result silently, exactly as Python does — but reusing a `Stream`
throws `IllegalStateException` with a message that says precisely what happened.
That is a better design, and it is worth knowing which of the two you are holding:
`Iterable` is reusable, `Iterator` and `Stream` are not.

Implementing `Iterable` rather than exposing the list is what makes
`for (String track : playlist)` work at all. The anonymous `Iterator<>` in
`startingAt` is the pattern in its original form — an object holding `seen`, with
`hasNext` and `next` — and it is useful to have written one once, because it
makes clear that the position is state living outside the collection.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Returning a generator where callers iterate twice | The silent-empty bug: a correct count on the first pass and a total of zero on the second | Return a list or a tuple, or make the object iterable |
| Exposing the backing collection | `return self._tracks` lets a caller append to your internals, and freezes your representation for ever | Return an iterator, which gives read access and nothing else |
| Modifying the collection while looping over it | A list silently skips, a dictionary raises, and Java sometimes raises and sometimes does not | Iterate a copy whenever the loop body can change the collection |
| An iterator that holds a resource with no close | A traversal over a file or a cursor with no defined end | A context manager in Python; try-with-resources in Java |
| Writing `__next__` when a generator would do | The protocol by hand, for no benefit | A generator function is already an iterator — hand-write it only when you need extra operations on it |

## Practice

A `Folder` can contain files and other folders. You want
`for item in folder` to visit every file at any depth. What does `__iter__` look
like, and what is the risk?

### Answer

It is a generator that yields each file and recursively yields from each
subfolder — in Python, `yield from child` inside the loop, which is why the
construct exists. The structural risk is a cycle: a symbolic link or a parent
reference makes the traversal infinite, and because it is lazy the symptom is a
loop that never ends rather than an error, so keep a set of visited folder
identities and skip repeats. The design risk is the one this page is about: a
generator-based `__iter__` is fine precisely because `__iter__` is *called again*
on each new loop, so the folder stays reusable even though each traversal is
one-shot. That distinction — a generator *function* behind `__iter__` is
reusable, a generator *object* handed out directly is not — is the thing worth
being able to state clearly.

:::keypoints
- An iterable produces a fresh iterator each time it is asked; an iterator is one position and is used up as it advances.
- The position lives outside the collection, which is what lets two loops over the same object run at once, nested.
- A generator or a stream is one-shot. Python goes silently empty; Java's `Stream` at least throws.
- A generator *function* behind `__iter__` stays reusable, because `__iter__` is called again on each loop. A generator *object* handed out directly is not.
- Return an iterator rather than the backing collection, or the caller can change your internals and you can never change your representation.
- Laziness is the point when the collection is huge or is a file or cursor that could not be materialised at all.
:::
