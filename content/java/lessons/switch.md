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
answer: A classic switch jumps to the matching label and then keeps running through the labels below it until a break stops it. The arrow form introduced in Java 14 matches one branch only, and a switch expression goes further by producing a value the compiler checks for completeness.
faq:
  - question: Which form should I write in new code?
    answer: The arrow form, and the expression form when the switch produces a value. Both remove fall-through, and the expression form is checked for completeness, so a new enum constant becomes a compile error instead of a silently missing case.
  - question: Why did my switch run two branches?
    answer: Because the classic form falls through. A matching case is an entry point, not a box, so execution carries on into the labels below it until it meets a break, a return, or the end of the switch.
  - question: What can I switch on?
    answer: The integer types and their wrappers, char, String, enum constants, and in Java 21 type patterns. Not long, not float or double, and not boolean — an if is better for two cases anyway.
  - question: Does a switch on a String compare with equals?
    answer: Yes, the compiler builds the comparison out of hashCode and equals, so the match is by content. A null value throws NullPointerException unless you handle null in the switch itself, which Java 21 allows with a case null label.
  - question: Is default required?
    answer: Never in a statement, and in an expression only when the cases do not already cover every possible value. A switch expression over an enum that names every constant is complete without one — and leaving default out is what makes a new constant fail the build.
---

A `switch` picks one branch out of many by comparing a value against labels.
Written in the classic form, it does something nothing else in Java does: once a
label matches, execution carries on **through the labels below it**.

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

One value matched and three lines printed. The `case 2:` label was an entry
point, not a container, and nothing stopped execution running on into `case 3:`
and `default:`.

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

This is the form every older codebase uses, and the forgotten `break` is the bug
it is famous for. The compiler says nothing: falling through is legal, occasional
and deliberate, so it cannot be flagged.

## The arrow form

Since Java 14 a case can use `->`, which runs exactly one branch and never falls
through:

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

No `break` anywhere, and none possible — there is nothing to break out of. Where
a branch needs more than one statement, give it a block:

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

`case 6, 7 ->` is one branch with two labels, which replaces the old trick of
stacking `case 6:` above `case 7:` and relying on fall-through to reach the
shared body.

## A switch that produces a value

Most switches exist to choose a value, and saying so directly removes the
variable, the assignment in every branch, and the chance of forgetting one:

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
block ending in `yield`, which is to a switch expression what `return` is to a
method — it is a separate word precisely because `return` inside a switch
expression would mean leaving the whole method.

Note the semicolon after the closing brace: this is an expression in an
assignment, so the statement needs terminating like any other.

## Why it works

The classic form compiles to a jump into a block of statements: the labels mark
positions, and nothing marks an ending. That is a faithful inheritance from C,
where the same design allows some genuinely useful patterns, and it is why
fall-through cannot simply be removed from the language.

The arrow form is a different construct rather than sugar over the old one: each
branch is a complete unit, so there is no position to run on from.

The expression form adds the thing that matters most — the compiler checks that
the branches cover every possible value:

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

`SHIPPED` has no branch, so the file does not compile. This is the single best
reason to prefer an expression: add a constant to the enum a year from now and
every incomplete switch over it becomes a build failure, naming the file and the
line. The same omission in a statement with a `default` branch would compile, run,
and quietly treat a shipped order as "something else".

Which is also the argument against adding `default` out of habit to a switch over
an enum. A `default` makes the switch complete for ever, and buys you a wrong
answer later instead of an error now.

## Switching on a String

A `String` switch matches by content, not by reference:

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

The `new String("stop")` is deliberate: it is a different object from the literal
in the `case` label, and it matches anyway, because the compiler builds the switch
out of `hashCode` and `equals` rather than `==`. A `String` switch is one of the
few places in Java where comparing text does the right thing without you writing
`.equals()`.

Null is the exception to watch:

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

`default` does not catch `null`; the switch throws before any label is
considered. The message says exactly why, and is worth reading twice: *cannot
invoke `String.hashCode()`*. That is the switch itself calling a method on the
value in order to compare it — the mechanism described above, visible in the
error. The `<local2>` is the compiler's name for an unnamed temporary; a named
variable would appear by its own name.

Guard with an `if` before the switch, or handle it in the switch itself with a
`case null` label, which Java 21 permits.

## Common mistakes

**A forgotten `break`.** The next branch runs too. Use the arrow form, where the
mistake cannot be expressed.

**`default` on an enum switch expression out of habit.** It silences the
completeness check that would otherwise have told you about the constant someone
adds next year.

**Expecting `default` to handle `null`.** It does not; the switch throws first.

**`break` inside a switch that is inside a loop.** It ends the switch, not the
loop.

**Declaring a variable in one classic `case` and using it in another.** All the
labels share one scope, so it compiles and may be unassigned. Arrow branches with
blocks each get their own scope.

**Switching on two cases.** With two outcomes an `if` is shorter and reads
better; a switch starts paying for itself at three or four.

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
printed `two`, and then met the `break` that belonged to case 2.

`three` never printed, so the switch did stop — just two lines later than the
author meant. This is why fall-through bugs survive testing: the output is not
obviously broken, it is merely one line too long.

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

Yes. The three cases name every constant the enum has, so the switch is already
complete and `default` would be unreachable noise.

Two more things are worth noticing. `Size.values()` returns the constants in
declaration order, which is specified and therefore safe to print. And `size + "
is "` prints `SMALL` rather than something like `Size@1b6d3586`, because an
enum's `toString` returns its constant name — unlike an ordinary class, whose
default `toString` prints an identity that changes on every run and is the main
reason this site's examples avoid printing objects that do not define one.

</details>
