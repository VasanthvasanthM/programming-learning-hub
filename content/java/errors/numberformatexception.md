---
title: "Java: NumberFormatException — For input string"
description: Why parseInt rejects text that looks like a number, the five inputs that cause it, and how to accept input without the program stopping.
kind: error
track: java
slug: numberformatexception
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: Integer.parseInt was given text it cannot read as a whole number. The message quotes the exact input, so the usual causes are visible at a glance — a space, a decimal point, an empty string, or a number too large for the type.
related:
  - incompatible-types
  - nullpointerexception
  - divide-by-zero
faq:
  - question: Why does parseInt reject "12.5"?
    answer: Because that is not a whole number. Integer.parseInt accepts digits and an optional sign only; use Double.parseDouble for a decimal.
  - question: Why does a string with a space fail?
    answer: Because parseInt accepts no surrounding whitespace at all. Call strip() first — text that came from a file or a user usually has some.
  - question: How do I check before parsing?
    answer: Either catch the exception, or test with a regular expression such as matches("-?\\d+"). Catching is normal here, because parsing is also the validation.
  - question: What happens with a number too big for int?
    answer: The same exception, with the same wording. An int stops at 2147483647, and anything beyond needs Long.parseLong.
---

```java App.java
public class App {
    public static void main(String[] args) {
        String input = "12x";

        int value = Integer.parseInt(input);
        System.out.println(value);
    }
}
```

```output
Exception in thread "main" java.lang.NumberFormatException: For input string: "12x"
	at java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)
	at java.base/java.lang.Integer.parseInt(Integer.java:662)
	at java.base/java.lang.Integer.parseInt(Integer.java:778)
	at App.main(App.java:5)
[exit status 1]
```

The message quotes the input in full: `For input string: "12x"`.

That is usually the entire diagnosis — look at what is between the quotes. The
quotes themselves matter too, because they show leading and trailing spaces that
are otherwise invisible.

## The five inputs that cause it

```java App.java
public class App {
    static void tryParse(String input) {
        try {
            System.out.println(input + " -> " + Integer.parseInt(input));
        } catch (NumberFormatException e) {
            System.out.println("failed: " + e.getMessage());
        }
    }

    public static void main(String[] args) {
        tryParse("42");
        tryParse(" 42");
        tryParse("12.5");
        tryParse("");
        tryParse("1,000");
        tryParse("3000000000");
        tryParse(null);
    }
}
```

```output
42 -> 42
failed: For input string: " 42"
failed: For input string: "12.5"
failed: For input string: ""
failed: For input string: "1,000"
failed: For input string: "3000000000"
failed: Cannot parse null string
```

Six failures, each with a different cause:

| Input | Why |
| --- | --- |
| `" 42"` | whitespace is not allowed |
| `"12.5"` | not a whole number |
| `""` | nothing to parse |
| `"1,000"` | no grouping separators |
| `"3000000000"` | larger than `int` holds |
| `null` | a different message, same exception |

Note the last one. A null gives `Cannot parse null string` rather than the
`For input string` wording, which is worth recognising because it means the value
never arrived rather than arrived wrong.

## The fixes

```java App.java
import java.util.Locale;

public class App {
    public static void main(String[] args) {
        System.out.println(Integer.parseInt(" 42 ".strip()));

        System.out.println(Double.parseDouble("12.5"));

        System.out.println(Long.parseLong("3000000000"));

        System.out.println(Integer.parseInt("1,000".replace(",", "")));

        System.out.println("-12".matches("-?\\d+"));
        System.out.println("12.5".matches("-?\\d+"));

        System.out.println(Integer.MAX_VALUE);
    }
}
```

```output
42
12.5
3000000000
1000
true
false
2147483647
```

- `strip()` before parsing anything that came from a file or a keyboard.
- `Double.parseDouble` for a decimal, `Long.parseLong` for a big whole number.
- Remove grouping separators yourself; `parseInt` will never accept them.
- `matches("-?\\d+")` tests whether a string is a whole number without throwing.

`Integer.MAX_VALUE` is 2,147,483,647 — print it once and the "too large" case
stops being mysterious.

## Handling it properly

```java App.java
import java.util.ArrayList;
import java.util.List;
import java.util.OptionalInt;

public class App {
    static OptionalInt parse(String input) {
        if (input == null) {
            return OptionalInt.empty();
        }
        try {
            return OptionalInt.of(Integer.parseInt(input.strip()));
        } catch (NumberFormatException e) {
            return OptionalInt.empty();
        }
    }

    public static void main(String[] args) {
        List<String> inputs = List.of("10", " 20 ", "thirty", "40");

        int total = 0;
        List<String> rejected = new ArrayList<>();

        for (String input : inputs) {
            OptionalInt value = parse(input);
            if (value.isPresent()) {
                total += value.getAsInt();
            } else {
                rejected.add(input);
            }
        }

        System.out.println("total " + total);
        System.out.println("rejected " + rejected);
    }
}
```

```output
total 70
rejected [thirty]
```

Wrapping the parse in a method that returns `OptionalInt` keeps the `try` in one
place, and lets the caller decide whether a bad row stops the program.

Do not write `catch (NumberFormatException e) {}` with an empty body. A value
that failed to parse is not zero, and treating it as zero is how a report quietly
becomes wrong.

## How to fix it, in 20 seconds

1. Look between the quotes in the message.
2. Spaces? `strip()` first.
3. A dot? Use `Double.parseDouble`.
4. Empty? Check for blank before parsing.
5. Very long? Use `Long.parseLong`.
6. `Cannot parse null string`? The value never arrived; fix that instead.

:::keypoints
- The message quotes the exact input, including invisible spaces.
- `parseInt` accepts digits and a sign — no spaces, dots or separators.
- A null gives a differently worded message from the same exception.
- Return an empty `OptionalInt` rather than catching and treating the value as
  zero.
:::
