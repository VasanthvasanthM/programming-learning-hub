---
title: "Java: == vs .equals() for strings"
description: Why comparing text with == is sometimes true and sometimes false, what the string pool actually does, and the one safe way to compare.
kind: concept
track: java
slug: equals-vs-double-equals
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: == asks whether two variables point at the same object. .equals() asks whether two strings contain the same characters. For text you almost always mean the second, and == is dangerous because it is sometimes true by accident.
related:
  - why-strings-are-immutable
  - int-vs-integer
faq:
  - question: Why does == work in my test and fail in production?
    answer: Because literals in your source share one object, so == is true. Text built at run time — from input, a file or concatenation — is a different object, so == is false.
  - question: What is the string pool?
    answer: A table of the string literals in your program. Every identical literal refers to one shared object in it, which saves memory and makes == accidentally true.
  - question: Is == ever right for strings?
    answer: Only when you genuinely mean identity, which is almost never. Use equals for content, and == for null checks.
  - question: What about switch on a String?
    answer: A String switch compares by content, built from hashCode and equals. It is one of the few places where comparing text does the right thing without equals.
  - question: Does this apply to Integer too?
    answer: Yes, with its own twist — Integer caches −128 to 127, so == is true for small numbers and false for large ones. See int vs Integer.
---

`==` asks whether two variables point at **the same object**.
`.equals()` asks whether two strings contain **the same characters**.

```java Compare.java
public class Compare {
    public static void main(String[] args) {
        String a = "yes";
        String b = "yes";
        String c = new String("yes");

        System.out.println(a == b);
        System.out.println(a == c);
        System.out.println(a.equals(c));
    }
}
```

```output
true
false
true
```

Three comparisons of identical text, and they do not agree.

`a == b` is true because both names point at one object. `a == c` is false
because `new String` asked for a second one. `equals` is true for both, because
it reads the characters.

:::warning
`==` on text is not reliably wrong. It is **sometimes right**, which is worse — a
test written with literals passes, and the same code fails on text that arrived
from a keyboard or a file.
:::

## Why the literals share an object

Every string literal in your source goes into a table called the string pool.
Identical literals refer to one entry.

```java Pool.java
public class Pool {
    public static void main(String[] args) {
        String fromLiteral = "yes";
        String built = "y" + "es";
        String atRuntime = new StringBuilder("y").append("es").toString();

        System.out.println(fromLiteral == built);
        System.out.println(fromLiteral == atRuntime);
        System.out.println(fromLiteral == atRuntime.intern());
        System.out.println(fromLiteral.equals(atRuntime));
    }
}
```

```output
true
false
true
true
```

The second line is the interesting one. `"y" + "es"` is computed by the
**compiler**, so it becomes the literal `"yes"` and shares the pooled object.

The third, built while the program runs, is a new object. `==` is false.

`intern()` looks the text up in the pool and returns the shared object, which is
why the next line is true. It exists mainly to explain the pool; you will rarely
call it.

## Where this actually bites

```java Input.java
public class Input {
    static boolean accepts(String answer) {
        return answer == "yes";
    }

    static boolean acceptsProperly(String answer) {
        return "yes".equals(answer);
    }

    public static void main(String[] args) {
        String typed = new StringBuilder("yes").toString();

        System.out.println(accepts("yes"));
        System.out.println(accepts(typed));
        System.out.println(acceptsProperly(typed));
        System.out.println(acceptsProperly(null));
    }
}
```

```output
true
false
true
false
```

The first call passes a literal and works. The second passes text built at run
time — exactly what `Scanner`, a file read or a network response gives you — and
quietly returns `false`.

Note the last line. `"yes".equals(answer)` with a null argument returns `false`
rather than throwing, because the literal is the receiver. Written the other way
round, `answer.equals("yes")` throws a `NullPointerException`.

## The comparison methods

```java Methods.java
public class Methods {
    public static void main(String[] args) {
        String a = "Yes";
        String b = "yes";

        System.out.println(a.equals(b));
        System.out.println(a.equalsIgnoreCase(b));
        System.out.println(a.compareTo(b));
        System.out.println(a.compareToIgnoreCase(b));
        System.out.println("apple".compareTo("banana"));
        System.out.println(" yes ".strip().equals(b));
    }
}
```

```output
false
true
-32
0
-1
true
```

| Need | Use |
| --- | --- |
| Same characters | `a.equals(b)` |
| Same, ignoring case | `a.equalsIgnoreCase(b)` |
| Sorting order | `a.compareTo(b)` |
| Same after trimming | `a.strip().equals(b)` |
| Same object | `a == b`, and you almost never mean this |

`compareTo` returns a number, not a boolean: negative if `a` sorts first, zero if
they are equal, positive otherwise. The `-32` is the difference between `'Y'` and
`'y'` in character codes, which is an implementation detail — only the **sign** is
specified.

## The one place == is right

```java Nulls.java
public class Nulls {
    public static void main(String[] args) {
        String value = null;

        System.out.println(value == null);
        System.out.println(value != null && value.equals("yes"));

        System.out.println("yes".equals(value));
    }
}
```

```output
true
false
false
```

Checking for null is identity, and `==` is the only way to do it — `equals` would
need an object to call it on.

The second line is the standard guard: `value != null && value.equals(...)`.
Short-circuiting means `equals` is never reached when the value is null.

:::keypoints
- `==` compares references; `.equals()` compares characters.
- Literals share one pooled object, which makes `==` accidentally true.
- Text built at run time is a different object, so `==` is false.
- Use `"literal".equals(value)` so a null gives false rather than an exception.
- `==` is right only for null checks.
:::
