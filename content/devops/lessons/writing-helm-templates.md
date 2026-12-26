---
title: Writing Helm templates — functions and examples
description: The built-in objects, the functions you actually use, and why nindent exists. Every example rendered by Helm itself, including the indentation bug.
kind: lesson
track: devops
block: F · Helm
order: 47
runtime: helm
version: Helm 4.1
tested: yes
reviewed: 2026-12-26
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

A Helm template is an ordinary Kubernetes manifest with `{{ }}` placeholders. The
templating language is Go's, and you need a small part of it.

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
Every example on this page was rendered by the real `helm` binary, including the
ones that fail.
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
pipeline. Here is a ConfigMap exercising the common ones:

```helm
mkdir -p shop/templates
cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
appVersion: "1.0.0"
YAML
cat > shop/values.yaml <<'YAML'
image:
  repository: shop-api
  tag: "1.0"
YAML
cat > shop/templates/funcs.yaml <<'YAML'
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
YAML
helm template shop
```

```output
$ mkdir -p shop/templates
$ cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
appVersion: "1.0.0"
YAML
$ cat > shop/values.yaml <<'YAML'
image:
  repository: shop-api
  tag: "1.0"
YAML
$ cat > shop/templates/funcs.yaml <<'YAML'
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
YAML
$ helm template shop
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
string. For an image tag that is the gap between pulling `shop-api:1` and
`shop-api:1.0`.

**`.Release.Namespace` is `default`** because `helm template` is not talking to a
cluster and nothing said otherwise. Pass `--namespace shop` and it changes. That
is why a template baking in a namespace is harder to reuse than one reading this.

**`isInstall` is true and `isUpgrade` is false**, because Helm assumes a fresh
install when rendering. It is not the only field rendering has to guess at:

| Field | Under `helm template` | Under a real install |
| --- | --- | --- |
| `.Release.Namespace` | `default`, unless you pass `--namespace` | The namespace you installed into |
| `.Release.IsInstall` | Always `true` | `true` only on the first install |
| `.Release.IsUpgrade` | Always `false` | `true` on every upgrade |
| `.Release.Revision` | Always `1` | The real revision number |
| `.Capabilities.KubeVersion` | Helm's conservative default | The cluster's actual version |

:::warning
A template branching on `.Release.IsUpgrade` renders its *install* path under
`helm template`, every time. You cannot exercise the upgrade branch locally, so
keep install-versus-upgrade branching to a minimum.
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

```helm
mkdir -p shop/templates
cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
YAML
printf 'image: {}\n' > shop/values.yaml
cat > shop/templates/req.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-req
data:
  host: {{ required "image.registry is required" .Values.image.registry | quote }}
YAML
helm template shop shop
helm template shop shop --set image.registry=registry.example.com
```

```output
$ mkdir -p shop/templates
$ cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
YAML
$ printf 'image: {}\n' > shop/values.yaml
$ cat > shop/templates/req.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-req
data:
  host: {{ required "image.registry is required" .Values.image.registry | quote }}
YAML
$ helm template shop shop
Error: execution error at (shop/templates/req.yaml:6:11): image.registry is required

Use --debug flag to render out invalid YAML
$ helm template shop shop --set image.registry=registry.example.com
---
# Source: shop/templates/req.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-req
data:
  host: "registry.example.com"
```

:::note
Without `required`, a missing value renders as nothing and you get a manifest
with an empty field. Kubernetes then rejects it with a message about the *field*,
not the value. That is a much longer path to the answer.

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

The difference is the leading newline. It decides who controls the first line's
indentation. Here are both correct forms in one chart:

```helm
mkdir -p good/templates
cat > good/Chart.yaml <<'YAML'
apiVersion: v2
name: good
version: 0.1.0
YAML
cat > good/values.yaml <<'YAML'
labels:
  team: platform
  tier: backend
YAML
cat > good/templates/with-nindent.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: with-nindent
  labels:
    {{- toYaml .Values.labels | nindent 4 }}
YAML
cat > good/templates/with-indent.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: with-indent
  labels:
{{ toYaml .Values.labels | indent 4 }}
YAML
helm template g good
```

```output
$ mkdir -p good/templates
$ cat > good/Chart.yaml <<'YAML'
apiVersion: v2
name: good
version: 0.1.0
YAML
$ cat > good/values.yaml <<'YAML'
labels:
  team: platform
  tier: backend
YAML
$ cat > good/templates/with-nindent.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: with-nindent
  labels:
    {{- toYaml .Values.labels | nindent 4 }}
YAML
$ cat > good/templates/with-indent.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: with-indent
  labels:
{{ toYaml .Values.labels | indent 4 }}
YAML
$ helm template g good
---
# Source: good/templates/with-indent.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: with-indent
  labels:
    team: platform
    tier: backend
---
# Source: good/templates/with-nindent.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: with-nindent
  labels:
    team: platform
    tier: backend
```

Identical output, from two different spellings. Now the same map inserted the
third way, which is the one people write by accident:

```helm
mkdir -p broken/templates
cat > broken/Chart.yaml <<'YAML'
apiVersion: v2
name: broken
version: 0.1.0
YAML
cat > broken/values.yaml <<'YAML'
labels:
  team: platform
  tier: backend
YAML
cat > broken/templates/double-indent.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: double-indent
  labels:
    {{ toYaml .Values.labels | indent 4 }}
YAML
helm template b broken
helm template b broken --debug
```

```output
$ mkdir -p broken/templates
$ cat > broken/Chart.yaml <<'YAML'
apiVersion: v2
name: broken
version: 0.1.0
YAML
$ cat > broken/values.yaml <<'YAML'
labels:
  team: platform
  tier: backend
YAML
$ cat > broken/templates/double-indent.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: double-indent
  labels:
    {{ toYaml .Values.labels | indent 4 }}
YAML
$ helm template b broken
Error: YAML parse error on broken/templates/double-indent.yaml: error converting YAML to JSON: yaml: line 6: did not find expected key

Use --debug flag to render out invalid YAML
$ helm template b broken --debug
level=DEBUG msg="Original chart version" version=""
level=DEBUG msg="Chart path" path=/home/ada/broken
level=DEBUG msg="number of dependencies in the chart" chart=broken dependencies=0
---
# Source: broken/templates/double-indent.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: double-indent
  labels:
        team: platform
    tier: backend
Error: YAML parse error on broken/templates/double-indent.yaml: error converting YAML to JSON: yaml: line 6: did not find expected key
```

The first render failed, and the `--debug` render shows why. `team: platform` is
indented 8 spaces and `tier: backend` only 4.

`indent 4` added four spaces to every line. The template had *already* placed the
first line four columns in. The result is a map whose first key is deeper than
its siblings, which YAML rejects.

:::tip
The rule is `nindent` on an indented line, `indent` at column zero. Pick
`nindent`: the line looks indented where the output will be indented.
:::

:::tip
Read the rendered text, not the error. "did not find expected key" is YAML's
complaint about the misalignment. The misalignment is the bug, and `--debug` is
the only way to see it.
:::

**And note the `{{-`.** The dash trims the preceding whitespace, including the
newline, which is what lets `nindent` supply its own. Without the dash you get a
blank line and a stray indent.

| Form | Effect |
| --- | --- |
| `{{- ` | Trim whitespace **before**, including the newline |
| ` -}}` | Trim whitespace **after** |
| `{{- ... -}}` | Both |

## Real-world scenarios

**"My Secret value is rejected as not valid base64."**

Pipe it through `b64enc`. A `stringData` block takes plain text and a `data`
block takes base64. Mixing them up is the usual cause.

**"The release name made the object name too long."**

Kubernetes caps most names at 63 characters. The scaffold's helper uses
`trunc 63 | trimSuffix "-"` for exactly this, and a hand-written template needs
the same.

**"A blank line appears in my rendered YAML."**

An action on its own line leaves its newline behind. Add `{{-` to trim it.
Harmless in YAML, but it makes a diff of two renders much noisier.

**"I need the template to behave differently on upgrade."**

`.Release.IsUpgrade` exists, but `helm template` always renders the install
branch, so you cannot test the other one locally. Prefer values over branching.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `indent` on an already-indented line | The first line is indented twice and YAML rejects the map | `nindent` on an indented line, `indent` at column zero |
| Leaving version-like values unquoted | `1.0` renders as `1` and the image tag does not exist | Pipe through `quote`, or quote it in `values.yaml` |
| Using `default` where you meant `required` | A missing value silently becomes a fallback nobody chose | `required "msg"` for anything with no sensible default |
| Reading the parse error instead of the output | "did not find expected key" never names the real problem | `helm template --debug` and read the rendered text |
| Forgetting `{{-` before `nindent` | A blank line and a stray indent | `{{- toYaml .Values.x \| nindent 4 }}` |
| Branching on `.Release.IsUpgrade` | The branch is untestable with `helm template` | Drive the difference from values instead |

## Practice

A chart renders this, and `helm template` fails with "did not find expected key".
What is wrong, and what do you run first?

```yaml
  annotations:
    {{ toYaml .Values.annotations | indent 4 }}
```

`indent` is being used on a line that is already indented four spaces. So the
first annotation lands at column 8 and the rest sit at column 4.

Run `helm template --debug` first. It prints the broken text, and the
misalignment is obvious in a way the YAML error never is.

The fix is one character and one function: `{{- toYaml .Values.annotations |
nindent 4 }}`.

:::keypoints
- Functions pipe left to right. `quote`, `default`, `required`, `toYaml` and `nindent` cover most templates.
- `nindent` goes on an indented line; `indent` goes at column zero. Mixing them produces invalid YAML.
- `{{-` trims the preceding newline, which is what lets `nindent` supply its own.
- `required "msg"` turns a confusing Kubernetes error later into a clear Helm error now.
- `helm template --debug` prints the rendered text even when it will not parse. It is the only way to see the misalignment.
- Under `helm template`, `IsInstall` is always true and `IsUpgrade` always false, so an upgrade branch cannot be tested locally.
:::
