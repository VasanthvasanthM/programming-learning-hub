---
title: params and variable arguments in C#
description: Taking any number of arguments with params, passing an array instead, and why params allocates where an overload would not.
kind: lesson
track: csharp
block: D · Methods
order: 27
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: Put params before the last parameter's array type and callers may pass any number of arguments, or an array directly. It allocates an array on every call that passes loose values, which is why hot paths add fixed overloads alongside it.
faq:
  - question: Where must params go?
    answer: On the last parameter only, and there can be just one. Anything after it could never be matched, since params swallows every remaining argument.
  - question: What arrives when nothing is passed?
    answer: An empty array, not null — so Length is 0 and foreach does nothing. That is friendlier than Go, where the equivalent is a nil slice.
  - question: Does passing an array avoid the allocation?
    answer: Yes. f(array) passes the existing array with no copy, while f(1, 2, 3) allocates a new one. That is also why the callee can modify the caller's array in the first case.
  - question: Can params take something other than an array?
    answer: Since C# 13, yes — params can be used with spans and other collection types, which avoids the heap allocation entirely. params T[] is still what you will see in most code.
---

`params` before the last parameter lets callers pass any number of arguments.

:::syntax
```csharp
int Sum(params int[] numbers) { }   // declare
Sum(1, 2, 3);                       // loose values
Sum(existingArray);                 // an array directly
Sum();                              // legal — an EMPTY array
```
:::

## Any number of arguments

```csharp Program.cs
Console.WriteLine(Sum());
Console.WriteLine(Sum(1));
Console.WriteLine(Sum(1, 2, 3));

var values = new[] { 4, 5, 6 };
Console.WriteLine(Sum(values));

int Sum(params int[] numbers)
{
    Console.Write($"[{numbers.Length} args] ");
    return numbers.Sum();
}
```

```output
[0 args] 0
[1 args] 1
[3 args] 6
[3 args] 15
```

With no arguments `numbers` is an **empty array**, not null — so `Length` is 0 and
`Sum()` returns 0 with no special case.

That is friendlier than Go, where a variadic parameter with no arguments is a `nil`
slice. Both work with `len` and iteration, but C#'s cannot be null-dereferenced.

## With a fixed parameter first

```csharp Program.cs
Console.WriteLine(Join("-", "a", "b", "c"));
Console.WriteLine(Join("-"));
Console.WriteLine(Format("{0} and {1}", "this", "that"));

string Join(string separator, params string[] parts) => string.Join(separator, parts);
string Format(string template, params object[] args) => string.Format(template, args);
```

```output
a-b-c

this and that
```

Fixed parameters come first, `params` last. `Join("-")` produced an empty line, since
there were no parts.

`string.Format` is the standard library's own use of the pattern, which is why it takes
any number of values.

## Passing an array does not copy

```csharp Program.cs
var values = new[] { 1, 2, 3 };

Zero(values);
Console.WriteLine($"after passing the array:    {string.Join(",", values)}");

var other = new[] { 1, 2, 3 };
Zero(other[0], other[1], other[2]);
Console.WriteLine($"after passing loose values: {string.Join(",", other)}");

void Zero(params int[] numbers)
{
    for (int i = 0; i < numbers.Length; i++)
    {
        numbers[i] = 0;
    }
}
```

```output
after passing the array:    0,0,0
after passing loose values: 1,2,3
```

Two calls to the same method, two different outcomes.

`Zero(values)` passed **the caller's array**, so writing to `numbers[i]` wrote to
`values`. Passing the elements individually made the compiler build a fresh array, which
the method scribbled on harmlessly.

:::warning
`f(array)` does not copy. If the method might modify its `params` parameter, pass
`array.ToArray()` — or do not modify it, which is the better habit.
:::

Go has exactly the same trap with `f(slice...)`, for exactly the same reason.

## The allocation

```csharp Program.cs
Console.WriteLine(Count(1, 2, 3));
Console.WriteLine(Count());

var reused = new int[] { 1, 2, 3 };
Console.WriteLine(Count(reused));

int Count(params int[] numbers) => numbers.Length;
```

```output
3
0
3
```

Every call passing loose values **allocates an array**. For `Count(1, 2, 3)` that is a
three-element array created, used and discarded.

In ordinary code this does not matter. In a logging method called a million times it
does, which is why the standard library pairs `params` with fixed overloads:

```csharp Program.cs
Console.WriteLine(Log("one"));
Console.WriteLine(Log("one", "two"));
Console.WriteLine(Log("one", "two", "three"));

string Log(params string[] parts) => parts.Length switch
{
    1 => Logger.Write(parts[0]),
    2 => Logger.Write(parts[0], parts[1]),
    _ => Logger.Write(parts)
};

static class Logger
{
    public static string Write(string a) => $"1: {a}";
    public static string Write(string a, string b) => $"2: {a},{b}";
    public static string Write(params string[] all) => $"n: {string.Join(",", all)}";
}
```

```output
1: one
2: one,two
n: one,two,three
```

The one- and two-argument overloads are chosen by the compiler with **no array at all**.
Only the third call allocates.

`Console.WriteLine` and `string.Format` both do this — several fixed overloads, then a
`params` fallback.

## Why it works

`params` is a compiler feature, not a runtime one. The method really takes an array, and
the compiler rewrites

```
Sum(1, 2, 3)
```

into

```
Sum(new int[] { 1, 2, 3 })
```

That rewrite explains everything on this page:

- **No arguments gives an empty array**, because the compiler writes `new int[0]`.
- **Passing an array passes it directly**, because it is already the right type — there
  is nothing to build, and nothing to copy.
- **Loose values allocate**, because an array has to be created to hold them.
- **It must be last**, because the rewrite has to know where the array's contents end.

Since C# 13 `params` also works with `Span<T>` and other collection types, which lets
the compiler use stack space instead of the heap and removes the allocation. `params
T[]` remains what you will meet in existing code.

One consequence worth knowing: because the method's real signature takes an array, a
caller in another language — or reflection — can call it with an array and never know
`params` existed.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `params` not on the last parameter | `CS0231`, a compile error | Put it last |
| Modifying the `params` array | Changes the caller's array when one was passed | Do not modify it |
| `params` in a hot path | An allocation per call | Add fixed overloads |
| Expecting `null` with no arguments | It is an **empty** array | Check `Length` |
| Two `params` parameters | Not allowed | One, and last |

## Practice

```csharp Program.cs
Console.WriteLine(Describe());
Console.WriteLine(Describe("a"));
Console.WriteLine(Describe(new string[0]));

string Describe(params string[] items)
    => items.Length == 0 ? "nothing" : string.Join("+", items);
```

<details><summary>What do the first and third calls have in common?</summary>

```
nothing
a
nothing
```

Both produce an empty array — the first because the compiler writes `new string[0]`,
the third because the caller passed one explicitly. The method cannot tell them apart,
and does not need to.

Note there is no `null` case to handle, which is the practical benefit of `params`
giving an empty array rather than Go's `nil` slice.

</details>

```csharp Program.cs
var numbers = new[] { 3, 1, 2 };

Console.WriteLine(First(numbers));
Console.WriteLine(string.Join(",", numbers));

int First(params int[] values)
{
    Array.Sort(values);
    return values[0];
}
```

<details><summary>Why did the caller's array change?</summary>

It prints `1` then `1,2,3`.

`First(numbers)` passed the caller's array directly — no copy — so `Array.Sort` sorted
`numbers` itself.

A method taking `params` should treat it as read-only, or copy it first with
`values.ToArray()`. This is the same hazard as Go's `f(slice...)`.

</details>

:::keypoints
- `params` goes on the **last** parameter and there can be only one.
- No arguments gives an **empty array**, never null.
- Passing an array passes it directly — the method can modify the caller's data.
- Loose values allocate an array per call; fixed overloads avoid it.
- Since C# 13, `params` works with spans and avoids the heap entirely.
:::
