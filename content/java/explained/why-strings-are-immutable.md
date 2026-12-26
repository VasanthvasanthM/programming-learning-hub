---
title: "Why Java strings cannot be changed"
description: The four things immutability buys — sharing, caching, thread safety and safe keys — and the one cost it imposes on every loop that joins text.
kind: concept
track: java
slug: why-strings-are-immutable
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-26
answer: A String cannot change after it is made. That lets Java share one object for every identical literal, cache the hash code, pass strings between threads without locking, and trust them as map keys — at the cost of a new object per edit.
related:
  - string-vs-stringbuilder
  - equals-vs-double-equals
faq:
  - question: Where is the immutability enforced?
    answer: The byte array holding the characters is private and final, the class is final so nobody can subclass it, and no method writes to that array. All three together are what make it hold.
  - question: Why does that make strings safe as map keys?
    answer: Because a key is filed by the hash code it had when inserted. A key that cannot change can never move out from under its own filing position.
  - question: Does immutability waste memory?
    answer: It saves it more often than not — identical literals share one object. It costs memory only when you build text piece by piece, which is what StringBuilder is for.
  - question: Can reflection change a string?
    answer: It can reach the private array where the module system permits it, and doing so breaks the pool, the cached hash and every assumption above. It is not a supported thing to do.
  - question: Is this why I cannot reverse a String?
    answer: Yes. There is no reverse method because there is no way to change the characters. new StringBuilder(text).reverse() builds a new one instead.
---

A `String` cannot change after it is made. Every method that looks like an edit
returns a new one.

```java Unchanged.java
public class Unchanged {
    public static void main(String[] args) {
        String name = "ana";

        name.toUpperCase();
        name.concat(" smith");
        name.replace('a', 'o');

        System.out.println(name);
        System.out.println(name.toUpperCase());
        System.out.println(name);
    }
}
```

```output
ana
ANA
ana
```

Three calls that look like edits, and `name` is unchanged after all of them.

That is not a quirk to work around. Four useful things follow from it.

## 1 · Identical literals share one object

```java Sharing.java
public class Sharing {
    public static void main(String[] args) {
        String a = "repeated";
        String b = "repeated";
        String c = new String("repeated");

        System.out.println(a == b);
        System.out.println(a == c);
        System.out.println(a == c.intern());
    }
}
```

```output
true
false
true
```

Every string literal in your program goes into a pool, and identical literals
refer to one entry.

A program with a thousand copies of `"ERROR"` in it holds one such string. That
is only safe because nothing can change it — if one holder could, every other
holder would see the change.

This is also why `==` is sometimes accidentally true for text, which is a
separate page.

## 2 · The hash code is computed once

```java Hashing.java
import java.util.HashMap;
import java.util.Map;

public class Hashing {
    public static void main(String[] args) {
        String key = "a moderately long key for hashing";

        System.out.println(key.hashCode());
        System.out.println(key.hashCode());
        System.out.println(key.hashCode() == key.hashCode());

        Map<String, Integer> map = new HashMap<>();
        map.put(key, 1);
        System.out.println(map.get("a moderately long key for hashing"));
    }
}
```

```output
-661752215
-661752215
true
1
```

`String.hashCode` is specified exactly, so that number is the same on every JVM
and every run — which is why it can be printed here at all.

More usefully, a `String` computes it once and remembers it. Every later lookup
in a `HashMap` reuses the stored value instead of reading the characters again.

That caching is only correct because the characters cannot change.

## 3 · A key that cannot move

```java Keys.java
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class Keys {
    public static void main(String[] args) {
        Map<String, String> safe = new HashMap<>();
        safe.put("ana", "found");
        System.out.println(safe.get("ana"));

        List<String> mutableKey = new ArrayList<>(List.of("ana"));
        Map<List<String>, String> unsafe = new HashMap<>();
        unsafe.put(mutableKey, "found");

        System.out.println(unsafe.get(mutableKey));
        mutableKey.add("bo");
        System.out.println(unsafe.get(mutableKey));
        System.out.println("size is still " + unsafe.size());
    }
}
```

```output
found
found
null
size is still 1
```

A map files an entry by the hash code the key had at the time. Change the key and
the entry is still there and cannot be found — the size says 1 and the lookup
says null.

A `String` key cannot do that, because it cannot change. That is why strings are
the default map key everywhere, and why a mutable object is a bad one.

## 4 · Safe to share between threads

```java Threads.java
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

public class Threads {
    static final String SHARED = "no locking needed";

    public static void main(String[] args) {
        AtomicInteger matches = new AtomicInteger();

        try (ExecutorService pool = Executors.newFixedThreadPool(4)) {
            for (int i = 0; i < 1000; i++) {
                pool.submit(() -> {
                    if (SHARED.length() == 17) {
                        matches.incrementAndGet();
                    }
                });
            }
        }

        System.out.println(matches.get() + " of 1000 threads saw the same string");
    }
}
```

```output
1000 of 1000 threads saw the same string
```

A thousand tasks across four threads, reading one string, with no lock anywhere.

Nothing can be half-written when nothing can be written. A mutable shared string
would need synchronising on every read, which is the cost `StringBuilder` carries
and `StringBuffer` pays.

## How it is enforced

```java Enforced.java
import java.lang.reflect.Modifier;

public class Enforced {
    public static void main(String[] args) {
        System.out.println(Modifier.isFinal(String.class.getModifiers()));

        for (var field : String.class.getDeclaredFields()) {
            if (field.getName().equals("value")) {
                System.out.println(field.getName() + ": "
                        + Modifier.toString(field.getModifiers()));
            }
        }
    }
}
```

```output
true
value: private final
```

Two things, both necessary.

The class is `final`, so nobody can subclass `String` and add a method that
writes to it.

The array holding the characters is `private final`, so no code outside the class
can reach it and nothing inside reassigns it.

Together with the fact that no method writes into that array, those are the whole
guarantee.

## The cost

```java Cost.java
public class Cost {
    public static void main(String[] args) {
        String joined = "";
        for (int i = 1; i <= 4; i++) {
            joined = joined + i;
        }

        StringBuilder builder = new StringBuilder();
        for (int i = 1; i <= 4; i++) {
            builder.append(i);
        }

        System.out.println(joined);
        System.out.println(builder);
        System.out.println(joined.equals(builder.toString()));
    }
}
```

```output
1234
1234
true
```

The first loop made four strings to produce one. Over `n` pieces that is roughly
`n²` characters copied.

This is the single cost of immutability, and `StringBuilder` is the answer to it:
a mutable buffer, used locally, turned into an immutable `String` once at the end.

That pairing — immutable by default, a mutable builder where it pays — is the
pattern Java uses for collections too, with `List.of` and `new ArrayList<>`.

:::keypoints
- A `String` cannot change; every "edit" returns a new one.
- That lets identical literals share one object and the hash code be cached once.
- It makes strings safe as map keys and safe to share between threads with no
  locking.
- It is enforced by a final class and a private final array that nothing writes
  to.
- The cost is one object per edit, which `StringBuilder` exists to avoid.
:::
