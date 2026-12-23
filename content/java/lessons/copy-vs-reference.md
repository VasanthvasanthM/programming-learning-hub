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
answer: Assigning a primitive copies the value; assigning an object copies the reference, and both names then reach the same object. Java always passes arguments by value — but for an object the value being passed is the reference, which is why a method can change what you gave it and cannot replace it.
faq:
  - question: Is Java pass by value or pass by reference?
    answer: Always pass by value. For an object the value copied is the reference, so the method can reach and change the same object, and reassigning the parameter changes nothing the caller can see. Both halves of that sentence matter.
  - question: Why did my method change my list?
    answer: Because it received a reference to your list, not a copy of it. If a method must not modify what it is given, pass a copy or an immutable collection, and say so in its signature.
  - question: What is a shallow copy?
    answer: One that copies the container and not the things inside it. new ArrayList<>(orders) gives a second list holding the same order objects, so adding to one list does not affect the other but editing an order shows up in both.
  - question: How do I copy deeply?
    answer: Copy each element yourself, usually by giving the element type a copy constructor or by rebuilding it from its parts. Java has no general deep-copy facility, and clone is best avoided — it is shallow by default and has a famously awkward contract.
  - question: Do records help?
    answer: Yes. A record whose components are themselves immutable cannot be changed by anyone, so sharing a reference to it is as safe as copying, and the distinction on this page stops mattering for that type.
---

Lesson 3 said a primitive variable holds a value and an object variable holds a
reference. This is where that distinction starts costing money.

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

Two assignments that look identical and behave differently. `int b = a` copied
the number, so changing `b` left `a` alone. `List<String> second = first` copied
the **reference**, so there is one list with two names, and adding through either
name adds to it.

Nothing was copied in the second case and nothing ever is: Java has no assignment
that copies an object. If you want a second list you must ask for one.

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

Three calls, three different-looking results, one rule.

`addOne` could not change `count`, because the parameter is a copy of the number.

`addItem` could change the list, because the parameter is a copy of the
*reference* and that copy points at the caller's list.

`replace` could not change anything, because assigning to the parameter
re-pointed the local copy of the reference and left the caller's reference where
it was.

That is what "Java is always pass by value" means, and why the phrase confuses
people: the value being passed for an object is a reference, so a method can
modify the object it was given and cannot hand back a different one.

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

`new ArrayList<>(original)` builds a second list with the same contents. The two
are different objects — `==` is false — and equal in content, which is what
`equals` reports.

The same shape works for the other collections: `new HashMap<>(map)`,
`new HashSet<>(set)`, `Arrays.copyOf(array, array.length)`, and the immutable
`List.copyOf(original)` from lesson 18.

## How far the copy goes

Here is the part that catches people who already know everything above:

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

This is a shallow copy, and it is what every collection copy constructor in Java
gives you. The container is duplicated; the contents are shared.

Whether that matters depends entirely on what is inside:

- `String`, boxed numbers, enum constants and records with immutable components
  cannot be changed by anyone, so sharing them is indistinguishable from copying
  them. A shallow copy of a `List<String>` is effectively a deep one.
- Anything mutable — your own classes, nested collections, `StringBuilder`,
  arrays — is shared, and a change through either list is visible through both.

## Copying deeply

There is no general deep-copy facility in Java, so you write it:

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

A copy constructor or a `copy()` method on the element type, called for each
element. It is more code than `clone()` and it is the approach to prefer:
`clone()` is shallow by default, needs a marker interface, throws a checked
exception, and its contract is awkward enough that the author of *Effective Java*
recommends against it.

A nested collection needs the same treatment at every level — copying a
`Map<String, List<String>>` properly means copying each list too, or every value
stays shared.

## Why it works

A reference is an address: a fixed handful of bytes naming where an object lives.
Copying a variable copies those bytes, which is why assignment costs the same
whether the object is an empty list or a million-element one, and why it cannot
possibly be duplicating the object.

This is also the right default. Objects are frequently large and frequently
shared on purpose — two parts of a program working with the same order *should*
see the same order — so copying on every assignment would be both slow and
usually wrong.

The cost is that "who else can see this object" becomes a question you have to
answer. Three habits settle it:

1. **Make the element type immutable** where you can. A record of records cannot
   be changed, so no copy is ever needed and the question disappears.
2. **Copy at the boundary.** A constructor that stores a list it was handed is
   storing the caller's list; `this.items = List.copyOf(items)` stores one nobody
   else can reach.
3. **Return copies or immutable views**, so a caller cannot reach into your
   object's state through the collection you handed them.

## Common mistakes

**Expecting `=` to copy.** It copies the reference. Use a copy constructor.

**Passing a list to a method and being surprised it changed.** The method got a
reference to it. Pass `List.copyOf(...)` if it must not.

**Reassigning a parameter and expecting the caller to see it.** They cannot; the
parameter is a local variable.

**Treating `new ArrayList<>(other)` as a deep copy.** The elements are shared.

**Storing a constructor argument directly** and letting the caller keep their
reference. Both of you can now change your object's state.

**Reaching for `clone()`.** It is shallow, awkward, and rarely what you want.

**Comparing copies with `==`.** A copy is a different object, so `==` is false by
construction. Use `equals`.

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

Not because one is a primitive — both are objects, and both were passed by value
in exactly the same way.

`shout` reassigned its parameter, which re-points a local copy of the reference
and can never be visible to the caller. It would have failed to change anything
even if `String` were mutable.

`append` modified the object its reference points at, which is the caller's
object.

The difference is what the method does, not what the type is. A `String` happens
to make the first mistake impossible to fix — it has no mutating method to call —
which is one more reason immutability removes a whole class of question.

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

The outer list is a genuine copy — two objects. The inner list is shared, so
adding `"b"` through the copy is visible through both.

A copy constructor copies one level and no more, every time. Copying a nested
structure properly means a loop that copies each inner list as well, and for a
structure three levels deep, three loops — which is the practical argument for
building these out of immutable types instead, where every level is safe to
share.

</details>
