---
title: Java packages and imports
description: What a package actually is, why the folder structure has to match it, and the difference between an import and a dependency.
kind: lesson
track: java
block: G · Real code
order: 41
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: A package is a name that groups classes and keeps their full names unique. The folders on disk must match the package name, and an import only saves you typing — it does not add anything to your program.
faq:
  - question: Does an import make my program bigger?
    answer: No. An import is a shorthand so you can write List instead of java.util.List. The compiler resolves the full name either way, and nothing is copied into your class.
  - question: Why must the folders match the package?
    answer: Because the compiler and the JVM find a class by turning its full name into a path. com.example.Order is looked for at com/example/Order.class.
  - question: What does import java.util.* do?
    answer: It makes every public type in that one package available by its short name. It does not reach into sub-packages, so java.util.* does not cover java.util.function.
  - question: Why is java.lang not imported?
    answer: It is, automatically. String, Integer, Math and System all live there, which is why they need no import line.
  - question: What is the default package?
    answer: A class with no package declaration at all. It works for one-file examples and cannot be imported from a named package, so real code always declares one.
---

A package is a name that groups classes together.

```java Order.java
package com.example.orders;

public class Order {
    private final String reference;

    public Order(String reference) {
        this.reference = reference;
    }

    @Override
    public String toString() {
        return "Order[" + reference + "]";
    }

    public static void main(String[] args) {
        System.out.println(new Order("A-1041"));
        System.out.println(Order.class.getName());
        System.out.println(Order.class.getSimpleName());
    }
}
```

```output
Order[A-1041]
com.example.orders.Order
Order
```

The class has two names now. `Order` is the simple name, and
`com.example.orders.Order` is the full one — which is what makes it unique even
if a library you use also has an `Order`.

`package` must be the first line of the file, before any import.

:::syntax
```java
package com.example.orders;

import java.util.List;

public class Order { }
```
:::

## Folders must match

The compiler finds a class by turning its full name into a path.

| Package | Folder | Class file |
| --- | --- | --- |
| `com.example.orders` | `com/example/orders/` | `Order.class` |
| `com.example` | `com/example/` | `Main.class` |
| *(none)* | the current folder | `Main.class` |

So a file declaring `package com.example.orders` has to sit in
`src/com/example/orders/Order.java`. Put it anywhere else and the build fails,
or — worse — finds a stale copy.

The naming convention is a domain name reversed: `com.example`, `org.apache`,
`uk.co.something`. That is not a rule the compiler enforces. It is how the world
avoids collisions, since whoever owns `example.com` owns `com.example`.

## Imports

An import lets you write the short name.

```java Imports.java
import java.util.ArrayList;
import java.util.List;

public class Imports {
    public static void main(String[] args) {
        List<String> withImport = new ArrayList<>();
        withImport.add("short name");

        java.util.List<String> withoutImport = new java.util.ArrayList<>();
        withoutImport.add("full name");

        System.out.println(withImport);
        System.out.println(withoutImport);
    }
}
```

```output
[short name]
[full name]
```

Identical programs. The import changed nothing except what you had to type.

That is the point worth holding on to: **an import is not a dependency**. It does
not download anything, include anything or make the program larger. The class
has to be on the classpath either way, which lesson 42 covers.

## Wildcards and java.lang

```java Wildcards.java
import java.util.*;

public class Wildcards {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("ana", "bo"));
        Map<String, Integer> ages = new TreeMap<>();
        ages.put("ana", 30);

        System.out.println(names + " " + ages);
        System.out.println(Math.max(2, 3));
        System.out.println(String.join("-", names));
    }
}
```

```output
[ana, bo] {ana=30} 
3
ana-bo
```

`import java.util.*` covered `List`, `ArrayList`, `Map` and `TreeMap` in one
line. It does **not** reach sub-packages: `java.util.function.Function` still
needs its own import.

`Math` and `String` needed no import at all. They live in `java.lang`, which
every file imports automatically — along with `Object`, `Integer`, `System`,
`Exception` and the rest of the basics.

Most teams prefer explicit imports over wildcards, because the list then says
exactly which types a file uses, and two wildcards can introduce an ambiguity
that only appears when a library adds a class.

## When two classes share a name

```java Clash.java
import java.util.List;

public class Clash {
    public static void main(String[] args) {
        List<String> utilList = List.of("from java.util");
        java.awt.List awtList = new java.awt.List();

        System.out.println(utilList);
        System.out.println(awtList.getItemCount());
    }
}
```

```output
[from java.util]
0
```

Both are called `List`. You can only import one of them by its short name, so the
other is written in full.

That is the whole reason packages exist. Two libraries can both define a `Logger`
or a `Config`, and nothing breaks, because the full names differ.

## Static imports

```java Statics.java
import static java.lang.Math.max;
import static java.lang.Math.PI;

public class Statics {
    public static void main(String[] args) {
        System.out.println(max(2, 3));
        System.out.println(PI);
    }
}
```

```output
3
3.141592653589793
```

`import static` brings in a static member so you can use it without the class
name.

It is worth it for things that read better bare — `assertEquals` in tests,
`max` in a formula-heavy method. Used widely it makes code harder to read, since
`max(2, 3)` no longer says where `max` came from.

## Why it works

A package name is part of the class's identity. `com.example.orders.Order` and
`com.other.Order` are two unrelated types that happen to share a simple name, and
the JVM never confuses them.

Loading works by turning the name into a path. Asking for
`com.example.orders.Order` makes the JVM look for `com/example/orders/Order.class`
in each place on the classpath, in order, and take the first match.

Two consequences follow:

- The folders must match the package, because the path is derived from the name
  rather than searched for.
- If the same class appears twice on the classpath, the first one wins and the
  second is silently ignored. That is the cause of the `NoSuchMethodError` that
  appears when two versions of a library are present.

Packages also mean something for access. A member with no modifier is visible
inside its package (lesson 39), so the package is a real boundary rather than
only a naming scheme — which is the argument for grouping by feature rather than
by layer.

## Common mistakes

**Folders that do not match the package.** The class is not found, or a stale
copy is.

**Thinking an import adds a library.** It only shortens a name. The class still
has to be on the classpath.

**Expecting `java.util.*` to cover `java.util.function`.** Wildcards do not
reach sub-packages.

**Importing from the default package.** Not possible. Give every real class a
package.

**Two wildcard imports with a clashing class.** It compiles until the day one of
the libraries adds a type with the same name.

**Static-importing everything.** The reader can no longer tell where a name came
from.

## Practice

```java Practice.java
package com.example.app;

public class Practice {
    public static void main(String[] args) {
        System.out.println(Practice.class.getName());
        System.out.println(Practice.class.getPackageName());
        System.out.println(String.class.getPackageName());
        System.out.println(int[].class.getSimpleName());
    }
}
```

<details><summary>What are the full names here?</summary>

```output
com.example.app.Practice
com.example.app
java.lang
int[]
```

`getName()` gives the full name, and `getPackageName()` the package alone.

`String` reports `java.lang`, which is the package imported automatically into
every file.

The last line is a curiosity worth knowing: an array is a type too, and its
simple name is the element type with brackets.

</details>

```java Practice.java
import java.util.List;
import java.util.ArrayList;

public class Practice {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>();
        names.add("ana");

        System.out.println(names.getClass().getName());
        System.out.println(names.getClass().getSimpleName());
        System.out.println(List.class.getName());
    }
}
```

<details><summary>The variable is a List holding an ArrayList. What does it report?</summary>

```output
java.util.ArrayList
ArrayList
java.util.List
```

`getClass()` asks the **object**, so it answers `ArrayList` — the declared type of
the variable has nothing to do with it.

`List.class` asks about the interface itself, which is a different thing
entirely: one is the object's class, the other is a type you named in the source.

This is the same split as lesson 38's: the object knows what it is, and the
variable only knows what it promised.

</details>

:::keypoints
- A package groups classes and makes their full names unique.
- The folders on disk must match the package name, because the path comes from
  the name.
- An import only shortens a name. It adds nothing to the program.
- `java.lang` is imported automatically; wildcards do not reach sub-packages.
- Two classes may share a simple name, and the full name keeps them apart.
:::
