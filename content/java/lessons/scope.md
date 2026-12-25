---
title: Java scope and shadowing
description: Where a variable can be seen from, why Java refuses two locals with one name, and what this.name really means inside a constructor.
kind: lesson
track: java
block: D · Functions
order: 26
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A local variable can be seen from the point it is declared to the end of the block containing it, and no further. A field can be seen anywhere in its class, so a local with the same name hides it — which is what this.name exists to get around.
faq:
  - question: Can two locals share a name?
    answer: Not where one encloses the other — the compiler rejects it outright. Two sibling blocks may each declare the same name, because neither is in scope where the other is.
  - question: Why can a local hide a field when two locals cannot hide each other?
    answer: Because hiding a field is often deliberate, and a constructor parameter named after the field it sets is the standard idiom. Two locals with one name in the same method is almost always a mistake, so the compiler treats them differently.
  - question: What does this mean?
    answer: A reference to the object the method was called on. Inside a constructor or setter, this.name is the field and name alone is the parameter, which is the only way to tell them apart when both have the same name.
  - question: Does a block create scope?
    answer: Yes, any pair of braces does — an if, a loop, or a bare block written for the purpose. A variable declared inside is gone at the closing brace, which is a tidy way to limit something to a few lines.
  - question: Why declare variables as late as possible?
    answer: Because the narrower the scope, the less of the method you have to read to know a variable's value. Declaring everything at the top is a habit from older C, where it was required, and it makes every variable look relevant everywhere.
---

A variable can be seen from where it is declared to the end of the block that
contains it. That is the whole rule; everything else follows from it.

```java Scopes.java
public class Scopes {
    public static void main(String[] args) {
        int outer = 1;

        if (outer == 1) {
            int inner = 2;
            System.out.println(outer + " " + inner);
        }

        System.out.println(outer);
        System.out.println(inner);
    }
}
```

```output
Scopes.java:11: error: cannot find symbol
        System.out.println(inner);
                           ^
  symbol:   variable inner
  location: class Scopes
1 error
```

`inner` belonged to the `if` block and ceased to exist at its closing brace.
`outer` is still there, because the block it belongs to — the method body — has
not ended.

Any pair of braces does this. An `if`, a loop, a `try`, or a bare block written
deliberately to keep something short-lived.

| Declared | Lives | Default value |
| --- | --- | --- |
| A local, in a block | Until that block's closing brace | **None** — the compiler refuses to read it |
| A parameter | For the method call | The argument |
| A field | With the object | `0`, `false`, `null` |
| A `static` field | With the class | Same |

:::warning
Java will not let two locals share a name in overlapping scopes — unlike a field
and a parameter, where the parameter **shadows** the field. That is what `this.`
is for.
:::

## No two locals with one name

```java Scopes.java
public class Scopes {
    public static void main(String[] args) {
        int total = 1;

        if (total == 1) {
            int total = 2;
            System.out.println(total);
        }
    }
}
```

```output
Scopes.java:6: error: variable total is already defined in method main(String[])
            int total = 2;
                ^
1 error
```

Java refuses this where one block encloses the other, which several other
languages allow. The reasoning is that a shadowed local is almost never
deliberate: the inner declaration looks like it changes the outer variable and
does not, so the language removes the possibility.

Two **sibling** blocks are fine, because neither name is in scope where the other
is:

```java Scopes.java
public class Scopes {
    public static void main(String[] args) {
        for (int i = 0; i < 2; i++) {
            System.out.print(i);
        }

        for (int i = 10; i < 12; i++) {
            System.out.print(" " + i);
        }

        System.out.println();
    }
}
```

```output
01 10 11
```

Each `i` lives and dies inside its own loop, so the name is free again
afterwards. This is why `for (int i = ...)` can be written all day in one method
without the counters ever colliding.

## Fields and this

A field belongs to the class and can be seen by every method in it. A local with
the same name hides it — and this time the compiler permits it, because it is a
standard idiom:

```java Account.java
public class Account {
    private String owner;
    private int balance;

    Account(String owner, int balance) {
        this.owner = owner;
        this.balance = balance;
    }

    void describe() {
        String owner = "a local called owner";
        System.out.println(owner);
        System.out.println(this.owner);
    }

    public static void main(String[] args) {
        new Account("ana", 100).describe();
    }
}
```

```output
a local called owner
ana
```

Inside the constructor, `owner` is the parameter and `this.owner` is the field,
and the assignment reads almost as a sentence: *this object's owner is the owner
I was given*. Without `this`, the line `owner = owner;` would assign the
parameter to itself and leave the field null — which compiles, runs, and is a
genuinely common bug.

`this` is a reference to the object the method was called on. It is only needed
when a name would otherwise be ambiguous, which is why most method bodies never
mention it.

## Why it works

Scope is decided entirely at compile time, from the text of the file. The
compiler walks each block, records which names are declared, and resolves every
use against the innermost enclosing block that declares it. A name not found in
any enclosing block is `cannot find symbol`.

That is also why a local variable is cheap. The compiler knows exactly how many
locals a method has, so it allocates them in the method's frame when the frame is
created, and they disappear when it pops. There is no lookup, no table, and
nothing to clean up — a local variable is a numbered slot in the frame rather
than a name at run time.

Fields are different: they live in the object, which lives on the heap, and they
are initialised to defaults when the object is created. That difference explains
a rule that otherwise looks arbitrary:

```java Defaults.java
public class Defaults {
    static int field;

    public static void main(String[] args) {
        int local;

        System.out.println(field);
        System.out.println(local);
    }
}
```

```output
Defaults.java:8: error: variable local might not have been initialized
        System.out.println(local);
                           ^
1 error
```

The field printed nothing, because the error stopped the file from compiling at
all — but the field *would* have printed `0`. A field has a default because an
object's fields are zeroed when it is allocated and may legitimately be filled in
later by a constructor or a setter. A local has no default because reading one
before assigning it is always a mistake, so the compiler can afford to be strict.

## Shadowing a parameter

The same rule, in the place it bites hardest:

```java Setter.java
public class Setter {
    private int count;

    void setCount(int count) {
        count = count;
    }

    int getCount() {
        return count;
    }

    public static void main(String[] args) {
        Setter setter = new Setter();
        setter.setCount(5);
        System.out.println(setter.getCount());
    }
}
```

```output
0
```

Nothing failed, nothing warned, and the count is zero. `count = count;` assigned
the parameter to itself; the field was never touched and kept the default it was
given when the object was allocated.

This is the strongest argument for the `this.count = count;` idiom: with `this`
on the left, the mistake is impossible to write by accident. Some compilers and
most linters flag a self-assignment, but javac compiles it without a word.

## Keeping scope narrow

```java Narrow.java
import java.util.List;

public class Narrow {
    public static void main(String[] args) {
        List<String> names = List.of("ana", "bo", "charlie");

        int longest = 0;
        for (String name : names) {
            int length = name.length();
            if (length > longest) {
                longest = length;
            }
        }

        System.out.println("longest name is " + longest + " characters");
    }
}
```

```output
longest name is 7 characters
```

`length` exists for three lines and `name` for five; only `longest` needs to
outlive the loop, and it is declared immediately before the loop that fills it
rather than at the top of the method. The narrower a variable's scope, the less
of the method a reader has to hold in their head to know what it contains.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Using a variable after its block ended | `cannot find symbol` | Declare it in the enclosing block |
| The same local name in a nested block | `already defined` | Rename one |
| `count = count;` in a setter | Assigns the parameter to itself; the field stays at its default | `this.count = count;` |
| Expecting a local to default to zero | Only fields get defaults | Assign it |
| The loop counter declared outside the loop | It survives and can be read by accident | Declare it in the header |
| Everything declared at the top of the method | Makes every variable look relevant everywhere | Declare where first needed |

## Practice

```java Practice.java
public class Practice {
    static int total = 100;

    static void spend(int total) {
        total = total - 10;
        System.out.println("inside: " + total);
    }

    public static void main(String[] args) {
        spend(total);
        System.out.println("field: " + total);
    }
}
```

<details><summary>The parameter is named after the field. What are the two lines?</summary>

```output
inside: 90
field: 100
```

The parameter shadowed the field completely, so `total = total - 10` read and
wrote the parameter and never came near the field.

Two separate rules combined to produce this. The parameter hides the field
inside the method — scope — and the parameter is a copy of the argument, so
changing it cannot reach the caller — lesson 22. To change the field the method
has to say so: `Practice.total = total - 10;` for a static field, or
`this.total = ...` for an instance one.

</details>

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        {
            int scratch = 1;
            System.out.println(scratch);
        }

        {
            int scratch = 2;
            System.out.println(scratch);
        }
    }
}
```

<details><summary>Two bare blocks, both declaring scratch. Legal?</summary>

```output
1
2
```

Perfectly legal. Neither block encloses the other, so the first `scratch` is
already out of scope by the time the second is declared, and there is nothing to
collide with.

A bare block like this is occasionally useful for exactly that reason: it fences
off a few lines of setup so that its temporary variables cannot be read by
mistake further down a long method. Needing one is usually a hint that those few
lines want to be a method instead.

</details>

:::keypoints
- A local lives until its block's closing brace and has no default value.
- Fields get defaults; locals do not, and the compiler enforces that.
- A parameter shadows a field of the same name — `this.x = x` is the fix.
- Java forbids two locals with one name in overlapping scopes.
- Declare variables where first needed, in the narrowest block that works.
:::
