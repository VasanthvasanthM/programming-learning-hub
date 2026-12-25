---
title: Java parameters and overloading
description: Java has no default arguments, so overloading does that job — and the rules the compiler uses to choose between overloads are worth knowing exactly.
kind: lesson
track: java
block: D · Functions
order: 24
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: Java has no default parameter values and no named arguments, so the usual substitute is overloading — several methods with the same name and different parameter lists. The compiler picks one at compile time, preferring widening over boxing and boxing over varargs.
faq:
  - question: Why does Java have no default arguments?
    answer: A deliberate omission. Overloading already covers most of the need, and defaults interact awkwardly with overriding and with binary compatibility — a default is baked into the caller at compile time, so changing it would not reach code already compiled.
  - question: How does the compiler choose an overload?
    answer: In three phases. First it tries to match without boxing or varargs, allowing only widening; then it allows boxing; only then does it consider varargs. The first phase that finds exactly one applicable method wins.
  - question: Is the overload chosen at run time?
    answer: No, at compile time, from the static types of the arguments. This is the key difference from overriding, which is chosen at run time from the object's actual class — and it is why an Object-typed variable holding a String picks the Object overload.
  - question: Can I overload on the return type alone?
    answer: No. Two methods whose parameter lists match are a duplicate whatever their return types, because a call like f(1) on its own gives the compiler nothing to choose with.
  - question: What is the chaining pattern?
    answer: Writing the short overloads so they call the full one with the values you would have defaulted. It keeps the real logic in a single method, so there is one place to fix and no chance of two overloads drifting apart.
---

Java has no default parameter values. You cannot write `void send(String to, int
retries = 3)`, and the compiler will not accept it.

The substitute is **overloading**: several methods with one name and different
parameter lists.

```java Mailer.java
public class Mailer {
    static void send(String to) {
        send(to, 3);
    }

    static void send(String to, int retries) {
        System.out.println("sending to " + to + ", retries " + retries);
    }

    public static void main(String[] args) {
        send("ana@example.com");
        send("bo@example.com", 1);
    }
}
```

```output
sending to ana@example.com, retries 3
sending to bo@example.com, retries 1
```

That is the pattern worth copying. The short overload does nothing but call the
full one with the value you would have defaulted, so the logic exists once. Two
overloads that each implement the work are two places to fix a bug, and they
drift apart within a year.

**What makes an overload**

| Differs in | Counts as an overload |
| --- | --- |
| Number of parameters | **Yes** |
| Parameter types | **Yes** |
| Parameter order (of different types) | Yes |
| Parameter **names** | No |
| Return type | **No** |

:::warning
Overloads are chosen from the **declared** type, at compile time — not from the
object's real class. An `Object` variable picks the `Object` overload.
:::

## What makes an overload

The parameter list has to differ — in the number of parameters, their types, or
their order. Nothing else counts:

```java Mailer.java
public class Mailer {
    static int parse(String value) {
        return Integer.parseInt(value);
    }

    static double parse(String value) {
        return Double.parseDouble(value);
    }

    public static void main(String[] args) {
        System.out.println(parse("4"));
    }
}
```

```output
Mailer.java:6: error: method parse(String) is already defined in class Mailer
    static double parse(String value) {
                  ^
1 error
```

The return type is not part of the signature for this purpose, and the reason is
visible in the call: `parse("4")` as a statement gives the compiler nothing to
choose with. The library solves this problem by naming the methods differently —
`parseInt` and `parseDouble` — and so should you.

## Why it works

Overload resolution happens at **compile time**, from the declared types of the
arguments, in three phases. The compiler tries each in turn and stops at the
first that finds exactly one applicable method:

1. match using only widening conversions, with no boxing and no varargs;
2. allow boxing and unboxing;
3. allow varargs.

That order is directly observable:

```java Phases.java
public class Phases {
    static void show(long value) {
        System.out.println("long");
    }

    static void show(Integer value) {
        System.out.println("Integer");
    }

    static void show(int... values) {
        System.out.println("varargs");
    }

    public static void main(String[] args) {
        show(5);
    }
}
```

```output
long
```

`5` is an `int`. All three methods could accept it, and the one chosen is the
`long` overload — because widening `int` to `long` is allowed in phase one, while
wrapping it in an `Integer` needs phase two and packing it into an array needs
phase three. Delete the `long` overload and the same call prints `Integer`;
delete that too and it prints `varargs`.

This is worth knowing because it explains a class of confusing behaviour,
including the `List.remove` trap from lesson 17: given `remove(int)` and
`remove(Object)`, a plain `int` argument matches the first in phase one and never
reaches the second.

The other half of "at compile time" is that resolution uses the **declared** type
of the argument, not the object's actual class:

```java Static.java
public class Static {
    static void describe(Object value) {
        System.out.println("Object overload");
    }

    static void describe(String value) {
        System.out.println("String overload");
    }

    public static void main(String[] args) {
        String text = "ana";
        Object held = text;

        describe(text);
        describe(held);
        describe((Object) text);
    }
}
```

```output
String overload
Object overload
Object overload
```

All three calls pass the very same string object, and two of them pick the
`Object` method. The compiler knew `held` only as an `Object` and chose on that
basis; nothing at run time revisits the decision.

This is the sharpest difference between overloading and overriding (lesson 38):
overriding is resolved at run time from the object's real class, overloading at
compile time from the variable's declared type. When the two are confused, the
symptom is a method that "ignores" the object it was given.

## Ambiguity

Sometimes no single method is most specific, and the compiler refuses rather than
guessing:

```java Ambiguous.java
public class Ambiguous {
    static void show(int a, long b) {
        System.out.println("int, long");
    }

    static void show(long a, int b) {
        System.out.println("long, int");
    }

    public static void main(String[] args) {
        show(1, 2);
    }
}
```

```output
Ambiguous.java:11: error: reference to show is ambiguous
        show(1, 2);
        ^
  both method show(int,long) in Ambiguous and method show(long,int) in Ambiguous match
1 error
```

Each overload needs one widening conversion, so neither is better. The fix is to
be explicit at the call — `show(1, 2L)` — or, better, to stop writing overloads
that differ only by which argument widens.

## Overloading and null

```java Nulls.java
public class Nulls {
    static void handle(String value) {
        System.out.println("String");
    }

    static void handle(Integer value) {
        System.out.println("Integer");
    }

    public static void main(String[] args) {
        handle((String) null);
        handle(null);
    }
}
```

```output
Nulls.java:12: error: reference to handle is ambiguous
        handle(null);
        ^
  both method handle(String) in Nulls and method handle(Integer) in Nulls match
1 error
```

`null` is assignable to both, and neither `String` nor `Integer` is more specific
than the other, so the bare call is ambiguous. The cast resolves it — and the
need for a cast is usually a sign that two overloads are too close together.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting default values | `void f(int n = 3)` does not compile | Two methods, one chaining to the other |
| Overloading on the return type | Not possible | Rename one |
| Implementing the work twice | Two copies to keep in step | One overload calls the other |
| Overloading where the behaviour differs | Surprising at the call site | Two names — as `parseInt` and `parseDouble` show |
| Relying on the object's real class | Overloads resolve from the declared type | Override instead of overload |
| Overloading something that also takes varargs | Varargs is considered last and gets skipped | Avoid mixing them |

## Practice

```java Practice.java
public class Practice {
    static void log(Object value) {
        System.out.println("Object: " + value);
    }

    static void log(String value) {
        System.out.println("String: " + value);
    }

    public static void main(String[] args) {
        log("plain");
        log(42);
        log(null);
    }
}
```

<details><summary>Three calls. Which overload does each pick?</summary>

```output
String: plain
Object: 42
String: null
```

`"plain"` is a `String`, so the `String` overload is more specific and wins.

`42` is an `int`, which no overload takes directly — phase two boxes it to
`Integer`, which is an `Object` but not a `String`.

And `null` picks the `String` overload rather than being ambiguous, because
`String` is a subtype of `Object` and therefore more specific. Compare this with
the `String`/`Integer` pair above, where neither is a subtype of the other and the
same call is rejected: ambiguity depends on whether one candidate is more
specific, not on nulls being special.

</details>

```java Practice.java
public class Practice {
    static String describe(int count) {
        return count + " items";
    }

    static String describe(int count, String unit) {
        return count + " " + unit;
    }

    public static void main(String[] args) {
        System.out.println(describe(3));
        System.out.println(describe(3, "boxes"));
        System.out.println(describe(3, null));
    }
}
```

<details><summary>What does the last call print?</summary>

```output
3 items
3 boxes
3 null
```

`describe(3, null)` matched the two-parameter overload — one argument fewer is
not a candidate — and concatenating a null reference produces the four characters
`null` rather than throwing.

That is `String` concatenation's own rule, and it is the reason a stray `null`
can travel a long way through a program disguised as text. Where a parameter must
not be null, say so by checking it: `Objects.requireNonNull(unit)` fails at the
boundary with a stack trace that names the caller.

</details>

:::keypoints
- Overloads differ by parameter count and types — never by return type or names.
- Resolution happens at compile time, from the **declared** type.
- One overload should delegate to another, so the work exists once.
- If two overloads behave differently, two names are clearer.
- A varargs overload is the last candidate considered.
:::
