---
title: Helm control flow — if, range and with, with examples
description: Conditionals and loops in Helm templates, and the scope trap that makes .Values unreachable inside a range. Every example rendered by Helm.
kind: lesson
track: devops
block: F · Helm
order: 49
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Use if to include a block conditionally, range to loop over a list or map, and with to shorten a deep path. Inside range and with the dot is rebound to the current item, so .Values is unreachable — use the root dollar sign to reach back out.
faq:
  - question: Why is .Values empty inside a range loop?
    answer: Because range rebinds the dot to the current item, so .Values now means a field of that item. Use the dollar sign, which always refers to the root context, as in dollar dot Values.
  - question: What counts as false in a Helm if?
    answer: False, zero, an empty string, an empty list, an empty map and nil. That means a deliberate zero or an empty string is indistinguishable from an unset value, which is why charts test for nil explicitly when zero is meaningful.
  - question: What is the difference between if and with?
    answer: Both skip the block when the value is empty, but with also rebinds the dot to that value, so you can write shorter paths inside. That rebinding is also why with is a common source of scope confusion.
  - question: How do I loop over a map and get both the key and the value?
    answer: Write range with two variables, as in range dollar key, dollar value := . Values. env. With one variable you get only the value, and for a map that is usually not what you want.
  - question: How do I compare values in a condition?
    answer: With functions rather than operators — eq, ne, lt, gt, and, or, not. Helm templates have no infix comparison, so you write eq .Values.env "production" rather than an equals sign.
---

Templates need conditionals and loops: include an Ingress only if it is enabled,
produce one environment variable per entry in a map.

Helm has three constructs, and one shared trap — **two of them rebind the dot**.

## The constructs at a glance

| Construct | What it does |
| --- | --- |
| `if` / `else if` / `else` | Include a block conditionally |
| `range` | Loop over a list or a map |
| `with` | Skip if empty, **and rebind the dot** |
| `$` | The root context, always |
| `eq` `ne` `lt` `gt` | Comparison, as functions |
| `and` `or` `not` | Boolean logic, as functions |

## if — conditional blocks

**What it does.** Includes the block when the value is truthy.

```yaml
{{- if .Values.ingress.enabled }}
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ .Release.Name }}-shop
spec:
  rules:
    - host: {{ .Values.ingress.host | quote }}
{{- end }}
```

**What counts as false:** `false`, `0`, `""`, an empty list, an empty map, and
`nil`. Everything else is true.

That list has a sharp edge. A deliberate `replicaCount: 0` is false, and so is an
intentionally empty string — indistinguishable from "not set". Where zero is
meaningful, test for nil explicitly:

```yaml
{{- if not (kindIs "invalid" .Values.replicaCount) }}
replicas: {{ .Values.replicaCount }}
{{- end }}
```

Comparisons are **functions, not operators**, because Go templates have no infix
syntax:

```yaml
{{- if eq .Values.environment "production" }}
{{- if and .Values.ingress.enabled .Values.ingress.tls }}
{{- if or (eq .Values.tier "premium") .Values.forceCache }}
{{- if gt (int .Values.replicaCount) 1 }}
```

**Note `int`.** A value from YAML may arrive as a float, and `gt` on mixed types
behaves unhelpfully, so coerce before comparing numbers.

## range — loops

**What it does.** Iterates a list or a map. The key question is what `.` becomes.

```yaml
# a list: the dot is each item
env:
{{- range .Values.extraHosts }}
  - name: {{ . }}
{{- end }}

# a map: two variables give you key and value
env:
{{- range $key, $value := .Values.env }}
  - name: {{ $key }}
    value: {{ $value | quote }}
{{- end }}
```

With one variable over a map you get the **value** only, which is rarely what you
want — so for maps, always use the two-variable form.

## Why it works — range rebinds the dot

This is the trap. Inside `range` and `with`, `.` is no longer the root context —
it is the current item. So `.Values` inside a loop means "the `Values` field of
this item", which does not exist.

`$` always refers to the root, and is how you reach back out. Here is all of it
rendered by Helm, including the failure:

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
write("shop/values.yaml", """registry: registry.example.com
env:
  LOG_LEVEL: debug
  REGION: eu-west-1
images:
  - api
  - worker
ingress:
  enabled: true
  host: shop.example.com
""")

print("--- range over a map, two variables ---")
write("shop/templates/t.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: env
data:
{{- range $key, $value := .Values.env }}
  {{ $key }}: {{ $value | quote }}
{{- end }}
""")
print(helm("template", "shop", "--show-only", "templates/t.yaml"))

print("\n--- range over a list, reaching the root with $ ---")
write("shop/templates/t.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: images
data:
{{- range .Values.images }}
  {{ . }}: "{{ $.Values.registry }}/{{ . }}:1.0"
{{- end }}
""")
print(helm("template", "shop", "--show-only", "templates/t.yaml"))

print("\n--- the same, using .Values instead of $.Values ---")
write("shop/templates/t.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: images
data:
{{- range .Values.images }}
  {{ . }}: "{{ .Values.registry }}/{{ . }}:1.0"
{{- end }}
""")
out = helm("template", "shop", "--show-only", "templates/t.yaml")
for line in out.split("\n")[:3]:
    print("  " + line.strip())

print("\n--- with rebinds the dot too ---")
write("shop/templates/t.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: ingress-info
data:
{{- with .Values.ingress }}
  enabled: {{ .enabled | quote }}
  host:    {{ .host | quote }}
  release: {{ $.Release.Name | quote }}
{{- end }}
""")
print(helm("template", "shop", "--show-only", "templates/t.yaml"))

print("\n--- with on an empty value skips the whole block ---")
write("shop/templates/t.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: maybe
data:
  always: "present"
{{- with .Values.absent }}
  never: {{ .anything }}
{{- end }}
""")
print(helm("template", "shop", "--show-only", "templates/t.yaml"))
```

```output
--- range over a map, two variables ---
---
# Source: shop/templates/t.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: env
data:
  LOG_LEVEL: "debug"
  REGION: "eu-west-1"

--- range over a list, reaching the root with $ ---
---
# Source: shop/templates/t.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: images
data:
  api: "registry.example.com/api:1.0"
  worker: "registry.example.com/worker:1.0"

--- the same, using .Values instead of $.Values ---
  Error: shop/templates/t.yaml:7:22
  executing "shop/templates/t.yaml" at <.Values.registry>:
  can't evaluate field Values in type interface {}

--- with rebinds the dot too ---
---
# Source: shop/templates/t.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: ingress-info
data:
  enabled: "true"
  host:    "shop.example.com"
  release: "release-name"

--- with on an empty value skips the whole block ---
---
# Source: shop/templates/t.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: maybe
data:
  always: "present"
```

Four things that output settles.

**The two-variable `range` gives key and value**, which is what a map almost
always needs.

**`$.Values.registry` works inside the loop and `.Values.registry` does not.**
The error says `can't evaluate field Values in type interface {}` — the dot is
now one list item, and a list item has no `Values` field. That is the whole
trap, and `$` is the whole fix.

**`with` rebinds too**, which is its point — `.enabled` and `.host` are short
because the dot is now `.Values.ingress`. And `$.Release.Name` still reaches the
root from inside it.

**`with` on an absent value skips the block entirely** rather than erroring,
which makes it the idiomatic way to render an optional section. Note the
`always: "present"` line survives — only the guarded block disappeared.

## The patterns you will write most

**An optional manifest, guarded at file level:**

```yaml
{{- if .Values.ingress.enabled }}
apiVersion: networking.k8s.io/v1
kind: Ingress
# ...
{{- end }}
```

If the condition is false the file renders to nothing and Helm simply produces no
object from it.

**An optional block inside a manifest:**

```yaml
spec:
  containers:
    - name: api
      image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
      {{- with .Values.resources }}
      resources:
        {{- toYaml . | nindent 8 }}
      {{- end }}
```

**This is the idiom worth memorising.** `with` skips the whole thing when
`resources` is empty — so you never emit a bare `resources:` key with nothing
under it — and inside, `.` is the resources map, so `toYaml .` renders exactly
it.

**Environment variables from a map:**

```yaml
      env:
        {{- range $key, $value := .Values.env }}
        - name: {{ $key }}
          value: {{ $value | quote }}
        {{- end }}
```

**A list joined into a string:**

```yaml
  hosts: {{ join "," .Values.extraHosts | quote }}
```

## Real-world scenarios

**"`.Values` is nil inside my loop."**

`range` rebound the dot. Use `$.Values`. This is the single most common Helm
templating error after indentation.

**"My chart renders `resources: {}` and Kubernetes complains."**

An `if` where you needed `with`, or a `toYaml` on an empty map. Guard the key
itself with `{{- with .Values.resources }}` so the key disappears along with its
contents.

**"`replicaCount: 0` is being ignored."**

Zero is false in a template condition, so `{{ if .Values.replicaCount }}` skips
it. Test with `kindIs "invalid"` or compare explicitly when zero is a legitimate
value.

**"My loop emits a blank line between every item."**

Whitespace control. `{{- range ... }}` and `{{- end }}` trim the newline the
action would otherwise leave behind.

**"I need the index as well as the item."**

`{{- range $i, $item := .Values.images }}` — over a list the first variable is the
numeric index, over a map it is the key. Same syntax, different meaning, which
is worth being deliberate about.

**"Can I break out of a loop early?"**

No. Go templates have no `break` or `continue`. Filter the list before looping,
with something like `{{- range (without .Values.images "legacy") }}`, or guard
the body with an `if`.

## Common mistakes

**`.Values` inside `range` or `with`.** Use `$.Values`.

**Treating `0` or `""` as set.** Both are false in a condition.

**`if` where `with` is wanted.** You emit an empty key.

**One variable over a map.** You get the value and lose the key.

**Using `==` or `>`.** Comparisons are functions: `eq`, `gt`.

**Comparing numbers without `int`.** A YAML float and an integer do not compare
as you expect.

**Missing `{{-` on `range` and `end`.** Blank lines throughout the output.

## Practice

This template is meant to render one environment variable per entry, prefixed
with the registry. It fails. Why, and what are the two changes?

```yaml
      env:
        {{- range .Values.env }}
        - name: {{ . }}
          value: "{{ .Values.registry }}/{{ . }}"
        {{- end }}
```

Two faults, and they are the two traps on this page.

**One variable over a map** gives you only the value, so `{{ . }}` as the `name`
is wrong — it renders the value where the key should be. For a map you want
`{{- range $key, $value := .Values.env }}`.

**`.Values.registry` inside the loop** does not exist, because `range` rebound
the dot to the current entry. It needs `$.Values.registry`.

Corrected:

```yaml
      env:
        {{- range $key, $value := .Values.env }}
        - name: {{ $key }}
          value: "{{ $.Values.registry }}/{{ $value }}"
        {{- end }}
```

The useful habit this suggests: **the moment you open a `range` or a `with`,
assume the dot has changed**, and reach for `$` whenever you want anything from
the chart as a whole.
