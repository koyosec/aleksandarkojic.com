---
title: Poison
difficulty: Medium
os: Other
retired: 2018-09-08
techniques:
  - Local File Inclusion (LFI)
  - Config and log path enumeration
  - Layered Base64 decoding
  - Password reuse
  - SSH port forwarding (tunneling)
  - VNC auth via password file
summary: An exposed include() script gives LFI, a password backup decodes to SSH creds for charix, and an SSH-tunnelled VNC session running as root hands over the box.
---

Solved in December 2026, in Guided Mode. The machine runs FreeBSD 11.1-RELEASE (amd64), which matters more than it looks: many binaries you reflexively reach for on Linux (`python3`, `unzip` behaviour, VNC clients) aren’t where or what you expect.

> **TL;DR:** A test harness for `.php` scripts leaves an `include()`-based page exposed, which is a textbook Local File Inclusion. The same web root hands out a `pwdbackup.txt` whose contents are Base64 wrapped 13 times; peeling it gives `charix`’s SSH password. Privilege escalation is pure credential + tunnel work: a `secret.zip` in `charix`’s home opens with the *same* password (reuse), inside is a VNC password file, and a VNC server is bound to localhost only. Forward that port over SSH, point `vncviewer` at it with the password file, and the desktop that opens turns out to be **root**’s. No memory-corruption exploit anywhere; the whole box is enumeration + chaining.

---

## 1. Enumeration

```bash
# all ports, fast
sudo nmap -p- --min-rate 1000 -oN allports.txt TARGET_IP
# service + default scripts on what's open
sudo nmap -sC -sV -p 22,80 TARGET_IP
```

Only **two** ports answer:

- **22/tcp**: OpenSSH
- **80/tcp**: Apache httpd

That short list is itself information. With no database port, no extra services, and SSH that I can’t touch without creds, the entire foothold has to come through **port 80**. So the question isn’t “which service do I attack?” (it’s already decided), it’s “what does this one web app let me do?”. Keep port 22 in mind though: an open SSH with no creds now is often the *exit door* once the web app leaks a password.

---

## 2. Web enumeration

The index page is a small harness titled *“Temporary website to test local .php scripts”* with a `Scriptname:` field and a list of suggested scripts: `ini.php`, `info.php`, `listfiles.php`, `phpinfo.php`.

A form that takes a **script name** and runs it is a loud hint on its own: something on the server side is taking my input and **including** it. Before touching the form I walked the named scripts:

- `info.php` → `FreeBSD Poison 11.1-RELEASE ... amd64`. Confirms the OS and, with it, the whole filesystem layout I’ll be guessing paths against later.
- `phpinfo.php` → full PHP config. The line I actually cared about:

```plaintext
Configuration File (php.ini) Path    /usr/local/etc
```

That one line tells me this is a **FreeBSD ports layout**: config lives under `/usr/local/etc/`, not `/etc/` like Debian. I’ll lean on that deduction twice later.

- `listfiles.php` → a directory listing of the web root:

```plaintext
Array ( [0] => . [1] => .. [2] => browse.php [3] => index.php [4] => info.php
        [5] => ini.php [6] => listfiles.php [7] => phpinfo.php [8] => pwdbackup.txt )
```

Two files here weren’t advertised on the index page: **`browse.php`** and **`pwdbackup.txt`**.

### Spotting the vulnerable script

`browse.php` with no parameters throws:

```plaintext
Warning: include(): Filename cannot be empty in /usr/local/www/apache24/data/browse.php on line 2
Warning: include(): Failed opening '' for inclusion (include_path='.:/usr/local/www/apache24/data') ...
```

This is the one that matters, and it’s worth being precise about *why*, because I first confused it with `listfiles.php`:

- `listfiles.php` **lists** files (it’s `scandir()`-style output). It reads a directory; it doesn’t include anything.
- `browse.php` literally calls `include()` and complains that I didn’t give it a filename.

“A script that *includes* other files” is `browse.php`. An empty-filename `include()` warning is the single clearest tell for **Local File Inclusion**: the script is going to `include()` whatever I hand it.

`feroxbuster` with a couple of wordlists added nothing useful, which is the right lesson here. When content discovery is quiet, stop brute-forcing and look harder at what you already have. Everything I needed was in the file listing.

---

## 3. Foothold: LFI + password backup → SSH as charix

### Finding the parameter

`browse.php` wants a filename, but *in which parameter*? Rather than guess names, I used the app against itself: the index form submits to the include page, so entering a script name and watching the resulting URL reveals the parameter. It’s `file`:

```plaintext
http://TARGET_IP/browse.php?file=/usr/local/etc/php.ini
```

That returns the real contents of `php.ini`, proof the include takes an **absolute path anywhere on disk**, not just web-root files. That’s full LFI.

### Reading the box through the include

Two reads mattered.

**The Apache config**, to find where logs live. I didn’t guess the path, I deduced it from `phpinfo`: `php.ini` sat in `/usr/local/etc/`, so on a FreeBSD ports layout the Apache config is `/usr/local/etc/apache24/httpd.conf`. Reading it and searching for `CustomLog`:

```plaintext
browse.php?file=/usr/local/etc/apache24/httpd.conf   # -> CustomLog "/var/log/httpd-access.log"
```

Access log at `/var/log/httpd-access.log`. That’s a **log-poisoning** foothold in waiting: the access log records the `User-Agent`, which I control, so I could inject PHP into it and `include()` the log for RCE. I kept that in my back pocket (see the note at the end) and looked for something cleaner first.

**`/etc/passwd`**, to enumerate users properly instead of guessing:

```plaintext
browse.php?file=/etc/passwd
```

Among the system accounts (`root`, `www`, `nobody`, …) exactly one is a real login user with a home and a shell: **`charix`**. This is the systematic way to answer “who do I log in as?”: read `passwd`, don’t infer. (The decoded password below also happens to start with “Charix”, which is a nice confirmation, but the password should never be the thing that *tells* you the username. The passwd file should.)

### The password backup

`pwdbackup.txt` is the gift:

```plaintext
This password is secure, it's encoded atleast 13 times.. what could go wrong really..

Vm0wd2QyUXlVWGxWV0d4WFlURndVRlpzWkZOalJsWjBUVlpPV0ZKc2JETlhhMk0xVmpKS1IySkVU...
```

The trailing `=` and the `[A-Za-z0-9+/]`-only character set mark it as **Base64**, and “encoded atleast 13 times” tells me it’s Base64 *wrapped in Base64*, repeatedly. Each decode yields another Base64 blob; when the output stops looking like Base64, I’ve hit the real string.

No special tool needed (and `ciphey` is a dead project anyway; its successor is `ares`, but even that’s overkill). A short loop does it:

```bash
v=$(cat blob.txt); for i in $(seq 13); do v=$(echo "$v" | base64 -d); done; echo "$v"
# -> charix's SSH password
```

### Logging in

Port 22 was the exit door all along:

```bash
ssh charix@TARGET_IP
# password: the decoded string above
```

→ **User shell as `charix`.** `user.txt` is in the home directory.

---

## 4. Privilege escalation: SSH tunnel → VNC

`charix`’s home has two interesting files:

```bash
charix@Poison:~ $ ls
secret.zip   user.txt
```

### Password reuse beats a cracking dead-end

`secret.zip` is encrypted. The reflex is `zip2john secret.zip > hash.txt` then `john --wordlist=rockyou.txt`, and that reflex would have cost me hours. The charix password (`Charix!…` with symbols and mixed case) is far too complex to sit in `rockyou`; John would churn and find nothing.

The right first move is **credential reuse**: same user, same box, try the password I already have. I copied `secret.zip` to my own machine before opening it:

```bash
scp charix@TARGET_IP:secret.zip .
unzip secret.zip   # password: charix's password -> extracts: secret
```

It works. `secret` is a short binary blob. `file`/`cat` show gibberish, which is exactly what a **VNC password file** looks like (VNC stores its password in a small obfuscated binary file, not plaintext).

### The service that nmap never saw

I didn’t find the VNC server on my own. Guided Mode pointed me at it before I had looked around the box for myself. Next time I would first check what is listening locally, for example with `sockstat -4 -l` on FreeBSD.

VNC display `:1` is TCP **5901**, and my external nmap never reported it. That’s because the VNC server is bound to **127.0.0.1** on the box itself; it only listens on localhost, so it’s invisible from outside and unreachable directly from my attacker host.

So the lead is a VNC server reachable only from the box’s own localhost, and I’m holding its password file. I didn’t know yet which user it runs as. I just need to *get to* that localhost port.

### SSH local port forwarding

A **local forward** opens a port on *my* machine and pipes it, through the existing SSH connection, to a destination resolved **from the server’s point of view**:

```bash
ssh -L 5901:localhost:5901 charix@TARGET_IP
#      │     │        │
#      │     │        └─ port on the destination
#      │     └────────── destination host, as seen FROM the server -> the box itself
#      └──────────────── port opened on MY machine
```

The `localhost` in `-L` is resolved **server-side**, so it means *Poison’s own* localhost, exactly where the VNC server is hiding. Leave that SSH session open; the tunnel lives as long as it does.

### Attaching the desktop

In a second terminal, point the VNC client at my end of the tunnel and authenticate with the password file (`-passwd` takes a file, not a typed string):

```bash
vncviewer -passwd secret localhost:5901
```

Only once I was in and had read `root.txt` in root’s home did it turn out that this is a **root** session.

→ **Root.**

> **The path I didn’t take.** HTB’s own synopsis bills Poison as *“log poisoning and port forwarding/tunneling.”* Log poisoning via `/var/log/httpd-access.log` (inject PHP into the `User-Agent`, then `include()` the log through the same LFI) is a perfectly good RCE route and clearly part of the designed path. But the exposed `pwdbackup.txt` gives SSH directly, which is cleaner and faster, so log poisoning became my fallback rather than my route. The *tunneling* half is unavoidable either way; there’s no reaching that root VNC without it.

---

## 5. How I would fix it

- **Never pass user input straight to `include()`.** If the page has to load scripts by name, accept only names from a fixed list.
- **Keep credentials out of the web root.** Base64 is an encoding, not encryption, so 13 layers of it protect nothing.
- **Use a different password for every account and file.** Here one password opened both SSH and `secret.zip`.
- **Don’t run the VNC desktop as root.** Binding it to localhost keeps it off the network, but anyone with an SSH login can forward the port. Run it as a normal user, and only while it’s needed.

---

## What I learned

- **An `include()` warning is the LFI tell.** Don’t confuse a script that *lists* files with one that *includes* them: only the second is the bug.
- **Deduce paths, don’t brute them.** One line of `phpinfo` gave away the whole FreeBSD ports layout. And once you have LFI, `/etc/passwd` is how you learn the username, not the password.
- **Reuse before you crack.** Trying the credential you already hold on the next locked thing (a zip, another service) is faster and more realistic than firing up John. Reach for the wordlist only after reuse fails.
- **localhost-only services hide from nmap on purpose.** A port that isn’t in your external scan may still be listening on the box’s own loopback, and SSH local forwarding (`-L`) is how you reach it.
- **Biggest takeaway:** root came from stitching together weak links (an exposed password backup, a reused password, and a service left listening on loopback), which is what most real access actually looks like.

---

*Flags omitted: public writeup of a retired machine.*
