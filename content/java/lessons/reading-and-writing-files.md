---
title: Java reading and writing files
description: The two modern calls that cover most file work, how to read a large file line by line, and what Java does when the file is not there.
kind: lesson
track: java
block: E · Errors, files, debugging
order: 32
runtime: java
version: OpenJDK 21
tested: yes
reviewed: 2026-12-25
answer: Files.writeString and Files.readString handle a whole text file in one line each. For a large file use Files.lines, which reads it a line at a time instead of loading all of it into memory.
faq:
  - question: Which class should I use?
    answer: java.nio.file.Files with Path.of. The older FileReader and FileWriter still work but need more code and default to the platform's character set.
  - question: Does writing create the file?
    answer: Yes, and it replaces the contents if the file already exists. To add to the end instead, pass StandardOpenOption.APPEND.
  - question: What happens if the file is missing?
    answer: Reading throws NoSuchFileException, which is a kind of IOException. The message is the path, so check for a typo or a wrong working directory first.
  - question: When should I use Files.lines instead of readAllLines?
    answer: When the file is large. readAllLines puts every line in memory at once; Files.lines reads as you go, and must be closed, so use it in a try-with-resources.
  - question: Do I need to specify UTF-8?
    answer: These methods use UTF-8 by default, which is what you want. The older reader and writer classes used the platform default, which differed between machines.
---

Two methods cover most file work. Both take a `Path` and both use UTF-8.

```java Notes.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class Notes {
    public static void main(String[] args) throws IOException {
        Path file = Path.of("notes.txt");

        Files.writeString(file, "first line\nsecond line\n");

        String contents = Files.readString(file);
        System.out.print(contents);

        System.out.println("characters: " + contents.length());
        System.out.println("exists: " + Files.exists(file));
    }
}
```

```output
first line
second line
characters: 23
exists: true
```

`Files.writeString` creates the file if it is not there, and **replaces** the
contents if it is.

Note `throws IOException` on `main`. File work is a checked failure, so every
example on this page either declares it or catches it.

:::syntax
```java
Path file = Path.of("notes.txt");
Files.writeString(file, text);
String text = Files.readString(file);
```
:::

## Reading lines

```java Notes.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

public class Notes {
    public static void main(String[] args) throws IOException {
        Path file = Path.of("notes.txt");
        Files.writeString(file, "ana,30\nbo,25\ncy,41\n");

        List<String> lines = Files.readAllLines(file);
        System.out.println(lines.size() + " lines");

        for (String line : lines) {
            String[] parts = line.split(",");
            System.out.println(parts[0] + " is " + parts[1]);
        }
    }
}
```

```output
3 lines
ana is 30
bo is 25
cy is 41
```

`readAllLines` drops the line endings and gives you a `List<String>`.

It also loads the whole file into memory. For a large file, read it as you go:

```java Notes.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.stream.Stream;

public class Notes {
    public static void main(String[] args) throws IOException {
        Path file = Path.of("numbers.txt");
        Files.writeString(file, "4\n8\n15\n16\n");

        try (Stream<String> lines = Files.lines(file)) {
            int total = lines.mapToInt(Integer::parseInt).sum();
            System.out.println("total " + total);
        }
    }
}
```

```output
total 43
```

`Files.lines` reads one line at a time, so a million-line file costs almost no
memory. It holds the file open, which is why it sits inside a
`try (...)` — lesson 33 is about that.

## Adding to a file

```java Log.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;

public class Log {
    public static void main(String[] args) throws IOException {
        Path file = Path.of("log.txt");

        Files.writeString(file, "first\n");
        Files.writeString(file, "second\n", StandardOpenOption.APPEND);
        Files.writeString(file, "third\n", StandardOpenOption.APPEND);

        System.out.print(Files.readString(file));
    }
}
```

```output
first
second
third
```

Without `APPEND`, the third call would have left a file containing only `third`.
That is the most common way a day's logging disappears.

## When the file is not there

```java Missing.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;

public class Missing {
    public static void main(String[] args) {
        Path file = Path.of("does-not-exist.txt");

        try {
            System.out.println(Files.readString(file));
        } catch (NoSuchFileException e) {
            System.out.println("no such file: " + e.getMessage());
        } catch (IOException e) {
            System.out.println("some other problem: " + e.getMessage());
        }
    }
}
```

```output
no such file: does-not-exist.txt
```

`NoSuchFileException` is a kind of `IOException`, so the specific catch comes
first.

Its message is just the path. When it surprises you, the cause is almost always
the **working directory**: a relative path such as `notes.txt` is resolved from
wherever the program was started, not from where the source file lives.

```java Where.java
import java.nio.file.Path;

public class Where {
    public static void main(String[] args) {
        Path relative = Path.of("notes.txt");

        System.out.println(relative.isAbsolute());
        System.out.println(relative.getFileName());
        System.out.println(Path.of("data", "2026", "orders.csv"));
    }
}
```

```output
false
notes.txt
data\2026\orders.csv
```

`Path.of("data", "2026", "orders.csv")` joins the parts with whatever separator
the system uses. The output above was produced on Windows, so it shows
backslashes; the same code prints forward slashes on Linux and macOS.

That is the reason to use it. Never build a path by joining strings with `/`.

:::warning
The absolute path is deliberately not printed on this page. It would contain the
folder this site was built in, so the output could not be checked on another
machine. `toAbsolutePath()` is what you would call to see it.
:::

## Why it works

`Path` is just a name. Creating one touches no disk at all, which is why
`Path.of("does-not-exist.txt")` succeeds and the `readString` after it fails.

`Files` is where the actual work happens. Each of its methods opens the file,
does one job and closes it again — which is what makes `writeString` and
`readString` safe one-liners with nothing to clean up.

`Files.lines` is the exception, because it hands back a stream that reads lazily.
Nothing can close the file until you have finished with the stream, so closing it
becomes your job.

| Method | Reads | Memory | Closes itself |
| --- | --- | --- | --- |
| `Files.readString` | whole file | all of it | yes |
| `Files.readAllLines` | whole file | all of it | yes |
| `Files.lines` | one line at a time | one line | **no** |
| `Files.writeString` | — | — | yes |

## Common mistakes

**Forgetting `APPEND`.** The write replaces the file.

**A relative path and the wrong working directory.** `NoSuchFileException` with a
path that looks correct.

**Building paths with `+ "/"`.** Use `Path.of` with several parts.

**`readAllLines` on a huge file.** It all goes into memory. Use `Files.lines`.

**Not closing `Files.lines`.** The file handle stays open.

**Catching `IOException` before `NoSuchFileException`.** The specific one can
never run, and the file will not compile.

**Using `FileReader`.** It uses the platform's character set, so the same file
reads differently on another machine.

## Practice

```java Practice.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class Practice {
    public static void main(String[] args) throws IOException {
        Path file = Path.of("counts.txt");

        Files.writeString(file, "one\n");
        Files.writeString(file, "two\n");

        System.out.print(Files.readString(file));
        System.out.println("lines: " + Files.readAllLines(file).size());
    }
}
```

<details><summary>Two writes, no APPEND. What is in the file?</summary>

```output
two
lines: 1
```

Only the second line. The second `writeString` replaced the file rather than
adding to it.

This is the default on purpose — "write this text to this file" is the common
case — but it is also how an afternoon's output gets overwritten by a single
missing option.

</details>

```java Practice.java
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class Practice {
    public static void main(String[] args) throws IOException {
        Path file = Path.of("blank.txt");
        Files.writeString(file, "");

        String text = Files.readString(file);

        System.out.println("[" + text + "]");
        System.out.println(text.isEmpty());
        System.out.println(Files.readAllLines(file).size());
        System.out.println(Files.size(file));
    }
}
```

<details><summary>An empty file. What does reading it give you?</summary>

```output
[]
true
0
0
```

An empty string, not null. The file exists, it simply has nothing in it.

`readAllLines` gives an empty list, which loops over cleanly with no special
case. `Files.size` reports 0 bytes.

Checking `Files.exists(file)` would return `true` here. If what you actually need
to know is whether there is anything to process, check the size or the list
instead.

</details>

:::keypoints
- `Files.writeString` and `Files.readString` handle a whole text file in one
  line, and both use UTF-8.
- Writing replaces the file unless you pass `StandardOpenOption.APPEND`.
- `Files.lines` reads lazily for large files, and must be closed.
- A missing file throws `NoSuchFileException`, usually because of the working
  directory.
- Build paths with `Path.of("a", "b")`, never by joining strings.
:::
