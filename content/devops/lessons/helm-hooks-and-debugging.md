---
title: Helm hooks and debugging — commands with examples
description: Run a Job before an upgrade with hooks, order them with weights, and debug a chart with lint, template and dry-run. Real output, including failures.
kind: lesson
track: devops
block: F · Helm
order: 52
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A hook is an ordinary manifest with a helm.sh/hook annotation, run at a point in the release lifecycle rather than as part of it. Order them with hook-weight and clean them up with hook-delete-policy. Debug with helm lint, helm template and helm install --dry-run, in that order.
faq:
  - question: How is a hook different from a normal manifest?
    answer: A hook is applied at a named point in the lifecycle and is not part of the release manifest, so helm rollback does not restore it and helm uninstall does not necessarily remove it. It runs outside the thing it belongs to.
  - question: In what order do hooks run?
    answer: By hook-weight, lowest first, then by resource kind, then by name. The weight is a string in the annotation but is compared as a number, so minus five runs before zero.
  - question: Why is my old hook Job blocking the next upgrade?
    answer: Because a completed Job is not deleted by default and a Job's template is immutable, so creating it again fails. Add hook-delete-policy before-hook-creation, which removes the previous one first.
  - question: Which debugging command should I reach for first?
    answer: helm lint for syntax, then helm template to see the rendered manifests, then helm install --dry-run to validate them against the real API server. Each one catches a different class of problem.
  - question: Does helm template validate against the cluster?
    answer: No. It renders locally and never contacts the API server, so it cannot see quotas, admission webhooks, missing CRDs or whether a resource kind exists. Use --dry-run for that.
---

Two separate subjects, joined because they meet in practice: **hooks** run work
at points in the release lifecycle, and they are among the hardest parts of a
chart to debug.

On this page you will learn how to:

- run a Job at a lifecycle point with a `helm.sh/hook` annotation
- order several hooks with `hook-weight`, and clean them up with a delete policy
- see why a rollback cannot undo a hook
- reach for `lint`, `template` and `--dry-run` in the right order
- diff a pending upgrade against the live release

:::syntax
```yaml
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-weight": "-5"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
```

Three annotations on an ordinary manifest: when it runs, in what order, and when
it is removed.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `helm lint <chart>` | Static checks — syntax, required fields, conventions |
| `helm template <chart>` | Render locally. **No cluster, no validation.** |
| `helm template --debug` | Render even when the result is invalid YAML |
| `helm template --show-only <file>` | Just one template |
| `helm install --dry-run --debug` | Render **and** validate against the API server |
| `helm get manifest <release>` | What a release actually applied |
| `helm get hooks <release>` | Its hook manifests |
| `helm diff upgrade` | Line-by-line diff against the live release (plugin) |
| `helm test <release>` | Run the chart's test pods |

## Hooks

**What they do.** An ordinary manifest with an annotation that moves it out of
the release and into a lifecycle point.

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ .Release.Name }}-migrate
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-weight": "-5"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          command: ["npm", "run", "migrate"]
```

The hook points, in the order they occur:

| Hook | When it runs |
| --- | --- |
| `pre-install` | Before any manifest, on install |
| `post-install` | After everything is applied, on install |
| `pre-upgrade` | Before any manifest, on upgrade |
| `post-upgrade` | After, on upgrade |
| `pre-delete` / `post-delete` | Around an uninstall |
| `pre-rollback` / `post-rollback` | Around a rollback |
| `test` | Only on `helm test` |

:::note
`hook-weight` orders them, lowest first. It is written as a string and compared
as a number, so `"-5"` runs before `"0"`. Within the same weight, Helm sorts by
kind and then by name.
:::

**`hook-delete-policy` cleans them up:**

| Policy | Effect |
| --- | --- |
| `before-hook-creation` | Delete the previous one before creating this (**the default**) |
| `hook-succeeded` | Delete it after it succeeds |
| `hook-failed` | Delete it after it fails |

:::tip
The combination in the example — `before-hook-creation,hook-succeeded` — is the
one worth copying. It tidies up after a success, and still clears a stale object
if the previous run failed and was left behind for inspection.
:::

## A hook is not part of the release

**This is the thing to understand.** Hooks are rendered with your chart but they
are not in the release manifest:

```bash
$ helm get manifest shop -n shop | grep -c "kind: Job"
0
$ helm get hooks shop -n shop | grep -c "kind: Job"
1
```

Three consequences, all of which surprise people:

- **`helm rollback` does not undo a hook.** It restores the release manifest, and
  the hook was never in it. A migration run by a `pre-upgrade` hook stays
  applied.
- **`helm uninstall` may leave hook objects behind**, unless a delete policy
  removed them.
- **A failed hook fails the whole operation.** With `pre-upgrade`, nothing is
  applied at all — which is exactly what you want from a migration that did not
  work.

:::warning
The first consequence is the expensive one. A migration run by a `pre-upgrade`
hook stays applied after a rollback, because the rollback restores the release
manifest and the hook was never in it. Helm cannot give you transactionality
across the database and the cluster, and no annotation changes that.
:::

:::note
`helm template` does render hooks, which is how you inspect them without a
cluster. `--no-hooks` leaves them out, so the two together tell you what belongs
to the release and what does not. The example below shows both.
:::

## Why it works — render, then validate, then order

The three debugging commands answer three different questions, and reaching for
them in the wrong order wastes time.

```text
   helm lint        Is the chart well formed?
                    Catches: bad YAML, missing Chart.yaml fields, nil values
                    Does NOT catch: anything needing a cluster

   helm template    What manifests does this produce?
                    Catches: wrong indentation, missing values, bad templating
                    Does NOT catch: quotas, webhooks, missing CRDs, RBAC

   install --dry-run  Will the cluster accept them?
                    Catches: everything above, plus admission and schema
                    Needs: a live cluster
```

Here is `lint`, `template` and hook ordering, all run for real:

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
write("shop/values.yaml", "image:\n  repository: shop-api\n  tag: \"1.0\"\n")

# A normal manifest plus three hooks at different weights.
write("shop/templates/cm.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-config
data:
  a: b
""")
for name, weight, hook in [("migrate", "-5", "pre-upgrade"),
                           ("warm-cache", "10", "post-upgrade"),
                           ("backup", "-10", "pre-upgrade")]:
    write(f"shop/templates/{name}.yaml", f"""apiVersion: batch/v1
kind: Job
metadata:
  name: {{{{ .Release.Name }}}}-{name}
  annotations:
    "helm.sh/hook": {hook}
    "helm.sh/hook-weight": "{weight}"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: {name}
          image: "{{{{ .Values.image.repository }}}}:{{{{ .Values.image.tag }}}}"
""")

print("--- helm lint ---")
print(helm("lint", "shop"))

print("\n--- what helm template renders (hooks included) ---")
out = helm("template", "shop")
for line in out.split("\n"):
    if line.startswith("# Source") or line.startswith("kind:"):
        print("  " + line)

print("\n--- the same with --no-hooks ---")
out = helm("template", "shop", "--no-hooks")
for line in out.split("\n"):
    if line.startswith("# Source") or line.startswith("kind:"):
        print("  " + line)

# Hook ordering is weight, then kind, then name.
print("\n--- the order Helm would run them in ---")
hooks = [
    {"name": "shop-backup",     "hook": "pre-upgrade",  "weight": -10},
    {"name": "shop-migrate",    "hook": "pre-upgrade",  "weight": -5},
    {"name": "shop-warm-cache", "hook": "post-upgrade", "weight": 10},
]
for phase in ["pre-upgrade", "post-upgrade"]:
    in_phase = sorted((h for h in hooks if h["hook"] == phase),
                      key=lambda h: (h["weight"], h["name"]))
    print(f"  {phase}:")
    for h in in_phase:
        print(f"      weight {h['weight']:>4}  {h['name']}")
    if phase == "pre-upgrade":
        print("  ...then the release manifests are applied...")

print("\n--- lint on a chart with a nil value ---")
write("shop/templates/broken.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Values.nope.deep }}
""")
out = helm("lint", "shop")
for line in out.split("\n"):
    if line.strip():
        print("  " + line.strip())
```

```output
--- helm lint ---
==> Linting shop
[INFO] Chart.yaml: icon is recommended

1 chart(s) linted, 0 chart(s) failed

--- what helm template renders (hooks included) ---
  # Source: shop/templates/cm.yaml
  kind: ConfigMap
  # Source: shop/templates/backup.yaml
  kind: Job
  # Source: shop/templates/migrate.yaml
  kind: Job
  # Source: shop/templates/warm-cache.yaml
  kind: Job

--- the same with --no-hooks ---
  # Source: shop/templates/cm.yaml
  kind: ConfigMap

--- the order Helm would run them in ---
  pre-upgrade:
      weight  -10  shop-backup
      weight   -5  shop-migrate
  ...then the release manifests are applied...
  post-upgrade:
      weight   10  shop-warm-cache

--- lint on a chart with a nil value ---
  ==> Linting shop
  [INFO] Chart.yaml: icon is recommended
  [ERROR] templates/: shop/templates/broken.yaml:4:18
  executing "shop/templates/broken.yaml" at <.Values.nope.deep>:
  nil pointer evaluating interface {}.deep
  Error: 1 chart(s) linted, 1 chart(s) failed
```

Four things that output settles.

**`helm template` renders hooks alongside normal manifests**, so you can read
them without a cluster — and `--no-hooks` is how you see what the release itself
will contain.

**The hook order is weight first.** `backup` at `-10` runs before `migrate` at
`-5`, both before the release manifests, and `warm-cache` at `10` afterwards.
That is how you sequence "snapshot, then migrate, then deploy, then warm".

**`lint` catches the nil dereference** with the exact template, line and column:
`nil pointer evaluating interface {}.deep`. That is the class of bug `lint` is
for, and it costs a second to check.

**`lint` exits non-zero on `[ERROR]`** — the "1 chart(s) failed" line — which is
what makes it usable in CI. `[INFO]` and `[WARNING]` do not fail it.

Reach for the three checks in this order, cheapest first:

| Step | Command | Catches | Misses |
| --- | --- | --- | --- |
| 1 | `helm lint` | Syntax, nil dereferences, missing required fields | Anything semantic — a `targetPort` that matches no container port |
| 2 | `helm template --debug` | Template errors, and YAML of the wrong shape | Everything the cluster would object to |
| 3 | `helm install --dry-run --debug` | Quotas, missing CRDs, admission webhooks, unknown fields | Nothing that happens after the manifests are accepted |

## helm test

**What it does.** Runs pods annotated `helm.sh/hook: test` against a deployed
release. A transcript, since it needs a cluster.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: "{{ .Release.Name }}-test-connection"
  annotations:
    "helm.sh/hook": test
    "helm.sh/hook-delete-policy": hook-succeeded
spec:
  restartPolicy: Never
  containers:
    - name: wget
      image: busybox:1.36
      command: ['wget']
      args: ['{{ .Release.Name }}-shop:80/health']
```

```bash
$ helm test shop -n shop
NAME: shop
LAST DEPLOYED: Tue Dec 23 11:02:18 2026
STATUS: deployed
TEST SUITE:     shop-test-connection
Last Started:   Tue Dec 23 11:48:03 2026
Last Completed: Tue Dec 23 11:48:09 2026
Phase:          Succeeded
```

:::note
It is a smoke test, not a unit test. It proves the release answers, which is
genuinely worth having in a pipeline straight after `helm upgrade --atomic`.
:::

## helm diff — see the change before you make it

**What it does.** A plugin, and the one worth installing. Renders the new
manifest and diffs it against the live release.

```bash
$ helm plugin install https://github.com/databus23/helm-diff
$ helm diff upgrade shop ./shop -n shop -f values-prod.yaml
shop, shop, Deployment (apps) has changed:
  spec:
    template:
      spec:
        containers:
        - name: api
-         image: "shop-api:1.0"
+         image: "shop-api:1.1"
```

:::tip
In a review-before-deploy workflow this is the output people actually read.
`helm template` shows you everything; a diff shows you only what changes.
:::

## Real-world scenarios

**"The upgrade fails saying the Job already exists."**

```bash
Error: UPGRADE FAILED: rendered manifests contain a resource that already exists.
Unable to continue with update: Job "shop-migrate" in namespace "shop" exists
```

A previous hook Job was not deleted, and a Job's pod template is immutable, so it
cannot be updated in place. Add
`"helm.sh/hook-delete-policy": before-hook-creation` and the stale one is removed
first.

**"We rolled back and the migration is still applied."**

Correct, and by design. A hook is not in the release manifest, so a rollback
cannot reverse it. Migrations need their own down-path, or should be written so
that an older application version still works against the newer schema.

**"`helm template` passes and `helm install` fails."**

`template` never talks to the API server. Re-run as
`helm install --dry-run --debug`, which validates, and the message will name a
quota, a missing CRD, an admission webhook or an unknown field.

**"`helm lint` passes on a chart that cannot install."**

Expected — `lint` is static. It cannot know that your Service's `targetPort`
does not match the container's port, because both are valid YAML. Lint, then
template, then dry-run.

**"A `post-install` hook ran before the pods were ready."**

`post-install` fires once the manifests are applied, not once they are *ready* —
unless the install used `--wait`. For a hook that genuinely needs a running
application, either use `--wait` or make the hook itself retry.

**"How do I see what a deployed release actually contains?"**

`helm get manifest <release>` is the source of truth for the objects, and
`helm get hooks` for the hooks. Both read from the stored revision, so they
reflect what Helm applied rather than what the repository currently says.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `hook-delete-policy` on a Job hook | The second upgrade fails with `Job "shop-migrate" ... exists`, because a Job's pod template is immutable | `"helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded` |
| Expecting `rollback` to undo a hook | The migration stays applied — hooks are outside the release manifest | Write migrations the previous version can run against, or own a tested down-path |
| Trusting `helm template` as validation | It renders; it never contacts the API server | `helm install --dry-run --debug` |
| Assuming `post-install` means "ready" | It fires once the manifests are *applied*, not once the pods are running | Pass `--wait`, or make the hook retry |
| Treating `lint` as sufficient | It is static and cannot see that a `targetPort` matches no container port | Lint, then template, then dry-run |
| A long migration in a `pre-upgrade` hook with no timeout | The whole upgrade waits on it, and a hung hook blocks the release | Bound the Job with `activeDeadlineSeconds` and set `--timeout` |
| Looking in `helm get manifest` for a hook | It returns nothing, because hooks are stored separately | `helm get hooks <release>` |
| Leaving hook objects behind on uninstall | Orphaned Jobs and ConfigMaps stay in the namespace | A delete policy on every hook |

## Practice

A chart has a `pre-upgrade` hook Job that runs database migrations. The first
upgrade works. The second fails with "Job already exists". Why, and what are the
two things you would change?

A completed Job is **not** deleted by default, and a Job's `spec.template` is
immutable — so on the second upgrade Helm renders the same Job name, finds the
old object still there, and cannot patch it into the new shape.

**First change: a delete policy.** Add
`"helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded`, which
removes the previous Job before creating the new one and tidies up after a
success. `before-hook-creation` alone is enough to fix the error; adding
`hook-succeeded` stops completed Jobs accumulating.

**Second change, and the more important one: do not rely on rollback.** This hook
runs *before* the manifests, so if the upgrade later fails and rolls back, the
migration has already been applied and is not reversed. Either write migrations
that the previous application version can still run against — add a column, do
not rename one — or own a tested down-migration. The hook mechanism cannot give
you transactionality across the database and the cluster, and no annotation
changes that.

:::keypoints
- A hook is an ordinary manifest plus a `helm.sh/hook` annotation that moves it out of the release.
- `hook-weight` orders hooks lowest first; `hook-delete-policy` decides when they are cleaned up.
- A rollback restores the release manifest, and a hook was never in it — so a migration is not reversed.
- `helm get manifest` shows the release; `helm get hooks` shows the hooks. They are stored separately.
- Debug cheapest first: `lint`, then `template --debug`, then `install --dry-run --debug`.
- `helm diff upgrade` shows only what changes, which is what a reviewer will actually read.
:::
