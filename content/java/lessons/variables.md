---
title: Java variables
description: What a Java variable really is, why its type is fixed for life, and the difference between copying a number and copying a reference, with runnable examples.
kind: lesson
track: java
block: A · Getting started
order: 3
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A Java variable is a named box of a fixed type. The type is chosen when you declare it and never changes. A box holding a number holds the value; a box holding an object holds a reference to it.
faq:
  - question: Do I always have to write the type?
    answer: For fields and parameters, yes. For a local variable with a starting value you can write var, and the compiler works the type out. It is still fixed.
  - question: What is the difference between = and ==?
    answer: A single = stores a value. A double == compares. For numbers it compares values; for objects it compares references, which is why == on strings is the classic beginner bug.
  - question: Why did changing one list change another?
    answer: Because both variables hold a reference to the same list. Assigning copied the reference. Use new ArrayList<>(original) for a second list.
  - question: Should constants be in capitals?
    answer: For static final constants, yes — MAX_USERS is the universal convention. For a final local variable, normal camelCase is usual. Neither is enforced.
---

A Java variable is a **box with a fixed type**. You say what it holds when you
declare it, and that never changes.

If you are coming from Python or JavaScript, this is the first difference that
will bite. There, a name can point at anything. Here, `int count` is a promise the
compiler holds you to.

:::syntax
```java
int count = 3;              // a declared type
var name = "ana";           // inferred, still one fixed type
final int MAX = 10;         // cannot be reassigned
```
:::

| | |
| --- | --- |
| The type | Chosen at declaration and **never changes** |
| A primitive variable | Holds the value itself |
| A reference variable | Holds the address of an object, or `null` |
| `final` | Stops **reassignment**, not modification |

## Declaring one

Type, name, value:

```java Variables.java
public class Variables {
    public static void main(String[] args) {
        int count = 3;
        String name = "ana";
        double price = 19.99;
        boolean ready = true;

        System.out.println(count + " " + name + " " + price + " " + ready);
    }
}
```

```output
3 ana 19.99 true
```

You can change what is in the box as often as you like:

```java Variables.java
public class Variables {
    public static void main(String[] args) {
        int value = 10;
        value = 20;
        value = value + 1;
        System.out.println(value);
    }
}
```

```output
21
```

What you cannot change is what **kind** of thing it holds:

```java Variables.java
public class Variables {
    public static void main(String[] args) {
        int value = 10;
        value = "twenty";
        System.out.println(value);
    }
}
```

```output
Variables.java:4: error: incompatible types: String cannot be converted to int
        value = "twenty";
                ^
1 error
```

Nothing ran. The compiler knows `value` is an `int` everywhere in the file.

## Letting the compiler write the type

Since Java 10, a **local** variable with a starting value can be declared with
`var`:

```java Variables.java
import java.util.ArrayList;
import java.util.List;

public class Variables {
    public static void main(String[] args) {
        var count = 3;
        var name = "ana";
        var names = new ArrayList<String>();
        names.add(name);

        System.out.println(count + " " + name + " " + names);
    }
}
```

```output
3 ana [ana]
```

`var` is not a dynamic type. `count` is exactly an `int`, and `count = "ana"` on
the next line would still fail. The only thing that changed is who typed the word.

Use it where the right-hand side already names the type:

- good: `var orders = new ArrayList<Order>();`
- poor: `var result = process(input);` — now the type appears nowhere

`var` works for local variables only. Fields, parameters and return types must be
spelled out.

## Constants

`final` means the box may be filled once:

```java Variables.java
public class Variables {
    public static void main(String[] args) {
        final int MAX_USERS = 100;
        System.out.println(MAX_USERS);

        MAX_USERS = 200;
    }
}
```

```output
Variables.java:6: error: cannot assign a value to final variable MAX_USERS
        MAX_USERS = 200;
        ^
1 error
```

The `100` on the line before never printed either, because this is a compile
error.

## Why it works

A variable is a small named piece of memory. What sits in it depends on the type.

A **primitive** variable — `int`, `double`, `boolean`, `char` and the four others
in lesson 4 — holds the value itself. Copying one copies the value:

```java Variables.java
public class Variables {
    public static void main(String[] args) {
        int x = 5;
        int y = x;
        x = 9;
        System.out.println(x + " " + y);
    }
}
```

```output
9 5
```

An **object** variable holds a *reference*: the address of something living
elsewhere. Copying it copies the address:

```java Variables.java
import java.util.ArrayList;
import java.util.List;

public class Variables {
    public static void main(String[] args) {
        List<String> a = new ArrayList<>();
        a.add("first");

        List<String> b = a;
        b.add("second");

        System.out.println(a);
        System.out.println(b);
        System.out.println(a == b);
    }
}
```

```output
[first, second]
[first, second]
true
```

`a` changed because there was only ever one list. The `true` is the proof: `==` on
two object variables asks whether they hold the same reference.

This is why assignment is cheap whatever the object's size. A reference is a few
bytes whether it points at an empty list or a million-element one.

It is also why a method can "change my list when I did not ask it to". Lesson 22
is about nothing else.

For a second list, say so: `List<String> b = new ArrayList<>(a);`

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Reading an uninitialised local | `variable x might not have been initialized` | Locals have no default — assign one |
| Thinking `var` makes Java dynamic | It infers one fixed type and nothing more | It is shorthand, not dynamism |
| Comparing strings with `==` | Compares references, and is sometimes true by accident | `.equals()` |
| Expecting `final` to freeze an object | `final List<String> names` can still be added to | `List.copyOf`, or an immutable collection |
| Declaring everything at the top of the method | Harder to read | Declare where first needed |

## Practice

```java Variables.java
public class Variables {
    public static void main(String[] args) {
        int total;
        System.out.println(total);
    }
}
```

<details><summary>Does this print 0, print nothing, or fail?</summary>

```output
Variables.java:4: error: variable total might not have been initialized
        System.out.println(total);
                           ^
1 error
```

It fails to compile.

A **local** variable has no default value. A **field** does — an `int` field
starts at 0 and an object field at `null`.

That difference is deliberate. A field may legitimately be filled in later by a
constructor. A local read before assignment is always a mistake.

</details>

```java Variables.java
import java.util.ArrayList;
import java.util.List;

public class Variables {
    public static void main(String[] args) {
        final List<String> names = new ArrayList<>();
        names.add("ana");
        names.add("bo");
        System.out.println(names);
    }
}
```

<details><summary>The list is final. Does adding to it compile?</summary>

```output
[ana, bo]
```

Yes. `final` applies to the **box**, not to its contents.

`names` must go on referring to that one list. The list itself is an ordinary
mutable `ArrayList` and does not care.

For contents that cannot change you need `List.of("ana", "bo")`, which is
lesson 18.

</details>

:::keypoints
- A variable's type is fixed at declaration and never changes.
- A local variable has **no** default value; the compiler refuses to read it unassigned.
- `var` infers that one fixed type — it is shorthand, not dynamic typing.
- `final` stops the variable being repointed; the object can still change.
- Compare strings with `.equals()`, never with `==`.
:::
