---
title: Java equals, hashCode and toString
description: Why two identical objects are not equal by default, the rule that ties equals to hashCode, and what happens in a HashSet when you break it.
kind: lesson
track: java
block: F · Objects
order: 40
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: By default equals compares references, so two objects with identical values are not equal. Override equals to compare values, and you must override hashCode to match, or hash-based collections will not find your objects.
faq:
  - question: Why must hashCode change when equals does?
    answer: Because a HashMap uses the hash code to pick the bucket and equals only to confirm. Two equal objects with different hash codes land in different buckets and never meet.
  - question: What happens if I get it wrong?
    answer: A HashSet accepts duplicates, and a HashMap lookup with an equal key returns null. Nothing throws, so the bug shows up as missing data.
  - question: Do I have to write these by hand?
    answer: No. Use Objects.equals and Objects.hash, or make the class a record, which generates all three correctly.
  - question: Can hashCode return the same value for everything?
    answer: It is legal and ruins performance. Every entry lands in one bucket, so lookups become a linear search.
  - question: Why does my object print as letters and numbers?
    answer: Because the default toString prints the class name and an identity in hexadecimal. Override it, and never rely on the default in a log.
---

Two objects with identical contents are **not** equal by default.

```java Points.java
public class Points {
    static class Point {
        int x;
        int y;

        Point(int x, int y) {
            this.x = x;
            this.y = y;
        }
    }

    public static void main(String[] args) {
        Point a = new Point(1, 2);
        Point b = new Point(1, 2);

        System.out.println(a == b);
        System.out.println(a.equals(b));
    }
}
```

```output
false
false
```

`==` compares references, which you knew. `equals` also returned false, because
the version inherited from `Object` **is** a reference comparison.

So an untouched class gives you two ways of asking the same unhelpful question.

## Overriding equals

```java Points.java
import java.util.Objects;

public class Points {
    static class Point {
        final int x;
        final int y;

        Point(int x, int y) {
            this.x = x;
            this.y = y;
        }

        @Override
        public boolean equals(Object other) {
            if (this == other) {
                return true;
            }
            if (!(other instanceof Point point)) {
                return false;
            }
            return x == point.x && y == point.y;
        }

        @Override
        public int hashCode() {
            return Objects.hash(x, y);
        }

        @Override
        public String toString() {
            return "Point(" + x + ", " + y + ")";
        }
    }

    public static void main(String[] args) {
        Point a = new Point(1, 2);
        Point b = new Point(1, 2);
        Point c = new Point(3, 4);

        System.out.println(a.equals(b));
        System.out.println(a.equals(c));
        System.out.println(a == b);
        System.out.println(a.hashCode() == b.hashCode());
        System.out.println(a);
    }
}
```

```output
true
false
false
true
Point(1, 2)
```

Three methods, and each line of output is one of them:

- `equals` compares the values, so `(1, 2)` equals `(1, 2)` and not `(3, 4)`
- `==` is still `false`, because they are still two objects
- the hash codes match, which the next section explains
- `toString` gives something a human can read

`other instanceof Point point` both tests the type and declares `point` in one
step. That is pattern matching, available since Java 16, and it replaces the
older cast-on-the-next-line version.

## The signature has to be exact

```java Broken.java
public class Broken {
    static class Point {
        final int x;
        final int y;

        Point(int x, int y) {
            this.x = x;
            this.y = y;
        }

        public boolean equals(Point other) {
            return x == other.x && y == other.y;
        }
    }

    public static void main(String[] args) {
        Point a = new Point(1, 2);
        Point b = new Point(1, 2);
        Object asObject = b;

        System.out.println(a.equals(b));
        System.out.println(a.equals(asObject));
    }
}
```

```output
true
false
```

Two calls, same object, different answers.

`equals(Point other)` does not override anything. `Object.equals` takes an
`Object`, so this is an **overload** sitting next to the inherited method.

Which one runs is chosen at compile time from the declared type (lesson 24). With
a `Point` variable you get the new one; with an `Object` variable — which is what
every collection holds internally — you get the inherited reference comparison.

:::warning
`equals` must take `Object`. Writing `@Override` on it makes the compiler check
that, and is the whole reason to write the annotation.
:::

## Why hashCode must match

```java Sets.java
import java.util.HashSet;
import java.util.Set;

public class Sets {
    static class Point {
        final int x;
        final int y;

        Point(int x, int y) {
            this.x = x;
            this.y = y;
        }

        @Override
        public boolean equals(Object other) {
            return other instanceof Point point && x == point.x && y == point.y;
        }
    }

    public static void main(String[] args) {
        Set<Point> points = new HashSet<>();

        points.add(new Point(1, 2));
        points.add(new Point(1, 2));

        System.out.println(points.size());
        System.out.println(points.contains(new Point(1, 2)));
    }
}
```

```output
2
false
```

Two "equal" objects in a set that holds each value once, and a `contains` that
cannot find a value which is definitely in there.

`equals` was overridden and `hashCode` was not. A `HashSet` uses the hash code to
choose a bucket and `equals` only to confirm a match inside it — so two objects
with different hash codes never get compared at all.

Adding `hashCode` fixes both lines:

```java Sets.java
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

public class Sets {
    static class Point {
        final int x;
        final int y;

        Point(int x, int y) {
            this.x = x;
            this.y = y;
        }

        @Override
        public boolean equals(Object other) {
            return other instanceof Point point && x == point.x && y == point.y;
        }

        @Override
        public int hashCode() {
            return Objects.hash(x, y);
        }
    }

    public static void main(String[] args) {
        Set<Point> points = new HashSet<>();

        points.add(new Point(1, 2));
        points.add(new Point(1, 2));

        System.out.println(points.size());
        System.out.println(points.contains(new Point(1, 2)));
    }
}
```

```output
1
true
```

:::keypoints
Override both or neither. `equals` without `hashCode` is a silent bug, and it
only appears once the object reaches a `HashSet`, a `HashMap` key, or a
`distinct()` call.
:::

## Why it works

The contract is one sentence: **if two objects are equal, they must return the
same hash code.**

The reverse is not required. Two unequal objects may share a hash code — that is
a collision, and the collection handles it by comparing with `equals` inside the
bucket.

That asymmetry explains everything on this page:

| | Allowed? | Consequence |
| --- | --- | --- |
| Equal, same hash | Yes | correct |
| Unequal, same hash | Yes | slower, still correct |
| Equal, **different hash** | **No** | the collection cannot find your object |

`Objects.hash(x, y)` combines the fields for you and matches whatever `equals`
compares, as long as you pass it the same fields.

A hash code must also be **stable while the object is in a collection**, which is
lesson 19's mutable-key trap seen from the other side.

## toString

```java Printing.java
public class Printing {
    static class Bare {
        int value = 1;
    }

    static class Described {
        int value = 1;

        @Override
        public String toString() {
            return "Described(value=" + value + ")";
        }
    }

    public static void main(String[] args) {
        System.out.println(new Described());
        System.out.println("concatenated: " + new Described());

        String bare = new Bare().toString();
        System.out.println(bare.startsWith("Printing$Bare@"));
    }
}
```

```output
Described(value=1)
concatenated: Described(value=1)
true
```

The last line is a check rather than a printout, deliberately. The default
`toString` is the class name, an `@`, and the identity hash code in hexadecimal —
and that number **changes on every run**, so it cannot be printed on a page whose
output is compared on every build.

That is also the reason not to rely on it in a log: `Printing$Bare@1b6d3586` tells
a reader nothing about the object's state.

## Records do all three

```java Records.java
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class Records {
    record Point(int x, int y) {}

    public static void main(String[] args) {
        Point a = new Point(1, 2);
        Point b = new Point(1, 2);

        System.out.println(a);
        System.out.println(a.equals(b));
        System.out.println(a.hashCode() == b.hashCode());
        System.out.println(a == b);

        Set<Point> points = new HashSet<>(List.of(a, b));
        System.out.println(points.size());

        try {
            Set.of(a, b);
        } catch (IllegalArgumentException e) {
            System.out.println("Set.of refused: " + e.getMessage());
        }
    }
}
```

```output
Point[x=1, y=2]
true
true
false
1
Set.of refused: duplicate element: Point[x=1, y=2]
```

One line of declaration, all three methods correct, and the set holds one
element.

The last two lines are a bonus. `new HashSet<>(...)` drops a duplicate quietly,
while `Set.of` **throws** on one — it treats a repeated element as a mistake in
your code rather than something to tidy up. Both agreed that these two records
are the same value, which is the record's generated `equals` and `hashCode`
doing their job.

If the class is data, this is the answer. Write `equals` and `hashCode` by hand
only when the class is not a simple value — when some field should be excluded,
for instance, or when equality means something other than "all parts match".

## Common mistakes

**`equals` taking your own type.** It is an overload, not an override. Use
`Object` and `@Override`.

**Overriding `equals` without `hashCode`.** Duplicates in sets, lookups that
return null.

**Using fields in `hashCode` that `equals` ignores,** or the reverse. They must
agree.

**A mutable field in `equals`.** Change it after adding the object to a set and
the object becomes unreachable.

**Returning a constant from `hashCode`.** Legal, and every entry lands in one
bucket.

**Relying on the default `toString`.** It prints an identity that changes every
run.

## Practice

```java Practice.java
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;

public class Practice {
    static class Key {
        String name;

        Key(String name) {
            this.name = name;
        }

        @Override
        public boolean equals(Object other) {
            return other instanceof Key key && Objects.equals(name, key.name);
        }

        @Override
        public int hashCode() {
            return Objects.hash(name);
        }
    }

    public static void main(String[] args) {
        Map<Key, String> map = new HashMap<>();
        Key key = new Key("first");

        map.put(key, "a value");
        System.out.println(map.get(new Key("first")));

        key.name = "changed";
        System.out.println(map.get(new Key("changed")));
        System.out.println(map.get(key));
        System.out.println(map.size());
    }
}
```

<details><summary>equals and hashCode are both correct. What goes wrong?</summary>

```output
a value
null
null
1
```

Both methods are right, and the entry is still lost.

The first lookup worked: a fresh `Key("first")` hashes to the same bucket and
compares equal.

Then `key.name` changed. The entry is still filed under the hash code of
`"first"`, so a search for `"changed"` looks in the wrong bucket — and a search
with `key` itself now computes the new hash code and looks in that same wrong
place.

The size says 1, so nothing was removed. It simply cannot be found.

A key must be immutable. Make the field `final`, or use a record.

</details>

```java Practice.java
import java.util.Objects;

public class Practice {
    static class Version {
        final int major;
        final int minor;

        Version(int major, int minor) {
            this.major = major;
            this.minor = minor;
        }

        @Override
        public boolean equals(Object other) {
            return other instanceof Version v && major == v.major;
        }

        @Override
        public int hashCode() {
            return Objects.hash(major, minor);
        }
    }

    public static void main(String[] args) {
        Version a = new Version(2, 1);
        Version b = new Version(2, 9);

        System.out.println(a.equals(b));
        System.out.println(a.hashCode() == b.hashCode());
    }
}
```

<details><summary>equals uses one field and hashCode uses two. Which line is the bug?</summary>

```output
true
false
```

Both lines together are the bug: the objects are equal and their hash codes
differ, which is the one combination the contract forbids.

In a `HashMap` these two would land in different buckets, so a lookup with one
would never find the other — even though `equals` says they are the same.

The fix is to make them agree. Either `hashCode` uses only `major`, or `equals`
compares both. Deciding which is a design question about what "the same version"
means.

</details>

:::keypoints
- Default `equals` compares references, so identical objects are not equal.
- `equals` must take `Object`. With your own type it is an overload and behaves
  differently depending on the variable's type.
- Equal objects must return the same hash code, or hash collections cannot find
  them.
- Override both or neither.
- A record generates all three correctly, and is the right answer for data.
:::
