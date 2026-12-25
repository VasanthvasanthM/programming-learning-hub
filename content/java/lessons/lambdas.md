---
title: Java lambdas and functional interfaces
description: What a lambda actually is in a language with no function type, the four interfaces that cover most uses, and the capture rule the compiler enforces.
kind: lesson
track: java
block: D · Functions
order: 28
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A lambda is a short way of implementing an interface that has exactly one abstract method. Java has no function type, so every lambda has an interface as its type, and the parameter types come from that interface rather than from the lambda itself.
faq:
  - question: What is a functional interface?
    answer: An interface with exactly one abstract method, which is what gives a lambda something to be. Runnable, Comparator, Function, Predicate, Supplier and Consumer are the ones you meet first, and @FunctionalInterface makes the compiler check the rule.
  - question: Why must captured variables be final?
    answer: Because the lambda may outlive the method that created it, and Java copies the captured value rather than sharing the variable. Allowing changes would mean two things that look like one variable, so the language requires the variable to be effectively final instead.
  - question: What does effectively final mean?
    answer: Never assigned after its initial value, even though the word final is not written. If you can add final to the declaration without breaking the code, it is effectively final and a lambda may capture it.
  - question: When should I use a method reference?
    answer: When the lambda does nothing but pass its arguments straight through — String::toUpperCase instead of s -> s.toUpperCase(). It is shorter and says plainly that nothing else is happening.
  - question: Is a lambda an object?
    answer: Yes, an instance of the functional interface, created when the expression is evaluated. It is not a new kind of value, which is why it can be stored in a field, passed as an argument and returned from a method like any other object.
---

A lambda is a compact way of implementing an interface that has exactly one
abstract method.

```java Sorting.java
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class Sorting {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("charlie", "ana", "bo"));

        names.sort(new Comparator<String>() {
            @Override
            public int compare(String a, String b) {
                return a.length() - b.length();
            }
        });
        System.out.println(names);

        names.sort((a, b) -> b.length() - a.length());
        System.out.println(names);
    }
}
```

```output
[bo, ana, charlie]
[charlie, ana, bo]
```

Both calls do the same kind of thing. The first spells out an anonymous class
implementing `Comparator`; the second says the same in one line, and the
parameter types are inferred from the interface rather than written again.

That is the whole feature: **a lambda is an instance of an interface**, not a new
kind of value. Java has no function type, so every lambda is typed by some
interface with one abstract method — a *functional interface*.

**The functional interfaces worth knowing**

| Interface | Shape | Used by |
| --- | --- | --- |
| `Predicate<T>` | `T -> boolean` | `filter`, `removeIf` |
| `Function<T,R>` | `T -> R` | `map` |
| `Consumer<T>` | `T -> void` | `forEach` |
| `Supplier<T>` | `() -> T` | `orElseGet` |
| `Comparator<T>` | `(T, T) -> int` | `sort` |

:::warning
A captured local must be **final or effectively final**. The value is copied when
the lambda is created, so later changes are not seen.
:::

## The interfaces worth knowing

Four of them cover most code, and their names describe their shapes:

```java Shapes.java
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.Supplier;

public class Shapes {
    public static void main(String[] args) {
        Supplier<String> supplier = () -> "produced";
        Function<String, Integer> length = text -> text.length();
        Predicate<String> isLong = text -> text.length() > 3;
        Consumer<String> printer = text -> System.out.println("consumed " + text);

        System.out.println(supplier.get());
        System.out.println(length.apply("hello"));
        System.out.println(isLong.test("hi") + " " + isLong.test("hello"));
        printer.accept("a value");
    }
}
```

```output
produced
5
false true
consumed a value
```

A `Supplier` takes nothing and returns something. A `Function` takes one thing
and returns another. A `Predicate` takes one thing and returns a boolean. A
`Consumer` takes one thing and returns nothing. Each has its own method name —
`get`, `apply`, `test`, `accept` — because they are ordinary interfaces rather
than a language feature.

## Where they are actually used

You rarely declare these yourself; you pass them to methods that take them:

```java Using.java
import java.util.ArrayList;
import java.util.List;

public class Using {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo", "charlie", "dee"));

        names.removeIf(name -> name.length() < 3);
        System.out.println(names);

        names.forEach(name -> System.out.println("- " + name));

        names.replaceAll(name -> name.toUpperCase());
        System.out.println(names);

        System.out.println(names.stream().filter(name -> name.startsWith("A")).count());
    }
}
```

```output
[ana, charlie, dee]
- ana
- charlie
- dee
[ANA, CHARLIE, DEE]
1
```

`removeIf` takes a `Predicate`, `forEach` takes a `Consumer`, `replaceAll` takes
a `UnaryOperator`. The lambda is how you tell a general-purpose method what you
specifically want done.

## Method references

When the lambda does nothing but forward its argument, say so:

```java References.java
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class References {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("charlie", "ana", "bo"));

        names.replaceAll(String::toUpperCase);
        System.out.println(names);

        names.forEach(System.out::println);

        names.sort(Comparator.comparing(String::length));
        System.out.println(names);
    }
}
```

```output
[CHARLIE, ANA, BO]
CHARLIE
ANA
BO
[BO, ANA, CHARLIE]
```

`String::toUpperCase` means `s -> s.toUpperCase()`, and
`System.out::println` means `x -> System.out.println(x)`. It is shorter, and it
states that nothing else is happening in there.

`Comparator.comparing(String::length)` is worth its own mention: it builds a
comparator from a function that extracts the thing to compare by, which is both
clearer and safer than `(a, b) -> a.length() - b.length()` — the subtraction
form overflows for large values, and this form cannot.

## Why it works

A lambda is compiled into a method plus an instruction that builds an instance
of the target interface when the expression is first evaluated. The important
consequence for a reader is that a lambda is an **object with a lifetime**: it
can be stored, returned, and called long after the method that created it has
finished.

Which is the reason for the rule that surprises everyone:

```java Capture.java
import java.util.function.Supplier;

public class Capture {
    public static void main(String[] args) {
        int count = 0;
        Supplier<String> describe = () -> "count is " + count;
        count = 1;

        System.out.println(describe.get());
    }
}
```

```output
Capture.java:6: error: local variables referenced from a lambda expression must be final or effectively final
        Supplier<String> describe = () -> "count is " + count;
                                                        ^
1 error
```

A captured local is **copied into** the lambda, not shared with it — the
variable's frame may be long gone by the time the lambda runs. If the variable
could still be changed afterwards, there would be two things that look like one
variable and disagree, so Java requires it to be *effectively final*: never
assigned after its initial value.

Note where the compiler points. The error is reported at the lambda, which only
*reads* `count`, rather than at the assignment that broke the rule — so the fix
is usually on a different line from the complaint.

"Effectively final" means you need not write the word. If adding `final` to the
declaration would not break anything, the variable qualifies:

```java Capture.java
import java.util.function.Supplier;

public class Capture {
    public static void main(String[] args) {
        int count = 1;
        Supplier<String> describe = () -> "count is " + count;

        System.out.println(describe.get());

        StringBuilder log = new StringBuilder("start");
        Runnable append = () -> log.append(" appended");
        append.run();
        append.run();

        System.out.println(log);
    }
}
```

```output
count is 1
start appended appended
```

The second half is the loophole worth understanding. `log` is never reassigned,
so it is effectively final and may be captured — and the *object* it points at is
mutable, so the lambda changes it freely. The restriction is on the variable, not
on the object, exactly as `final` works everywhere else in Java.

That is also how you work around the rule when you genuinely need a counter: hold
it in an object — an `AtomicInteger`, a single-element array, or a field — rather
than in a local.

## Writing your own functional interface

```java Own.java
public class Own {
    @FunctionalInterface
    interface Rule {
        boolean check(String value);

        default Rule and(Rule other) {
            return value -> check(value) && other.check(value);
        }
    }

    static int countMatching(String[] values, Rule rule) {
        int count = 0;
        for (String value : values) {
            if (rule.check(value)) {
                count++;
            }
        }
        return count;
    }

    public static void main(String[] args) {
        String[] values = {"ana", "bo", "charlie", ""};

        Rule notEmpty = value -> !value.isEmpty();
        Rule shortish = value -> value.length() < 4;

        System.out.println(countMatching(values, notEmpty));
        System.out.println(countMatching(values, notEmpty.and(shortish)));
    }
}
```

```output
3
2
```

`@FunctionalInterface` is optional and worth writing: it makes the compiler
check that the interface really has exactly one abstract method, so adding a
second one later fails at the declaration rather than at every lambda that used
it. A `default` method does not count against that limit, which is how
`and` can live on the interface alongside `check`.

Most of the time, though, the right answer is one of the standard interfaces —
`Predicate<String>` would have done this job without declaring anything.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Changing a captured local | `must be final or effectively final`, reported at the lambda | Use a field, or an accumulator |
| Expecting the lambda to see later changes | The value was copied at creation | Capture what you need, when you need it |
| A lambda for an interface with two abstract methods | "not a functional interface" | Only one abstract method qualifies |
| `(a, b) -> a.length() - b.length()` as a comparator | Overflows for large or negative values | `Comparator.comparing`, or `Integer.compare` |
| A lambda several lines long | Hard to read, unnamed in a stack trace | Extract a method and pass a method reference |
| Expecting `this` to mean the lambda | It means the **enclosing object** | Unlike an anonymous class |

## Practice

```java Practice.java
import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;

public class Practice {
    public static void main(String[] args) {
        List<Supplier<Integer>> suppliers = new ArrayList<>();

        for (int i = 0; i < 3; i++) {
            suppliers.add(() -> i);
        }

        for (Supplier<Integer> supplier : suppliers) {
            System.out.print(supplier.get() + " ");
        }
        System.out.println();
    }
}
```

<details><summary>Three lambdas capture the loop counter. What do they print?</summary>

```output
Practice.java:10: error: local variables referenced from a lambda expression must be final or effectively final
            suppliers.add(() -> i);
                                ^
1 error
```

Nothing — it does not compile.

A classic `for` loop has **one** counter variable, which `i++` assigns on every
pass. That is the opposite of effectively final, so no lambda may capture it,
and the restriction holds however obvious the intent looks.

If you have met this problem in another language, where all three closures end
up sharing the final value, this is Java's answer: rather than capture a shared
variable and surprise you later, it refuses the program now.

The enhanced for is the version that works, because its variable is a fresh one
on each pass and nothing assigns to it:

```java Practice.java
import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;

public class Practice {
    public static void main(String[] args) {
        List<Supplier<Integer>> suppliers = new ArrayList<>();

        for (int value : List.of(0, 1, 2)) {
            suppliers.add(() -> value);
        }

        for (Supplier<Integer> supplier : suppliers) {
            System.out.print(supplier.get() + " ");
        }
        System.out.println();
    }
}
```

```output
0 1 2 
```

Each lambda captured its own copy. Where you are stuck with an indexed loop,
copying the counter into a local inside the body — `int current = i;` — gives
the lambda something effectively final to capture.

</details>

```java Practice.java
import java.util.function.Function;

public class Practice {
    public static void main(String[] args) {
        Function<Integer, Integer> doubler = n -> n * 2;
        Function<Integer, Integer> addTen = n -> n + 10;

        System.out.println(doubler.andThen(addTen).apply(5));
        System.out.println(doubler.compose(addTen).apply(5));
    }
}
```

<details><summary>andThen and compose with the same two functions. Same answer?</summary>

```output
20
30
```

No, and the difference is the order.

`andThen` runs the receiver first: double 5 to get 10, then add ten, giving 20.
`compose` runs the argument first: add ten to 5 to get 15, then double, giving
30.

The names are easier to remember as "this and then that" versus "this composed
with that", where mathematical composition traditionally applies the right-hand
function first. When in doubt, `andThen` reads in the order it runs, which is
why it is the one to prefer.

</details>

:::keypoints
- A lambda implements a **functional interface** — exactly one abstract method.
- Captured locals must be final or effectively final, and their value is copied.
- Method references (`String::length`) are shorter where the lambda just forwards.
- Subtraction comparators overflow; use `Integer.compare` or `Comparator.comparing`.
- `this` in a lambda is the enclosing object, not the lambda.
:::
