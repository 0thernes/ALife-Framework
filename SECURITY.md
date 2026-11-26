# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `3.0.x` (`main`) | Yes |
| `< 3.0.0` | No |

## Reporting a Vulnerability

Please report security issues privately rather than opening a public issue:

- **GitHub Private Vulnerability Reporting:** Use the *Security -> Advisories -> Report a vulnerability* workflow on `https://github.com/0thernes/ALife-Framework`.
- **Direct Email:** `0_0@0thernes.art` (Alexander Stephen Donahue).

Please include reproduction steps, affected file paths, and runtime environment (`node -v`, OS). Expected initial acknowledgment for this solo independent research project is within 7 days.

## Scope & Security Posture

- **Offline-first, zero runtime network calls, zero telemetry, zero personal data collection.**
- **Zero `eval()` / `new Function()`**, strict COOP/COEP headers on the Vite development server, `#![no_std]` WebAssembly binary with `0` imports.
- See [docs/threat-model.md](docs/threat-model.md) for the STRIDE threat model and linked verification checks.
