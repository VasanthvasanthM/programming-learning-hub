---
title: Writing Helm templates — functions and examples
description: The built-in objects, the functions you actually use, and why nindent exists. Every example rendered by Helm itself, including the indentation bug.
kind: lesson
track: devops
block: F · Helm
order: 47
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A Helm template is Kubernetes YAML with Go template placeholders. Values come from .Values, .Release and .Chart, and functions are applied with a pipe. Use quote for strings, default for fallbacks, required to fail loudly, and nindent to insert a block at the right indentation.
faq:
  - question: What is the difference between indent and nindent?
    answer: Both add spaces to every line of a block. nindent also adds a newline first, so you write it on an already-indented line and let it control the indentation. indent needs you to start the line yourself, and mixing the two produces invalid YAML.
  - question: What does the dash in a Helm template do?
    answer: It trims whitespace. Writing a dash at the start of an action removes the preceding whitespace including the newline, and at the end removes what follows. It is how you stop templates leaving blank lines everywhere.
  - question: Why should I pipe values through quote?
    answer: Because YAML infers types. An unquoted value that looks like a number, a version or the word yes becomes a number or a boolean. Piping through quote forces it to be a string and removes a whole class of surprises.
  - question: How do I make a missing value an error instead of an empty string?
    answer: Use required with a message. Without it a missing value renders as nothing, which usually produces a confusing Kubernetes error later rather than a clear Helm error now.
  - question: Can I see what a template produced when it is invalid YAML?
    answer: Yes. helm template --debug prints the rendered text even when it fails to parse, which is the only way to see the broken indentation that caused the error.
---

A Helm template is an ordinary Kubernetes manifest with `{{ }}` placeholders.
The templating language is Go's, and you need a small part of it.

On this page you will learn how to:

- read values out of `.Values`, `.Release` and `.Chart`
- apply functions with a pipe, and pick the right one from a short list
- make a missing value fail loudly with `required`
- insert a block of YAML at the right indentation with `nindent`
- see what a template produced even when it will not parse

:::syntax
```yaml
key: {{ .Values.some.key | default "fallback" | quote }}
```

Functions apply left to right through the pipe, like a shell pipeline.
:::

:::note
This page renders every example with the real `helm` binary, including the ones
that fail.
:::

## The three built-in objects

| Object | Holds | Common fields |
| --- | --- | --- |
| `.Values` | Your values | anything in `values.yaml` |
| `.Release` | The install | `.Name` `.Namespace` `.IsInstall` `.IsUpgrade` `.Revision` |
| `.Chart` | `Chart.yaml` | `.Name` `.Version` `.AppVersion` |
| `.Files` | Non-template files in the chart | `.Get` `.GetBytes` `.Glob` |
| `.Capabilities` | What the cluster supports | `.KubeVersion` `.APIVersions.Has` |

## The functions you will actually use

**What they do.** Functions are applied with a pipe, left to right, like a shell
pipeline.

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-funcs
data:
  plain:      {{ .Values.image.tag }}
  quoted:     {{ .Values.image.tag | quote }}
  upper:      {{ .Values.image.repository | upper | quote }}
  default:    {{ .Values.missing | default "fallback" | quote }}
  defaultNum: {{ .Values.alsoMissing | default 3 }}
  release:    {{ .Release.Name | quote }}
  namespace:  {{ .Release.Namespace | quote }}
  chart:      {{ .Chart.Name }}-{{ .Chart.Version }}
  appVersion: {{ .Chart.AppVersion | quote }}
  isInstall:  {{ .Release.IsInstall }}
  isUpgrade:  {{ .Release.IsUpgrade }}
```

Rendered by Helm:

```python
import os, subprocess, tempfile

work = tempfile.mkdtemp()

def helm(*args):
    done = subprocess.run(["helm", *args], cwd=work, capture_output=True, text=True)
    return (done.stdout + done.stderr).replace("\r\n", "\n").rstrip()

def write(path, text):
    full = os.path.join(work, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", newline="\n", encoding="utf-8") as fh:
        fh.write(text)

write("shop/Chart.yaml", """apiVersion: v2
name: shop
version: 0.1.0
appVersion: "1.0.0"
""")
write("shop/values.yaml", """image:
  repository: shop-api
  tag: "1.0"
""")
write("shop/templates/funcs.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-funcs
data:
  plain:      {{ .Values.image.tag }}
  quoted:     {{ .Values.image.tag | quote }}
  upper:      {{ .Values.image.repository | upper | quote }}
  default:    {{ .Values.missing | default "fallback" | quote }}
  defaultNum: {{ .Values.alsoMissing | default 3 }}
  release:    {{ .Release.Name | quote }}
  namespace:  {{ .Release.Namespace | quote }}
  chart:      {{ .Chart.Name }}-{{ .Chart.Version }}
  appVersion: {{ .Chart.AppVersion | quote }}
  isInstall:  {{ .Release.IsInstall }}
  isUpgrade:  {{ .Release.IsUpgrade }}
""")

print(helm("template", "shop", "--show-only", "templates/funcs.yaml"))
```

```output
---
# Source: shop/templates/funcs.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: release-name-funcs
data:
  plain:      1.0
  quoted:     "1.0"
  upper:      "SHOP-API"
  default:    "fallback"
  defaultNum: 3
  release:    "release-name"
  namespace:  "default"
  chart:      shop-0.1.0
  appVersion: "1.0.0"
  isInstall:  true
  isUpgrade:  false
```

Three things worth reading off that output.

**`plain` and `quoted` differ.** `1.0` unquoted is a YAML float; `"1.0"` is a
string. For an image tag that difference is the gap between pulling `shop-api:1`
and `shop-api:1.0`.

**`.Release.Namespace` is `default`** because `helm template` is not talking to a
cluster and nothing said otherwise. Pass `--namespace shop` and it changes —
which is why a template that bakes in a namespace is harder to reuse than one
that reads this.

**`isInstall` is true and `isUpgrade` is false**, because Helm assumes a fresh
install when rendering. It is not the only field that rendering has to guess at:

| Field | Under `helm template` | Under a real install |
| --- | --- | --- |
| `.Release.Namespace` | `default`, unless you pass `--namespace` | The namespace you installed into |
| `.Release.IsInstall` | Always `true` | `true` only on the first install |
| `.Release.IsUpgrade` | Always `false` | `true` on every upgrade |
| `.Release.Revision` | Always `1` | The real revision number |
| `.Capabilities.KubeVersion` | Helm's conservative default, unless you pass `--kube-version` | The cluster's actual version |

:::warning
A template branching on `.Release.IsUpgrade` renders its *install* path under
`helm template`, every time. You cannot exercise the upgrade branch locally,
which is a good reason to keep install-versus-upgrade branching to a minimum.
:::

The full function set is large — Helm ships the Sprig library — but these cover
most templates:

| Function | What it does |
| --- | --- |
| `quote` | Wrap in double quotes |
| `default X` | Use `X` when the value is empty |
| `required "msg"` | Fail the render if the value is empty |
| `upper` `lower` `title` | Case |
| `trunc N` `trimSuffix "-"` | Shorten — used for the 63-character name limit |
| `toYaml` | Render a map or list as YAML |
| `toJson` | Render it as JSON |
| `indent N` / `nindent N` | Indent a block |
| `printf` | Build a string |
| `b64enc` | Base64, for Secret values |

## required — fail loudly

**What it does.** Stops the render with your message if the value is empty.

```yaml
data:
  host: {{ required "image.registry is required" .Values.image.registry | quote }}
```

```bash
$ helm template shop --show-only templates/req.yaml
Error: execution error at (shop/templates/req.yaml:6:11): image.registry is required

Use --debug flag to render out invalid YAML
```

```bash
$ helm template shop --set image.registry=registry.example.com --show-only templates/req.yaml
---
# Source: shop/templates/req.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: release-name-req
data:
  host: "registry.example.com"
```

:::note
Without `required`, a missing value renders as nothing and you get a manifest
with an empty field. Kubernetes then rejects it with a message about the *field*
rather than about the value, which is a much longer path to the answer.
`required` turns a confusing Kubernetes error later into a clear Helm error now.
:::

| What you want from a missing value | Use |
| --- | --- |
| A sensible fallback | `default "value"` |
| A hard stop with your own message | `required "msg"` |
| Nothing at all, and the key omitted | An `if` around the whole key |

## Why it works — nindent, and the bug it prevents

This is the single most common Helm templating mistake, so it is worth seeing
fail.

`toYaml` turns a map into YAML, but that YAML starts at column zero. You have to
indent it to fit where you are inserting it, and there are two functions:

| Function | What it does |
| --- | --- |
| `indent N` | Add N spaces to **every** line |
| `nindent N` | Add a newline, then N spaces to every line |

The difference is the leading newline, and it decides who controls the first
line's indentation. Here is both, plus the broken version, all rendered:

```python
import os, subprocess, tempfile

work = tempfile.mkdtemp()

def helm(*args):
    done = subprocess.run(["helm", *args], cwd=work, capture_output=True, text=True)
    return (done.stdout + done.stderr).replace("\r\n", "\n").rstrip()

def write(path, text):
    full = os.path.join(work, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", newline="\n", encoding="utf-8") as fh:
        fh.write(text)

write("shop/Chart.yaml", "apiVersion: v2\nname: shop\nversion: 0.1.0\n")
write("shop/values.yaml", """labels:
  team: platform
  tier: backend
""")

# Three ways to insert the same map, one of them wrong.
variants = {
    "nindent 4 on an indented line (idiomatic)": """apiVersion: v1
kind: ConfigMap
metadata:
  name: cfg
  labels:
    {{- toYaml .Values.labels | nindent 4 }}
""",
    "indent 4 at column zero (also correct)": """apiVersion: v1
kind: ConfigMap
metadata:
  name: cfg
  labels:
{{ toYaml .Values.labels | indent 4 }}
""",
    "indent 4 on an indented line (WRONG)": """apiVersion: v1
kind: ConfigMap
metadata:
  name: cfg
  labels:
    {{ toYaml .Values.labels | indent 4 }}
""",
}

for label, template in variants.items():
    write("shop/templates/cfg.yaml", template)
    print(f"--- {label} ---")
    out = helm("template", "shop", "--show-only", "templates/cfg.yaml")
    if out.startswith("Error"):
        print(out.split("\n")[0])
        # --debug prints the text even when it will not parse.
        debug = helm("template", "shop", "--debug",
                     "--show-only", "templates/cfg.yaml")
        # Everything from the first manifest line until the error. --debug also
        # prints log lines carrying the absolute chart path, so stop at those.
        lines = debug.split("\n")
        start = next(i for i, l in enumerate(lines) if l.startswith("apiVersion:"))
        end = next(i for i, l in enumerate(lines)
                   if i > start and l.startswith(("Error", "level=")))
        print("  what it produced:")
        for line in lines[start:end]:
            if line:
                print(f"    |{line}")
    else:
        for line in out.split("\n"):
            if line and not line.startswith(("---", "#")):
                print(f"    |{line}")
    print()

print("The first two produce identical, valid YAML.")
print("The third adds the template's own 4 spaces to indent's 4, so the")
print("FIRST line gets 8 and the rest get 4 -- which is not valid YAML.")
```

```output
--- nindent 4 on an indented line (idiomatic) ---
    |apiVersion: v1
    |kind: ConfigMap
    |metadata:
    |  name: cfg
    |  labels:
    |    team: platform
    |    tier: backend

--- indent 4 at column zero (also correct) ---
    |apiVersion: v1
    |kind: ConfigMap
    |metadata:
    |  name: cfg
    |  labels:
    |    team: platform
    |    tier: backend

--- indent 4 on an indented line (WRONG) ---
Error: YAML parse error on shop/templates/cfg.yaml: error converting YAML to JSON: yaml: line 6: did not find expected key
  what it produced:
    |apiVersion: v1
    |kind: ConfigMap
    |metadata:
    |  name: cfg
    |  labels:
    |        team: platform
    |    tier: backend

The first two produce identical, valid YAML.
The third adds the template's own 4 spaces to indent's 4, so the
FIRST line gets 8 and the rest get 4 -- which is not valid YAML.
```

Look at the broken one. `team: platform` is indented 8 spaces and
`tier: backend` only 4, because `indent 4` added four spaces to every line while
the template had *already* placed the first line four columns in. The result is
a map whose first key is deeper than its siblings, which YAML rejects.

:::tip
The rule is `nindent` on an indented line, `indent` at column zero. Pick
`nindent`: it keeps the template readable, because the line looks indented where
the output will be indented.
:::

**And note the `{{-`.** The dash trims the preceding whitespace, including the
newline, which is what lets `nindent` supply its own. Without the dash you get a
blank line and a stray indent. Whitespace control is most of what the dashes in
Helm templates are for:

| Form | Effect |
| --- | --- |
| `{{- ` | Trim whitespace **before**, including the newline |
| ` -}}` | Trim whitespace **after** |
| `{{- ... -}}` | Both |

## --debug — see invalid output

**What it does.** Prints the rendered text even when Helm cannot parse it. This
is the only way to see what your template actually produced.

```bash
$ helm template shop --debug --show-only templates/cfg.yaml
...
  labels:
        team: platform
    tier: backend
Error: YAML parse error on shop/templates/cfg.yaml: error converting YAML to JSON: yaml: line 6: did not find expected key
```

:::tip
Read the rendered text, not the error. "did not find expected key" is YAML's
complaint about the misalignment; the misalignment is the bug, and `--debug` is
the only way to see it.
:::

## Real-world scenarios

**"My ConfigMap breaks only when the value is multi-line."**

Almost certainly `indent` where you need `nindent`, or a missing `{{-`. Render
with `--debug` and look at the column of each line.

**"The image tag renders as `1` and I cannot see why."**

`{{ .Values.image.tag }}` with an unquoted `1.0` in `values.yaml`. Either quote
it in the file or pipe it through `| quote` in the template. Both work; doing
both is harmless.

**"A missing value produced a strange Kubernetes error."**

It rendered as an empty string and Kubernetes rejected the field. Wrap it in
`required` with a message naming the value, and the next person gets a clear
error at render time.

**"The template renders differently in CI than locally."**

Check `.Release.Namespace` and `.Capabilities`. `helm template` defaults the
namespace to `default` and assumes a conservative Kubernetes version unless you
pass `--namespace` and `--kube-version`, so a template branching on either will
differ from a real install.

**"We have `{{ if .Release.IsUpgrade }}` and it never seems to run."**

Under `helm template` it never will — rendering always reports `IsInstall`. You
can only exercise that branch with a real `helm upgrade`, which is a good reason
to keep install-versus-upgrade branching to a minimum.

**"Our release name made an object name too long."**

Kubernetes names are capped at 63 characters. The idiom is
`{{ .Release.Name | trunc 63 | trimSuffix "-" }}`, and the `trimSuffix` matters
because truncation can leave a trailing hyphen, which is not a valid name
ending.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `indent N` on an already-indented line | Its spaces add to yours, so the first line is deeper than its siblings and YAML rejects it | `{{- toYaml x \| nindent N }}` on the indented line |
| Forgetting `{{-` before `nindent` | A blank line and a stray indent before the block | Add the dash to trim the preceding newline |
| Unquoted version-like values | `1.0` becomes the float `1`, `yes` becomes `true` | Pipe through `\| quote`, or quote it in `values.yaml` |
| No `required` on a value the chart cannot work without | It renders as an empty string, and Kubernetes complains about the field | `required "image.registry is required" .Values.image.registry` |
| Reading the YAML parse error instead of the rendered text | The error names a symptom, never the misaligned line | `helm template --debug` and look at the columns |
| Assuming `helm template` reflects an upgrade | It always reports `IsInstall`, so the upgrade branch never runs locally | Keep install-versus-upgrade branching minimal and test with a real upgrade |
| Baking a namespace into a template | The chart only works in one place | Read `.Release.Namespace` |
| Using a long release name in an object name | Kubernetes rejects names over 63 characters | `{{ .Release.Name \| trunc 63 \| trimSuffix "-" }}` |

## Practice

This template produces invalid YAML. Why, and what are the two ways to fix it?

```yaml
spec:
  template:
    spec:
      containers:
        - name: api
          env:
{{ toYaml .Values.env | indent 12 }}
```

Actually it does not — written at column zero with `indent 12`, that is the
*correct* pairing, and it renders valid YAML for a list of env entries.

The version that breaks is the one that looks tidier:

```yaml
          env:
            {{ toYaml .Values.env | indent 12 }}
```

Here the template has already placed the action 12 columns in, and `indent 12`
adds twelve more to every line — so the first entry lands at column 24 and the
rest at 12. YAML rejects it, and the error talks about a key rather than about
indentation.

Two fixes. Keep `indent 12` and move the action back to column zero, which is
what the first version does. Or, better, write
`{{- toYaml .Values.env | nindent 12 }}` on the indented line: the dash trims the
template's own whitespace, `nindent` supplies the newline and all twelve spaces,
and the template now reads at the same depth as its output.

:::keypoints
- A template is Kubernetes YAML with `{{ }}` placeholders; functions apply left to right through a pipe.
- `.Values`, `.Release` and `.Chart` are the three objects you reach for daily.
- `nindent N` on an indented line, `indent N` at column zero — never `indent` on an indented line.
- `{{-` trims the whitespace before it, including the newline, which is what lets `nindent` supply its own.
- `required "msg"` turns a confusing Kubernetes error later into a clear Helm error now.
- `--debug` prints the rendered text even when it will not parse. Read the text, not the parse error.
:::
