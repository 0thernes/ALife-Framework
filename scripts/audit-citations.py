#!/usr/bin/env python3
"""
Live & offline citation integrity and retraction auditor for paper/refs.bib (Playbook v1.3 #16).
Verifies every BibTeX reference against Crossref API (DOI + title similarity + retraction/update-to
checks), arXiv API, or direct HTTPS URL resolution, writing results/citation-audit.json.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
BIB_PATH = ROOT / "paper" / "refs.bib"
OUT_PATH = ROOT / "results" / "citation-audit.json"
USER_AGENT = "ALife-Framework-CitationAudit/3.1 (mailto:0_0@0thernes.art)"


def parse_bibtex(raw: str) -> list[dict[str, str]]:
    entries: list[dict[str, str]] = []
    chunks = re.split(r"(?=^@\w+\{)", raw, flags=re.M)
    for chunk in chunks:
        chunk = chunk.strip()
        if not chunk.startswith("@"):
            continue
        m_head = re.match(r"@(\w+)\{([^,\s]+)\s*,", chunk)
        if not m_head:
            continue
        entry: dict[str, str] = {"type": m_head.group(1), "key": m_head.group(2)}
        for field in ("title", "doi", "url", "howpublished", "year", "journal", "booktitle"):
            m_f = re.search(rf"^\s*{field}\s*=\s*\{{(.+)\}}\s*,?\s*$", chunk, flags=re.M | re.I)
            if m_f:
                val = m_f.group(1).strip()
                if field == "howpublished":
                    m_u = re.search(r"\\url\{([^}]+)\}", val)
                    if m_u:
                        val = m_u.group(1)
                entry[field] = val
        entries.append(entry)
    return entries


def normalize_words(text: str) -> set[str]:
    clean = re.sub(r"\\[a-zA-Z]+\s*|\{|\}|[^a-zA-Z0-9\s]", " ", text).lower()
    return {w for w in clean.split() if len(w) >= 3}


def jaccard_title(expected: str, observed: str) -> float:
    a, b = normalize_words(expected), normalize_words(observed)
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def fetch_json(url: str) -> dict[str, Any]:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_text(url: str) -> tuple[int, str]:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.status, resp.read(65536).decode("utf-8", errors="ignore")


def audit_entry_live(entry: dict[str, str]) -> dict[str, Any]:
    key = entry["key"]
    title = entry.get("title", "")
    doi = entry.get("doi", "").strip()
    url = entry.get("url", entry.get("howpublished", "")).strip()
    retracted = False
    resolved = False
    method = "none"
    observed_title = ""
    similarity = 0.0
    detail = ""

    if doi.startswith("10.48550/arXiv."):
        arxiv_id = doi.split("arXiv.", 1)[1]
        method = "arxiv-api"
        try:
            status, xml = fetch_text(f"https://export.arxiv.org/api/query?id_list={urllib.parse.quote(arxiv_id)}")
            titles = re.findall(r"<title>([\s\S]*?)</title>", xml)
            observed_title = re.sub(r"\s+", " ", titles[1]).strip() if len(titles) > 1 else ""
            similarity = jaccard_title(title, observed_title)
            resolved = status == 200 and similarity >= 0.5
            detail = f"HTTP {status}, arXiv:{arxiv_id}, jaccard={similarity:.2f}"
        except Exception as exc:
            detail = f"arXiv error: {exc}"
    elif doi:
        method = "crossref"
        try:
            data = fetch_json(f"https://api.crossref.org/works/{urllib.parse.quote(doi, safe='')}")
            msg = data.get("message", {})
            titles = msg.get("title", []) or []
            subtitles = msg.get("subtitle", []) or []
            observed_title = ": ".join([*(t for t in titles if t), *(s for s in subtitles if s)])
            similarity = jaccard_title(title, observed_title)
            updates = msg.get("update-to", []) or []
            relations = msg.get("relation", {}) or {}
            retracted = any("retract" in str(u.get("type", "")).lower() for u in updates) or "is-retracted-by" in relations
            resolved = bool(observed_title) and similarity >= 0.45 and not retracted
            detail = f"Crossref DOI OK, jaccard={similarity:.2f}, retracted={retracted}"
        except Exception as exc:
            detail = f"Crossref error: {exc}"
    elif url:
        method = "https-url"
        try:
            status, body = fetch_text(url)
            resolved = 200 <= status < 400
            m_t = re.search(r"<title[^>]*>([\s\S]*?)</title>", body, flags=re.I)
            observed_title = re.sub(r"\s+", " ", m_t.group(1)).strip() if m_t else url
            similarity = jaccard_title(title, observed_title) if m_t else 1.0
            detail = f"HTTP {status} resolved ({url})"
        except urllib.error.HTTPError as exc:
            # JSTOR often returns 403 to automated HTTP clients; fall back to Crossref/OpenAlex metadata verification
            if "jstor.org" in url and exc.code == 403:
                method = "openalex-title-verify"
                try:
                    oa = fetch_json(
                        "https://api.openalex.org/works?per-page=1&search="
                        + urllib.parse.quote(re.sub(r"\{|\}", "", title))
                    )
                    res = oa.get("results", [])
                    if res:
                        observed_title = str(res[0].get("title", ""))
                        similarity = jaccard_title(title, observed_title)
                        retracted = bool(res[0].get("is_retracted", False))
                        resolved = similarity >= 0.7 and not retracted
                        detail = f"JSTOR HTTP 403 bot-wall; verified via OpenAlex (jaccard={similarity:.2f}, retracted={retracted})"
                    else:
                        detail = f"OpenAlex empty for {key}"
                except Exception as exc2:
                    detail = f"JSTOR 403 + OpenAlex error: {exc2}"
            else:
                detail = f"HTTP error {exc.code}: {url}"
        except Exception as exc:
            detail = f"URL error: {exc}"
    else:
        detail = "No DOI or URL declared"

    return {
        "key": key,
        "doi": doi or None,
        "url": url or None,
        "method": method,
        "resolved": resolved,
        "retracted": retracted,
        "title_similarity": round(similarity, 3),
        "expected_title": title,
        "observed_title": observed_title,
        "detail": detail,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--offline", action="store_true", help="Verify existing results/citation-audit.json offline against paper/refs.bib")
    args = parser.parse_args()

    entries = parse_bibtex(BIB_PATH.read_text(encoding="utf-8"))
    if args.offline:
        report = json.loads(OUT_PATH.read_text(encoding="utf-8"))
        bib_keys = {e["key"] for e in entries}
        rep_keys = {r["key"] for r in report.get("entries", [])}
        ok = (
            bib_keys == rep_keys
            and report.get("targets_checked") == len(entries)
            and report.get("targets_passed") == len(entries)
            and report.get("retractions_found") == 0
        )
        print(f"OFFLINE CITATION CHECK: {'PASS' if ok else 'FAIL'} ({report.get('targets_passed')}/{report.get('targets_checked')}, retractions={report.get('retractions_found')})")
        return 0 if ok else 1

    results = [audit_entry_live(e) for e in entries]
    passed = sum(1 for r in results if r["resolved"] and not r["retracted"])
    retractions = sum(1 for r in results if r["retracted"])
    payload = {
        "schema": "alife-citation-audit/v1",
        "audited_utc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "bib_file": "paper/refs.bib",
        "targets_checked": len(results),
        "targets_passed": passed,
        "retractions_found": retractions,
        "entries": results,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"LIVE CITATION AUDIT: {passed}/{len(results)} passed, retractions={retractions}")
    for r in results:
        status = "OK" if r["resolved"] and not r["retracted"] else "FAIL"
        print(f"  [{status}] {r['key']}: {r['detail']}")
    return 0 if passed == len(results) and retractions == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
