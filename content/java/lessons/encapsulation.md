---
title: Java encapsulation and access modifiers
description: What private actually protects, the four access levels and when each is right, and why a getter that returns a list gives everything away.
kind: lesson
track: java
block: F · Objects
order: 39
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: Making fields private means nothing outside the class can change them, so the class can guarantee its own rules. The point is not hiding data — it is that every change has to go through code you wrote.
faq:
  - question: What are the four access levels?
    answer: private is the class only, no modifier is the package, protected is the package plus subclasses, and public is everywhere. Default to private and open up only when needed.
  - question: Should every field have a getter and setter?
    answer: No. Add a getter when callers genuinely need the value, and a setter only when the value should be changeable from outside. A setter for every field is the same as making it public, with more code.
  - question: Why does a getter that returns a list break encapsulation?
    answer: Because the caller gets a reference to your actual list and can add to it. Return List.copyOf(...) or an unmodifiable view instead.
  - question: Is protected useful?
    answer: Rarely. It also grants access to the whole package, and it ties your subclasses to the field for ever. Prefer private with a protected method if a subclass genuinely needs it.
  - question: Does private stop reflection?
    answer: No. Reflection can reach a private field if the module permits it. private is a compile-time contract about intent, not a security boundary.
---

`private` means nothing outside the class can touch the field. That lets the
class guarantee its own rules.

```java Account.java
public class Account {
    private int balance;

    void deposit(int amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("deposit must be positive");
        }
        balance += amount;
    }

    boolean withdraw(int amount) {
        if (amount <= 0 || amount > balance) {
            return false;
        }
        balance -= amount;
        return true;
    }

    int balance() {
        return balance;
    }

    public static void main(String[] args) {
        Account account = new Account();

        account.deposit(100);
        System.out.println(account.balance());

        System.out.println(account.withdraw(30));
        System.out.println(account.withdraw(500));
        System.out.println(account.balance());
    }
}
```

```output
100
true
false
70
```

The balance can never go negative, and that is not a convention — it is
structural. There is no way to change `balance` except through `deposit` and
`withdraw`, and both check first.

Make the field public and that guarantee is gone:

```java Account.java
public class Account {
    public int balance;

    public static void main(String[] args) {
        Account account = new Account();

        account.balance = -5000;

        System.out.println(account.balance);
    }
}
```

```output
-5000
```

Nothing stopped it, because nothing could.

:::keypoints
Encapsulation is not about hiding data. It is about making every change go
through code that can check it.
:::

## The four levels

| Modifier | Who can see it |
| --- | --- |
| `private` | this class only |
| *(none)* | this package |
| `protected` | this package, plus subclasses anywhere |
| `public` | everywhere |

Start at `private` and open up only when something genuinely needs it.

```java Visibility.java
public class Visibility {
    private String secret = "private";
    String packaged = "package";
    protected String inherited = "protected";
    public String open = "public";

    static class Inside {
        void read(Visibility v) {
            System.out.println(v.secret);
            System.out.println(v.packaged);
            System.out.println(v.inherited);
            System.out.println(v.open);
        }
    }

    public static void main(String[] args) {
        new Inside().read(new Visibility());
    }
}
```

```output
private
package
protected
public
```

All four, including the private one. `private` means *this class*, and a nested
class counts as inside it — which is how a class and its helper can share state
without opening it to the world.

## Getters and setters

A getter exposes a value. A setter lets it be changed.

```java Person.java
public class Person {
    private String name;
    private int age;

    Person(String name, int age) {
        this.name = name;
        setAge(age);
    }

    String name() {
        return name;
    }

    int age() {
        return age;
    }

    void setAge(int age) {
        if (age < 0 || age > 130) {
            throw new IllegalArgumentException("age out of range: " + age);
        }
        this.age = age;
    }

    public static void main(String[] args) {
        Person person = new Person("ana", 30);
        System.out.println(person.name() + " " + person.age());

        person.setAge(31);
        System.out.println(person.age());

        try {
            person.setAge(-1);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

```output
ana 30
31
rejected: age out of range: -1
```

There is no `setName`, deliberately. A person's name does not change in this
program, so there is no method to change it.

That is the decision a setter represents. Writing one for every field — the habit
some tools encourage — makes the fields public again, with four extra lines each.

:::warning
A setter that only assigns is a public field in disguise. Add one when the value
should be changeable from outside, and put the check in it.
:::

## The getter that gives everything away

This is the mistake that survives code review, because the field is private and
it looks correct.

```java Basket.java
import java.util.ArrayList;
import java.util.List;

public class Basket {
    private final List<String> items = new ArrayList<>();

    void add(String item) {
        if (items.size() >= 3) {
            throw new IllegalStateException("basket is full");
        }
        items.add(item);
    }

    List<String> items() {
        return items;
    }

    public static void main(String[] args) {
        Basket basket = new Basket();
        basket.add("apples");

        basket.items().add("sneaked in");
        basket.items().add("and another");
        basket.items().add("and another");

        System.out.println(basket.items());
        System.out.println(basket.items().size() + " items in a basket limited to 3");
    }
}
```

```output
[apples, sneaked in, and another, and another]
4 items in a basket limited to 3
```

The field is `private final`, and the rule was still broken four times.

`items()` handed out a reference to the actual list. `final` stops the field
being pointed at a different list; it does nothing about the list's contents.

The fix is to hand out something the caller cannot change:

```java Basket.java
import java.util.ArrayList;
import java.util.List;

public class Basket {
    private final List<String> items = new ArrayList<>();

    void add(String item) {
        if (items.size() >= 3) {
            throw new IllegalStateException("basket is full");
        }
        items.add(item);
    }

    List<String> items() {
        return List.copyOf(items);
    }

    public static void main(String[] args) {
        Basket basket = new Basket();
        basket.add("apples");

        try {
            basket.items().add("sneaked in");
        } catch (UnsupportedOperationException e) {
            System.out.println("the returned list cannot be changed");
        }

        System.out.println(basket.items());

        basket.add("pears");
        basket.add("plums");
        try {
            basket.add("one too many");
        } catch (IllegalStateException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

```output
the returned list cannot be changed
[apples]
rejected: basket is full
```

Now the limit holds, because the only way in is `add`.

## Why it works

Access modifiers are checked by the **compiler**, not at run time. The class file
records them, and javac refuses a reference it is not allowed to make.

So `private` is a contract about intent, enforced at build time. It is not a
security boundary: reflection can reach a private field where the module system
permits it, and a decompiler can read the whole class.

What it buys is something more practical. Every value that can only be changed
from inside the class has a **complete list of the places it can change** — the
methods in that one file. That is what makes a class possible to reason about,
and why a bug in a well-encapsulated class has a small search space.

The same argument scales down to one method and up to a whole module. Narrow the
places something can change, and you narrow where a wrong value can come from.

## Records and immutability

The strongest form is a value nothing can change at all.

```java Payments.java
public class Payments {
    record Money(String currency, long cents) {
        Money {
            if (cents < 0) {
                throw new IllegalArgumentException("cents must not be negative");
            }
        }

        Money plus(Money other) {
            if (!currency.equals(other.currency)) {
                throw new IllegalArgumentException("currency mismatch");
            }
            return new Money(currency, cents + other.cents);
        }
    }

    public static void main(String[] args) {
        Money five = new Money("GBP", 500);
        Money three = new Money("GBP", 300);

        System.out.println(five.plus(three));
        System.out.println(five);

        try {
            new Money("GBP", -1);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

```output
Money[currency=GBP, cents=800]
Money[currency=GBP, cents=500]
rejected: cents must not be negative
```

`Money { ... }` with no parameter list is a **compact constructor**: it runs the
check before the fields are assigned.

`plus` returns a new `Money` rather than changing this one, so `five` is still
500 afterwards. Nothing can be in a wrong state because nothing can be in a new
state at all.

## Common mistakes

**Public fields.** Any rule the class has is now a suggestion.

**A setter for every field.** The fields are public again, with more code.

**Returning the internal collection.** Return `List.copyOf(...)`.

**Expecting `final` to protect contents.** It protects the reference.

**Reaching for `protected`.** It opens the package too, and ties subclasses to
the field.

**Thinking `private` is security.** It is a compile-time contract.

## Practice

```java Practice.java
public class Practice {
    static class Temperature {
        private double celsius;

        void setCelsius(double celsius) {
            this.celsius = celsius;
        }

        double getCelsius() {
            return celsius;
        }

        double getFahrenheit() {
            return celsius * 9 / 5 + 32;
        }
    }

    public static void main(String[] args) {
        Temperature t = new Temperature();
        t.setCelsius(-500);

        System.out.println(t.getCelsius() + " " + t.getFahrenheit());
    }
}
```

<details><summary>The field is private. Is the object in a sensible state?</summary>

```output
-500.0 -868.0
```

No. −500 °C is below absolute zero, and the class accepted it without a word.

`private` with a plain setter protects nothing. The field is only reachable
through `setCelsius`, and `setCelsius` does not check anything — so the class has
all the ceremony of encapsulation and none of the benefit.

Either put the check in the setter, or take the value in the constructor and
remove the setter.

</details>

```java Practice.java
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class Practice {
    static class Team {
        private final List<String> members = new ArrayList<>(List.of("ana"));

        List<String> members() {
            return Collections.unmodifiableList(members);
        }

        void hire(String name) {
            members.add(name);
        }
    }

    public static void main(String[] args) {
        Team team = new Team();
        List<String> view = team.members();

        try {
            view.add("outsider");
        } catch (UnsupportedOperationException e) {
            System.out.println("caller cannot add");
        }

        team.hire("bo");
        System.out.println(view);
    }
}
```

<details><summary>An unmodifiable view instead of a copy. What does the caller see?</summary>

```output
caller cannot add
[ana, bo]
```

The caller could not add — and the list they are holding changed anyway when the
team hired someone.

`Collections.unmodifiableList` is a window onto the real list, so it follows
every change made from inside. That is sometimes exactly what you want: a live
read-only view, cheaper than copying on every call.

It is not what you want if the caller might store it and expect a stable
snapshot. `List.copyOf` gives them that. Pick deliberately, and name the method
so the choice is visible.

</details>

:::keypoints
- `private` means every change goes through code you wrote, so the class can
  enforce its rules.
- The four levels are private, package, protected and public. Default to private.
- A setter that only assigns is a public field with extra steps.
- A getter returning the internal collection gives it away; return a copy or a
  view, deliberately.
- A record with a compact constructor is the strongest version: checked once,
  then unchangeable.
:::
