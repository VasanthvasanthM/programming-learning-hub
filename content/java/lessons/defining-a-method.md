---
title: Java methods — defining and calling
description: What every part of a method signature means, why main has the shape it does, and the static rule that stops a beginner's first method from compiling.
kind: lesson
track: java
block: D · Functions
order: 23
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-24
answer: A method is a named block with a declared return type and a declared parameter list, and it must live inside a class. The compiler checks every call against that signature, which is why a typo in an argument type is a build failure rather than a surprise at run time.
faq:
  - question: Why must a method be inside a class?
    answer: Because Java has no top-level functions — every method belongs to some type. It is a design decision rather than a limitation, and the practical effect is that a utility method lives in a class named for what it is about.
  - question: What does static mean here?
    answer: That the method belongs to the class rather than to any one object, so it is called as ClassName.method(). A non-static method needs an object to be called on, which is the whole of lesson 36.
  - question: Why does main have that exact signature?
    answer: Because the launcher looks for public static void main(String[] args) by name and shape. public so it can be called from outside, static so no object is needed before the program starts, and the array holds the command-line arguments.
  - question: Does the parameter name matter to the caller?
    answer: No. The compiler matches arguments by position and type, not by name, so renaming a parameter changes nothing for callers. Name them for the reader of the method body.
  - question: Can two methods have the same name?
    answer: Yes, if their parameter lists differ — that is overloading, and lesson 24 is about how the compiler chooses between them. Two methods differing only in return type is a compile error.
---

A method is a named block of code with a declared return type and a declared list
of parameters.

```java Greeter.java
public class Greeter {
    static String greet(String name) {
        return "Hello, " + name;
    }

    public static void main(String[] args) {
        System.out.println(greet("ana"));
        System.out.println(greet("bo"));
    }
}
```

```output
Hello, ana
Hello, bo
```

Read the declaration left to right: `static` says it belongs to the class rather
than to an object, `String` is what it gives back, `greet` is its name, and
`(String name)` is what it needs.

Everything in that line is checked. Call it with a number and the file does not
compile; call it with no arguments and the file does not compile; assign its
result to an `int` and the file does not compile. The signature is a contract
between the method and every call to it, and the compiler enforces both ends.

:::syntax
```java
public static int add(int a, int b) {
    return a + b;
}
//     ^type  ^name ^parameters
```
:::

| Java has no | Instead |
| --- | --- |
| Default arguments | Two methods, one calling the other |
| Named arguments | A parameter object, or a builder |
| Nested methods | A lambda |
| `def` / `function` | The return type comes first |

## Parameters and arguments

The names are worth keeping straight: a **parameter** is the variable in the
declaration, and an **argument** is the value at the call.

```java Billing.java
public class Billing {
    static double total(double price, int quantity) {
        return price * quantity;
    }

    public static void main(String[] args) {
        System.out.println(total(19.99, 3));

        double unit = 4.5;
        int count = 2;
        System.out.println(total(unit, count));
    }
}
```

```output
59.97
9.0
```

Arguments are matched **by position**, not by name. `total(unit, count)` works
because the first value is a `double` and the second an `int`, and the parameter
names play no part in it — renaming `quantity` to `qty` changes nothing for any
caller. Name parameters for whoever reads the body.

Java has no way to pass arguments by name and no default values, which lesson 24
is about.

## void, and returning early

A method that produces nothing declares `void`:

```java Report.java
public class Report {
    static void printLine(String text) {
        if (text.isBlank()) {
            return;
        }
        System.out.println("| " + text);
    }

    public static void main(String[] args) {
        printLine("first");
        printLine("   ");
        printLine("second");
    }
}
```

```output
| first
| second
```

A bare `return;` in a `void` method means "stop here" and is the cleanest way to
handle a case that needs no work. A guard at the top beats wrapping the entire
body in an `if`, especially once there are three such cases.

## Why main looks like that

`public static void main(String[] args)` is not a magic incantation; each word
earns its place.

```java Arguments.java
public class Arguments {
    public static void main(String[] args) {
        System.out.println("arguments: " + args.length);

        for (String argument : args) {
            System.out.println("- " + argument);
        }
    }
}
```

```output
arguments: 0
```

`public` so the launcher outside your code can call it. `static` because at the
moment the program starts no objects exist yet, so there is nothing to call an
instance method on. `void` because there is nobody to return a value to — the
exit status comes from `System.exit` instead. And `String[] args` holds the
command-line arguments, which is why running this with no arguments reports
zero and never null.

That last point matters: `args` is an empty array, not `null`, so `args.length`
is always safe and `args[0]` is what throws when nothing was passed.

## Why it works

A call is a jump with bookkeeping. The JVM pushes a **frame** onto the call
stack holding the arguments, the local variables and the place to return to; the
method runs against its own frame; `return` pops it and hands the value back.

Three things follow from that, and they explain most method behaviour:

- Locals are per-call. Two calls to the same method, even at the same moment on
  two threads, have separate frames and cannot see each other's variables.
- Arguments are copied into the frame, which is why lesson 22's rule holds:
  assigning to a parameter changes only the frame's copy.
- The stack is finite. Nest calls deeply enough and it runs out, which lesson 29
  demonstrates with a `StackOverflowError`.

Calling a method is therefore cheap but not free, and the usual advice follows:
split a method when it is doing two jobs, not to hit a line count.

## The static rule

This is where almost every first Java method goes wrong:

```java Calculator.java
public class Calculator {
    int double_(int value) {
        return value * 2;
    }

    public static void main(String[] args) {
        System.out.println(double_(5));
    }
}
```

```output
Calculator.java:7: error: non-static method double_(int) cannot be referenced from a static context
        System.out.println(double_(5));
                           ^
1 error
```

`main` is `static` and `double_` is not, so there is no object for the call to
run on. The compiler says exactly that, and there are two ways out.

Make the method static, which is right for anything that works purely on its
arguments:

```java Calculator.java
public class Calculator {
    static int twice(int value) {
        return value * 2;
    }

    public static void main(String[] args) {
        System.out.println(twice(5));
    }
}
```

```output
10
```

Or build an object to call it on, which is right once the method depends on data
the object holds:

```java Calculator.java
public class Calculator {
    int factor = 3;

    int scale(int value) {
        return value * factor;
    }

    public static void main(String[] args) {
        Calculator calculator = new Calculator();
        System.out.println(calculator.scale(5));
    }
}
```

```output
15
```

The second version needs an object because `factor` lives in one. That
distinction is the subject of block F, and for now the rule is enough: a `static`
method cannot reach anything that belongs to an instance.

## Common mistakes

| Mistake | What you see | The fix |
| --- | --- | --- |
| Calling an instance method from `main` | `non-static method cannot be referenced from a static context` | Make it static, or create an object |
| Forgetting the return type | Does not compile | The type comes first; `void` when there is nothing |
| Declaring a method inside another | Java has no nested methods | A lambda |
| Expecting named or default arguments | Neither exists | Overload instead |
| Two methods differing only in return type | `method is already defined` | The return type does not distinguish them |
| A method that both returns and prints | Hard to reuse, impossible to test | Pick one |

## Practice

```java Practice.java
public class Practice {
    static int add(int a, int b) {
        int sum = a + b;
    }

    public static void main(String[] args) {
        System.out.println(add(2, 3));
    }
}
```

<details><summary>The sum is computed. Why does this not compile?</summary>

```output
Practice.java:4: error: missing return statement
    }
    ^
1 error
```

The method declares `int` and never returns anything. Computing the value into a
local and stopping is not returning it — the local disappears with the frame.

The compiler points at the closing brace rather than at any statement, because
the fault is the absence of something: the path that reaches the end of the
method body without returning. `return sum;` fixes it.

</details>

```java Practice.java
public class Practice {
    static void shout(String text) {
        System.out.println(text.toUpperCase());
    }

    public static void main(String[] args) {
        String result = shout("hello");
        System.out.println(result);
    }
}
```

<details><summary>shout clearly produces something. Can it be assigned?</summary>

```output
Practice.java:7: error: incompatible types: void cannot be converted to String
        String result = shout("hello");
                             ^
1 error
```

No. The method prints, which is a side effect, and returns `void`, which is
nothing at all — there is no value to assign.

The wording is worth noting: Java treats `void` as a type that cannot be
converted, rather than reporting a missing value. A method intended to be used in
an expression must return something, so this one wants to be `static String
shout(String text) { return text.toUpperCase(); }` and let the caller decide
whether to print it.

</details>

:::keypoints
- A method signature is return type, name, then parameters.
- `static` belongs to the class; anything else needs an object.
- `main` is `public static void main(String[] args)` for exactly those reasons.
- There are no default or named arguments — overload, or take a parameter object.
- The return type is not part of what distinguishes two methods.
:::
