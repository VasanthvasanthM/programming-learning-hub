---
title: Reading and writing files in C#
description: File.ReadAllText for whole files, streaming for large ones, and why you check for a missing file by catching the type rather than reading the message.
kind: lesson
track: csharp
block: E · Errors and files
order: 32
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: Use File.ReadAllText and File.WriteAllText for a whole file in one call, and File.ReadLines or a StreamReader when the file is large. Detect a missing file by catching FileNotFoundException — never by matching the message, which differs by operating system.
faq:
  - question: ReadAllLines or ReadLines?
    answer: ReadAllLines returns a string array and loads everything; ReadLines returns a lazy IEnumerable and reads as you iterate. Use ReadLines for anything that might be large.
  - question: Should I check File.Exists before reading?
    answer: Usually not. The file can be deleted between the check and the read, so you need the exception handler anyway — and then the check is a wasted call. Catch FileNotFoundException instead.
  - question: What encoding do these use?
    answer: UTF-8 without a byte-order mark, by default, for both reading and writing. Pass an Encoding explicitly when a file format demands something else.
  - question: Why use Path.Combine rather than string concatenation?
    answer: Because it uses the right separator for the platform and handles a trailing separator on the first part. Concatenating with a hard-coded backslash breaks on Linux and macOS.
---

Two methods cover most file work, and a third exists for when the file is large.

:::syntax
```csharp
File.WriteAllText(path, text);            // whole file out
var text = File.ReadAllText(path);        // whole file in
var lines = File.ReadAllLines(path);      // as a string[]
foreach (var line in File.ReadLines(path)) { }   // lazily
```
:::

## Whole file in and out

```csharp Program.cs
File.WriteAllText("notes.txt", "first line\nsecond line\n");

var text = File.ReadAllText("notes.txt");
Console.WriteLine($"{text.Length} characters");
Console.Write(text);

var lines = File.ReadAllLines("notes.txt");
Console.WriteLine($"{lines.Length} lines: {string.Join(" | ", lines)}");
```

```output
23 characters
first line
second line
2 lines: first line | second line
```

`WriteAllText` **replaces** the file if it exists and creates it if not. Both default to
UTF-8 with no byte-order mark.

## Appending

```csharp Program.cs
File.WriteAllText("log.txt", "one\n");
File.AppendAllText("log.txt", "two\n");
File.AppendAllLines("log.txt", new[] { "three", "four" });

Console.Write(File.ReadAllText("log.txt"));
```

```output
one
two
three
four
```

`AppendAllText` and `AppendAllLines` add to the end, and create the file if it is not
there. There is no flag to set and no stream to open.

## Line by line, lazily

```csharp Program.cs
File.WriteAllLines("data.txt", new[] { "alpha", "beta", "gamma" });

foreach (var line in File.ReadLines("data.txt"))
{
    Console.WriteLine($"got: {line}");
    if (line == "beta")
    {
        Console.WriteLine("  stopping early");
        break;
    }
}
```

```output
got: alpha
got: beta
  stopping early
```

`File.ReadLines` is **lazy** — it reads as you iterate, so breaking out means the rest of
the file is never read. `ReadAllLines` would have loaded all three first.

For a one-gigabyte log, that difference is the difference between working and running
out of memory.

## Missing files

```csharp Program.cs
Console.WriteLine($"exists: {File.Exists("nowhere.txt")}");

try
{
    File.ReadAllText("nowhere.txt");
}
catch (FileNotFoundException ex)
{
    Console.WriteLine($"caught: {ex.GetType().Name}");
    Console.WriteLine($"file named in the exception: {Path.GetFileName(ex.FileName)}");
}
```

```output
exists: False
caught: FileNotFoundException
file named in the exception: nowhere.txt
```

Notice what this page does **not** print: `ex.Message`.

:::warning
The message is operating-system specific. On Windows it reads "Could not find file", on
Linux it differs — so matching on the text is wrong somewhere. Catch the **type**, and
read `ex.FileName` for the path.
:::

That is a real advantage over Go, where the equivalent check must use
`errors.Is(err, os.ErrNotExist)` because the message cannot be relied on either — but at
least here the type is part of the API.

## Exists, or catch?

```csharp Program.cs
Console.WriteLine(ReadOrDefault("nowhere.txt"));

File.WriteAllText("present.txt", "contents");
Console.WriteLine(ReadOrDefault("present.txt"));

string ReadOrDefault(string path)
{
    try
    {
        return File.ReadAllText(path);
    }
    catch (FileNotFoundException)
    {
        return "(no such file)";
    }
    catch (DirectoryNotFoundException)
    {
        return "(no such directory)";
    }
}
```

```output
(no such file)
contents
```

Checking `File.Exists` first does **not** remove the need for this. The file can be
deleted between the check and the read, so the handler is required regardless — and then
the check is a wasted call.

Note the two separate exception types: a missing **directory** is
`DirectoryNotFoundException`, not `FileNotFoundException`.

## Paths

```csharp Program.cs
var combined = Path.Combine("data", "reports", "june.csv");
Console.WriteLine(combined.Replace('\\', '/'));

Console.WriteLine(Path.GetFileName(combined));
Console.WriteLine(Path.GetFileNameWithoutExtension(combined));
Console.WriteLine(Path.GetExtension(combined));
Console.WriteLine(Path.ChangeExtension(combined, ".json").Replace('\\', '/'));
```

```output
data/reports/june.csv
june.csv
june
.csv
data/reports/june.json
```

`Path.Combine` inserts the right separator for the platform. The `.Replace('\\', '/')`
calls in this example exist only so the output is the same on every operating system —
real code would not need them.

Concatenating with a hard-coded `\` works on Windows and breaks everywhere else.

## Streaming a large file

```csharp Program.cs
File.WriteAllLines("big.txt", Enumerable.Range(1, 5).Select(n => $"line {n}"));

using (var reader = new StreamReader("big.txt"))
{
    string? line;
    int count = 0;

    while ((line = reader.ReadLine()) is not null)
    {
        count++;
    }

    Console.WriteLine($"{count} lines read");
}

using (var writer = new StreamWriter("out.txt"))
{
    writer.WriteLine("written through a stream");
}

Console.WriteLine(File.ReadAllText("out.txt").Trim());
```

```output
5 lines read
written through a stream
```

`StreamReader` and `StreamWriter` give you control over buffering and encoding, and the
`using` is what guarantees the handle is closed.

:::warning
Note the **braces** on the writer's `using`. Writing `using var writer = …` instead
scopes it to the end of the enclosing block — here, the end of the program — so the file
is still open when `ReadAllText` runs, and you get
`IOException: The process cannot access the file because it is being used by another
process`. Even calling `Flush()` does not help; the **handle** is the problem, not the
buffer. Lesson 33 is about exactly this.
:::

## Why it works

`File.ReadAllText` is a convenience wrapper: open, read to the end, close, return the
string. It is the right default because most files are small and the code is one line.

What it cannot do is start work before the file ends, and it needs memory for the whole
thing. `File.ReadLines` returns an iterator that reads a block at a time and yields one
line per step, so memory stays flat whatever the size — which is why it is lazy and why
breaking out of the loop stops the reading.

On exceptions: the `File` methods throw rather than returning a status, which is the
opposite of Go's approach and has one real advantage. `FileNotFoundException`,
`DirectoryNotFoundException`, `UnauthorizedAccessException` and `IOException` are
**distinct types**, so a caller can react differently to each without parsing anything.
Go distinguishes them with `errors.Is` against sentinel values, which works and is less
discoverable.

The encoding default is worth knowing precisely: **UTF-8 with no BOM**, for reading and
writing. Older .NET Framework code wrote a BOM by default, which is why files produced by
legacy tools sometimes start with three unexpected bytes.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Matching the exception message | Differs by operating system | Catch `FileNotFoundException` |
| `File.Exists` instead of a handler | The file can vanish between the two | Catch it as well |
| `ReadAllLines` on a huge file | Loads everything into memory | `ReadLines` |
| Concatenating paths with `\` | Breaks on Linux and macOS | `Path.Combine` |
| A `StreamWriter` without `using` | The handle leaks and data may not flush | `using` |

## Practice

```csharp Program.cs
File.WriteAllText("a.txt", "first\n");
File.WriteAllText("a.txt", "second\n");

Console.Write(File.ReadAllText("a.txt"));
```

<details><summary>What does the file contain?</summary>

Just `second`.

`WriteAllText` replaces the whole file, so the second call discarded the first write
entirely. To add to a file use `File.AppendAllText`.

This is the same behaviour as Go's `os.WriteFile`, and the same surprise.

</details>

```csharp Program.cs
try
{
    File.ReadAllText(Path.Combine("no-such-folder", "file.txt"));
}
catch (FileNotFoundException)
{
    Console.WriteLine("file not found");
}
catch (DirectoryNotFoundException)
{
    Console.WriteLine("directory not found");
}
```

<details><summary>Which handler runs?</summary>

`directory not found`.

The folder does not exist, so the failure happens before the file is even looked for —
and `DirectoryNotFoundException` is a **different type**, not a subclass of
`FileNotFoundException`.

Code catching only `FileNotFoundException` would let this through. Both derive from
`IOException`, which is the one to catch if you want either.

</details>

:::keypoints
- `File.ReadAllText` and `File.WriteAllText` for whole files; `AppendAllText` to add.
- `File.ReadLines` is lazy — use it for anything large.
- Catch `FileNotFoundException` by **type**; the message differs by platform.
- A missing directory is a different exception from a missing file.
- `Path.Combine`, never string concatenation.
:::
