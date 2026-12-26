---
title: "Java: UnsupportedOperationException on a list"
description: Why adding to List.of throws instead of failing to compile, the three kinds of fixed list that behave differently, and how to get a changeable copy.
kind: error
track: java
slug: unsupportedoperationexception
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: You tried to change a collection that cannot be changed. List.of, Arrays.asList and Collections.unmodifiableList all refuse, in three slightly different ways. Wrap it in new ArrayList<>(...) when you need to modify it.
related:
  - concurrentmodificationexception
  - arrayindexoutofbounds
faq:
  - question: Why is it not a compile error?
    answer: Because an immutable list is still a List, and List declares add. Expressing "a list without add" in the type system would mean splitting the interface and changing every method that accepts a list.
  - question: Why does the exception have no message?
    answer: Because the library throws it from a one-line helper with nothing to add. The stack trace is the diagnosis — the class name in it tells you which kind of list you have.
  - question: Does Arrays.asList behave the same?
    answer: Not quite. It is fixed-size rather than immutable: set works and writes through to the array, while add and remove throw.
  - question: How do I make it changeable?
    answer: Copy it — new ArrayList<>(original). That gives a growable list with the same contents and no link to the source.
  - question: Can I tell which kind I have without running it?
    answer: Not from the type, which is the real complaint. Check where the list came from, and name methods that return a fixed list clearly.
---

```java App.java
import java.util.List;

public class App {
    public static void main(String[] args) {
        List<String> names = List.of("ana", "bo");

        names.add("cy");
        System.out.println(names);
    }
}
```

```output
Exception in thread "main" java.lang.UnsupportedOperationException
	at java.base/java.util.ImmutableCollections.uoe(ImmutableCollections.java:142)
	at java.base/java.util.ImmutableCollections$AbstractImmutableCollection.add(ImmutableCollections.java:147)
	at App.main(App.java:7)
[exit status 1]
```

No message at all, so the trace is the diagnosis. The middle frame names
`ImmutableCollections`, which tells you what kind of list you are holding.

`uoe` is the library's one-line helper for throwing this. Seeing it in a trace
means "something asked an immutable collection to change".

## Why it is not a compile error

An immutable list is still a `List`, and `List` declares `add`. To reject this at
compile time, the library would need a separate interface without the modifying
methods — and every method that currently accepts a `List` would have to choose
one.

It is a known trade-off rather than an oversight. The cost is that the type tells
you nothing about whether a list can be changed.

## The three kinds, which differ

```java App.java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

public class App {
    static void attempt(String label, Runnable action) {
        try {
            action.run();
            System.out.println(label + ": worked");
        } catch (UnsupportedOperationException e) {
            System.out.println(label + ": threw UnsupportedOperationException");
        }
    }

    public static void main(String[] args) {
        List<String> immutable = List.of("ana", "bo");
        String[] array = {"ana", "bo"};
        List<String> fixedSize = Arrays.asList(array);
        List<String> view = Collections.unmodifiableList(new ArrayList<>(List.of("ana", "bo")));

        attempt("List.of set      ", () -> immutable.set(0, "x"));
        attempt("List.of add      ", () -> immutable.add("x"));
        attempt("asList set       ", () -> fixedSize.set(0, "x"));
        attempt("asList add       ", () -> fixedSize.add("x"));
        attempt("unmodifiable set ", () -> view.set(0, "x"));

        System.out.println("the array after asList set: " + Arrays.toString(array));
    }
}
```

```output
List.of set      : threw UnsupportedOperationException
List.of add      : threw UnsupportedOperationException
asList set       : worked
asList add       : threw UnsupportedOperationException
unmodifiable set : threw UnsupportedOperationException
the array after asList set: [x, bo]
```

Three kinds, three behaviours:

| Source | `set` | `add` / `remove` |
| --- | --- | --- |
| `List.of(...)` | throws | throws |
| `Arrays.asList(array)` | **works**, writes through to the array | throws |
| `Collections.unmodifiableList(...)` | throws | throws |

`Arrays.asList` is the odd one. It is a **fixed-size view over the array**, not
an immutable list: the length cannot change, so `set` is fine and `add` is not —
and `set` changed the original array, as the last line shows.

## Where these lists come from

```java App.java
import java.util.Arrays;
import java.util.List;

public class App {
    static List<String> fromVarargs(String... values) {
        return Arrays.asList(values);
    }

    public static void main(String[] args) {
        List<String> a = List.of("x");
        List<String> b = fromVarargs("x");
        List<String> c = "x,y".lines().toList();
        List<String> d = List.copyOf(b);

        for (List<String> list : List.of(a, b, c, d)) {
            try {
                list.add("extra");
                System.out.println("changeable");
            } catch (UnsupportedOperationException e) {
                System.out.println("fixed: " + list.getClass().getSimpleName());
            }
        }
    }
}
```

```output
fixed: List12
fixed: ArrayList
fixed: ListN
fixed: List12
```

Four lists, all refusing, and the class names tell you which is which.

The second says `ArrayList` — but it is `java.util.Arrays$ArrayList`, the inner
class `Arrays.asList` returns, **not** `java.util.ArrayList`. Two different
classes with the same simple name, and the one you can actually add to is the
other one.

That is worth knowing because a debugger showing "ArrayList" is not proof that a
list can grow.

Also note `Stream.toList()`, used for the third: it returns an unmodifiable list,
unlike `collect(Collectors.toList())`, which traditionally returns a mutable one.

## The fix

```java App.java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class App {
    public static void main(String[] args) {
        List<String> fixed = List.of("ana", "bo");

        List<String> changeable = new ArrayList<>(fixed);
        changeable.add("cy");

        System.out.println(fixed);
        System.out.println(changeable);

        List<String> fromArray = new ArrayList<>(Arrays.asList("ana", "bo"));
        fromArray.add("cy");
        System.out.println(fromArray);
    }
}
```

```output
[ana, bo]
[ana, bo, cy]
[ana, bo, cy]
```

`new ArrayList<>(original)` copies the contents into a growable list. The
original is untouched, and the two have no further connection.

`new ArrayList<>(Arrays.asList(...))` is the idiom for the same thing from an
array, and is why that doubled-up expression appears so often in Java code.

## How to fix it, in 20 seconds

1. Find the collection on the line the trace names.
2. Trace where it came from: `List.of`, `Arrays.asList`, `toList()` or an
   unmodifiable wrapper.
3. Wrap it in `new ArrayList<>(...)` if you need to change it.
4. If it is a field you are handing out, return `List.copyOf(...)` instead and
   change it internally.

:::keypoints
- The exception has no message; the class in the trace tells you the list kind.
- It is a run-time refusal because an immutable list is still a `List`.
- `Arrays.asList` allows `set` and writes through to the array; `add` throws.
- `new ArrayList<>(original)` gives a changeable copy.
:::
