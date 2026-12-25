---
title: Secrets in CI — commands and examples
description: How to store a secret for GitHub Actions, why a fork pull request cannot read it, and why pull_request_target is the one trigger to be careful with.
kind: lesson
track: devops
block: D · CI/CD
order: 27
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Store secrets in the repository or environment settings and read them as secrets.NAME. A pull request from a fork gets no secrets at all, which is deliberate. Prefer OIDC over long-lived cloud keys, and never check out untrusted code under pull_request_target.
faq:
  - question: Why can a contributor's pull request not read our secrets?
    answer: Because anyone can open a pull request, and a workflow runs code from it. If forks received secrets, a stranger could print them. GitHub therefore gives a fork pull request no secrets and a read-only token.
  - question: What is the difference between a secret and a variable?
    answer: A secret is encrypted, masked in logs and write-only once set. A variable is plain configuration, readable in the settings and shown in logs. Use a variable for a region or a URL and a secret for anything that grants access.
  - question: Are secrets safe in logs?
    answer: GitHub masks exact matches of a secret value, so printing one shows asterisks. That masking is a safety net rather than a guarantee — it misses transformed values, such as a secret that has been base64-encoded or split.
  - question: What is OIDC and why prefer it?
    answer: OIDC lets a workflow exchange a short-lived GitHub-signed token for cloud credentials, so no long-lived key is stored at all. A leaked token expires in minutes, where a stored access key stays valid until someone rotates it.
  - question: Why is pull_request_target dangerous?
    answer: Because it runs with the base repository's secrets and write token, while the pull request supplies the code. Checking out and running that code hands your secrets to whoever opened the pull request.
---

CI needs credentials: a registry password, a cloud key, a deploy token. It also
runs code that strangers can propose. Those two facts are in tension, and the
rules GitHub applies follow from it.

On this page you will learn how to:

- store a secret without putting it in your shell history
- see why a fork's pull request receives no secrets at all
- recognise why log masking is a safety net and not a boundary
- replace a long-lived cloud key with OIDC

:::syntax
```yaml
      - run: ./deploy.sh
        env:
          DEPLOY_TOKEN: ${{ secrets.DEPLOY_TOKEN }}
```

Secrets go in `env:`, never in the `run:` command — that line is printed.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `gh secret set NAME` | Store a secret (prompts, so it stays out of history) |
| `gh secret set NAME < file` | Store it from a file |
| `gh secret list` | Names and when they were updated — **never values** |
| `gh secret delete NAME` | Remove one |
| `gh secret set NAME --env production` | Scope it to one environment |
| `gh variable set NAME` | Store non-secret configuration |
| `gh variable list` | List variables, with values |

```bash
$ gh secret set DEPLOY_TOKEN
? Paste your secret: ****************
✓ Set Actions secret DEPLOY_TOKEN for VasanthvasanthM/programming-learning-hub

$ gh secret list
NAME           UPDATED
DEPLOY_TOKEN   less than a minute ago
NPM_TOKEN      about 2 months ago

$ gh variable list
NAME        VALUE
AWS_REGION  eu-west-1
LOG_LEVEL   info
```

:::note
`gh secret list` shows names, never values. Secrets are write-only — once set,
nobody including you can read them back through the API or the UI. If you need to
know the value, you need the original.
:::

:::warning
Prefer the prompt or a file to an argument. `gh secret set NAME --body "hunter2"`
puts the value in your shell history, which is the mistake the Linux secrets
lesson covers.
:::

## Using one in a workflow

```yaml
name: Deploy

on:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v4

      - name: Publish
        run: ./deploy.sh
        env:
          DEPLOY_TOKEN: ${{ secrets.DEPLOY_TOKEN }}
          AWS_REGION: ${{ vars.AWS_REGION }}
```

| Expression | What it reads |
| --- | --- |
| `${{ secrets.NAME }}` | A secret |
| `${{ vars.NAME }}` | A variable |
| `${{ secrets.GITHUB_TOKEN }}` | The token GitHub creates for every run |

:::warning
Pass secrets through `env:`, not into the command line. A secret in a `run:`
command appears in the step's command, which is printed; one in `env:` does not.
:::

:::tip
Set `permissions:` explicitly. The automatic `GITHUB_TOKEN` otherwise gets
whatever the repository default is, which on older repositories is write access
to everything. Start from `contents: read` and add only what a job needs.
:::

## Where a secret can live

| Scope | Visible to |
| --- | --- |
| **Repository** | Every workflow in the repository |
| **Environment** | Only jobs declaring `environment: name` |
| **Organisation** | Repositories you select |

:::tip
Environment secrets are the useful one. A production deploy key stored on the
`production` environment is unreachable from a job that does not declare that
environment — and because environments also carry required reviewers, the
approval and the credential are configured in the same place.
:::

## Why it works — a fork pull request gets nothing

Anyone can fork a public repository and open a pull request, and a workflow runs
code from that pull request. If forks received secrets, `run: echo
${{ secrets.DEPLOY_TOKEN }} | base64` in a pull request would exfiltrate them —
past the log masking, because the base64 of a secret is not the secret.

So GitHub varies what a run receives by **who it came from**:

```python
# What a workflow run can reach, by the event that started it.
contexts = {
    "push to main (maintainer)": {
        "secrets": True, "token": "write", "code": "repository",
        "note": "fully trusted",
    },
    "pull_request from a branch in the repo": {
        "secrets": True, "token": "write", "code": "repository",
        "note": "the author already has write access",
    },
    "pull_request from a FORK": {
        "secrets": False, "token": "read", "code": "the fork",
        "note": "untrusted code, so no credentials",
    },
    "pull_request_target from a FORK": {
        "secrets": True, "token": "write", "code": "the BASE repo",
        "note": "DANGEROUS if you check out the fork's code",
    },
    "workflow_dispatch": {
        "secrets": True, "token": "write", "code": "repository",
        "note": "a human with access triggered it",
    },
    "schedule": {
        "secrets": True, "token": "write", "code": "default branch",
        "note": "default branch only",
    },
}

print(f"{'event':44} {'secrets':>8} {'token':>6}  code that runs")
print("-" * 92)
for event, c in contexts.items():
    print(f"{event:44} {('yes' if c['secrets'] else 'NO'):>8} "
          f"{c['token']:>6}  {c['code']}")

print()
print("why each one is set that way:")
for event, c in contexts.items():
    print(f"  {event:44} {c['note']}")

print()

# The exfiltration that log masking does not stop.
secret = "ghp_4Dt0lF2xQaJ9mB7vK1pZcR8y"
import base64
leaked = base64.b64encode(secret.encode()).decode()
print("why a fork gets nothing, concretely. A pull request could add:")
print('    run: echo "${{ secrets.DEPLOY_TOKEN }}" | base64')
print()
print(f"  the secret            {secret}")
print(f"  what the log shows    {'*' * len(secret)}   (masked)")
print(f"  what base64 shows     {leaked}")
print(f"  reversible?           {base64.b64decode(leaked).decode() == secret}")
print()
print("GitHub masks exact matches of the value. It cannot mask every")
print("transformation of it -- so the only safe answer for untrusted code")
print("is to supply no secret at all.")
```

```output
event                                         secrets  token  code that runs
--------------------------------------------------------------------------------------------
push to main (maintainer)                         yes  write  repository
pull_request from a branch in the repo            yes  write  repository
pull_request from a FORK                           NO   read  the fork
pull_request_target from a FORK                   yes  write  the BASE repo
workflow_dispatch                                 yes  write  repository
schedule                                          yes  write  default branch

why each one is set that way:
  push to main (maintainer)                    fully trusted
  pull_request from a branch in the repo       the author already has write access
  pull_request from a FORK                     untrusted code, so no credentials
  pull_request_target from a FORK              DANGEROUS if you check out the fork's code
  workflow_dispatch                            a human with access triggered it
  schedule                                     default branch only

why a fork gets nothing, concretely. A pull request could add:
    run: echo "${{ secrets.DEPLOY_TOKEN }}" | base64

  the secret            ghp_4Dt0lF2xQaJ9mB7vK1pZcR8y
  what the log shows    ****************************   (masked)
  what base64 shows     Z2hwXzREdDBsRjJ4UWFKOW1CN3ZLMXBaY1I4eQ==
  reversible?           True

GitHub masks exact matches of the value. It cannot mask every
transformation of it -- so the only safe answer for untrusted code
is to supply no secret at all.
```

:::warning
The bottom block is the whole argument. Masking is a safety net, not a boundary.
It replaces exact occurrences of the value, so anything that transforms the
secret first — base64, reversing it, printing it one character per line — defeats
it entirely.
:::

That is why a fork pull request receives **no secrets and a read-only token**,
and why that is a feature rather than an inconvenience.

## pull_request_target — the trigger to be careful with

**What it does.** Runs in the **base** repository's context — with its secrets
and a write token — while the pull request supplies the code.

It exists for legitimate reasons: labelling a pull request, posting a comment,
anything needing write access on a contribution. It becomes a vulnerability the
moment you check out the contributed code:

```yaml
# DANGEROUS -- do not copy
on: pull_request_target

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.event.pull_request.head.sha }}   # the fork's code
      - run: npm ci && npm test                            # which can run anything
```

:::warning
`npm ci` runs install scripts from the pull request's `package.json`. A
contributor controls that file, and the job holds your secrets and a write token.
That is the whole exploit, and it has been used against real projects.
:::

The safe shapes:

```yaml
# Safe: pull_request_target, no checkout of the PR code
on: pull_request_target
jobs:
  label:
    permissions:
      pull-requests: write
    steps:
      - uses: actions/labeler@v5
```

```yaml
# Safe: pull_request, which runs the PR code with NO secrets
on: pull_request
jobs:
  test:
    steps:
      - uses: actions/checkout@v4
      - run: npm ci && npm test
```

:::warning
The rule: `pull_request` runs untrusted code without credentials;
`pull_request_target` has credentials and must not run untrusted code. Never
both.
:::

## OIDC — no stored cloud key at all

**What it does.** Exchanges a short-lived GitHub-signed token for cloud
credentials, so there is no long-lived key to leak.

```yaml
permissions:
  id-token: write
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::123456789012:role/github-deploy
          aws-region: eu-west-1

      - run: aws s3 sync dist/ s3://riverside-shop/
```

:::note
There is no `secrets.AWS_ACCESS_KEY_ID` in that workflow. GitHub mints a token
proving which repository, branch and workflow is running; the cloud trusts GitHub
as an identity provider and issues credentials valid for minutes.
:::

| | Stored access key | OIDC |
| --- | --- | --- |
| Lifetime | Until somebody rotates it | Minutes |
| If leaked | Valid until noticed | Expired already |
| Scoped to a branch | No | Yes, in the trust policy |
| Rotation | A recurring chore | None |

:::warning
`id-token: write` is required, and its absence is the usual cause of "OIDC does
not work" — the action cannot request a token it has no permission to request.
:::

## Real-world scenarios

**"A contributor's pull request fails because a secret is empty."**

Working as designed. Restructure so the fork's run does not need it: run tests
without the credential, and do anything requiring it in a separate workflow
triggered after the merge.

**"We printed a secret to debug and it showed asterisks."**

The masking worked for that exact value. Do not take it as permission — any
transformation bypasses it. Remove the line and treat the secret as exposed if it
was ever printed in a transformed form.

**"Our `GITHUB_TOKEN` cannot push a commit."**

The default permissions are read-only on current repositories. Add exactly what
the job needs:

```yaml
permissions:
  contents: write
```

Prefer per-job `permissions` over a workflow-wide one, so a test job does not
carry write access it never uses.

**"Someone left the organisation and we do not know what they could access."**

Secrets are write-only, so you cannot audit values — only names and update
times. `gh secret list` plus `gh variable list` gives you the inventory, and the
answer is rotation rather than investigation.

**"We need a secret only for production deploys."**

An environment secret on the `production` environment. Jobs that do not declare
`environment: production` cannot read it, which is a real boundary rather than a
convention.

**"Can I use a secret in an `if:` condition?"**

Not directly — secrets are not available in all expression contexts, and a
condition that branches on a secret leaks one bit about it into the logs. Use a
variable for anything that needs to be read in a condition.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `gh secret set --body` | The value lands in your shell history | Use the prompt, or `< file` |
| A secret in a `run:` command | The command line is printed in the log | Pass it through `env:` |
| Trusting log masking | It catches exact matches, so base64 walks straight past it | Never print a secret, transformed or not |
| Checking out PR code under `pull_request_target` | A contributor's install script runs with your secrets and a write token | `pull_request` for untrusted code; `pull_request_target` without a checkout |
| Leaving `permissions` unset | The token may carry write access the job never needs | Per-job `permissions`, starting at `contents: read` |
| A long-lived cloud key where OIDC works | A leak stays valid until somebody notices | OIDC, with `id-token: write` |
| Secrets in artifacts | Anyone who can read the repository can download them | Keep them in `env:` and nowhere else |

## Practice

A maintainer wants pull requests from forks to run the full test suite,
including integration tests that need a database password. They change
`on: pull_request` to `on: pull_request_target` so the secret is available. What
have they just done?

They have made the repository exploitable by anyone who can open a pull request.
Under `pull_request_target` the job runs with the base repository's secrets and a
**write** token, and because the workflow checks out and runs the pull request's
code, a contributor can add anything they like to a test file or a `package.json`
install script and have it executed with those credentials. Printing the secret
is the mild version; pushing to `main` with the write token is the other one.

The correct shape splits trust from credentials. Fork pull requests run
`on: pull_request` with **no secrets**, and the integration tests either run
against an ephemeral service the workflow starts itself — a `services:` container
with a throwaway password — or are deferred to a workflow that runs after a
maintainer merges or labels the change.

The general rule worth carrying: **if a job runs code you do not control, it must
not hold anything worth stealing.** Reaching for `pull_request_target` to get a
secret into an untrusted run is inverting exactly the protection that exists.

:::keypoints
- Secrets are write-only: `gh secret list` shows names and update times, never values.
- A fork's `pull_request` run gets no secrets and a read-only token. That is a feature.
- Masking replaces exact matches only — base64 or any other transformation defeats it entirely.
- `pull_request_target` holds your secrets and a write token, so it must never run contributed code.
- Set `permissions:` explicitly, per job, starting from `contents: read`.
- OIDC removes the stored cloud key altogether; it needs `id-token: write`.
:::
