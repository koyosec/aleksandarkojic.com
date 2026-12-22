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

Solved in December 2026, in Guided Mode. The machine runs an old Ubuntu, with OpenSSH 5.9 and Apache 2.2.22.

> **TL;DR:** An ancient Apache/OpenSSL stack (2012-era) is vulnerable to Heartbleed (CVE-2014-0160). Leaking server memory exposes a passphrase, while an open directory listing at `/dev/` hands out an encrypted SSH private key. Key + passphrase = SSH as `hype`. Privilege escalation is a gift: a root-owned `tmux` session is left running on a socket I can reach. Attach to it and I’m root. No single step is enough on its own; this box is about chaining them.

---

## 1. Enumeration

```bash
# all ports, fast
sudo nmap -p- --min-rate 10000 TARGET_IP
# service + default scripts on what's open
sudo nmap -sC -sV -p 22,80,443 TARGET_IP
```

- **22/tcp**: OpenSSH 5.9p1 (Ubuntu)
- **80/tcp**: Apache httpd 2.2.22 (Ubuntu)
- **443/tcp**: same Apache over SSL; cert `CN=valentine.htb`

The first thing that stands out isn’t a specific bug. It’s the **dates**. OpenSSH 5.9 and Apache 2.2.22 are both ~2012. When every service on a box is that old, the question stops being “is there a vuln?” and becomes “which known one?”. That mindset is what replaces the Guided-mode hint when you’re on your own: an old SSL service from that era → the first thing you reach for is the one with a logo and a name.

### Reading the vuln scan

```bash
nmap -sV -p 443 --script vuln -oN targeted_vuln_scan.txt TARGET_IP
```

The output of `--script vuln` is noisy, and learning to read it mattered more than the answer itself. There are two very different kinds of lines:

- **`vulners` lines**: `CVE-2014-0226 6.8 https://vulners.com/...`. These come from matching the version *banner* against a database. It’s a guess by version, not a test: high volume, low confidence.
- **Dedicated scripts**: `ssl-heartbleed`, `ssl-poodle`, etc. These actually *probe* the service and report a `State` and a disclosure date: low volume, high confidence.

So the lines that look *less* impressive (a couple of reference links, no CVSS score) are actually the *trustworthy* ones. Three of them are SSL bugs from 2014:

- **CVE-2014-0160 (Heartbleed)**: leaks server memory to anyone who can connect
- CVE-2014-0224 (CCS injection): needs an attacker in the middle of a connection
- CVE-2014-3566 (POODLE): also needs an attacker in the middle

Guided Mode narrowed it down for me: it asked for a 2014 information disclosure bug on port 443, and that is **Heartbleed**. The other two wouldn’t have helped anyway, because I’m not sitting between the server and a client.

---

## 2. Web enumeration

```bash
feroxbuster -u http://TARGET_IP/ -w /usr/share/seclists/Discovery/Web-Content/common.txt -t 500 -k -x txt
```

Barely anything comes back: an index page, an image, and `/dev/`. A bigger wordlist gave me nothing more, so I looked closer at what I already had. The scan did miss one thing: a decode page, which shows up later in the leaked memory.

The hit that matters is `/dev/`, and feroxbuster flags it itself:

```plaintext
http://TARGET_IP/dev/ => Directory listing
```

A **directory listing** means the folder has no index page, so the server just lists its contents. You can browse it directly, no brute-forcing filenames. Inside `/dev/`:

- `notes.txt`
- `hype_key`

---

## 3. Foothold: Heartbleed → encrypted SSH key

### Leaking the passphrase

Heartbleed in plain terms: the TLS “heartbeat” lets a client say *“send me back N bytes.”* Vulnerable OpenSSL never checks that you actually *sent* N bytes, so it replies with N bytes of whatever happened to be next in its memory, up to ~64 KB of data that was never meant to leave the server.

I first grabbed a public PoC with `searchsploit` (`32764.py`), but it’s Python 2 only (`print` statements, `.decode('hex')`), and modern Parrot ships only Python 3. The `2to3` converter is gone too. Rather than rewrite the exploit, I pivoted to Metasploit’s module, which doesn’t care about the Python version:

```plaintext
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

Buried in a mountain of scanner noise was one request that wasn’t like the others, a POST to a decode page carrying a parameter:

```plaintext
$text=aGVhcn...Cg==
```

The trailing `==` is the giveaway for Base64:

```bash
echo "aGVhcn...Cg==" | base64 -d
```

That decodes to the passphrase.

### Getting the key usable

`hype_key` from `/dev/` isn’t a normal key file. In the browser it’s one long hex string. `xxd` reverses that back to the real PEM:

```bash
curl -s http://TARGET_IP/dev/hype_key | xxd -r -p > hype_key
```

The result is an **encrypted** RSA key (`Proc-Type: 4,ENCRYPTED` / `AES-128-CBC`).

### Why the key alone isn’t enough

This is the concept that made the box click for me. There are **two separate secrets** doing **two separate jobs**:

- The **private key** authenticates you *to the server*. The server holds `hype`’s public key; whoever proves they hold the matching private key is let in. The key itself is never sent: SSH uses it to sign the proof.
- The **passphrase** is *not* sent to the server at all. The key file itself is encrypted; the passphrase only **decrypts it locally** so SSH can read it.

Analogy: the private key is the physical key to `hype`’s house (the server recognises it and opens the door). But that key was locked in a safe: the file is encrypted, and the passphrase is the safe’s combination. You open the safe on your own machine, take out the house key, then the house key opens the server door. The server never sees the combination.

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

## 4. Privilege escalation: tmux session hijack

Guided Mode asked which terminal multiplexer `hype` had used, so I looked in the shell history:

```bash
history
```

```plaintext
...
tmux -S /.devs/dev_sess
```

So there’s (or was) a `tmux` session on a custom socket. Who owns it?

```bash
ls -l /.devs/dev_sess
```

```plaintext
srw-rw---- 1 root hype 0 ... /.devs/dev_sess
```

The socket is owned by **root**, group **hype**, group read/write, and `id` confirms I’m in group `hype`. That’s the vulnerability in one line: a session running as **root** whose socket **I can reach**. `tmux` lets any process that can access the socket **attach** to the session, and you land in a shell as *whoever started it*. Root’s session → root shell. No exploit: I’m just joining a session that was left open.

```bash
tmux -S /.devs/dev_sess attach
```

**One thing bit me here and it is worth writing down:**

**Out of habit I typed `exit`** once I was root so I could play with `tmux` some more, which *terminated* the root session. To leave a `tmux` session without killing it you **detach** (`Ctrl-b` then `d`), not `exit`. Grab what you need first. A quick machine reset brought the session back, and after that the attach worked.

→ **Root.**

---

## 5. How I would fix it

- **Update OpenSSL, then replace the secrets.** The update closes Heartbleed, but the memory may already have leaked. The certificate’s private key and every password that passed through the server have to be changed too.
- **Keep private keys out of the web root.** That alone breaks the chain. Turning off directory listing (`Options -Indexes` in Apache) also helps, because a forgotten file is no longer on display.
- **Don’t leave a root session on a shared socket.** Close it when the work is done, and keep the socket readable and writable only by root.

---

## What I learned

- **Read `nmap --script vuln` critically.** Separate *confirmed* findings (dedicated scripts with a `State`) from *version-matched guesses* (`vulners` lines). The flashy CVSS-scored lines are often the less reliable ones.
- **Old versions are the hint.** When everything on a box is from ~2012, pivot straight to known CVEs.
- **Heartbleed = memory disclosure.** It’s random: run it a few times, and `strings` the loot instead of eyeballing a binary.
- `tmux` **socket hijack:** a root-owned session on a socket you can read and write is instant privesc, and **detach (`Ctrl-b d`), don’t `exit`**, or you kill the session you just stole.
- **Biggest takeaway:** real access often comes from chaining individually weak things (an exposed key file + a leaked passphrase), not from one magic exploit.

---

*Flags omitted: public writeup of a retired machine.*
