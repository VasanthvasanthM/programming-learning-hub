---
title: Java copy vs reference
description: Why assigning an object does not copy it, what a method can and cannot change about its arguments, and how far a copy of a collection actually goes.
kind: lesson
track: java
block: C · Data structures
order: 22
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: Assigning a number copies the value. Assigning an object copies the reference, so both names then reach the same object. Java always passes arguments by value, and for an object the value passed is that reference.
faq:
  - question: Is Java pass by value or pass by reference?
    answer: Always pass by value. For an object the value copied is the reference, so a method can change the object it was given but cannot replace it.
  - question: Why did my method change my list?
    answer: Because it received a reference to your list, not a copy. Pass List.copyOf(list) if it must not be changed.
  - question: What is a shallow copy?
    answer: One that copies the container and not the things inside it. So adding to one list does not affect the other, but editing an element shows up in both.
  - question: How do I copy deeply?
    answer: Copy each element yourself, usually with a copy constructor on the element type. Java has no general deep copy, and clone is best avoided.
  - question: Do records help?
    answer: Yes. A record whose parts cannot change cannot be changed by anyone, so sharing it is as safe as copying it.
---

Lesson 3 said a number variable holds a value and an object variable holds a
reference. This is where that starts to matter.

```java Copying.java
import java.util.ArrayList;
import java.util.List;

public class Copying {
    public static void main(String[] args) {
        int a = 5;
        int b = a;
        b = 9;
        System.out.println(a + " " + b);

        List<String> first = new ArrayList<>(List.of("ana"));
        List<String> second = first;
        second.add("bo");
        System.out.println(first + " " + second);
    }
}
```

```output
5 9
[ana, bo] [ana, bo]
```

Two assignments that look alike and behave differently.

`int b = a` copied the number, so changing `b` left `a` alone.

`List<String> second = first` copied the **reference**. There is one list with
two names.

Java has no assignment that copies an object. If you want a second list, ask for
one.

**What a method can do to your arguments**

| Inside the method | The caller sees it |
| --- | --- |
| `list.add(x)`, `arr[0] = x`, `obj.setX(1)` | **Yes** |
| `list = new ArrayList<>()` | No — only the local name moved |

Java is always **pass by value**. For an object, the value passed is the
reference.

| Copy | Depth |
| --- | --- |
| `=` | None — a second name |
| `new ArrayList<>(other)`, `arr.clone()`, `List.copyOf` | **Shallow** — elements shared |
| Copying each element yourself | Deep |

## What a method can do to your arguments

```java Passing.java
import java.util.ArrayList;
import java.util.List;

public class Passing {
    static void addOne(int number) {
        number = number + 1;
    }

    static void addItem(List<String> names) {
        names.add("added");
    }

    static void replace(List<String> names) {
        names = new ArrayList<>(List.of("replaced"));
    }

    public static void main(String[] args) {
        int count = 1;
        addOne(count);
        System.out.println(count);

        List<String> names = new ArrayList<>(List.of("ana"));
        addItem(names);
        System.out.println(names);

        replace(names);
        System.out.println(names);
    }
}
```

```output
1
[ana, added]
[ana, added]
```

Three calls, one rule.

- `addOne` could not change `count`, because the parameter is a copy of the
  number.
- `addItem` could change the list, because the parameter is a copy of the
  *reference*, and that copy points at the caller's list.
- `replace` changed nothing, because assigning to the parameter re-pointed the
  local copy only.

That is what "Java is always pass by value" means. The value passed for an object
is a reference, so a method can modify what it was given and cannot hand back
something different.

## Making an actual copy

```java Actual.java
import java.util.ArrayList;
import java.util.List;

public class Actual {
    public static void main(String[] args) {
        List<String> original = new ArrayList<>(List.of("ana", "bo"));

        List<String> copy = new ArrayList<>(original);
        copy.add("cy");

        System.out.println(original);
        System.out.println(copy);
        System.out.println(original == copy);
        System.out.println(original.equals(new ArrayList<>(original)));
    }
}
```

```output
[ana, bo]
[ana, bo, cy]
false
true
```

`new ArrayList<>(original)` builds a second list with the same contents. Two
objects, equal contents.

The same shape works elsewhere: `new HashMap<>(map)`, `new HashSet<>(set)`,
`Arrays.copyOf(array, array.length)`, `List.copyOf(original)`.

## How far the copy goes

Here is the part that catches people who already know everything above.

```java Shallow.java
import java.util.ArrayList;
import java.util.List;

public class Shallow {
    static class Order {
        String status = "new";
    }

    public static void main(String[] args) {
        List<Order> original = new ArrayList<>();
        original.add(new Order());

        List<Order> copy = new ArrayList<>(original);

        copy.add(new Order());
        copy.get(0).status = "paid";

        System.out.println(original.size() + " " + copy.size());
        System.out.println(original.get(0).status);
        System.out.println(original.get(0) == copy.get(0));
    }
}
```

```output
1 2
paid
true
```

The copy is a real second list: adding to it left the original at one element.

But the element inside both lists is **the same order object**, so editing it
through the copy changed what the original sees.

This is a shallow copy, and it is what every collection copy constructor gives
you. The container is duplicated; the contents are shared.

Whether that matters depends on what is inside:

- `String`, boxed numbers, enum constants and records cannot be changed by
  anyone, so sharing them is the same as copying them
- anything mutable — your own classes, nested collections, `StringBuilder`,
  arrays — is shared

## Copying deeply

Java has no general deep copy, so you write it.

```java Deep.java
import java.util.ArrayList;
import java.util.List;

public class Deep {
    static class Order {
        String status;

        Order(String status) {
            this.status = status;
        }

        Order copy() {
            return new Order(status);
        }
    }

    public static void main(String[] args) {
        List<Order> original = new ArrayList<>(List.of(new Order("new")));

        List<Order> deep = new ArrayList<>();
        for (Order order : original) {
            deep.add(order.copy());
        }

        deep.get(0).status = "paid";

        System.out.println(original.get(0).status + " " + deep.get(0).status);
        System.out.println(original.get(0) == deep.get(0));
    }
}
```

```output
new paid
false
```

A `copy()` method on the element type, called for each element.

Prefer this to `clone()`. `clone()` is shallow by default, needs a marker
interface, throws a checked exception, and has an awkward contract.

A nested collection needs the same treatment at every level.

## Why it works

A reference is an address: a few bytes naming where an object lives. Copying a
variable copies those bytes, which is why assignment costs the same for an empty
list and a million-element one.

It is also the right default. Objects are often large and often shared on
purpose — two parts of a program working with the same order *should* see the
same order.

The cost is that "who else can see this object" becomes a question you have to
answer. Three habits settle it:

1. **Make the element type immutable** where you can. A record of records cannot
   be changed, so the question disappears.
2. **Copy at the boundary.** A constructor that stores the list it was handed is
   storing the caller's list. `this.items = List.copyOf(items)` stores one nobody
   else can reach.
3. **Return copies or immutable views**, so a caller cannot reach your object's
   state through a collection you handed them.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `=` to copy | It copies the reference | `new ArrayList<>(other)` |
| Passing a list and being surprised it changed | The method has the same list | Pass `List.copyOf(...)` |
| Reassigning a parameter | The caller cannot see it | Return the new value |
| `new ArrayList<>(other)` as a deep copy | The elements are shared | Copy each element |
| Storing a constructor argument directly | The caller keeps a reference into your object | Defensive copy in the constructor |
| Reaching for `clone()` | Shallow and awkward | A copy constructor, or `List.copyOf` |
| Comparing copies with `==` | A copy is a different object | `.equals()` |

## Practice

```java Practice.java
public class Practice {
    static void shout(String text) {
        text = text.toUpperCase();
    }

    static void append(StringBuilder text) {
        text.append(" world");
    }

    public static void main(String[] args) {
        String a = "hello";
        shout(a);
        System.out.println(a);

        StringBuilder b = new StringBuilder("hello");
        append(b);
        System.out.println(b);
    }
}
```

<details><summary>Both are objects. Why does only one of them change?</summary>

```output
hello
hello world
```

Not because one is a number — both are objects, passed the same way.

`shout` reassigned its parameter, which re-points a local copy. That can never
reach the caller.

`append` modified the object its reference points at, which is the caller's
object.

The difference is what the method does, not what the type is.

</details>

```java Practice.java
import java.util.ArrayList;
import java.util.List;

public class Practice {
    public static void main(String[] args) {
        List<List<String>> original = new ArrayList<>();
        original.add(new ArrayList<>(List.of("a")));

        List<List<String>> copy = new ArrayList<>(original);
        copy.get(0).add("b");

        System.out.println(original);
        System.out.println(copy);
    }
}
```

<details><summary>The outer list was copied. What about the inner one?</summary>

```output
[[a, b]]
[[a, b]]
```

The outer list is a real copy — two objects. The inner list is shared, so adding
`"b"` shows in both.

A copy constructor copies one level and no more. For a structure three levels
deep you need three loops, which is the practical argument for building these out
of immutable types instead.

</details>

:::keypoints
- Java passes by value — and for objects, that value is the reference.
- So a method can change your object but cannot repoint your variable.
- Every built-in copy is shallow; the elements stay shared.
- Defensive copies in the constructor and in getters are what keep an object's state its own.
- A copy is a different object, so compare with `.equals()`.
:::
