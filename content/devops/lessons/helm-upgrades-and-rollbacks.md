---
title: Helm upgrades and rollbacks — commands with examples
description: How helm upgrade decides what changed, why --atomic is worth using, and what rollback can and cannot put back. With the revision history explained.
kind: lesson
track: devops
block: F · Helm
order: 50
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: helm upgrade renders the chart again and applies the difference, storing the result as a new revision. helm rollback reinstates an earlier revision because Helm kept its manifest. Use --atomic so a failed upgrade rolls itself back instead of leaving the release half applied.
faq:
  - question: Does helm upgrade keep the values I set last time?
    answer: No, not by default. Each upgrade starts from the chart defaults plus whatever you pass this time, so a value supplied only with --set last time is lost. Pass --reuse-values to carry them forward, or keep values in a committed file.
  - question: What does --atomic do?
    answer: It makes a failed upgrade roll itself back automatically, so you are never left with a half-applied release. It implies --wait, so the command only succeeds once the new pods are actually ready.
  - question: How far back can I roll back?
    answer: As far as the stored history, which defaults to the last ten revisions. helm history shows what is available, and helm rollback with no number goes back exactly one.
  - question: Does rollback restore my database?
    answer: No. It reinstates the Kubernetes objects from an earlier revision. Anything those objects changed outside Kubernetes, such as a schema migration, is untouched, which is why migrations need their own reversal plan.
  - question: Why did an upgrade fail saying another operation is in progress?
    answer: Because a previous command left the release in a pending state, usually after a timeout or an interrupted run. helm rollback to the last good revision clears it, and on Helm 3.12 and later there is also a flag to take over a stuck release.
---

An upgrade is not "apply the new manifests". Helm renders the chart again,
compares it with **the manifest it stored last time**, and applies the
difference — then records the result as a new revision.

That stored history is what makes rollback possible, and understanding it
explains every surprising thing on this page.

## The commands at a glance

| Command | What it does |
| --- | --- |
| `helm upgrade <release> <chart>` | Render again and apply the difference |
| `helm upgrade --install` | Install if absent, upgrade if present |
| `helm upgrade --atomic` | **Roll back automatically if it fails** |
| `helm upgrade --wait --timeout 5m` | Wait for pods to become ready |
| `helm upgrade --reuse-values` | Carry forward the previous overrides |
| `helm history <release>` | The revisions you can roll back to |
| `helm rollback <release> [revision]` | Reinstate an earlier revision |
| `helm get manifest <release>` | The YAML a revision actually applied |
| `helm uninstall --keep-history` | Remove it but keep the revisions |

## Upgrading

**What it does.** Produces a new revision. These need a cluster, so they are
transcripts.

```bash
$ helm upgrade shop ./shop --namespace shop --set image.tag=1.1
Release "shop" has been upgraded. Happy Helming!
NAME: shop
LAST DEPLOYED: Tue Dec 23 11:02:18 2026
NAMESPACE: shop
STATUS: deployed
REVISION: 2
```

```bash
$ helm history shop -n shop
REVISION  UPDATED                  STATUS      CHART       APP VERSION  DESCRIPTION
1         2026-12-23 09:14:02 UTC  superseded  shop-0.1.0  1.0.0        Install complete
2         2026-12-23 11:02:18 UTC  deployed    shop-0.1.0  1.0.0        Upgrade complete
```

**`superseded` is not a failure.** It means that revision was replaced by a
later one. Only `deployed` is current, and `failed` or `pending-upgrade` mean
something went wrong.

**`helm upgrade --install` is what belongs in a pipeline.** It installs on the
first run and upgrades afterwards, so the deploy script does not need to know
whether the release already exists:

```bash
$ helm upgrade --install shop ./shop -n shop --create-namespace \
    -f values-prod.yaml --atomic --timeout 5m
```

## The flag that catches everyone: values are not remembered

**What it does.** Nothing — and that is the surprise. Each upgrade starts from
the **chart defaults** plus whatever you pass *this time*.

```bash
$ helm install shop ./shop -n shop --set replicaCount=5
$ helm upgrade shop ./shop -n shop --set image.tag=1.1
$ helm get values shop -n shop
USER-SUPPLIED VALUES:
image:
  tag: 1.1
```

**`replicaCount: 5` is gone.** It was never in a file, so the second command had
no way to know about it, and the release is back to the chart's default of 2.

Three ways out, in increasing order of soundness:

| Approach | Effect |
| --- | --- |
| `--reuse-values` | Merge the previous overrides with the new ones |
| `--reset-values` | Explicitly start from chart defaults (the default behaviour) |
| **A committed values file** | The values live in Git and are passed every time |

**`--reuse-values` has a sharp edge.** It also carries forward values the *chart*
no longer uses, so upgrading to a chart version that renamed a value leaves the
old key sitting in the release for ever. The durable answer is a values file in
version control, passed with `-f` on every deploy, so nothing depends on what
somebody typed last month.

## --atomic and --wait

**What they do.** `--wait` blocks until the new pods are ready. `--atomic` adds
automatic rollback if they are not.

```bash
$ helm upgrade shop ./shop -n shop --set image.tag=broken --atomic --timeout 2m
Error: UPGRADE FAILED: timed out waiting for the condition
Error: release shop failed, and has been rolled back due to atomic being set
```

```bash
$ helm history shop -n shop
REVISION  UPDATED                  STATUS      CHART       DESCRIPTION
1         2026-12-23 09:14:02 UTC  superseded  shop-0.1.0  Install complete
2         2026-12-23 11:02:18 UTC  superseded  shop-0.1.0  Upgrade complete
3         2026-12-23 11:19:40 UTC  failed      shop-0.1.0  Upgrade "shop" failed: timed out
4         2026-12-23 11:21:44 UTC  deployed    shop-0.1.0  Rollback to 2
```

**Note revision 4.** The rollback is itself a new revision, not a deletion —
Helm never rewrites history, it only appends. So the failure at revision 3 is
still on the record, which is exactly what you want when working out what
happened.

**Without `--atomic`**, revision 3 would be left as `failed` and the cluster
would hold a mixture: the new ReplicaSet created and not ready, the old one
still serving. The release is then in a state where the next `helm upgrade`
refuses to run.

## Rolling back

```bash
$ helm rollback shop -n shop
Rollback was a success! Happy Helming!
$ helm rollback shop 2 -n shop
Rollback was a success! Happy Helming!
```

With no number it goes back exactly one revision; with a number it goes to that
revision. Either way it is applied as a new revision on top.

**What rollback does *not* restore:**

- **Data.** It reinstates Kubernetes objects. A database migration that ran
  during the bad upgrade has not been reversed.
- **Anything outside the release.** Objects created by a hook with
  `hook-delete-policy`, or by something else entirely, are not in the manifest.
- **PersistentVolumeClaims whose contents changed.** The claim is restored; the
  bytes inside it are whatever the application last wrote.

That first point is the one that matters most in practice: **a rollback is not a
restore**, and a chart that runs migrations needs a reversal plan of its own.

## Why it works — Helm diffs against what it stored

Helm keeps every revision's rendered manifest in a Secret. On upgrade it
performs a **three-way merge** between:

```text
   1. the OLD manifest   -- what revision N-1 applied
   2. the NEW manifest   -- what the chart renders now
   3. the LIVE object    -- what is in the cluster right now
```

That third input is why a `kubectl edit` is not simply overwritten blindly, and
why removing a field from your chart actually deletes it — Helm can tell the
difference between "I never set this" and "I set this and have now stopped".

Here is the revision bookkeeping worked through, including what each rollback
target would restore:

```python
# What each command did, and the values in force afterwards.
history = []

def record(action, chart_version, values, status="deployed"):
    for entry in history:            # only one revision is ever current
        if entry["status"] == "deployed":
            entry["status"] = "superseded"
    history.append({
        "revision": len(history) + 1,
        "action": action,
        "chart": chart_version,
        "values": dict(values),
        "status": status,
    })

record("install",              "0.1.0", {"replicaCount": 5})
record("upgrade --set tag=1.1", "0.1.0", {"image.tag": "1.1"})
record("upgrade --set tag=bad", "0.2.0", {"image.tag": "bad"}, status="failed")
# A rollback appends a revision whose content is a copy of its target.
target = history[1]
record(f"rollback to {target['revision']}", target["chart"], target["values"])

print(f"{'rev':>4}  {'status':12} {'chart':8} action")
print("-" * 62)
for entry in history:
    print(f"{entry['revision']:>4}  {entry['status']:12} {entry['chart']:8} {entry['action']}")

current = next(e for e in history if e["status"] == "deployed")
print(f"\ncurrent revision: {current['revision']}")
print(f"values in force:  {current['values']}")
print()

print("note that replicaCount=5 from revision 1 is NOT in force:")
print("  revision 2 passed only --set image.tag, and upgrade starts from")
print("  chart defaults, so the earlier --set was dropped at revision 2")
print("  and the rollback to 2 restored revision 2 -- not revision 1")
print()

# What rolling back to each revision would restore.
print("rolling back would restore:")
for entry in history[:-1]:
    print(f"  revision {entry['revision']} -> chart {entry['chart']}, "
          f"values {entry['values'] or '{} (chart defaults only)'}")

print()
limit = 10
print(f"history is capped at --history-max, default {limit} revisions:")
print(f"  after {limit + 5} upgrades, revisions 1-5 are gone and cannot be")
print(f"  rolled back to, however clearly helm history once listed them")
```

```output
 rev  status       chart    action
--------------------------------------------------------------
   1  superseded   0.1.0    install
   2  superseded   0.1.0    upgrade --set tag=1.1
   3  failed       0.2.0    upgrade --set tag=bad
   4  deployed     0.1.0    rollback to 2

current revision: 4
values in force:  {'image.tag': '1.1'}

note that replicaCount=5 from revision 1 is NOT in force:
  revision 2 passed only --set image.tag, and upgrade starts from
  chart defaults, so the earlier --set was dropped at revision 2
  and the rollback to 2 restored revision 2 -- not revision 1

rolling back would restore:
  revision 1 -> chart 0.1.0, values {'replicaCount': 5}
  revision 2 -> chart 0.1.0, values {'image.tag': '1.1'}
  revision 3 -> chart 0.2.0, values {'image.tag': 'bad'}

history is capped at --history-max, default 10 revisions:
  after 15 upgrades, revisions 1-5 are gone and cannot be
  rolled back to, however clearly helm history once listed them
```

The middle block is the point. **Rolling back to revision 2 restores revision
2's values, not the values you remember setting at revision 1.** Each revision
records what *that* command produced, so an override dropped at revision 2 is
gone from every later revision including every rollback target.

This is the strongest practical argument for keeping values in a committed file:
the release history then matches the repository history, and "what was deployed"
has one answer rather than two.

## What this looks like when it breaks

**Another operation is in progress.**

```bash
$ helm upgrade shop ./shop -n shop
Error: UPGRADE FAILED: another operation (install/upgrade/rollback) is in progress
```

A previous command was interrupted or timed out, leaving the release
`pending-upgrade`. Check with `helm history`, then roll back to the last
`deployed` revision to clear it. On Helm 3.12 and later, `--take-ownership` on
the upgrade can also break the lock.

**The release is stuck in `pending-install`.**

A first install that timed out leaves no good revision to roll back to, so
`helm rollback` has nowhere to go. `helm uninstall` and install again is the
usual answer, which is safe precisely because the install never completed.

**`cannot patch ... field is immutable`.**

```bash
Error: UPGRADE FAILED: cannot patch "shop" with kind Deployment:
Deployment.apps "shop" is invalid: spec.selector: field is immutable
```

Some fields cannot change after creation — a Deployment's selector, a Service's
`clusterIP`, a Job's template. No upgrade strategy fixes this; the object has to
be deleted and recreated. The named-templates lesson covers the selector case,
which is the common one.

**`helm rollback` says there is nothing to roll back to.**

Usually because somebody ran `helm uninstall` without `--keep-history`, which
deletes the revisions along with the release. With `--keep-history` the release
shows as `uninstalled` and can still be rolled back.

## Real-world scenarios

**"The upgrade reported success and the pods are crash-looping."**

Without `--wait`, Helm reports success as soon as the API server accepts the
manifests — it does not wait for pods. Add `--atomic`, which implies `--wait`,
and a failing rollout becomes a failed command plus an automatic rollback.

**"A value we set months ago disappeared."**

It was passed with `--set` and never put in a file, so the next upgrade dropped
it. Move it into a committed values file; `helm get values --all` on the release
will show you what is actually in force now.

**"We rolled back and the application still misbehaves."**

Check whether the bad revision changed anything outside Kubernetes — a
migration, a feature flag in a database, a message queued elsewhere. Rollback
restores objects, not state.

**"Can we roll back to a different chart version?"**

Yes — a revision records the chart it used, so rolling back to revision 2
reinstates chart 0.1.0 even if the current one is 0.2.0. That is also why
`helm history` shows a chart column.

**"How do we see exactly what an upgrade will change?"**

The `helm-diff` plugin, which is the one plugin worth installing:

```bash
$ helm plugin install https://github.com/databus23/helm-diff
$ helm diff upgrade shop ./shop -n shop -f values-prod.yaml
```

It renders the new manifest and shows a line-by-line diff against the live
release. In a review-before-deploy workflow it is the thing people actually read.

**"Our deploy pipeline sometimes times out on a slow image pull."**

Raise `--timeout` above the realistic worst-case pull, and keep `--atomic`. A
timeout with `--atomic` rolls back cleanly; a timeout without it leaves a
`failed` revision that blocks the next deploy.

## Common mistakes

**Expecting `--set` values to persist.** Each upgrade starts from chart defaults.
Use a committed values file.

**Upgrading without `--atomic`.** A failure leaves the release half applied and
blocks the next deploy.

**Treating `--wait` as implied.** Without it, success means "accepted", not
"running".

**`helm uninstall` without `--keep-history` when you may need to roll back.**

**Assuming rollback restores data.** It restores objects only.

**Relying on `--reuse-values` long term.** It preserves keys the chart has
stopped using.

## Practice

A release is at revision 5. Someone runs `helm upgrade` without `--atomic`, the
new pods never become ready, and the command eventually times out. What state is
the release in, what does the cluster look like, and what do you run?

The release is at **revision 6 with status `failed`**, and revision 5 is marked
`superseded` — so there is no `deployed` revision at all. In the cluster both
ReplicaSets exist: the old one still serving traffic, the new one with pods that
never became ready. Nothing was rolled back, because nothing asked for that.

The next `helm upgrade` will refuse with "another operation is in progress" or
apply on top of a failed state, so the first move is
`helm rollback shop 5 -n shop`. That appends revision 7 as a copy of revision 5,
restores the old manifest, and gives you a `deployed` release again.

Then fix the cause — `kubectl describe` on a pod from the new ReplicaSet will
say why it never became ready — and redeploy **with `--atomic --timeout 5m`**,
so the same failure next time rolls itself back and leaves nothing for anyone to
clean up by hand.
