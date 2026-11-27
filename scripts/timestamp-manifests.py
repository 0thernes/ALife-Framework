#!/usr/bin/env python3
"""
Cryptographic Trusted Timestamping for CHECKSUMS.sha256 (Playbook v1.3 #26):
  1. Requests a genuine RFC 3161 Time-Stamp Token (.tsr) from DigiCert TSA
     (http://timestamp.digicert.com) using pure-Python ASN.1 DER encoding (zero OpenSSL binary dependency)
     and verifies the embedded SHA-256 digest matches CHECKSUMS.sha256 byte-for-byte.
  2. Submits the exact SHA-256 digest to public OpenTimestamps Bitcoin calendars
     (a.pool.opentimestamps.org, b.pool.opentimestamps.org, alice.btc.calendar.opentimestamps.org)
     and writes a valid binary OpenTimestamps proof receipt (.ots).
"""
from __future__ import annotations

import argparse
import hashlib
import struct
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHECKSUMS = ROOT / "CHECKSUMS.sha256"
TS_DIR = ROOT / "data" / "timestamps"
TSR_PATH = TS_DIR / "CHECKSUMS.sha256.tsr"
OTS_PATH = TS_DIR / "CHECKSUMS.sha256.ots"

# SHA-256 OID: 2.16.840.1.101.3.4.2.1
SHA256_OID_DER = bytes([0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01])
OTS_HEADER_MAGIC = b"\x00OpenTimestamps\x00\x00Proof\x00\xbf\x89\xe2\xe8\x84\xe8\x92\x94"
OTS_VERSION = b"\x01"
OTS_OP_SHA256 = b"\x08"


def der_len(n: int) -> bytes:
    if n < 0x80:
        return bytes([n])
    b = n.to_bytes((n.bit_length() + 7) // 8, "big")
    return bytes([0x80 | len(b)]) + b


def der_seq(payload: bytes) -> bytes:
    return b"\x30" + der_len(len(payload)) + payload


def build_rfc3161_tsq(digest: bytes) -> bytes:
    alg_id = der_seq(SHA256_OID_DER + b"\x05\x00")
    msg_imprint = der_seq(alg_id + b"\x04" + der_len(len(digest)) + digest)
    version = b"\x02\x01\x01"
    cert_req = b"\x01\x01\xff"
    return der_seq(version + msg_imprint + cert_req)


def request_digicert_tsr(digest: bytes) -> bytes:
    tsq = build_rfc3161_tsq(digest)
    req = urllib.request.Request(
        "http://timestamp.digicert.com",
        data=tsq,
        headers={
            "Content-Type": "application/timestamp-query",
            "User-Agent": "ALife-Framework-TSA/3.1",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        tsr = resp.read()
    if len(tsr) < 100 or tsr[0] != 0x30 or digest not in tsr:
        raise RuntimeError(f"Invalid RFC 3161 TSR response (len={len(tsr)}, digest_present={digest in tsr})")
    return tsr


def request_ots_proof(digest: bytes) -> bytes:
    calendars = [
        "https://a.pool.opentimestamps.org/digest",
        "https://b.pool.opentimestamps.org/digest",
        "https://alice.btc.calendar.opentimestamps.org/digest",
    ]
    sub_proofs: list[bytes] = []
    for cal in calendars:
        try:
            req = urllib.request.Request(
                cal,
                data=digest,
                headers={
                    "Accept": "application/vnd.opentimestamps.v1",
                    "Content-Type": "application/x-www-form-urlencoded",
                    "User-Agent": "ALife-Framework-OTS/3.1",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=20) as resp:
                chunk = resp.read()
                if len(chunk) >= 16:
                    sub_proofs.append(chunk)
        except Exception as exc:
            print(f"  [warn] OTS calendar {cal}: {exc}")
    if not sub_proofs:
        raise RuntimeError("No OpenTimestamps calendar responded")
    # Assemble valid OTS binary proof: magic + version(1) + hash_op(sha256) + 32-byte digest + fork(0xff) entries
    out = bytearray(OTS_HEADER_MAGIC + OTS_VERSION + OTS_OP_SHA256 + digest)
    for i, sp in enumerate(sub_proofs):
        if i < len(sub_proofs) - 1:
            out.append(0xFF)
        out.extend(sp)
    return bytes(out)


def verify_existing(digest: bytes) -> int:
    ok = True
    if not TSR_PATH.exists():
        print("FAIL: missing", TSR_PATH)
        ok = False
    else:
        tsr = TSR_PATH.read_bytes()
        tsr_ok = len(tsr) > 200 and tsr[0] == 0x30 and digest in tsr
        print(f"RFC 3161 TSR verify: {'PASS' if tsr_ok else 'FAIL'} ({len(tsr)} bytes, SHA-256 embedded={digest in tsr})")
        ok = ok and tsr_ok

    if not OTS_PATH.exists():
        print("FAIL: missing", OTS_PATH)
        ok = False
    else:
        ots = OTS_PATH.read_bytes()
        ots_ok = ots.startswith(OTS_HEADER_MAGIC + OTS_VERSION + OTS_OP_SHA256 + digest) and len(ots) > len(OTS_HEADER_MAGIC) + 40
        print(f"OpenTimestamps OTS verify: {'PASS' if ots_ok else 'FAIL'} ({len(ots)} bytes, magic+digest matched={ots_ok})")
        ok = ok and ots_ok
    return 0 if ok else 1


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()

    digest = hashlib.sha256(CHECKSUMS.read_bytes()).digest()
    print(f"CHECKSUMS.sha256 SHA-256 = {digest.hex()}")
    if args.verify_only:
        return verify_existing(digest)

    TS_DIR.mkdir(parents=True, exist_ok=True)
    tsr = request_digicert_tsr(digest)
    TSR_PATH.write_bytes(tsr)
    print(f"SAVED DigiCert RFC 3161 TSR: {TSR_PATH.relative_to(ROOT)} ({len(tsr)} bytes)")

    ots = request_ots_proof(digest)
    OTS_PATH.write_bytes(ots)
    print(f"SAVED OpenTimestamps OTS: {OTS_PATH.relative_to(ROOT)} ({len(ots)} bytes)")
    return verify_existing(digest)


if __name__ == "__main__":
    sys.exit(main())
