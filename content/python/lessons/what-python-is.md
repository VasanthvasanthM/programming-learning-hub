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

Python is a **language**, and the thing that runs it is a separate program called
the **interpreter**. You write instructions in a text file; the interpreter reads
that file from top to bottom and carries them out.

## Your first program

```python hello.py
print("Hello.")
print(2 + 2)
```

```output
Hello.
4
```

That is a complete Python program. No class to declare, no `main` function to
define, no semicolons, no compile step. The interpreter started at line 1, did it,
moved to line 2, did it, and stopped.

## Why it works

When you run `python hello.py`, three things happen in order.

First the interpreter **parses** your file — it reads the text and checks that it
is valid Python. A mistake here is a `SyntaxError`, and nothing runs at all, not
even the lines before the mistake.

Second it **compiles** the file to bytecode, a compact instruction set that is not
your text and not machine code either. You will see this cached in a `__pycache__`
folder next to your file. You never run that file yourself; it exists so the next
start is quicker.

Third it **executes** the bytecode one instruction at a time, which is the part
people mean by "interpreted". This is why an error in line 50 still lets lines 1
to 49 run and print their output first — a difference from compiled languages that
catches people out when they are debugging.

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

Notice the first line printed before the program stopped. The error message names
the line number and shows you the line.

## What Python is good at, and what it is not

It is the default choice for **data work, automation, scripting, backend web
services, and machine learning** — not because it is the fastest, but because the
libraries for those jobs are mature and the code is short enough to read months
later.

It is a poor choice when you need **tight control over memory or timing** — an
operating system kernel, a game engine's inner loop, firmware on a small device.
It is also not the usual choice for code that runs inside a web page, which is
JavaScript's territory.

"Slow" needs a caveat. Python is slow per operation, often by a factor of 10 to
100 against C. Most real programs spend their time waiting for a disk, a database
or a network, where the language makes no difference, and the heavy numeric
libraries are C underneath with a Python surface.

## Common mistakes

**Expecting a compile step to catch your mistakes.** It will not. A misspelled
name is found when that line runs, which may be minutes into the program — and
never, if that branch is not taken. This is the real cost of the convenience.

**Following a Python 2 tutorial.** If you see `print "hello"` with no brackets,
the material predates 2020 and some of it is now wrong.

**Thinking the `__pycache__` folder is yours to manage.** It is generated, safe to
delete, and belongs in `.gitignore`.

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
