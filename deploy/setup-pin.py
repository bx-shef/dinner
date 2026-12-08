#!/usr/bin/env python3
"""Initialize the family PIN verifier in the host's .env."""
import fcntl
import getpass
import hashlib
import os
from pathlib import Path
import re
import secrets

os.umask(0o077)
path = Path(__file__).resolve().parents[1] / ".env"
if not path.exists():
    with path.open("x") as file:
        file.write(path.with_name(".env.example").read_text())
os.chmod(path, 0o600)
with path.open("r+") as file:
    fcntl.flock(file, fcntl.LOCK_EX)
    lines = file.read().splitlines()
    entries = [line for line in lines if re.match(r"^\s*DINNER_PIN_HASH\s*=", line)]
    if entries:
        if len(entries) == 1 and re.fullmatch(r"DINNER_PIN_HASH=[0-9a-f]{32}:[0-9a-f]{64}", entries[0]):
            raise SystemExit(0)
        raise SystemExit("Проверьте строку DINNER_PIN_HASH в .env")
    pin = getpass.getpass("Семейный PIN (4 цифры): ")
    if not re.fullmatch(r"[0-9]{4}", pin) or pin != getpass.getpass("Повторите PIN: "):
        raise SystemExit("PIN должен состоять из четырёх цифр и совпадать при повторном вводе.")
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(pin.encode(), salt=salt, n=16384, r=8, p=1, dklen=32)
    file.write(f"\nDINNER_PIN_HASH={salt.hex()}:{digest.hex()}\n")
