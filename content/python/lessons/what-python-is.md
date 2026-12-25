---
title: What Python is, and where it runs
description: What the Python interpreter actually does with your file, where Python is used in real work, and what it is a poor choice for — in plain words.
kind: lesson
track: python
block: A · Getting started
order: 1
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Python is a language whose programs are read and executed line by line by another program called the interpreter. You write a text file, hand it to the interpreter, and it does what the file says — there is no separate compile step to run first.
faq:
  - question: Is Python compiled or interpreted?
    answer: Interpreted, in the sense that matters to you — you run the source file directly. Underneath, Python does compile your code to bytecode first and caches it in a __pycache__ folder, but that happens automatically and you never invoke it.
  - question: Which version should I learn?
    answer: The newest stable 3.x, which is what this track uses. Python 2 reached end of life in 2020 and any tutorial still teaching it is out of date. Code written for 3.9 almost always runs on 3.13.
  - question: Is Python slow?
    answer: Per operation, yes — often 10 to 100 times slower than C. It rarely matters, because most programs spend their time waiting for a network or a disk, and the heavy numeric libraries are themselves written in C.
  - question: Do I need an IDE to start?
    answer: No. A plain text editor and the interpreter are enough, and this track runs its examples in your browser. An editor with autocomplete helps later, once your programs span several files.
---

Python is a **language**. The program that runs it is called the **interpreter**.

You write instructions in a text file. The interpreter reads that file from top
to bottom and carries them out.

On this page you will learn:

- what happens when you run a Python file
- why an error on line 50 still prints lines 1 to 49
- what Python is a good choice for, and what it is not

## Your first program

```python hello.py
print("Hello.")
print(2 + 2)
```

```output
Hello.
4
```

That is a complete program. Compare it with what other languages ask for first:

| Python does not need | Languages that do |
| --- | --- |
| A class to wrap the code | Java, C# |
| A `main` function | C, Java, Go |
| Semicolons at line ends | C, Java, JavaScript (by habit) |
| A compile step before running | C, C++, Java, Go, Rust |

The interpreter started at line 1, did it, moved to line 2, did it, and stopped.

## Why it works

Running `python hello.py` does three things, in this order.

| Step | What happens | What goes wrong here |
| --- | --- | --- |
| 1. Parse | The text is read and checked for valid Python | `SyntaxError` — **nothing** runs, not even line 1 |
| 2. Compile | The file becomes bytecode, cached in `__pycache__` | Rarely anything |
| 3. Execute | The bytecode runs, one instruction at a time | Every other error — `NameError`, `TypeError`, and the rest |

Step 3 is the part people mean by "interpreted", and it has one consequence worth
knowing on day one: **the lines before a mistake have already run.**

```python
print("this line runs")
print(undefined_name)
print("this line never runs")
```

```output
this line runs
Traceback (most recent call last):
  File "hello.py", line 2, in <module>
    print(undefined_name)
          ^^^^^^^^^^^^^^
NameError: name 'undefined_name' is not defined
```

The first line printed before the program stopped. The error message names the
line number and points at the problem with `^^^`.

:::note
A compiled language would have refused to produce a program at all. Python
produces output first and fails second, which is why your debugging habit has to
be "read the last line of the traceback", not "wait for the compiler".
:::

## What Python is good at

- **Data work** — tables, analysis, charts
- **Automation and scripting** — renaming files, calling APIs, glue
- **Backend web services** — Django, FastAPI, Flask
- **Machine learning** — the whole field standardised on it

Not because it is fast. Because the libraries are mature and the code is short
enough to understand months later.

## What Python is poor at

- **Tight control over memory or timing** — kernels, game engine inner loops,
  firmware on a small device
- **Code running inside a web page** — that is JavaScript's territory

:::warning
"Python is slow" needs a caveat. It is slow *per operation*, often 10 to 100 times
slower than C. That rarely decides anything, because most programs spend their
time waiting on a disk, a database or a network — and the heavy numeric libraries
are C underneath with a Python surface.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a compile step to catch typos | A misspelled name is found only when that line runs — possibly minutes in, possibly never | Write tests, and use an editor that flags unknown names |
| Following a Python 2 tutorial | `print "hello"` with no brackets is a `SyntaxError` now | Anything written before 2020 may be wrong; this track uses Python 3.13 |
| Treating `__pycache__` as yours | It fills with files you did not write | It is generated, safe to delete, and belongs in `.gitignore` |

## Practice

```python
print("a")
print(1 / 0)
print("b")
```

<details><summary>What is printed, and what is not?</summary>

`a` is printed, then the program stops with `ZeroDivisionError`. `b` never runs.
The interpreter reached line 2, could not carry it out, and gave up — but line 1
had already happened.

</details>

:::keypoints
- Python code is run by the interpreter; there is no separate compile step for you to invoke.
- A `SyntaxError` stops everything. Every other error stops the program **part-way through**, after earlier lines have already printed.
- The last line of a traceback names the error; the lines above it say where.
- Learn the newest Python 3. Python 2 ended in 2020.
:::
