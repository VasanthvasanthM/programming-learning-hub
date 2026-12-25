---
title: SSH and keys — commands with examples
description: Make a key with ssh-keygen, copy it to a server, log in without a password, and fix the permission error that stops SSH working.
kind: lesson
track: devops
block: A · Linux and networking
order: 3
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: SSH logs you into a remote machine over an encrypted connection. Make a key pair with ssh-keygen, copy the public half to the server with ssh-copy-id, and keep the private half secret at permission 600. The server never sees your private key, which is why keys are safer than passwords.
faq:
  - question: Which file do I give to the server?
    answer: The one ending in .pub, which is the public half. The file without .pub is your private key and must never be copied anywhere or pasted into a chat. Giving away the wrong one is the single most common SSH mistake.
  - question: Why does SSH refuse to use my key?
    answer: Almost always file permissions. SSH ignores a private key that other users can read. Run chmod 600 on the key and chmod 700 on the .ssh directory, then try again.
  - question: What is the fingerprint it asks me to confirm?
    answer: A short hash of the server's own key. Confirming it the first time stores it, so if the server key ever changes SSH warns you loudly. That warning is how you find out you are talking to a different machine.
  - question: Should I set a passphrase on my key?
    answer: Yes for a key on a laptop, because the file alone is then useless to a thief. Add it to ssh-agent once per session so you are not typing it constantly. Keys used by automation normally have no passphrase and are locked down by permissions instead.
---

SSH gives you a shell on another machine over an encrypted connection. You can
log in with a password, but almost nobody does: keys are both safer and less
work once set up.

On this page you will learn how to:

- make a key pair and install the public half on a server
- log in, run one remote command, and copy files
- shorten a long connection to a nickname with `~/.ssh/config`
- fix the permission error that makes a working key look broken

:::syntax
```bash
ssh-keygen -t ed25519 -C "<label>"     # make the pair
ssh-copy-id <user>@<host>              # install the public half
ssh <user>@<host> '<command>'          # run one command and return
```

`ssh-keygen` runs once per machine, `ssh-copy-id` once per server.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `ssh user@host` | Log in to a remote machine |
| `ssh-keygen -t ed25519` | Create a new key pair |
| `ssh-copy-id user@host` | Install your public key on the server |
| `ssh-add <key>` | Unlock a key once, so you stop typing the passphrase |
| `scp <file> user@host:<path>` | Copy a file to or from a server |
| `ssh -T git@github.com` | Test that a key works, without opening a shell |

## How a key pair works

One key, two halves, and only one of them ever leaves your machine.

```text
   ~/.ssh/id_ed25519          the PRIVATE half  -- never leaves your machine
   ~/.ssh/id_ed25519.pub      the PUBLIC half   -- copy this to the server

   logging in:
     server: "prove you hold the private key for this public key"
     you:    sign a challenge with the private key
     server: checks the signature against the public key it already has

   the private key is never sent. Not even once, not even encrypted.
```

That last line is the whole security argument. A password is sent to the
server, so a compromised server learns it. A private key is not, so it cannot
be stolen from the other end.

## ssh-keygen — make a key

**What it does.** Creates the pair of files. Run it once per machine, not once
per server.

```bash
$ ssh-keygen -t ed25519 -C "ada@laptop"
Generating public/private ed25519 key pair.
Enter file in which to save the key (/home/ada/.ssh/id_ed25519):
Enter passphrase (empty for no passphrase):
Enter same passphrase again:
Your identification has been saved in /home/ada/.ssh/id_ed25519
Your public key has been saved in /home/ada/.ssh/id_ed25519.pub
The key fingerprint is:
SHA256:4Dt0lF2xQaJ9mB7vK1pZcR8yWnE3sXuT6gHdAoYi5Lk ada@laptop
```

Two files now exist:

```bash
$ ls -l ~/.ssh/
total 8
-rw------- 1 ada ada  411 Mar  1 09:00 id_ed25519
-rw-r--r-- 1 ada ada   98 Mar  1 09:00 id_ed25519.pub
$ cat ~/.ssh/id_ed25519.pub
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKs2rJ8qWvNpY4dQ1mXoB7tZc9FgHe3LuRxTaVnEi5Kd ada@laptop
```

:::warning
Note the permissions `ssh-keygen` chose: `600` for the private key, `644` for
the public one. That is not decoration — SSH enforces it, as you will see
below.
:::

| Option | What it does |
| --- | --- |
| `-t ed25519` | The key type to use today: short, fast, strong |
| `-C "comment"` | A label, usually which machine it belongs to |
| `-f <path>` | Write to a specific filename |

:::tip
Which type? `ed25519`. Use `-t rsa -b 4096` only if you must talk to something
old that does not support it.
:::

## ssh-copy-id — install the public key

**What it does.** Appends your public key to `~/.ssh/authorized_keys` on the
server, with the right permissions. Doing it by hand is where mistakes happen.

```bash
$ ssh-copy-id ada@shop-server
/usr/bin/ssh-copy-id: INFO: attempting to log in with the new key(s)
ada@shop-server's password:

Number of key(s) added: 1

Now try logging into the machine, with:   "ssh 'ada@shop-server'"
and check to make sure that only the key(s) you wanted were added.
```

You type the password once, and then never again:

```bash
$ ssh ada@shop-server
Welcome to Ubuntu 24.04.1 LTS
Last login: Sun Mar  1 09:00:12 2026 from 203.0.113.41
ada@shop-server:~$
```

## ssh — log in and run things

**What it does.** Opens a shell, or runs a single command and returns.

```bash
$ ssh ada@shop-server
ada@shop-server:~$ exit
logout
Connection to shop-server closed.
```

Running one command without opening a shell is often what you actually want,
especially in scripts:

```bash
$ ssh ada@shop-server 'systemctl is-active nginx'
active
$ ssh ada@shop-server 'df -h /' | tail -1
/dev/vda1       39G   12G   26G  32% /
```

The first time you connect to any machine, SSH asks you to confirm its
identity:

```bash
$ ssh ada@shop-server
The authenticity of host 'shop-server (203.0.113.10)' can't be established.
ED25519 key fingerprint is SHA256:yTs1pQvN8xRk3BdHm7LaZcWu2EoFgX9iJrAy6KnVTt4.
This key is not known by any other names.
Are you sure you want to continue connecting (yes/no/[fingerprint])? yes
Warning: Permanently added 'shop-server' (ED25519) to the list of known hosts.
```

:::note
That fingerprint is the *server's* key, not yours. Saying yes records it in
`~/.ssh/known_hosts`, so if it ever changes you get warned — which is how you
find out you are talking to a different machine than you think.
:::

## Save typing with a config file

**What it does.** `~/.ssh/config` stores per-host settings, so you type a
nickname instead of a long command.

```bash
$ cat ~/.ssh/config
Host shop
    HostName 203.0.113.10
    User ada
    IdentityFile ~/.ssh/id_ed25519

Host *
    ServerAliveInterval 60
$ ssh shop
ada@shop-server:~$
```

`ssh shop` now means the whole thing. `ServerAliveInterval 60` under `Host *`
sends a keepalive every minute, which stops idle sessions being dropped by a
router — a small setting that removes a daily annoyance.

## Why it works — SSH refuses keys other people can read

The commonest SSH failure is not cryptographic. It is permissions:

```bash
$ ssh shop
@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @
@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
Permissions 0644 for '/home/ada/.ssh/id_ed25519' are too open.
It is required that your private key files are NOT accessible by others.
This private key will be ignored.
ada@shop-server's password:
```

SSH checked the mode, saw that other accounts on the machine could read the
key, and refused to use it — then quietly fell back to asking for a password.

| Symptom | What it usually is | Where to look |
| --- | --- | --- |
| Password prompt, no warning | The server has no matching public key | `~/.ssh/authorized_keys` **on the server** |
| "UNPROTECTED PRIVATE KEY FILE" | Local mode too open | `chmod 600` the private key |
| "Host key verification failed" | The server's key changed | `~/.ssh/known_hosts`, and find out why |
| "Permission denied (publickey)" | The server accepts keys only, and yours is not installed | `ssh-copy-id`, or the server's `/var/log/auth.log` |

That silent fallback to a password is why the real cause is easy to miss.

The rule is not the same for every file, which is the part worth knowing:

```python
# SSH does not apply one rule to everything. A private key must not be
# READABLE by anyone else; the other files only must not be WRITABLE by
# anyone else, because changing them is what would let someone in.
CHECKS = {
    #                   rule          recommended
    ".ssh":            ("no-write",   0o700),
    "id_ed25519":      ("no-read",    0o600),   # the secret itself
    "id_ed25519.pub":  ("none",       0o644),   # safe for anyone to read
    "authorized_keys": ("no-write",   0o600),   # who may log in
    "config":          ("no-write",   0o600),
}

# What was actually found on this machine.
found = {
    ".ssh":            0o700,
    "id_ed25519":      0o644,
    "id_ed25519.pub":  0o644,
    "authorized_keys": 0o600,
    "config":          0o644,
}

print(f"{'file':17} {'mode':>4}   verdict")
print("-" * 62)
for name, (rule, recommended) in CHECKS.items():
    mode = found[name]
    group_other = mode & 0o077                 # the last two digits

    if rule == "no-read" and group_other:
        verdict = f"REFUSED -- chmod {recommended:o} {name}"
    elif rule == "no-write" and group_other & 0o022:
        verdict = f"REFUSED -- chmod {recommended:o} {name}"
    else:
        verdict = "accepted"

    print(f"{name:17} {mode:04o}   {verdict}")
```

```output
file              mode   verdict
--------------------------------------------------------------
.ssh              0700   accepted
id_ed25519        0644   REFUSED -- chmod 600 id_ed25519
id_ed25519.pub    0644   accepted
authorized_keys   0600   accepted
config            0644   accepted
```

Two useful details fall out of that. The private key at `644` is refused,
because other accounts can **read** the secret. The `config` file is also at
`644` and is accepted, because SSH only objects if others can **write** to it —
a readable config gives nothing away, while a writable one would let somebody
redirect your connections. Knowing which mismatch matters saves you chasing the
wrong file.

The fix is always the same two commands:

```bash
$ chmod 700 ~/.ssh
$ chmod 600 ~/.ssh/id_ed25519
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Copying the private key instead of the `.pub` | The secret is now on a server, in a chat or in a CI variable | Generate a fresh pair and remove the old public key from every `authorized_keys` it reached |
| Permissions too open on the key | SSH ignores the key and asks for a password, so the key looks broken | `chmod 700 ~/.ssh && chmod 600 ~/.ssh/id_ed25519` |
| One key shared across a team | Somebody leaves and the key must be rotated everywhere | One key per person or per machine |
| Accepting a changed host key without thinking | You may be talking to a different machine entirely | Confirm the server really was rebuilt before touching `known_hosts` |
| `-o StrictHostKeyChecking=no` in a script | Silences the one check that detects an impostor | Pin the expected host key instead |

## Practice

You added your key to a new server, but logging in still asks for a password.
`ssh -v shop` prints:

```text
debug1: Offering public key: /home/ada/.ssh/id_ed25519 ED25519 SHA256:4Dt0lF2x...
debug1: Authentications that can continue: publickey,password
debug1: Trying private key: /home/ada/.ssh/id_rsa
debug1: Next authentication method: password
```

What does that tell you, and where is the problem?

The key was **offered** and the server moved on to the next method, so your
local permissions are fine — otherwise SSH would have refused to offer it at
all. The server simply does not recognise it.

So the problem is on the server, in `~/.ssh/authorized_keys`: either the key was
never appended, or the file or directory has permissions the server rejects.
SSH on the server is as strict as it is locally, and the fix is the same pair
of commands run there: `chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys`.
The server's own log, `/var/log/auth.log`, states the reason outright.

:::keypoints
- A key pair is two halves: the private one never leaves your machine, not even encrypted.
- `ed25519` is the type to use; `-t rsa -b 4096` only for something old.
- `ssh-copy-id` installs the **`.pub`** half with the right permissions — do not paste it by hand.
- SSH silently ignores a private key others can read, then falls back to a password prompt.
- A private key must not be readable by others (`600`); `config` and `authorized_keys` must not be **writable** by them.
- `~/.ssh/config` turns a long command into a nickname and fixes dropped idle sessions.
:::
