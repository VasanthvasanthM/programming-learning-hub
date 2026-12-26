---
title: Recursion in C#
description: A method that calls itself, the base case that stops it, and why a StackOverflowException is the one exception you cannot catch.
kind: lesson
track: csharp
block: D · Methods
order: 29
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A recursive method calls itself on a smaller problem and stops at a base case. C# has a fixed 1 MB stack per thread, so runaway recursion gives a StackOverflowException that cannot be caught and kills the process.
faq:
  - question: How deep can C# recurse?
    answer: Roughly ten thousand simple frames on the default 1 MB stack. That is far shallower than Go, whose stacks grow on demand, so deep recursion needs more care in C#.
  - question: Can I catch a StackOverflowException?
    answer: No. Since .NET 2.0 it cannot be caught, no finally block runs, and the process is terminated immediately. It is the one exception that is not recoverable.
  - question: Does C# optimise tail calls?
    answer: The C# compiler does not emit the tail-call instruction, and the JIT only sometimes applies it. Never rely on it — a tail-recursive method in C# still consumes stack.
  - question: When should I use recursion?
    answer: When the data is a tree — a directory, nested JSON, a parse tree. For counting and summing, a loop is clearer and cannot overflow.
---

A recursive method calls itself on a smaller piece of the problem and stops at a **base
case**.

## The shape

```csharp Program.cs
Console.WriteLine(Factorial(5));
Console.WriteLine(Factorial(1));

long Factorial(int n)
{
    if (n <= 1)
    {
        return 1;
    }

    return n * Factorial(n - 1);
}
```

```output
120
1
```

Two parts, both required:

- **A base case.** `n <= 1` returns without calling again.
- **A step towards it.** `Factorial(n - 1)` is strictly closer to the base case.

Leave out either and you get runaway recursion.

## Where recursion earns its place

A countdown is better as a loop. A **tree** is where recursion matches the data:

```csharp Program.cs
var tree = new Node(1, new[]
{
    new Node(2, new[] { new Node(4, Array.Empty<Node>()) }),
    new Node(3, Array.Empty<Node>()),
});

Console.WriteLine(Total(tree));
Console.WriteLine(Depth(tree));

int Total(Node? node)
{
    if (node is null)
    {
        return 0;
    }

    return node.Value + node.Children.Sum(Total);
}

int Depth(Node? node)
{
    if (node is null)
    {
        return 0;
    }

    return 1 + (node.Children.Length == 0 ? 0 : node.Children.Max(Depth));
}

record Node(int Value, Node[] Children);
```

```output
10
3
```

Writing that with a loop means managing your own stack of pending nodes — which is
exactly what the recursion does for you.

The base case is `node is null`, which also makes the method safe on a missing child.

## When it runs away

A method with no base case recurses until the stack is gone:

```csharp
int Forever(int n) => Forever(n + 1);
```

That example carries **no captured output**, and the reason is the lesson itself. It
produces a `StackOverflowException`, and in .NET that exception:

- **cannot be caught** — a `try`/`catch` around it does nothing,
- **runs no `finally` block** and no `using` disposal,
- **terminates the process immediately**, printing a stack trace of thousands of
  repeated frames.

:::warning
`StackOverflowException` is the one exception in .NET you cannot handle. Since .NET 2.0
the runtime kills the process rather than letting you recover, because the stack is
already exhausted and running more code is not possible.
:::

Go differs here: it reports `fatal error: stack overflow` and is also unrecoverable, but
its stacks **grow on demand** to a 1 GB limit, so Go tolerates recursion thousands of
levels deeper than C# does.

## The depth you actually get

```csharp Program.cs
Console.WriteLine(Depth(0, 5000));

int Depth(int current, int limit)
{
    if (current >= limit)
    {
        return current;
    }

    return Depth(current + 1, limit);
}
```

```output
5000
```

Five thousand frames is fine. The default stack is **1 MB per thread**, and a simple
frame is a few dozen bytes, so roughly ten thousand levels is the order of magnitude.

This page does not claim the exact ceiling, because it depends on how much each frame
holds and on the build — a figure here would be a fact about this machine rather than
about C#.

For genuinely deep work, convert to a loop with an explicit stack:

```csharp Program.cs
var tree = new Node(1, new[]
{
    new Node(2, new[] { new Node(4, Array.Empty<Node>()) }),
    new Node(3, Array.Empty<Node>()),
});

Console.WriteLine(TotalIterative(tree));

int TotalIterative(Node root)
{
    var pending = new Stack<Node>();
    pending.Push(root);

    int total = 0;

    while (pending.Count > 0)
    {
        var node = pending.Pop();
        total += node.Value;

        foreach (var child in node.Children)
        {
            pending.Push(child);
        }
    }

    return total;
}

record Node(int Value, Node[] Children);
```

```output
10
```

Same answer, and the `Stack<Node>` lives on the **heap** — so depth is limited by memory
rather than by the 1 MB stack. That is the standard fix for a tree that might be
thousands of levels deep.

## Why it works

Each call gets a **stack frame** holding its parameters, locals and return address.
`Factorial(5)` builds five frames, and they unwind as each returns.

C# allocates a **fixed** stack per thread — 1 MB by default on Windows — reserved when
the thread starts. When a call will not fit, there is nowhere to grow, and the runtime
has no option but to terminate.

That is the whole difference from Go, which starts a goroutine at about 2 KB and grows
by allocating a bigger stack and copying the frames across. Go pays a little on every
call for the check; C# pays nothing and has a hard ceiling.

**Tail-call optimisation is not something to rely on.** The C# compiler does not emit the
IL `tail.` prefix for ordinary recursion, and while the JIT sometimes applies the
optimisation itself, it is not guaranteed by anything. A method written "tail
recursively" still consumes a frame per call.

So the practical guidance:

| Shape of the data | Write it as |
| --- | --- |
| A count, a sum, a scan | A loop |
| A tree of known shallow depth | Recursion |
| A tree of unknown depth | A loop with an explicit `Stack<T>` |
| A graph that may have cycles | Recursion plus a visited `HashSet` |

That last row matters: recursion on a graph with a cycle never reaches a base case, and
a `HashSet` of visited nodes is what stops it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No base case | `StackOverflowException`, process killed | Return on the smallest input |
| A step that does not shrink | The same overflow | Move towards the base case |
| Catching `StackOverflowException` | Impossible — the catch never runs | Fix the recursion |
| Relying on tail-call optimisation | C# does not guarantee it | Use a loop |
| Recursing over a graph with cycles | Never terminates | Track visited nodes |

## Practice

```csharp Program.cs
Console.WriteLine(Sum(4));

int Sum(int n) => n == 0 ? 0 : n + Sum(n - 1);
```

<details><summary>What is printed, and how many calls happen?</summary>

`10`. Five calls in total — `Sum(4)` through `Sum(0)`.

The last hits the base case and returns 0, then the additions unwind: `0`, `1`, `3`,
`6`, `10`.

</details>

```csharp Program.cs
Console.WriteLine(Count(new[] { 1, 2, 3 }, 0));

int Count(int[] items, int index)
    => index >= items.Length ? 0 : 1 + Count(items, index + 1);
```

<details><summary>Why is a loop better here?</summary>

It prints `3`, correctly — and `items.Length` would have done the same with no calls at
all.

This is recursion applied to flat data, which costs a stack frame per element and gains
nothing. On a ten-thousand-element array it would be close to overflowing.

Recursion earns its place when the data **branches**. A flat sequence is a loop.

</details>

:::keypoints
- A recursive method needs a base case and a step towards it.
- C# has a **fixed** 1 MB stack per thread — roughly ten thousand simple frames.
- `StackOverflowException` **cannot be caught** and kills the process.
- Tail-call optimisation is not guaranteed; do not rely on it.
- For deep trees, use a loop with an explicit `Stack<T>` on the heap.
:::
