---
title: "Java: NullPointerException"
description: How to read Java's helpful null message, the five places a null comes from, and the fixes that do not involve a null check on every line.
kind: error
track: java
slug: nullpointerexception
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: Something was null when you used it. Since Java 14 the message names the method you tried to call and the expression that was null, which usually identifies the bug without any further investigation.
related:
  - cannot-find-symbol
  - classcastexception
faq:
  - question: How do I read the message?
    answer: It is one sentence — cannot invoke X because Y is null. Y is the thing to look for; X only tells you where it was used.
  - question: Why is my message not that detailed?
    answer: Because you are on Java 13 or earlier. Helpful messages arrived in Java 14 and are on by default from 15.
  - question: Should I add null checks everywhere?
    answer: No. Return empty collections instead of null, use Optional for a value that may be absent, and validate at the boundary so nulls cannot get in.
  - question: What does <local1> mean in the message?
    answer: A variable with no name in the compiled code, usually a loop variable or a temporary. The compiler reports its slot number because there is no source name to use.
  - question: Why did a map lookup throw?
    answer: Because get returns null for a missing key, and assigning that to an int unwraps it. Use getOrDefault.
---

```java App.java
public class App {
    static String name;

    public static void main(String[] args) {
        System.out.println(name.length());
    }
}
```

```output
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.length()" because "App.name" is null
	at App.main(App.java:5)
[exit status 1]
```

Read the message as one sentence: *cannot invoke `String.length()` because
`App.name` is null*.

The second half is the bug. `App.name` was never assigned, so it holds the
default for an object field.

These detailed messages arrived in Java 14. On an older JDK the same failure says
only `NullPointerException`, and you have to find it yourself.

## Cause 1 · an uninitialised field

A field has a default, and for an object that default is `null`. A **local**
variable has no default at all, so the compiler catches that case instead.

## Cause 2 · a missing map key

```java App.java
import java.util.HashMap;
import java.util.Map;

public class App {
    public static void main(String[] args) {
        Map<String, Integer> stock = new HashMap<>();
        stock.put("apples", 3);

        int count = stock.get("plums");
        System.out.println(count);
    }
}
```

```output
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "java.lang.Integer.intValue()" because the return value of "java.util.Map.get(Object)" is null
	at App.main(App.java:9)
[exit status 1]
```

`get` returned null for a missing key, and assigning it to an `int` had to unwrap
it. The message names both halves of that: the `intValue()` call the compiler
inserted, and the `Map.get` that produced the null.

`stock.getOrDefault("plums", 0)` is the fix.

## Cause 3 · an array of objects

```java App.java
public class App {
    public static void main(String[] args) {
        String[] names = new String[3];
        names[0] = "ana";

        for (String name : names) {
            System.out.println(name.toUpperCase());
        }
    }
}
```

```output
ANA
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.toUpperCase()" because "<local5>" is null
	at App.main(App.java:7)
[exit status 1]
```

`new String[3]` creates three null slots, not three strings. The first pass
worked and the second did not.

The `<local5>` in that message is the enhanced for loop's hidden variable. It
has no name in your source, so the compiler reports its slot number instead.

## Cause 4 · a method that returns null

```java App.java
public class App {
    static String findName(int id) {
        if (id == 1) {
            return "ana";
        }
        return null;
    }

    public static void main(String[] args) {
        System.out.println(findName(1).toUpperCase());
        System.out.println(findName(2).toUpperCase());
    }
}
```

```output
ANA
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.toUpperCase()" because the return value of "App.findName(int)" is null
	at App.main(App.java:11)
[exit status 1]
```

The message names the method that returned the null — `App.findName(int)` — which
is the single most useful thing it can tell you, because the fault is in that
method's contract rather than at the call.

## Cause 5 · a chain of calls

```java App.java
public class App {
    record Address(String city) {}
    record Customer(Address address) {}

    public static void main(String[] args) {
        Customer customer = new Customer(null);

        System.out.println(customer.address().city().toUpperCase());
    }
}
```

```output
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "App$Address.city()" because the return value of "App$Customer.address()" is null
	at App.main(App.java:8)
[exit status 1]
```

Four calls on one line, and the message names exactly which one returned null.
Before Java 14 you had to split the line into four statements to find out.

## The fixes, in order of preference

| Instead of | Do this |
| --- | --- |
| Returning `null` for "not found" | Return `Optional<T>` |
| Returning `null` for an empty list | Return `List.of()` |
| A null check at every use | Validate once, at the boundary |
| `value.equals("yes")` | `"yes".equals(value)` |
| `map.get(k)` into an `int` | `map.getOrDefault(k, 0)` |
| Hoping a parameter is not null | `Objects.requireNonNull(x, "x")` |

```java App.java
import java.util.List;
import java.util.Optional;

public class App {
    static Optional<String> findName(int id) {
        return id == 1 ? Optional.of("ana") : Optional.empty();
    }

    static List<String> allNames(boolean any) {
        return any ? List.of("ana", "bo") : List.of();
    }

    public static void main(String[] args) {
        System.out.println(findName(1).orElse("unknown").toUpperCase());
        System.out.println(findName(2).orElse("unknown").toUpperCase());

        for (String name : allNames(false)) {
            System.out.println("never reached: " + name);
        }

        System.out.println("empty list loops safely");
        System.out.println("yes".equals(null));
    }
}
```

```output
ANA
UNKNOWN
empty list loops safely
false
```

`Optional` puts the absence in the type, so a caller cannot forget it. An empty
list loops over cleanly with no check. And `"yes".equals(null)` is `false` rather
than a crash, because the literal is the receiver.

## How to fix it, in 20 seconds

1. Read the `because ...` half of the message. That names the null thing.
2. If it names a method, the fault is in that method, not at the call.
3. If it names a map lookup, use `getOrDefault`.
4. If it names `<localN>`, look at the loop variables on that line.
5. Fix the source of the null, not the line that tripped over it.

:::keypoints
- The message is one sentence: what you called, and what was null.
- A method named in the message is where the problem is.
- `new String[3]` holds three nulls, not three strings.
- Prefer `Optional`, empty collections and boundary validation over null checks
  everywhere.
:::
