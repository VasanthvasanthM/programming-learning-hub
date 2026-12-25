---
title: Java switch statements and switch expressions
description: Why a forgotten break runs the next case too, how the arrow form removes that trap, and when a switch should produce a value instead of doing work.
kind: lesson
track: java
block: B · Control flow
order: 14
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A classic switch jumps to the matching label and then keeps running through the labels below it until a break stops it. The arrow form matches one branch only, and a switch expression also returns a value the compiler checks for completeness.
faq:
  - question: Which form should I write in new code?
    answer: The arrow form, and the expression form when the switch produces a value. Both remove fall-through, and the expression form is checked for completeness.
  - question: Why did my switch run two branches?
    answer: Because the classic form falls through. A matching case is an entry point, not a box, so execution carries on until it meets a break.
  - question: What can I switch on?
    answer: int and the smaller integer types, char, String, enum constants, and type patterns in Java 21. Not long, not double, not boolean.
  - question: Does a switch on a String compare with equals?
    answer: Yes, it matches by content. But a null value throws, unless you handle null in the switch itself with a case null label.
  - question: Is default required?
    answer: Never in a statement. In an expression, only when the cases do not already cover every value. Leaving it out is what makes a new enum constant fail the build.
---

A `switch` picks one branch by comparing a value against labels.

The classic form does something nothing else in Java does: once a label matches,
execution carries on **through the labels below it**.

```java Days.java
public class Days {
    public static void main(String[] args) {
        int day = 2;

        switch (day) {
            case 1:
                System.out.println("Monday");
            case 2:
                System.out.println("Tuesday");
            case 3:
                System.out.println("Wednesday");
            default:
                System.out.println("something else");
        }
    }
}
```

```output
Tuesday
Wednesday
something else
```

One value matched and three lines printed. `case 2:` is an entry point, not a
container.

`break` is what stops it:

```java Days.java
public class Days {
    public static void main(String[] args) {
        int day = 2;

        switch (day) {
            case 1:
                System.out.println("Monday");
                break;
            case 2:
                System.out.println("Tuesday");
                break;
            case 3:
                System.out.println("Wednesday");
                break;
            default:
                System.out.println("something else");
        }
    }
}
```

```output
Tuesday
```

Every older codebase is written this way, and the forgotten `break` is the bug it
is famous for. The compiler says nothing, because falling through is sometimes
deliberate.

:::syntax
```java
switch (value) {
    case A -> doThing();          // arrow form: no fall-through
    default -> other();
}

String s = switch (value) {       // as an expression
    case A -> "a";
    default -> "other";
};
```
:::

| | Arrow form `->` | Classic form `:` |
| --- | --- | --- |
| Falls through | **No** | Yes, without `break` |
| Can produce a value | Yes | Only with `yield` |
| Case scope | Its own | **All labels share one** |

:::tip
Use the arrow form. It removes the forgotten-`break` bug entirely.
:::

## The arrow form

Since Java 14 a case can use `->`. It runs one branch and never falls through.

```java Days.java
public class Days {
    public static void main(String[] args) {
        int day = 2;

        switch (day) {
            case 1 -> System.out.println("Monday");
            case 2 -> System.out.println("Tuesday");
            case 3 -> System.out.println("Wednesday");
            default -> System.out.println("something else");
        }
    }
}
```

```output
Tuesday
```

No `break` anywhere, and none possible.

For more than one statement, use a block. Several labels can share one branch:

```java Days.java
public class Days {
    public static void main(String[] args) {
        int day = 6;

        switch (day) {
            case 6, 7 -> {
                System.out.println("weekend");
                System.out.println("no deliveries");
            }
            default -> System.out.println("working day");
        }
    }
}
```

```output
weekend
no deliveries
```

`case 6, 7 ->` replaces the old trick of stacking `case 6:` above `case 7:` and
relying on fall-through.

## A switch that produces a value

Most switches exist to choose a value. Saying so directly removes the variable
and the assignment in every branch.

```java Pricing.java
public class Pricing {
    public static void main(String[] args) {
        String command = "delete";

        int cost = switch (command) {
            case "read" -> 1;
            case "write" -> 5;
            case "delete" -> {
                int base = 5;
                yield base * 2;
            }
            default -> 0;
        };

        System.out.println(cost);
    }
}
```

```output
10
```

Each arrow branch gives its value directly. A branch that needs statements uses a
block ending in `yield`.

`yield` is a separate word because `return` inside a switch expression would mean
leaving the whole method.

Note the semicolon after the closing brace. This is an expression in an
assignment, so the statement needs ending.

## Why it works

The classic form compiles to a jump into a block of statements. The labels mark
positions, and nothing marks an ending. That comes from C, and it cannot be
removed from the language now.

The arrow form is a different construct, not sugar over the old one. Each branch
is a complete unit, so there is no position to run on from.

The expression form adds the part that matters most: the compiler checks that the
branches cover every possible value.

```java Orders.java
public class Orders {
    enum Status { NEW, PAID, SHIPPED }

    static String describe(Status status) {
        return switch (status) {
            case NEW -> "waiting for payment";
            case PAID -> "ready to pack";
        };
    }

    public static void main(String[] args) {
        System.out.println(describe(Status.NEW));
    }
}
```

```output
Orders.java:5: error: the switch expression does not cover all possible input values
        return switch (status) {
               ^
1 error
```

`SHIPPED` has no branch, so the file does not compile.

This is the best reason to prefer an expression. Add a constant to the enum next
year and every incomplete switch becomes a build failure, naming the file and the
line.

The same omission in a statement with a `default` would compile, run, and treat a
shipped order as "something else".

So do not add `default` out of habit to a switch over an enum. It makes the switch
complete for ever, and buys a wrong answer later instead of an error now.

## Switching on a String

A `String` switch matches by content, not by reference.

```java Commands.java
public class Commands {
    static String run(String command) {
        return switch (command) {
            case "start" -> "starting";
            case "stop" -> "stopping";
            default -> "unknown command: " + command;
        };
    }

    public static void main(String[] args) {
        System.out.println(run("start"));
        System.out.println(run(new String("stop")));
        System.out.println(run("restart"));
    }
}
```

```output
starting
stopping
unknown command: restart
```

The `new String("stop")` is a different object from the label, and it matches
anyway. A `String` switch is one of the few places where comparing text does the
right thing without `.equals()`.

Null is the exception:

```java Commands.java
public class Commands {
    public static void main(String[] args) {
        String command = null;

        switch (command) {
            case "start" -> System.out.println("starting");
            default -> System.out.println("default did not catch it");
        }
    }
}
```

```output
Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.hashCode()" because "<local2>" is null
	at Commands.main(Commands.java:5)
[exit status 1]
```

`default` does not catch `null`. The switch throws first, and the message says
why: it calls `String.hashCode()` on the value in order to compare it.

Check for null before the switch, or use a `case null` label, which Java 21
allows.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A forgotten `break` | The next branch runs too | Use the arrow form |
| `default` on an enum switch expression | Silences the check that would flag a new constant | List the constants, drop the `default` |
| Expecting `default` to handle `null` | The switch throws first | Check for null before, or use `case null` |
| `break` inside a switch inside a loop | It ends the **switch**, not the loop | A label, or a method with `return` |
| A variable declared in one classic `case`, used in another | All labels share one scope | Braces per case, or the arrow form |
| A switch with two cases | An `if` is shorter | Use `if` |

## Practice

```java Practice.java
public class Practice {
    public static void main(String[] args) {
        int level = 1;

        switch (level) {
            case 1:
                System.out.println("one");
            case 2:
                System.out.println("two");
                break;
            case 3:
                System.out.println("three");
        }
    }
}
```

<details><summary>Only case 2 has a break. What prints?</summary>

```output
one
two
```

Execution entered at `case 1:`, printed `one`, fell through into `case 2:`,
printed `two`, and met the `break` belonging to case 2.

`three` never printed, so the switch did stop — just two lines later than
intended. That is why fall-through bugs survive testing: the output is not
obviously broken, only one line too long.

</details>

```java Practice.java
public class Practice {
    enum Size { SMALL, MEDIUM, LARGE }

    public static void main(String[] args) {
        for (Size size : Size.values()) {
            int millilitres = switch (size) {
                case SMALL -> 250;
                case MEDIUM -> 400;
                case LARGE -> 600;
            };
            System.out.println(size + " is " + millilitres + "ml");
        }
    }
}
```

<details><summary>There is no default. Does this compile?</summary>

```output
SMALL is 250ml
MEDIUM is 400ml
LARGE is 600ml
```

Yes. The three cases name every constant, so the switch is already complete and
`default` would be unreachable.

Two other things worth noting. `Size.values()` returns the constants in
declaration order, which is guaranteed. And printing `size` gives `SMALL`,
because an enum's `toString` returns its constant name.

</details>

:::keypoints
- The arrow form does not fall through, which removes the classic `break` bug.
- A switch **expression** produces a value and must cover every case.
- Over an enum with no `default`, the compiler tells you when a constant is added.
- `break` inside a switch ends the switch, never the enclosing loop.
- Classic `case` labels share one scope; arrow cases do not.
:::
