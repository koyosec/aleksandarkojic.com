---
title: Example Box
difficulty: Easy
os: Linux
retired: 2026-01-10
techniques:
  - Example technique
  - Another technique
summary: A made-up machine that shows how a writeup looks. It is used only by the tests.
draft: true
---

This machine does not exist. The file exists so the tests have a writeup to open.

## Enumeration

Start with a port scan and write down what answers.

### Port scan

```bash
nmap -sC -sV -oN scan.txt TARGET_IP
```

### Web server

The site runs on a made-up framework. This command is long on purpose, to test
that only the code block scrolls on a phone:

```bash
ffuf -u http://TARGET_IP/FUZZ -w /usr/share/wordlists/example/a-very-long-wordlist-name.txt -e .php,.txt,.html,.bak -mc 200,204,301,302,307,401,403 -fs 1234 -t 40 -o results-from-the-first-scan.json -of json -v
```

| Path | Status | Size | Content type | What it looked like | Worth another look |
| --- | --- | --- | --- | --- | --- |
| `/example-administration-panel` | 302 | 1234 | text/html | A login page | Yes, default credentials |
| `/example-backup-directory` | 403 | 567 | text/html | Forbidden | Yes, after getting a session |

## Foothold

A made-up bug gives a shell as `www-data`.

```python
import sys

name = sys.argv[1]
print(f"hello {name}")
```

## Privilege escalation

A made-up mistake in a script gives root.
