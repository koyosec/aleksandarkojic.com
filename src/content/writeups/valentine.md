---
title: Valentine
difficulty: Easy
os: Linux
retired: 2018-07-28
techniques:
  - Heartbleed (CVE-2014-0160)
  - Directory listing
  - Encrypted SSH key
  - tmux session hijack
summary: Heartbleed leaks a passphrase, an open directory hands out an encrypted SSH key, and a forgotten tmux session gives root.
---

Solved in December 2026, in Guided Mode. The machine runs Ubuntu 12.04 with kernel 3.2.0-23.

> **TL;DR** — An ancient Apache/OpenSSL stack (2012-era) is vulnerable to Heartbleed (CVE-2014-0160). Leaking server memory exposes a passphrase, while a directory listing on the web root hands out an encrypted SSH private key. Key + passphrase = SSH as `hype`. Privilege escalation is a gift: a root-owned `tmux` session is left running on a socket I can reach — attach to it and I’m root. No single step is enough on its own; this box is about chaining them.

---

## 1. Enumeration

```bash
# all ports, fast
sudo nmap -p- --min-rate 10000 TARGET_IP
# service + default scripts on what's open
sudo nmap -sC -sV -p 22,80,443 TARGET_IP
```

- **22/tcp** — OpenSSH 5.9p1 (Debian, 2011)
- **80/tcp** — Apache httpd 2.2.22 (Ubuntu)
- **443/tcp** — same Apache over SSL; cert `CN=valentine.htb`

The first thing that stands out isn’t a specific bug — it’s the **dates**. OpenSSH 5.9 and Apache 2.2.22 are both ~2012. When every service on a box is that old, the question stops being “is there a vuln?” and becomes “which known one?”. That mindset is what replaces the Guided-mode hint when you’re on your own: an old SSL service from that era → the first thing you reach for is the one with a logo and a name.

### Reading the vuln scan

```bash
nmap -sV -p 443 --script vuln -oN vuln_443.txt TARGET_IP
```

The output of `--script vuln` is noisy, and learning to read it mattered more than the answer itself. There are two very different kinds of lines:

- **`vulners` lines** — `CVE-2014-0226 6.8 https://vulners.com/...`. These come from matching the version *banner* against a database. It’s a guess by version, not a test — high volume, low confidence.
- **Dedicated scripts** — `ssl-heartbleed`, `ssl-poodle`, etc. These actually *probe* the service and report a `State` and a disclosure date — low volume, high confidence.

So the lines that look *less* impressive (a couple of reference links, no CVSS score) are actually the *trustworthy* ones. Filtering to 2014 + SSL + “information disclosure”:

- **CVE-2014-0160 (Heartbleed)** — memory / information disclosure ←
- CVE-2014-0224 (CCS injection) — MITM, not disclosure
- CVE-2014-3566 (POODLE) — SSLv3 downgrade, not disclosure

The task asks for information disclosure → **CVE-2014-0160**.

---

## 2. Web enumeration

```bash
feroxbuster -u http://TARGET_IP/ -w .../common.txt -x txt -k
```

Barely anything comes back — an index page, an image, and `/dev/`. My first instinct was that the wordlist was too small, but that’s the wrong read: **Valentine is a deliberately minimal box.** A bigger wordlist only finds more if there’s more to find. Four hits *is* the whole site.

The one that matters is flagged by feroxbuster itself:

```
http://TARGET_IP/dev/ => Directory listing
```

A **directory listing** means the folder has no index page, so the server just lists its contents — you can browse it directly, no brute-forcing filenames. Inside `/dev/`:

- `notes.txt`
- `hype_key`

→ **Interesting folder:** `/dev`

---

## 3. Foothold — Heartbleed → encrypted SSH key

### Leaking the passphrase

Heartbleed in plain terms: the TLS “heartbeat” lets a client say *“send me back N bytes.”* Vulnerable OpenSSL never checks that you actually *sent* N bytes, so it replies with N bytes of whatever happened to be next in its memory — up to ~64 KB of data that was never meant to leave the server.

I first grabbed a public PoC with `searchsploit` (`32764.py`), but it’s Python 2 only (`print` statements, `.decode('hex')`), and modern Parrot ships only Python 3 — and the `2to3` converter is gone too. Rather than rewrite the exploit, I pivoted to Metasploit’s module, which doesn’t care about the Python version:

```
use auxiliary/scanner/ssl/openssl_heartbleed
set RHOSTS TARGET_IP
set ACTION DUMP
set VERBOSE true
run
```

Heartbleed returns *random* chunks of memory, so it’s worth running a few times. The loot is a binary file, so I pulled the readable parts out with `strings`:

```bash
strings ~/.msf4/loot/<dump>.bin
```

Buried in a mountain of scanner noise was one request that wasn’t like the others — a POST to a decode page carrying a parameter:

```
$text=aGVhcnRibGVlZGJlbGlldmV0aGVoeXBlCg==
```

The trailing `==` is the giveaway for Base64:

```bash
echo 'aGVhcnRibGVlZGJlbGlldmV0aGVoeXBlCg==' | base64 -d
# -> the passphrase
```

### Getting the key usable

`hype_key` from `/dev/` isn’t a normal key file — in the browser it’s one long hex string. `xxd` reverses that back to the real PEM:

```bash
curl -s http://TARGET_IP/dev/hype_key | xxd -r -p > hype_key
```

The result is an **encrypted** RSA key (`Proc-Type: 4,ENCRYPTED` / `AES-128-CBC`).

### Why the key alone isn’t enough (and why that’s the whole point)

This is the concept that made the box click for me. There are **two separate secrets** doing **two separate jobs**:

- The **private key** authenticates you *to the server*. The server holds `hype`’s public key; whoever presents the matching private key is let in. The key is never typed — SSH uses it automatically.
- The **passphrase** is *not* sent to the server at all. The key file itself is encrypted; the passphrase only **decrypts it locally** so SSH can read it.

Analogy: the private key is the physical key to `hype`’s house (the server recognises it and opens the door). But that key was locked in a safe — the file is encrypted — and the passphrase is the safe’s combination. You open the safe on your own machine, take out the house key, then the house key opens the server door. The server never sees the combination.

Why is that good design? Steal the key file on its own and it’s useless without the passphrase. This entire box is that idea turned into an attack: the **safe** (encrypted key) was left on the web in `/dev/`, and the **combination** (passphrase) was leaking out of memory via Heartbleed. Neither one gets a shell alone. Together they do.

### Logging in

```bash
chmod 600 hype_key   # SSH refuses a world-readable key
ssh -i hype_key -o PubkeyAcceptedKeyTypes=+ssh-rsa hype@TARGET_IP
# passphrase: the string leaked above
```

The `-o PubkeyAcceptedKeyTypes=+ssh-rsa` deserves a note. The first attempt failed with `sign_and_send_pubkey: no mutual signature supported`. The server is OpenSSH 5.9 and only knows the old RSA/SHA-1 signature; modern clients disable that by default because SHA-1 is broken, so the two couldn’t agree and SSH silently fell back to asking for a password I didn’t have. Re-enabling the legacy algorithm fixes it.

→ **User shell as `hype`.**

---

## 4. Privilege escalation — tmux session hijack

`hype`’s shell history is the lead:

```bash
history
# ...
# tmux -S /.devs/dev_sess
```

So there’s (or was) a `tmux` session on a custom socket. Who owns it?

```bash
ls -l /.devs/dev_sess
# srw-rw---- 1 root hype 0 ... /.devs/dev_sess
```

The socket is owned by **root**, group **hype**, group read/write — and `id` confirms I’m in group `hype`. That’s the vulnerability in one line: a session running as **root** whose socket **I can reach**. `tmux` lets any process that can access the socket **attach** to the session, and you land in a shell as *whoever started it*. Root’s session → root shell. No exploit — I’m just joining a session that was left open.

```bash
tmux -S /.devs/dev_sess attach
```

**One thing bit me here and it is worth writing down:**

**Out of habit I typed `exit`** once I was root so I could play with `tmux` some more — which *terminated* the root session. To leave a `tmux` session without killing it you **detach** (`Ctrl-b` then `d`), not `exit`. Grab what you need first. The session is created at boot, so a quick machine reset brought it back, after which the attach worked.

→ **Root.**

> Worth clocking: the kernel is 3.2.0-23, which is also vulnerable to DirtyCOW (CVE-2016-5195). The tmux hijack is cleaner and clearly the intended path, but a kernel exploit is a fallback if the session can’t be reached.

---

## What I learned

- **Read `nmap --script vuln` critically.** Separate *confirmed* findings (dedicated scripts with a `State`) from *version-matched guesses* (`vulners` lines). The flashy CVSS-scored lines are often the less reliable ones.
- **Old versions are the hint.** When everything on a box is from ~2012, pivot straight to known CVEs.
- **Heartbleed = memory disclosure.** It’s random — run it a few times, and `strings` the loot instead of eyeballing a binary.
- **Encrypted SSH keys carry two secrets.** The key authenticates to the server; the passphrase unlocks the key *locally* and never leaves your machine. One without the other gets you nowhere — which is exactly what made this box a *chain*.
- **Legacy SSH servers:** reach for `-o PubkeyAcceptedKeyTypes=+ssh-rsa` when you hit `no mutual signature supported`.
- `tmux` **socket hijack:** a root-owned session on a socket you can read and write is instant privesc — and **detach (`Ctrl-b d`), don’t `exit`**, or you kill the session you just stole.
- **Biggest takeaway:** real access often comes from chaining individually weak things (an exposed key file + a leaked passphrase), not from one magic exploit.

---

*Flags omitted — public writeup of a retired machine.*
