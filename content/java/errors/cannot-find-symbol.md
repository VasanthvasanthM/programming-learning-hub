---
title: "Java error: cannot find symbol"
description: The most common Java compile error, what the symbol and location lines tell you, and the five causes in the order they actually happen.
kind: error
track: java
slug: cannot-find-symbol
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: The compiler met a name it cannot resolve. Read the "symbol" line for the name and the "location" line for where it looked. It is nearly always a typo, a missing import, a variable out of scope, or a missing build step.
related:
  - incompatible-types
  - non-static-context
  - constructor-cannot-be-applied
  - unreported-exception
faq:
  - question: Why does it say symbol and location?
    answer: The symbol is the name it could not resolve and the location is the class or method it searched. Together they usually identify the mistake without any further reading.
  - question: Why does it appear on a line that looks fine?
    answer: Because the declaration is the problem, not the use. A misspelled or missing declaration is reported everywhere it is used, not where it should have been written.
  - question: Can a missing import cause this?
    answer: Yes. Without the import the simple name has no meaning, so List or Scanner is just an unknown symbol.
  - question: Why do I get hundreds of these?
    answer: One missing class or a failed earlier compile cascades. Fix the first error in the list and recompile before reading the rest.
---

```java App.java
public class App {
    public static void main(String[] args) {
        String name = "ana";
        System.out.println(nam);
    }
}
```

```output
App.java:4: error: cannot find symbol
        System.out.println(nam);
                           ^
  symbol:   variable nam
  location: class App
1 error
```

Read the two extra lines first. `symbol` is the name it could not resolve, and
`location` is where it looked.

Here that is enough: there is no `nam` in `App`, because the variable is called
`name`.

## Cause 1 · a typo

The commonest by far, and the one the `symbol` line names directly. Check spelling
and capitalisation — `getname` is not `getName`.

## Cause 2 · a missing import

```java App.java
public class App {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>();
        names.add("ana");
        System.out.println(names);
    }
}
```

```output
App.java:3: error: cannot find symbol
        List<String> names = new ArrayList<>();
        ^
  symbol:   class List
  location: class App
App.java:3: error: cannot find symbol
        List<String> names = new ArrayList<>();
                                 ^
  symbol:   class ArrayList
  location: class App
2 errors
```

Two errors from one missing pair of imports. `symbol: class List` rather than
`variable` is the clue that a type is unknown, not a variable.

Add `import java.util.List;` and `import java.util.ArrayList;`.

## Cause 3 · out of scope

```java App.java
public class App {
    public static void main(String[] args) {
        for (int i = 0; i < 3; i++) {
            int doubled = i * 2;
        }

        System.out.println(doubled);
    }
}
```

```output
App.java:7: error: cannot find symbol
        System.out.println(doubled);
                           ^
  symbol:   variable doubled
  location: class App
1 error
```

`doubled` was declared inside the loop body and does not exist after it. The
declaration has to move outside the block that ends before the use.

## Cause 4 · a method that is not there

```java App.java
public class App {
    public static void main(String[] args) {
        String name = "ana";
        System.out.println(name.lenght());
    }
}
```

```output
App.java:4: error: cannot find symbol
        System.out.println(name.lenght());
                               ^
  symbol:   method lenght()
  location: variable name of type String
1 error
```

`symbol: method lenght()` with `location: variable name of type String` says it
exactly: `String` has no such method.

Note what this covers beyond typos — calling a method that exists on a different
type, or one added in a newer Java version than you are compiling against.

## Cause 5 · a class that was never compiled

A class in another file that does not compile, or is not on the classpath, is an
unknown symbol everywhere it is used. The real error is the other file's.

Compile the whole source set, and fix the **first** error before reading the
rest — one missing class easily produces a hundred of these.

## How to fix it, in 20 seconds

1. Read the `symbol` line. That is the name.
2. Read whether it says `variable`, `method` or `class`.
3. `class` → add the import. `variable` → check the spelling and the scope.
   `method` → check the spelling and the type in `location`.
4. If there are many errors, fix the first and recompile.

:::keypoints
- `symbol` is the name; `location` is where the compiler looked.
- `class` in the symbol line means a missing import.
- A variable declared inside a block does not exist after it.
- Fix the first error and recompile — the rest are often consequences.
:::
