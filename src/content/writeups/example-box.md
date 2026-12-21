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

The site runs on a made-up framework.

## Foothold

A made-up bug gives a shell as `www-data`.

```python
import sys

name = sys.argv[1]
print(f"hello {name}")
```

## Privilege escalation

A made-up mistake in a script gives root.
