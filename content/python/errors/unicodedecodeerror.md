---
title: "UnicodeDecodeError: codec can't decode byte"
description: Why reading a file fails on one machine and works on another, what the byte position in the message tells you, and the four ways to fix it.
kind: error
track: python
slug: unicodedecodeerror
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-19
answer: Python tried to read bytes as text using one encoding and found a byte sequence that encoding cannot represent. The file is not corrupt — you are reading it with the wrong decoder, or it has a BOM, or it is not text at all.
related:
  - filenotfounderror
  - valueerror-invalid-literal
faq:
  - question: Why does the same code work on my colleague's machine?
    answer: Because open() without encoding uses a platform default — UTF-8 on modern Linux and macOS, often cp1252 on Windows. Always pass encoding="utf-8" and the behaviour stops depending on the machine.
  - question: What do the byte position and the hex value mean?
    answer: The position is how far into the file the decoder got, and the hex is the byte it choked on. Both are useful — open the file in a hex viewer at that offset and you usually see the real encoding.
  - question: What is a BOM and why does my first key look odd?
    answer: A byte order mark is three bytes some editors put at the start of a UTF-8 file. Read with encoding="utf-8-sig" to strip it, or your first column name arrives with an invisible prefix.
  - question: Should I use errors="ignore"?
    answer: Only for throwaway inspection. It silently deletes characters, so data goes missing with no record. Fix the encoding instead, and use errors="replace" if you need to see where the damage is.
---

```python read.py
with open("data.csv", encoding="utf-8") as handle:
    print(handle.read())
```

```text
Traceback (most recent call last):
  ...
UnicodeDecodeError: 'utf-8' codec can't decode byte 0xe9 in position 5: invalid continuation byte
```

Three facts in that message: the **codec** that was used, the **byte** that
failed, and **where** in the file it was.

**At a glance**

| | |
| --- | --- |
| What it means | The bytes in the file are not valid in the encoding used to read them |
| The byte in the message | The first byte that could not be decoded, and where it is |
| Usually | The file is `cp1252`, `latin-1` or UTF-16 — not UTF-8 |
| Right fix | [Name the correct encoding](#fix-1-name-the-right-encoding) |
| If it starts with a BOM | [`utf-8-sig`](#fix-2-utf-8-sig-when-there-is-a-bom) |
| If it is not text at all | [Read it as bytes](#fix-3-read-it-as-bytes-because-it-is-not-text) |

## Reproducing it

```python
from pathlib import Path

# A name written in cp1252 (Windows Western European), not UTF-8
Path("names.txt").write_bytes("René\n".encode("cp1252"))
print(Path("names.txt").read_bytes())

try:
    Path("names.txt").read_text(encoding="utf-8")
except UnicodeDecodeError as error:
    print("UnicodeDecodeError:", error)
```

```output
b'Ren\xe9\n'
UnicodeDecodeError: 'utf-8' codec can't decode byte 0xe9 in position 3: invalid continuation byte
```

`0xe9` on its own is a valid cp1252 `é`, and an invalid UTF-8 sequence — UTF-8
would need two bytes for that character. The file is fine; the decoder is
wrong.

## Fix 1 · name the right encoding

```python
from pathlib import Path

print(repr(Path("names.txt").read_text(encoding="cp1252")))
print(repr(Path("names.txt").read_text(encoding="latin-1")))
```

```output
'René\n'
'René\n'
```

`latin-1` never fails, because every byte is a valid character in it. That
makes it useful as a last resort and dangerous as a default: it will decode
anything, correctly or not.

## Fix 2 · utf-8-sig, when there is a BOM

```python
from pathlib import Path

Path("with_bom.csv").write_bytes(b"\xef\xbb\xbfname,age\nana,31\n")

plain = Path("with_bom.csv").read_text(encoding="utf-8")
clean = Path("with_bom.csv").read_text(encoding="utf-8-sig")

BOM = chr(0xFEFF)
print(plain.split(",")[0] == "name", clean.split(",")[0] == "name")
print(plain.startswith(BOM), clean.startswith(BOM))
print(len(plain.split(",")[0]), len(clean.split(",")[0]))
```

```output
False True
True False
5 4
```

No exception here — just a first column whose name carries an invisible
prefix, so every lookup by `"name"` fails later for no visible reason. Excel
writes these. `utf-8-sig` reads a BOM if present and ignores it if not, which
makes it the safer default for CSV files from unknown sources.

## Fix 3 · read it as bytes, because it is not text

```python
from pathlib import Path

Path("tiny.png").write_bytes(bytes([0x89]) + b"PNG" + bytes([0x0d, 0x0a, 0x1a, 0x0a]))

try:
    Path("tiny.png").read_text(encoding="utf-8")
except UnicodeDecodeError as error:
    print("UnicodeDecodeError:", error)

data = Path("tiny.png").read_bytes()
print(data[:4], len(data))
```

```output
UnicodeDecodeError: 'utf-8' codec can't decode byte 0x89 in position 0: invalid start byte
b'\x89PNG' 8
```

Position 0 is the tell: a binary file fails on its very first byte. Open
images, archives and PDFs with `"rb"` and never decode them.

## Fix 4 · errors=, for inspection only

```python
from pathlib import Path

Path("names.txt").write_bytes("René and Zoë\n".encode("cp1252"))

print(repr(Path("names.txt").read_text(encoding="utf-8", errors="replace")))
print(repr(Path("names.txt").read_text(encoding="utf-8", errors="ignore")))
```

```output
'Ren� and Zo�\n'
'Ren and Zo\n'
```

`replace` marks each damaged byte so you can see where it happened. `ignore`
deletes it silently — the two names are now wrong and nothing records that.
Use these to inspect a file, never to process one.

## How to fix it, in 20 seconds

1. Read the position. **Position 0** usually means a binary file — use `"rb"`.
2. Otherwise, try `utf-8-sig`, then `cp1252`, then `latin-1`.
3. If the first key of a CSV looks odd but nothing raised, it is a BOM.
4. Once it reads, write it back out as UTF-8 so the problem is solved at the
   boundary rather than everywhere downstream.

## The habit that prevents it

Always pass `encoding=` — on every `open`, `read_text` and `write_text`.
Without it the behaviour depends on the operating system, which is how code
passes on one machine and fails on another with no change to the code.

:::keypoints
- The error is about **decoding**: the bytes are fine, the encoding you claimed is wrong.
- The byte position in the message tells you exactly where to look.
- Spreadsheet exports on Windows are usually `cp1252`, not UTF-8.
- A leading BOM means `utf-8-sig`, which strips it for you.
- `errors="replace"` is for inspecting a file, never for a program that keeps the result.
:::
