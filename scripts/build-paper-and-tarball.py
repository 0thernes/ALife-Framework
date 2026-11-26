#!/usr/bin/env python3
"""
Compile `paper/main.tex` with Tectonic 0.17.0, freeze `paper/dist/Donahue_2026_alife_framework_v3.pdf`,
build deterministic clean-room `paper/dist/arxiv_submission.tar.gz`, verify clean-room standalone
recompilation inside a temporary directory, and render page previews for visual inspection.
"""
import gzip
import io
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAPER_DIR = ROOT / "paper"
BUILD_DIR = PAPER_DIR / "build"
DIST_DIR = PAPER_DIR / "dist"
RESULTS_DIR = ROOT / "results"
BUILD_DIR.mkdir(parents=True, exist_ok=True)
DIST_DIR.mkdir(parents=True, exist_ok=True)
RESULTS_DIR.mkdir(parents=True, exist_ok=True)

tectonic = os.environ.get("TECTONIC_BIN") or str(Path.home() / ".local" / "bin" / ("tectonic.exe" if os.name == "nt" else "tectonic"))
if not Path(tectonic).exists():
    tectonic = shutil.which("tectonic") or tectonic

def run_tectonic(workdir: Path, outdir: Path) -> subprocess.CompletedProcess:
    cmd = [tectonic, "-X", "compile", "main.tex", "--outdir", str(outdir), "--keep-intermediates", "--keep-logs"]
    return subprocess.run(cmd, cwd=workdir, capture_output=True, text=True, check=False)

# 1. Clean build directory & primary Tectonic compile
for old in BUILD_DIR.glob("*"):
    if old.is_file():
        old.unlink()
proc = run_tectonic(PAPER_DIR, BUILD_DIR)
log_path = BUILD_DIR / "main.log"
log_text = log_path.read_text(encoding="utf-8", errors="replace") if log_path.exists() else ""
combined_log = f"=== TECTONIC STDOUT ===\n{proc.stdout}\n=== TECTONIC STDERR ===\n{proc.stderr}\n=== MAIN.LOG ===\n{log_text}\n"
(RESULTS_DIR / "tectonic_build.log").write_text(combined_log, encoding="utf-8")

if proc.returncode != 0:
    print("TECTONIC PRIMARY BUILD FAILED:", proc.stderr, file=sys.stderr)
    sys.exit(proc.returncode)

pdf_src = BUILD_DIR / "main.pdf"
pdf_dst = DIST_DIR / "Donahue_2026_alife_framework_v3.pdf"
shutil.copy2(pdf_src, pdf_dst)

overfull = [ln for ln in log_text.splitlines() if "Overfull \\hbox" in ln]
undef_ref = [ln for ln in log_text.splitlines() if "undefined" in ln.lower() and ("reference" in ln.lower() or "citation" in ln.lower())]
print(f"PRIMARY_PDF={pdf_dst.stat().st_size} bytes | OVERFULL_HBOX={len(overfull)} | UNDEF_REF_CITE={len(undef_ref)}")
for ln in overfull[:10]:
    print("  OVERFULL:", ln)
for ln in undef_ref[:10]:
    print("  UNDEF:", ln)

# 2. Deterministic clean-room arXiv tarball (main.tex, refs.bib, main.bbl if present, figures/*.pdf)
tar_dst = DIST_DIR / "arxiv_submission.tar.gz"
entries = [
    ("main.tex", PAPER_DIR / "main.tex"),
    ("refs.bib", PAPER_DIR / "refs.bib"),
]
bbl_file = BUILD_DIR / "main.bbl"
if bbl_file.exists():
    entries.append(("main.bbl", bbl_file))
for fig in sorted((PAPER_DIR / "figures").glob("*.pdf")):
    entries.append((f"figures/{fig.name}", fig))

tar_buf = io.BytesIO()
with tarfile.open(fileobj=tar_buf, mode="w") as tf:
    for arcname, fpath in entries:
        info = tarfile.TarInfo(name=arcname)
        data = fpath.read_bytes()
        info.size = len(data)
        info.mtime = 0
        info.uid = 0
        info.gid = 0
        info.uname = ""
        info.gname = ""
        info.mode = 0o644
        tf.addfile(info, io.BytesIO(data))

with open(tar_dst, "wb") as gz_out:
    with gzip.GzipFile(filename="", mode="wb", fileobj=gz_out, mtime=0) as gz:
        gz.write(tar_buf.getvalue())

print(f"ARXIV_TARBALL={tar_dst.stat().st_size} bytes ({len(entries)} files)")

# 3. Clean-room standalone recompile test of arxiv_submission.tar.gz
with tempfile.TemporaryDirectory(prefix="alife-arxiv-cleanroom-") as tmp:
    tmp_dir = Path(tmp)
    with tarfile.open(tar_dst, "r:gz") as tf:
        tf.extractall(tmp_dir, filter="data")
    clean_out = tmp_dir / "out"
    clean_out.mkdir()
    cproc = run_tectonic(tmp_dir, clean_out)
    clean_pdf = clean_out / "main.pdf"
    clean_log = (clean_out / "main.log").read_text(encoding="utf-8", errors="replace") if (clean_out / "main.log").exists() else ""
    clean_overfull = [ln for ln in clean_log.splitlines() if "Overfull \\hbox" in ln]
    ok = cproc.returncode == 0 and clean_pdf.exists() and clean_pdf.stat().st_size > 40_000 and len(clean_overfull) == 0
    receipt = (
        f"STATUS={'PASS' if ok else 'FAIL'}\n"
        f"RETURN_CODE={cproc.returncode}\n"
        f"CLEAN_PDF_BYTES={clean_pdf.stat().st_size if clean_pdf.exists() else 0}\n"
        f"OVERFULL_HBOX={len(clean_overfull)}\n"
        f"ENTRIES={','.join(a for a, _ in entries)}\n"
    )
    (RESULTS_DIR / "arxiv_cleanroom_check.txt").write_text(receipt, encoding="utf-8")
    print(receipt.strip())
    if not ok:
        print(cproc.stderr, file=sys.stderr)
        sys.exit(1)

# 4. Render PDF pages to PNG for visual inspection (pypdfium2 or PyMuPDF if available)
rendered = 0
try:
    import pypdfium2 as pdfium
    doc = pdfium.PdfDocument(str(pdf_dst))
    for i in range(min(len(doc), 12)):
        page = doc[i]
        bmp = page.render(scale=1.5)
        pil = bmp.to_pil()
        pil.save(RESULTS_DIR / f"paper_page_{i + 1}.png")
        rendered += 1
    print(f"RENDERED_PAGES_PYPDFIUM2={rendered} (total_pages={len(doc)})")
except Exception as exc_pdfium:
    try:
        import fitz
        doc = fitz.open(str(pdf_dst))
        for i in range(min(len(doc), 12)):
            pix = doc[i].get_pixmap(dpi=130)
            pix.save(str(RESULTS_DIR / f"paper_page_{i + 1}.png"))
            rendered += 1
        print(f"RENDERED_PAGES_FITZ={rendered} (total_pages={len(doc)})")
    except Exception as exc_fitz:
        print(f"NOTE: No Python PDF rasterizer ({exc_pdfium}; {exc_fitz}) — will rasterize via Playwright fallback.")
