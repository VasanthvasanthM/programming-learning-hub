---
title: "Java error: class is public, should be declared in a file named"
description: Why javac insists on the filename matching the public class, what happens when you drop the public keyword, and how many classes one file may hold.
kind: error
track: java
slug: public-class-filename
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: A public class must be in a file of exactly the same name, including capitals. Either rename the file, rename the class, or remove public — each is correct in a different situation.
related:
  - could-not-find-or-load-main-class
  - cannot-find-symbol
faq:
  - question: Why does javac care about the filename?
    answer: So it can find a public class without reading every file. The name maps to a path, which is also how the JVM loads classes at run time.
  - question: Can one file hold several classes?
    answer: Yes, as many as you like — but at most one may be public, and that one names the file. The others are package-private.
  - question: Does removing public work?
    answer: It compiles, and it makes the class invisible outside its package. Right for a small helper, wrong for anything another package needs.
  - question: Is the check case-sensitive?
    answer: Yes, always, even on Windows where the file system is not. Order.java and order.java are different class names to javac.
  - question: Why do records and interfaces behave the same?
    answer: Because the rule is about public top-level types, not about classes specifically. A public record, interface or enum names the file too.
---

```java App.java
// file: App.java
public class Greeter {
    public static void main(String[] args) {
        System.out.println("never compiled");
    }
}
```

```output
App.java:2: error: class Greeter is public, should be declared in a file named Greeter.java
public class Greeter {
       ^
1 error
```

The file is `App.java` and the public class is `Greeter`. The names have to
match, exactly, including capitals.

The `// file:` comment on the first line is this site's own marker, telling the
runner which filename to save the example under. Java itself ignores it.

## Why the rule exists

A class is found by turning its name into a path. `com.example.Greeter` is looked
for at `com/example/Greeter.class`, both by the compiler and by the JVM at run
time.

Requiring the source file to match means the compiler can find the source for a
public class without reading every file in the project first.

## Fix 1 · rename the file

The usual answer. If the class is `Greeter`, the file is `Greeter.java`.

```java Greeter.java
public class Greeter {
    public static void main(String[] args) {
        System.out.println("compiled, because the names match");
    }
}
```

```output
compiled, because the names match
```

## Fix 2 · drop public

```java App.java
// file: App.java
class Greeter {
    String greet() {
        return "package-private classes need no matching file";
    }
}

public class App {
    public static void main(String[] args) {
        System.out.println(new Greeter().greet());
    }
}
```

```output
package-private classes need no matching file
```

Two top-level classes in one file. `Greeter` is not public, so it does not name
the file — and `App` is, so it does.

A class with no modifier is visible only inside its package. That is right for a
small helper used by one class, and wrong for anything another package needs.

## How many classes may a file hold

```java App.java
// file: App.java
class Order {
    int total() {
        return 100;
    }
}

record Customer(String name) {}

interface Greeter {
    String greet();
}

enum Status { NEW, PAID }

public class App {
    public static void main(String[] args) {
        System.out.println(new Order().total());
        System.out.println(new Customer("ana"));
        System.out.println(Status.PAID);

        Greeter greeter = () -> "from a lambda";
        System.out.println(greeter.greet());
    }
}
```

```output
100
Customer[name=ana]
PAID
from a lambda
```

Five top-level types in one file, and only one of them public.

The rule is about public **types**, not about classes specifically — a public
record, interface or enum names the file too.

In practice, one type per file is the convention everywhere, and tools assume it.
Several per file is for small examples and for a type used by exactly one other.

## The nested alternative

```java App.java
public class App {
    record Customer(String name) {}

    static class Order {
        final Customer customer;

        Order(Customer customer) {
            this.customer = customer;
        }
    }

    public static void main(String[] args) {
        Order order = new Order(new Customer("ana"));

        System.out.println(order.customer);
        System.out.println(Order.class.getName());
        System.out.println(Customer.class.getSimpleName());
    }
}
```

```output
Customer[name=ana]
App$Order
Customer
```

Nesting puts the helper types inside the public class, so there is no top-level
naming question at all. Every example on this site is written that way, because
each page is one file.

`App$Order` is how a nested class is named: outer, dollar sign, inner. Seeing a
`$` in a stack trace or a class name means a nested or anonymous class.

## Case sensitivity

The check is case-sensitive even on Windows, where the file system is not.

```java App.java
// file: App.java
public class app {
    public static void main(String[] args) {
        System.out.println("never compiled");
    }
}
```

```output
App.java:2: error: class app is public, should be declared in a file named app.java
public class app {
       ^
1 error
```

`App.java` does not satisfy `app`. This is worth knowing because the same project
can compile on Windows and fail on Linux, where the file system agrees with
javac.

Class names start with a capital by convention, and that convention is what keeps
the two in step.

## How to fix it, in 20 seconds

1. Read the name the error asks for — that is your class name plus `.java`.
2. Rename the file to match, capitals included.
3. Or rename the class, if the file name is the one that is right.
4. Or remove `public`, if the class is only used inside its own package.

:::keypoints
- A public class must be in a file of exactly that name, case included.
- One file may hold many types, but at most one public one.
- Removing `public` makes the class package-private — fine for a local helper.
- Nesting types inside the public class avoids the question entirely.
:::
