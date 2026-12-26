---
title: Java generics in everyday code
description: What the angle brackets buy you, how to write a method or class of your own that takes a type parameter, and what erasure stops you doing.
kind: lesson
track: java
block: G · Real code
order: 43
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: Generics let a class or method work with a type supplied by the caller, checked at compile time. The type is erased before the program runs, which is why you cannot ask an object what its type parameter was.
faq:
  - question: What does the T mean?
    answer: It is a name for a type the caller chooses, exactly as a parameter is a name for a value the caller passes. T, E, K and V are the usual letters.
  - question: What is type erasure?
    answer: The compiler checks the types and then removes them. At run time a List<String> is just a List, which is why you cannot create a T[] or test for List<String> with instanceof.
  - question: What is the difference between List and List<Object>?
    answer: A raw List turns off the checking and produces warnings. List<Object> is checked — and is not a supertype of List<String>, which is why ? extends exists.
  - question: When do I need extends in angle brackets?
    answer: When your method should accept a list of any subtype. List<? extends Number> accepts List<Integer>; plain List<Number> does not.
  - question: Should I write my own generic classes?
    answer: Rarely for application code; often for a small container, a result wrapper or a cache. Writing one generic method is far more common than writing a generic class.
---

Generics let a class work with a type the caller chooses.

```java Boxes.java
import java.util.ArrayList;
import java.util.List;

public class Boxes {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>();
        names.add("ana");

        String first = names.get(0);
        System.out.println(first.toUpperCase());

        List<Integer> numbers = new ArrayList<>();
        numbers.add(42);
        System.out.println(numbers.get(0) + 1);
    }
}
```

```output
ANA
43
```

`names.get(0)` gave a `String` with no cast. That is what the angle brackets
buy: the compiler knows what comes out, because it checked what went in.

Without them you get the version Java had before 2004:

```java Boxes.java
import java.util.ArrayList;
import java.util.List;

public class Boxes {
    public static void main(String[] args) {
        List raw = new ArrayList();
        raw.add("ana");
        raw.add(42);

        String first = (String) raw.get(0);
        System.out.println(first.toUpperCase());

        String second = (String) raw.get(1);
        System.out.println(second);
    }
}
```

```output
Note: Boxes.java uses unchecked or unsafe operations.
Note: Recompile with -Xlint:unchecked for details.
ANA
Exception in thread "main" java.lang.ClassCastException: class java.lang.Integer cannot be cast to class java.lang.String (java.lang.Integer and java.lang.String are in module java.base of loader 'bootstrap')
	at Boxes.main(Boxes.java:13)
[exit status 1]
```

A raw `List` accepted both a string and a number, and the mistake surfaced as a
`ClassCastException` at run time — on a different line from the one that caused
it.

With `List<String>`, `raw.add(42)` would not have compiled at all.

:::keypoints
Generics move a whole class of error from run time to compile time. That is the
only reason they exist.
:::

## Writing a generic method

A type parameter is declared in angle brackets before the return type.

```java Utils.java
import java.util.List;

public class Utils {
    static <T> T firstOrDefault(List<T> values, T fallback) {
        return values.isEmpty() ? fallback : values.get(0);
    }

    static <T> void printAll(List<T> values) {
        for (T value : values) {
            System.out.println("- " + value);
        }
    }

    public static void main(String[] args) {
        System.out.println(firstOrDefault(List.of("ana", "bo"), "nobody"));
        System.out.println(firstOrDefault(List.<String>of(), "nobody"));
        System.out.println(firstOrDefault(List.of(1, 2), 0));

        printAll(List.of("x", "y"));
    }
}
```

```output
ana
nobody
1
- x
- y
```

`<T>` says "this method works for some type, and the caller decides which". The
same method served `String` and `Integer`, and the return type matched the
argument type each time.

You never write `firstOrDefault<String>(...)` — the compiler infers `T` from the
arguments. `List.<String>of()` in the second call is the exception: an empty list
gives it nothing to infer from.

:::syntax
```java
static <T> T methodName(List<T> values, T other) { ... }
//     ^^^ declare it before the return type
```
:::

## Writing a generic class

```java Pairs.java
public class Pairs {
    record Pair<A, B>(A first, B second) {
        <C> Pair<A, C> withSecond(C value) {
            return new Pair<>(first, value);
        }
    }

    public static void main(String[] args) {
        Pair<String, Integer> nameAndAge = new Pair<>("ana", 30);

        System.out.println(nameAndAge);
        System.out.println(nameAndAge.first().toUpperCase());
        System.out.println(nameAndAge.second() + 1);

        Pair<String, Boolean> changed = nameAndAge.withSecond(true);
        System.out.println(changed);
    }
}
```

```output
Pair[first=ana, second=30]
ANA
31
Pair[first=ana, second=true]
```

Two type parameters, named by position. `first()` returns an `A` and the
compiler knows that is a `String` here, so `.toUpperCase()` is allowed with no
cast.

By convention the letters mean something: `T` for a type, `E` for an element, `K`
and `V` for a key and value, `A`/`B` for an unrelated pair.

## Accepting subtypes

This is the part that confuses people, and it comes from one fact: `List<Integer>`
is **not** a `List<Number>`.

```java Bounds.java
import java.util.List;

public class Bounds {
    static double sumStrict(List<Number> values) {
        double total = 0;
        for (Number value : values) {
            total += value.doubleValue();
        }
        return total;
    }

    public static void main(String[] args) {
        List<Integer> integers = List.of(1, 2, 3);
        System.out.println(sumStrict(integers));
    }
}
```

```output
Bounds.java:14: error: incompatible types: List<Integer> cannot be converted to List<Number>
        System.out.println(sumStrict(integers));
                                     ^
Note: Some messages have been simplified; recompile with -Xdiags:verbose to get full output
1 error
```

That looks unhelpful until you see why it has to be so. If a `List<Integer>`
could be passed as a `List<Number>`, the method would be free to add a `Double`
to it — and the caller's list of integers would then contain one.

`? extends` says "a list of some subtype of Number, and I will only read from
it":

```java Bounds.java
import java.util.List;

public class Bounds {
    static double sum(List<? extends Number> values) {
        double total = 0;
        for (Number value : values) {
            total += value.doubleValue();
        }
        return total;
    }

    public static void main(String[] args) {
        System.out.println(sum(List.of(1, 2, 3)));
        System.out.println(sum(List.of(1.5, 2.5)));
        System.out.println(sum(List.of(1, 2.5)));
    }
}
```

```output
6.0
4.0
3.5
```

One method, three different element types.

The rule of thumb is short: **`? extends` to read, `? super` to write.** A method
that only reads takes `? extends`; one that only puts things in takes `? super`.

## Why it works

Generics are a **compile-time** feature. The compiler checks every use, then
removes the type parameters — a process called erasure. At run time, `List<String>`
and `List<Integer>` are the same class.

You can see it:

```java Erasure.java
import java.util.ArrayList;
import java.util.List;

public class Erasure {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>();
        List<Integer> numbers = new ArrayList<>();

        System.out.println(names.getClass() == numbers.getClass());
        System.out.println(names.getClass().getName());
    }
}
```

```output
true
java.util.ArrayList
```

Same class, both times. The type argument left no trace.

Erasure was chosen so that code compiled before generics existed kept working,
and it explains every restriction you will meet:

| You cannot | Because |
| --- | --- |
| `new T()` | there is no `T` at run time to construct |
| `new T[10]` | the array would not know its element type |
| `x instanceof List<String>` | only `List` survives to be tested |
| overload on `List<String>` and `List<Integer>` | after erasure both are `List` |

The last one is worth seeing, because the error names erasure directly:

```java Clash.java
import java.util.List;

public class Clash {
    static void handle(List<String> values) {
        System.out.println("strings");
    }

    static void handle(List<Integer> values) {
        System.out.println("integers");
    }

    public static void main(String[] args) {
        handle(List.of("a"));
    }
}
```

```output
Clash.java:8: error: name clash: handle(List<Integer>) and handle(List<String>) have the same erasure
    static void handle(List<Integer> values) {
                ^
1 error
```

Two methods that look different are one method after erasure. Give them
different names.

## Common mistakes

**Using a raw type.** `List` instead of `List<String>` turns the checking off
and warns.

**Expecting `List<Integer>` to be a `List<Number>`.** It is not. Use
`? extends Number`.

**Trying to create `new T[]`.** Use a `List<T>`, or pass in a `Class<T>`.

**`instanceof List<String>`.** Only `List` exists at run time.

**Overloading on two parameterised types.** Same erasure, name clash.

**Writing a generic class where a generic method would do.** One method with
`<T>` is usually all you need.

## Practice

```java Practice.java
import java.util.ArrayList;
import java.util.List;

public class Practice {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>();
        names.add("ana");

        List raw = names;
        raw.add(42);

        System.out.println(names.size());
        System.out.println(names.get(1));

        for (String name : names) {
            System.out.println(name.toUpperCase());
        }
    }
}
```

<details><summary>A raw reference to a checked list. How far does this get?</summary>

```output
Note: Practice.java uses unchecked or unsafe operations.
Note: Recompile with -Xlint:unchecked for details.
2
Exception in thread "main" java.lang.ClassCastException: class java.lang.Integer cannot be cast to class java.lang.String (java.lang.Integer and java.lang.String are in module java.base of loader 'bootstrap')
	at Practice.main(Practice.java:13)
[exit status 1]
```

Three things to read there.

The compiler **warned**: `uses unchecked or unsafe operations`. That note is the
only sign anything is wrong, and it is easy to scroll past.

`names.size()` is 2, so the `42` really did go in.

Then `names.get(1)` threw, on line 13, before `println` was reached. The variable
is declared `List<String>`, so the compiler inserted a cast to `String` at the
`get` — and that cast is what failed. The `for` loop below it never ran.

This is called heap pollution: a `List<String>` that contains something else. The
raw reference turned the checking off, and the damage surfaced two lines later in
code that is correct on its own.

Never assign a parameterised collection to a raw type.

</details>

```java Practice.java
import java.util.List;

public class Practice {
    static <T> List<T> twice(T value) {
        return List.of(value, value);
    }

    public static void main(String[] args) {
        System.out.println(twice("ana"));
        System.out.println(twice(7));
        System.out.println(twice(List.of(1, 2)));

        List<String> strings = twice("x");
        System.out.println(strings.get(0).toUpperCase());
    }
}
```

<details><summary>One method, four calls. What is T each time?</summary>

```output
[ana, ana]
[7, 7]
[[1, 2], [1, 2]]
X
```

`String`, `Integer`, `List<Integer>`, and `String` again.

The third call is the interesting one: `T` became `List<Integer>`, so the result
is a list of lists. Nothing special was needed to make that work — a type
parameter accepts any reference type, including a parameterised one.

The last line shows the payoff. `strings.get(0)` is known to be a `String`, so
`toUpperCase()` compiles with no cast.

</details>

:::keypoints
- Generics move type errors from run time to compile time.
- Declare a method's type parameter before the return type: `static <T> T f(...)`.
- `List<Integer>` is not a `List<Number>`; use `? extends` to read from any
  subtype.
- Type arguments are erased, so `new T()`, `new T[]` and
  `instanceof List<String>` are all impossible.
- A raw type turns the checking off and lets the wrong thing into a checked
  collection.
:::
