---
title: Credentials in Jenkins — withCredentials and masking
description: How Jenkins injects secrets, why double quotes put a password in your build log, and what the _USR and _PSW suffixes are actually doing.
kind: lesson
track: devops
block: H · Jenkins
order: 63
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Jenkins stores secrets centrally and injects them as environment variables for the steps that need them. Double-quoted Groovy strings interpolate the value into the command before the shell ever runs, which puts the literal secret in the log where masking cannot reliably remove it.
faq:
  - question: Why did my password appear in the build log?
    answer: A double-quoted Groovy string interpolated it into the command text, so the secret became part of the command Jenkins printed. Use single quotes and let the shell expand the variable instead.
  - question: What are the _USR and _PSW variables?
    answer: When you assign a username-and-password credential in an environment block, Jenkins creates three variables — the combined one, one ending in _USR for the username, and one ending in _PSW for the password. The combined one is username colon password.
  - question: Does Jenkins mask secrets in the log automatically?
    answer: It replaces exact occurrences of the secret value with asterisks. Anything that transforms the value first — base64, a hash, a substring, a URL encoding — no longer matches, so it passes through unmasked.
  - question: Should I use environment or withCredentials?
    answer: Use withCredentials to scope a secret to the few steps that need it. An environment block at pipeline level puts the secret in every step of every stage, which is a much larger surface than most pipelines need.
  - question: Can a pull request build read our credentials?
    answer: If the job is configured to build pull requests from forks and the pipeline comes from the branch being built, then someone can submit a Jenkinsfile that prints your secrets. Restrict which credentials that job can reach.
---

Builds need secrets: a registry password, a deploy key, an API token. Jenkins
stores them centrally so they are not in your repository, and injects them as
environment variables for the steps that need them.

The storage part is straightforward. The injection part has one behaviour that
leaks secrets into build logs, and it comes from Groovy rather than from Jenkins.

On this page you will learn how to:

- bind a secret with `withCredentials`, and pick the right binding type
- read the three variables `environment { X = credentials('id') }` creates
- see exactly how a double-quoted `sh` string puts a secret in the log
- recognise what log masking does not catch
- scope credentials so one team's job cannot reach another's secrets

:::syntax
```groovy
withCredentials([string(credentialsId: '<id>', variable: '<NAME>')]) {
  sh 'command --token "$<NAME>"'
}
```

Single quotes around the script. The shell expands it; Groovy never sees the value.
:::

## The pieces

| Piece | What it does |
| --- | --- |
| **Credentials store** | Where secrets live, scoped globally or per folder |
| `withCredentials([...]) { }` | Bind a secret to a variable for the enclosed steps |
| `environment { X = credentials('id') }` | Bind it for the whole pipeline or stage |
| `string(...)` | A token or single value |
| `usernamePassword(...)` | A username and a password together |
| `sshUserPrivateKey(...)` | A private key, written to a temporary file |
| `file(...)` | A whole file, written to a temporary path |

## `withCredentials` — the form to prefer

```groovy
        stage('Publish') {
            steps {
                withCredentials([usernamePassword(
                        credentialsId: 'registry-login',
                        usernameVariable: 'REG_USER',
                        passwordVariable: 'REG_PASS')]) {
                    sh '''
                        echo "$REG_PASS" | docker login registry.example.com \
                            -u "$REG_USER" --password-stdin
                        docker push shop-api:$BUILD_NUMBER
                    '''
                }
            }
        }
```

:::warning
Note the single quotes around the whole script. That is not a style choice — with
double quotes Groovy pastes the password into the command text, and Jenkins echoes
that command. The "Why it works" section measures it.
:::

| Binding | What you get |
| --- | --- |
| `string(credentialsId: 'id', variable: 'TOKEN')` | `$TOKEN` |
| `usernamePassword(credentialsId: 'id', usernameVariable: 'U', passwordVariable: 'P')` | `$U` and `$P` |
| `sshUserPrivateKey(credentialsId: 'id', keyFileVariable: 'KEY')` | `$KEY`, a path to a temporary key file |
| `file(credentialsId: 'id', variable: 'CONF')` | `$CONF`, a path to a temporary file |

:::note
`sshUserPrivateKey` and `file` give you a path, not the content. Jenkins writes the
secret to a temporary file, sets the variable to its path, and deletes it when the
block ends — so pass `-i "$KEY"` to the command that needs it.
:::

:::warning
`cat "$KEY"` defeats the whole design. The point of a file binding is that the
value never passes through a variable, a command line or a log.
:::

## `environment` — the convenient form

```groovy
    environment {
        REGISTRY = credentials('registry-login')
    }
```

One line, and Jenkins creates **three** variables:

| Variable | Value |
| --- | --- |
| `REGISTRY` | `username:password` |
| `REGISTRY_USR` | the username |
| `REGISTRY_PSW` | the password |

:::note
The `_USR` and `_PSW` suffixes are not documented anywhere you will look first, and
they are why this form confuses people: you wrote one name and three appeared.
:::

:::warning
Prefer `withCredentials` anyway. An `environment` block at pipeline level puts the
secret into every step of every stage, including the ones that have no business
seeing it. `withCredentials` scopes it to the steps that need it, which is a much
smaller surface when something goes wrong.
:::

## Why it works — and where the leak comes from

Jenkins masks secrets in the console log by replacing **exact occurrences** of the
secret value with asterisks. That works well, and it creates two false impressions:
that masking is a safety net, and that it understands what your secret is.

It does neither. Two things defeat it:

1. **Groovy interpolation happens before the shell runs.** A double-quoted string
   is assembled by Groovy into a finished command. Jenkins echoes that command, so
   the secret is in the log as part of the command text.
2. **Any transformation breaks the exact match.** Base64, a hash, a substring, URL
   encoding — the output no longer contains the secret string, so nothing is
   replaced.

Here is each form measured against the same password:

```python
# A realistic token shape: base64-ish, so it contains + / and =
secret = "pX7r+T2m/Q9v=Lk"

def groovy_single(template):
    """sh 'echo $PASS' -- Groovy passes the text through untouched."""
    return template                      # the shell expands $PASS later

def groovy_double(template):
    """sh "echo ${PASS}" -- Groovy substitutes the value NOW."""
    return template.replace("${PASS}", secret).replace("$PASS", secret)

def mask(line):
    """What Jenkins does to the log: replace exact occurrences."""
    return line.replace(secret, "****")

forms = [
    ("sh 'curl -H \"token: $PASS\"'",   groovy_single, "curl -H \"token: $PASS\""),
    ('sh "curl -H \'token: $PASS\'"',   groovy_double, "curl -H 'token: $PASS'"),
    ("sh 'echo $PASS | docker login'",  groovy_single, "echo $PASS | docker login"),
    ('sh "echo ${PASS} | docker login"', groovy_double, "echo ${PASS} | docker login"),
]

print("what Jenkins prints as the command it is about to run:")
print()
for written, expand, command in forms:
    printed = mask(expand(command))
    leaked = secret in expand(command)
    print(f"  written : {written}")
    print(f"  logged  : + {printed}")
    verdict = ("YES -- only masking stopped it" if leaked
               else "no -- the shell expands it later")
    print(f"  in cmd? : {verdict}")
    print()

# Now the second failure: masking only matches the exact string.
import base64, hashlib, urllib.parse

print("masking replaces exact occurrences only:")
transforms = [
    ("the value itself",  secret),
    ("base64 encoded",    base64.b64encode(secret.encode()).decode()),
    ("url encoded",       urllib.parse.quote(secret, safe="")),
    ("sha256 hashed",     hashlib.sha256(secret.encode()).hexdigest()[:24]),
    ("first 8 characters", secret[:8]),
]
for label, value in transforms:
    shown = mask(value)
    caught = shown != value
    print(f"  {label:19} {shown:38} {'masked' if caught else 'PASSES THROUGH'}")

print()
reversible = base64.b64decode(base64.b64encode(secret.encode())).decode() == secret
print(f"base64 is reversible: {reversible}")
print("so a base64 of a secret in a log IS the secret, and Jenkins")
print("does not recognise it.")
```

```output
what Jenkins prints as the command it is about to run:

  written : sh 'curl -H "token: $PASS"'
  logged  : + curl -H "token: $PASS"
  in cmd? : no -- the shell expands it later

  written : sh "curl -H 'token: $PASS'"
  logged  : + curl -H 'token: ****'
  in cmd? : YES -- only masking stopped it

  written : sh 'echo $PASS | docker login'
  logged  : + echo $PASS | docker login
  in cmd? : no -- the shell expands it later

  written : sh "echo ${PASS} | docker login"
  logged  : + echo **** | docker login
  in cmd? : YES -- only masking stopped it

masking replaces exact occurrences only:
  the value itself    ****                                   masked
  base64 encoded      cFg3citUMm0vUTl2PUxr                   PASSES THROUGH
  url encoded         pX7r%2BT2m%2FQ9v%3DLk                  PASSES THROUGH
  sha256 hashed       0528f482fe1357bdfbcebc07               PASSES THROUGH
  first 8 characters  pX7r+T2m                               PASSES THROUGH

base64 is reversible: True
so a base64 of a secret in a log IS the secret, and Jenkins
does not recognise it.
```

Look at the second and fourth forms. Writing `sh "..."` with double quotes means
Groovy builds the command string containing the real password, and *that string*
is what Jenkins echoes before running it. Masking does catch it here — the exact
value appears, so it is replaced — but you are now depending on masking instead of
never printing it.

:::warning
The transform table is where that dependency fails: four of its five rows pass
straight through. Base64 does not fire the mask, because the log no longer
contains the secret's characters — and base64 is reversible, so a reader of that
log has the password. URL encoding does the same thing, automatically, the moment
a token containing a `+` or a `/` goes into a URL. Which is most tokens.
:::

The rules that follow:

| Rule | Why |
| --- | --- |
| Single quotes in `sh` | The shell expands the variable, so Groovy never sees the value and cannot put it in a command string |
| Never print a transformed secret | No base64, no hash, no URL built around the token — the mask matches the exact value and nothing else |
| Treat masking as a last line of defence | It is a safety net for a mistake, not permission to make one |

## Checking what a build can see

```bash
$ java -jar jenkins-cli.jar -s "$JENKINS_URL" -auth bhargav:$TOKEN \
    list-credentials system::system::jenkins
Domain        (global)
Id                    Name
registry-login        bhargav/****** (container registry)
deploy-key            deploy@shop-api (SSH key)
sonar-token           Sonar analysis token
```

| Scope | Visible to |
| --- | --- |
| **Global** | Every job on the controller, including one somebody adds next month |
| **Folder** | Only jobs inside that folder |
| **Build-level binding** | Only the steps inside the `withCredentials` block |

:::tip
Folder scope is how you stop one team's pipeline from reaching another team's
secrets. It is a real boundary rather than a convention, and it costs nothing to
set up when the credential is first stored.
:::

## Real-world scenarios

**"Our deploy token is in the build log."**

A double-quoted `sh` string interpolated it into the command text. Switch to
single quotes so the shell does the expansion.

**"The log shows asterisks, so we are fine, right?"**

Only for the exact value. If any step base64-encodes, hashes, truncates or URL-
encodes the secret before printing, the mask does not fire — as measured above.

**"I set `environment { TOKEN = credentials('x') }` and `$TOKEN` is
`user:password`."**

That is the username-and-password form. Use `TOKEN_USR` and `TOKEN_PSW`, or
better, switch to `withCredentials` and name the two variables yourself.

**"A contractor's pull request could read our secrets."**

If the job builds pull requests from forks using the Jenkinsfile from the branch
being built, then yes — the submitted Jenkinsfile runs with that job's credential
access. Restrict which credentials that job can reach, and require approval before
building outside contributions.

**"The SSH key variable contains a path, not a key."**

That is correct. `sshUserPrivateKey` writes the key to a temporary file and gives
you the path, so pass `-i "$KEY"` to the command that needs it.

**"We rotated the secret and builds still use the old one."**

A running build captured the value when the block started. Nothing picks up a
rotation mid-build; the next build gets the new value.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Double quotes around an `sh` script containing a secret | Groovy builds the command with the real value in it, and Jenkins echoes that command | Single quotes, and let the shell expand `$VAR` |
| Trusting masking | It matches exact occurrences and nothing else | Never print the secret in any form |
| Printing a transformed secret | Base64, a hash, a substring or URL encoding all pass straight through the mask | Nothing derived from a secret goes to the log |
| Binding credentials at pipeline level | Every step of every stage sees them, including the ones that should not | `withCredentials` around the steps that need it |
| `cat` on a credential file | The content reaches the log, defeating the point of a file binding | Pass the path, as in `-i "$KEY"` |
| Global credentials for team-specific secrets | Every job on the controller can reach them, including next month's | Scope them to the team's folder |
| Secrets in build parameters | Parameter values are stored and shown in the build's own pages | Store them as credentials and bind them |
| `npm config set` or similar with a token | The secret is written into the workspace, which the next build reuses | A `file` binding Jenkins cleans up, or a temporary file you delete |
| Expecting a rotation to apply mid-build | The running build captured the old value when the block started | Nothing picks it up until the next build |

## Practice

A pipeline publishes a package and the token keeps appearing in the log. The
author has tried masking and it "sometimes works". Here is the step:

```groovy
    withCredentials([string(credentialsId: 'npm-token', variable: 'NPM_TOKEN')]) {
        sh "npm config set //registry.npmjs.org/:_authToken=${NPM_TOKEN}"
        sh "curl -s -H 'Authorization: Bearer ${NPM_TOKEN}' $AUDIT_URL"
    }
```

What is wrong, and why does masking help on one line and not the other?

**Both lines use double quotes, so Groovy interpolates the token into the command
before Jenkins ever echoes it.** The fix for both is the same — single quotes, and
let the shell expand `$NPM_TOKEN`:

```groovy
    sh 'npm config set //registry.npmjs.org/:_authToken=$NPM_TOKEN'
    sh 'curl -s -H "Authorization: Bearer $NPM_TOKEN" "$AUDIT_URL"'
```

**Masking "sometimes works" because of what happens after the command.** On the
first line the token appears verbatim, so the exact-match mask replaces it and the
log looks clean. On the second line `curl` may put the token into a URL or an
error message where it is URL-encoded — and as the measurement above shows, an
encoded secret no longer matches the stored value, so nothing is replaced.

**The deeper problem is the first `sh` line, though, and it survives the quoting
fix.** `npm config set` writes the token into `.npmrc` in the workspace, and the
workspace is reused by the next build of that job on that agent. The secret is
now sitting in a file on disk long after the build that needed it finished. Write
it to a temporary file you delete, or use `withCredentials` with a `file` binding
so Jenkins cleans it up for you. Quoting stops the secret reaching the log;
nothing but you stops it reaching the disk.

:::keypoints
- `withCredentials` scopes a secret to the steps that need it. An `environment` block at pipeline level hands it to every step.
- `environment { X = credentials('id') }` creates `X`, `X_USR` and `X_PSW` — one name in, three out.
- `sshUserPrivateKey` and `file` give you a **path** to a temporary file, not the content.
- Single quotes in `sh` let the shell expand the variable. Double quotes let Groovy paste the value into the command Jenkins echoes.
- Masking replaces exact occurrences only — base64, URL encoding, a hash or a substring all walk straight past it.
- Scope credentials to a folder, and keep them out of build parameters, which are stored and displayed.
:::
