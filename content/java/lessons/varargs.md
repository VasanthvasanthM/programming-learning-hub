---
title: Java varargs
description: How a method takes any number of arguments, why the parameter is really an array, and the two places varargs quietly does something you did not intend.
kind: lesson
track: java
block: D · Functions
order: 27
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: Writing a parameter as int... lets a caller pass any number of values, including none. Inside the method that parameter is an ordinary array, which the compiler creates at each call site — so varargs is convenience at the call rather than a new kind of parameter.
faq:
  - question: Can a method have two varargs parameters?
    answer: No, and the varargs must be last. The compiler has to know where the fixed arguments stop and the collected ones begin, and two open-ended lists would make that impossible to decide.
  - question: What happens if I pass no arguments at all?
    answer: The method receives an empty array, never null, so length is zero and a loop over it runs no passes. That makes a sum or a join method work naturally with nothing to do.
  - question: Can I pass an array to a varargs method?
    answer: Yes — an array of the right type is accepted directly and used as-is, with no copying. That is how you forward one varargs call to another.
  - question: Why does passing null behave strangely?
    answer: Because a bare null is ambiguous between "the array is null" and "one null element". Java reads it as the array, so the method gets null instead of an array, and the first thing that touches it throws.
  - question: Is varargs slow?
    answer: An array is allocated per call, which is nothing for ordinary code and does show up in a hot loop. That is why the logging libraries offer fixed-argument overloads alongside the varargs one.
---

A parameter written with `...` collects however many arguments the caller
supplies.

```java Summing.java
public class Summing {
    static int sum(int... values) {
        int total = 0;
        for (int value : values) {
            total += value;
        }
        return total;
    }

    public static void main(String[] args) {
        System.out.println(sum(1, 2, 3));
        System.out.println(sum(10));
        System.out.println(sum());
    }
}
```

```output
6
10
0
```

Three calls with three different argument counts, including none at all. The
no-argument call gives an **empty array**, not null, so the loop simply runs zero
times and the method needs no special case.

:::syntax
```java
static int sum(int... numbers) { ... }   // must be LAST, and only one
sum();          // numbers is an empty array — never null
sum(1, 2, 3);   // numbers is {1, 2, 3}
```
:::

| | |
| --- | --- |
| Inside the method | The parameter **is an array** |
| A no-argument call | An **empty** array, not `null` |
| A bare `null` argument | A **null array** — cast to say which you meant |
| Overload resolution | Varargs is considered **last** |

## The parameter is an array

Inside the method, `values` is an `int[]` and behaves like one:

```java Summing.java
import java.util.Arrays;

public class Summing {
    static void inspect(String label, int... values) {
        System.out.println(label + ": " + values.length + " " + Arrays.toString(values));
    }

    public static void main(String[] args) {
        inspect("three", 1, 2, 3);
        inspect("none");

        int[] existing = {7, 8};
        inspect("an array", existing);
    }
}
```

```output
three: 3 [1, 2, 3]
none: 0 []
an array: 2 [7, 8]
```

The last call is worth noticing: an array of the right type can be passed
straight in and is used as-is. That is how one varargs method forwards to
another, and it is why `String.format` and the logging libraries can both take a
list of values and an array.

The fixed parameters come first and the varargs last — that is required, and only
one varargs parameter is allowed. The compiler has to know where the fixed
arguments stop, and two open-ended lists would make that undecidable.

```java Broken.java
public class Broken {
    static void log(String... parts, String level) {
        System.out.println(level + ": " + String.join(" ", parts));
    }

    public static void main(String[] args) {
        log("a", "b", "info");
    }
}
```

```output
Broken.java:2: error: varargs parameter must be the last parameter
    static void log(String... parts, String level) {
                              ^
1 error
```

## Why it works

Varargs is a call-site convenience, not a new kind of parameter. The compiler
rewrites `sum(1, 2, 3)` into `sum(new int[]{1, 2, 3})`, so the method really does
take an array and the bytecode contains an array creation at every call.

Two consequences follow. An array is allocated per call, which is free as far as
ordinary code is concerned and is measurable in a hot loop — which is exactly why
logging libraries ship fixed-argument overloads next to the varargs one. And,
more importantly for correctness, a varargs method is the **last** thing overload
resolution considers, as lesson 24's three phases showed:

```java Phases.java
public class Phases {
    static void show(int a, int b) {
        System.out.println("two ints");
    }

    static void show(int... values) {
        System.out.println("varargs");
    }

    public static void main(String[] args) {
        show(1, 2);
        show(1, 2, 3);
    }
}
```

```output
two ints
varargs
```

With exactly two arguments the fixed overload applies in phase one and the
varargs version is never reached. Adding a varargs overload alongside existing
methods therefore changes nothing for the calls that already matched — which is
what makes it a safe addition to published code.

## The null trap

```java Nulls.java
public class Nulls {
    static int count(String... values) {
        return values.length;
    }

    public static void main(String[] args) {
        System.out.println(count("a", "b"));
        System.out.println(count((String) null));
        System.out.println(count((String[]) null));
    }
}
```

```output
2
1
Exception in thread "main" java.lang.NullPointerException: Cannot read the array length because "<parameter1>" is null
	at Nulls.count(Nulls.java:3)
	at Nulls.main(Nulls.java:9)
[exit status 1]
```

Three calls, three different meanings for what looks like the same thing.

`count((String) null)` passes one element, which happens to be null, so the array
has length 1.

`count((String[]) null)` passes **no array at all**, so `values` is null and
`values.length` throws. A bare `count(null)` is read the same way — Java prefers
to treat the null as the array rather than as a single element — which is why a
method that may be called with a possibly-null variable should check
`values == null` as well as `values.length == 0`, or avoid varargs entirely.

The message names `<parameter1>` — the compiler has no source name for the slot,
so it reports its position and kind — and says precisely what could not be done:
*cannot read the array length*. A named local in the same position would be
reported by its own name.

## A heap pollution warning

Varargs of a generic type produces a warning that confuses people the first
time. The `// flags:` comment turns on the detailed form of it, and is read by
this site's runner rather than by Java — it is shown so you can see which flags
the output below came from.

```java Generic.java
// flags: -Xlint:unchecked
import java.util.List;

public class Generic {
    static <T> int countAll(List<T>... lists) {
        int total = 0;
        for (List<T> list : lists) {
            total += list.size();
        }
        return total;
    }

    public static void main(String[] args) {
        System.out.println(countAll(List.of("a", "b"), List.of("c")));
    }
}
```

```output
Generic.java:5: warning: [unchecked] Possible heap pollution from parameterized vararg type List<T>
    static <T> int countAll(List<T>... lists) {
                                       ^
  where T is a type-variable:
    T extends Object declared in method <T>countAll(List<T>...)
Generic.java:14: warning: [unchecked] unchecked generic array creation for varargs parameter of type List<String>[]
        System.out.println(countAll(List.of("a", "b"), List.of("c")));
                                   ^
2 warnings
3
```

Two warnings, one at the declaration and one at every call, and the program
still compiled and printed `3` — warnings do not stop a build.

The reason for them is that an array of `List<T>` cannot really exist at run
time. Generics are erased, so the array the compiler creates at the call site is
really a `List[]`, and a method that stored something into it could put the
wrong kind of list in without anything noticing. That is the "pollution" being
warned about.

`@SafeVarargs` is your signed statement that the method only reads the array and
never writes to it, which is true here:

```java Generic.java
// flags: -Xlint:unchecked
import java.util.List;

public class Generic {
    @SafeVarargs
    static <T> int countAll(List<T>... lists) {
        int total = 0;
        for (List<T> list : lists) {
            total += list.size();
        }
        return total;
    }

    public static void main(String[] args) {
        System.out.println(countAll(List.of("a", "b"), List.of("c")));
    }
}
```

```output
3
```

Both warnings gone, including the one at the call site — which is the point of
the annotation being on the declaration. Do not add it to a method that stores
into the array, because then the warning was right.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Putting the varargs parameter first | Does not compile | It must be last, and there may be only one |
| Assuming a no-argument call gives null | It gives an empty array | Loop it safely |
| Passing a bare `null` | It becomes a null array, not a one-element array | Cast: `(Integer) null` |
| Adding a varargs overload and expecting existing calls to use it | Varargs is considered last | Anything that already matched still matches |
| Varargs where a `List` is clearer | "Many things" reads better as a `List` | Two or three optional values is the good use |
| Modifying the array inside the method | When a caller passed their own array, you changed theirs | Treat it as read-only |

## Practice

```java Practice.java
public class Practice {
    static String join(String separator, String... parts) {
        return String.join(separator, parts);
    }

    public static void main(String[] args) {
        System.out.println("[" + join("-", "a", "b", "c") + "]");
        System.out.println("[" + join("-") + "]");
    }
}
```

<details><summary>The second call supplies no parts. Does it throw?</summary>

```output
[a-b-c]
[]
```

No. `parts` is a zero-length array, `String.join` has nothing to join, and the
result is an empty string.

This is the pattern that makes varargs pleasant: the empty case needs no code,
because an empty array behaves correctly in a loop, in `String.join`, and in
anything else that iterates. Compare it with the null trap above, where the
method really does have to defend itself.

</details>

```java Practice.java
import java.util.Arrays;

public class Practice {
    static void modify(int... values) {
        if (values.length > 0) {
            values[0] = 99;
        }
    }

    public static void main(String[] args) {
        modify(1, 2, 3);

        int[] mine = {1, 2, 3};
        modify(mine);
        System.out.println(Arrays.toString(mine));
    }
}
```

<details><summary>Two calls, one array of the caller's own. What prints?</summary>

```output
[99, 2, 3]
```

The caller's array was changed.

The first call was harmless: the compiler created a fresh array for the literal
arguments, the method scribbled on it, and nobody else could see it. The second
call passed `mine` directly — no copy is made — so `values[0] = 99` wrote into
the caller's array.

The same rule as everywhere: the method received a copy of the reference, not a
copy of the array. A varargs method that modifies its parameter is therefore
sometimes destructive and sometimes not, depending on how it was called, which is
reason enough never to write one.

</details>

:::keypoints
- The varargs parameter is an array, must come last, and there can be only one.
- A call with no arguments gives an **empty** array, never `null`.
- A bare `null` argument becomes a null array — cast to disambiguate.
- Varargs overloads are the last considered, so existing calls keep their old target.
- Use it for a few optional values; use a `List` when "many things" is the point.
:::
