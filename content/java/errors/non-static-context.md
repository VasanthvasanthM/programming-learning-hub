---
title: "Java: non-static method in a static context"
description: The error every first Java program hits, what static actually means here, and the two correct fixes rather than the one that makes it go away.
kind: error
track: java
slug: non-static-context
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: You called something that belongs to an object from code that has no object. main is static, so it runs before any object exists. Either make the thing static too, or create an object to call it on.
related:
  - cannot-find-symbol
  - could-not-find-or-load-main-class
faq:
  - question: Why is main static?
    answer: Because it is the first thing to run, and at that moment no objects exist. Something had to be callable without one.
  - question: Should I just add static everywhere?
    answer: No. It makes the error go away and turns your class into a file of global variables. Add static only to things that genuinely need no object.
  - question: What is the difference from "non-static variable"?
    answer: Only the word. The same rule applies to fields, and the message says variable instead of method.
  - question: Why does it work in my IDE's scratch file?
    answer: Because those usually wrap your code in a method with an instance available. The rule is the same; the wrapper is different.
---

```java App.java
public class App {
    int doubled(int value) {
        return value * 2;
    }

    public static void main(String[] args) {
        System.out.println(doubled(5));
    }
}
```

```output
App.java:7: error: non-static method doubled(int) cannot be referenced from a static context
        System.out.println(doubled(5));
                           ^
1 error
```

`main` is `static`, which means it belongs to the class rather than to an object.
`doubled` is not static, so it belongs to an object — and there is no object here
to call it on.

The same rule applies to fields, with `variable` in place of `method`:

```java App.java
public class App {
    int count = 5;

    public static void main(String[] args) {
        System.out.println(count);
    }
}
```

```output
App.java:5: error: non-static variable count cannot be referenced from a static context
        System.out.println(count);
                           ^
1 error
```

## Why main is static

A program has to start somewhere, and at that moment nothing has been created
yet. If `main` needed an object, something would have to make that object first —
and that something would need to be static.

So `main` is where the static world begins. Everything it touches directly must
also be static, or must be reached through an object it creates.

## Fix 1 · make it static

Right when the method works only on its arguments.

```java App.java
public class App {
    static int doubled(int value) {
        return value * 2;
    }

    public static void main(String[] args) {
        System.out.println(doubled(5));
        System.out.println(doubled(21));
    }
}
```

```output
10
42
```

This is the correct fix for a calculation, a parser or a formatter. `Math.max`
and `Integer.parseInt` are static for exactly this reason.

## Fix 2 · create an object

Right when the method uses data the object holds.

```java App.java
public class App {
    int factor;

    App(int factor) {
        this.factor = factor;
    }

    int scale(int value) {
        return value * factor;
    }

    public static void main(String[] args) {
        App doubler = new App(2);
        App tripler = new App(3);

        System.out.println(doubler.scale(5));
        System.out.println(tripler.scale(5));
    }
}
```

```output
10
15
```

`scale` cannot be static, because it needs `factor`, and each object has its own.
Two objects give two different answers from the same method — which is the whole
point of having objects.

## The fix that is not a fix

Adding `static` to everything makes the error disappear:

```java App.java
public class App {
    static int factor = 2;

    static int scale(int value) {
        return value * factor;
    }

    public static void main(String[] args) {
        System.out.println(scale(5));

        factor = 3;
        System.out.println(scale(5));
    }
}
```

```output
10
15
```

It compiles and it runs. It also means there is exactly one `factor` for the
whole program, changeable from anywhere, and no way to have two scalers at once.

That is fine for a twenty-line exercise and wrong for anything that grows. The
question to ask is: **should two of these be able to disagree?** If yes, it is
instance state.

## How to choose

| The method | Make it |
| --- | --- |
| Works only on its arguments | `static` |
| Reads or writes a field | instance |
| Is a utility such as `max` or `parse` | `static` |
| Is an action on a thing (`order.cancel()`) | instance |
| Is `main` | `static`, always |

## A related case

```java App.java
public class App {
    public static void main(String[] args) {
        System.out.println(new App().greet());
    }

    String greet() {
        return "called through a new object";
    }
}
```

```output
called through a new object
```

`new App().greet()` creates the object and calls the method in one expression.
It is a common shortcut in small programs, and it is the shape behind the
`new Main().run()` idiom — `main` stays static, creates one object, and hands
control to an instance method immediately.

## How to fix it, in 20 seconds

1. Read whether it says `method` or `variable`.
2. Does the thing need a field? If not, add `static` to it.
3. If it does, create an object in `main` and call it on that.
4. Do not add `static` to the field as well just to make the error stop.

:::keypoints
- `main` is static, so it has no object to call instance members on.
- Add `static` when the method works only on its arguments.
- Create an object when the method needs the object's data.
- Making everything static removes the error and the objects with it.
:::
