"""Read all supplied formats. Structural/parity evidence, never semantic acceptance.

Run with Python containing PyMuPDF and PyYAML. XLS/XLSX readers below use only
the standard library and preserve cell strings without Excel execution/macros.
"""
import csv
import hashlib
import json
import re
import sys
import zipfile
from collections import Counter
from functools import lru_cache
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree as ET

import fitz
import yaml

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = json.loads((ROOT / "spec/source-manifest.json").read_text(encoding="utf-8"))
SOURCE = Path(MANIFEST["sourceDirectory"])
SPEC = json.loads((ROOT / "spec/ALife-Framework-v3.0-Master-Spec.json").read_text(encoding="utf-8"))
OUT = ROOT / "artifacts"
NS = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
SS = "urn:schemas-microsoft-com:office:spreadsheet"


class TextHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.hidden += 1

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.hidden = max(0, self.hidden - 1)

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


def read_xlsx(path):
    with zipfile.ZipFile(path) as z:
        strings = []
        if "xl/sharedStrings.xml" in z.namelist():
            strings = ["".join(n.itertext()) for n in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("s:si", NS)]
        rels = {n.attrib["Id"]: n.attrib["Target"] for n in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
        sheets = {}
        for sheet in ET.fromstring(z.read("xl/workbook.xml")).findall("s:sheets/s:sheet", NS):
            rid = sheet.attrib["{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"]
            target = rels[rid]
            target = target.lstrip("/") if target.startswith("/") else "xl/" + target
            rows = []
            for row in ET.fromstring(z.read(target)).findall("s:sheetData/s:row", NS):
                values = []
                for cell in row:
                    letters = re.match(r"[A-Z]+", cell.attrib.get("r", "A1")).group()
                    col = 0
                    for letter in letters:
                        col = col * 26 + ord(letter) - 64
                    while len(values) < col:
                        values.append("")
                    node = cell.find("s:v", NS)
                    value = "" if node is None else node.text or ""
                    if cell.attrib.get("t") == "s":
                        value = strings[int(value)]
                    elif cell.attrib.get("t") == "inlineStr":
                        value = "".join(cell.find("s:is", NS).itertext())
                    values[col - 1] = value
                rows.append(values)
            sheets[sheet.attrib["name"]] = rows
        return sheets


def read_xls_xml(path):
    root = ET.parse(path).getroot()
    sheets = {}
    for sheet in root.findall(f"{{{SS}}}Worksheet"):
        rows = []
        for row in sheet.findall(f"{{{SS}}}Table/{{{SS}}}Row"):
            index = int(row.attrib.get(f"{{{SS}}}Index", len(rows) + 1))
            while len(rows) < index - 1:
                rows.append([])
            values = []
            for cell in row.findall(f"{{{SS}}}Cell"):
                column = int(cell.attrib.get(f"{{{SS}}}Index", len(values) + 1))
                while len(values) < column:
                    values.append("")
                values[column - 1] = "".join(cell.itertext())
            rows.append(values)
        sheets[sheet.attrib[f"{{{SS}}}Name"]] = rows
    return sheets


def svg_models(source_text):
    models = []
    for match in re.finditer(r"<svg\b[\s\S]*?</svg>", source_text, re.I):
        labels = []
        for label in re.finditer(r"<text\b[^>]*>([\s\S]*?)</text>", match.group(), re.I):
            parser = TextHTML()
            parser.feed(label.group(1))
            labels.append("".join(parser.parts).strip())
        heading = next((label for label in labels if re.match(r"MODEL\s+\d+", label)), "")
        identity = re.match(r"MODEL\s+(\d+)", heading)
        models.append({"model": int(identity.group(1)) if identity else None, "heading": heading,
                       "htmlLine": source_text.count("\n", 0, match.start()) + 1, "labels": labels,
                       "svgSha256": hashlib.sha256(match.group().encode("utf-8")).hexdigest()})
    return models


def compare_rows(items, rows, identity_key, mapping, row_id="ID"):
    by_id = {row[row_id]: row for row in rows}
    differences = []
    duplicates = [key for key, count in Counter(row[row_id] for row in rows).items() if count != 1]
    for item in items:
        identity = item[identity_key]
        row = by_id.get(identity)
        if row is None:
            differences.append({"id": identity, "issue": "missing"})
            continue
        for row_field, spec_field in mapping.items():
            if row.get(row_field) != str(item[spec_field]):
                differences.append({"id": identity, "field": spec_field, "export": row.get(row_field), "json": item[spec_field]})
    return {"rows": len(rows), "duplicates": duplicates, "differences": differences,
            "extraIds": sorted(set(by_id) - {item[identity_key] for item in items})}


def sheet_records(rows):
    return [dict(zip(rows[0], row)) for row in rows[1:]]


def value_differences(actual, expected, pointer=""):
    """Retain scalar types: YAML timestamps/version coercions are not JSON parity."""
    differences = []
    if isinstance(actual, dict) and isinstance(expected, dict):
        for key in sorted(set(actual) | set(expected)):
            path = pointer + "/" + str(key).replace("~", "~0").replace("/", "~1")
            if key not in actual or key not in expected:
                differences.append({"pointer": path, "issue": "missing in YAML" if key not in actual else "missing in JSON"})
            else:
                differences.extend(value_differences(actual[key], expected[key], path))
    elif isinstance(actual, list) and isinstance(expected, list):
        if len(actual) != len(expected):
            differences.append({"pointer": pointer, "issue": "array length differs"})
        for index, (left, right) in enumerate(zip(actual, expected)):
            differences.extend(value_differences(left, right, pointer + "/" + str(index)))
    elif type(actual) != type(expected) or actual != expected:
        differences.append({"pointer": pointer, "yamlType": type(actual).__name__, "jsonType": type(expected).__name__,
                            "yamlValue": actual if isinstance(actual, (str, int, float, bool, list, dict)) or actual is None else str(actual),
                            "jsonValue": expected})
    return differences


@lru_cache(maxsize=8)
def id_pattern(ids):
    return re.compile(r"(?<![A-Za-z0-9_-])(?:" + "|".join(re.escape(identity) for identity in sorted(ids, key=len, reverse=True)) + r")(?![A-Za-z0-9_-])")


def missing_ids(text, ids):
    # One text scan per file; the former 825 complete regex scans dominated runtime.
    found = set(id_pattern(tuple(ids)).findall(text))
    return [identity for identity in ids if identity not in found]


def main():
    OUT.mkdir(exist_ok=True)
    text_dir = OUT / "source-text"
    text_dir.mkdir(exist_ok=True)
    files = []
    books = {}
    model_inventory = {}
    ids = [item["id"] for item in SPEC["executable_checks_825"]]
    for entry in MANIFEST["files"]:
        path = SOURCE / entry["name"]
        raw = path.read_bytes()
        row = {"file": path.name, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest(), "matchesPinnedSource": hashlib.sha256(raw).hexdigest() == entry["sha256"]}
        text = None
        if path.suffix == ".pdf":
            with fitz.open(path) as pdf:
                pages = [page.get_text() for page in pdf]
                text = "\n\n".join(pages)
                row["pages"] = len(pdf)
                row["modelPages"] = {str(number): [i + 1 for i, page in enumerate(pages) if re.search(r"MODEL\s+" + str(number) + r"\b", page)] for number in range(1, 15)}
        elif path.suffix == ".html":
            parser = TextHTML()
            parser.feed(raw.decode("utf-8-sig"))
            text = "\n".join(parser.parts)
            row["svgCount"] = len(re.findall(r"<svg\b", raw.decode("utf-8-sig"), re.I))
            model_inventory[path.name] = svg_models(raw.decode("utf-8-sig"))
        elif path.suffix == ".xlsx":
            book = read_xlsx(path)
            books[path.name] = book
            row["sheets"] = {name: {"rows": len(rows), "maximumColumns": max(map(len, rows), default=0)} for name, rows in book.items()}
            text = "\n".join("\t".join(row) for rows in book.values() for row in rows)
        elif path.suffix == ".xls":
            book = read_xls_xml(path)
            books[path.name] = book
            row["actualFormat"] = "SpreadsheetML XML (not legacy binary BIFF)"
            row["sheets"] = {name: {"rows": len(rows)} for name, rows in book.items()}
            text = "\n".join("\t".join(row) for rows in book.values() for row in rows)
        else:
            text = raw.decode("utf-8-sig")
        if text is not None:
            (text_dir / (path.name + ".txt")).write_text(text, encoding="utf-8")
            row["textCharacters"] = len(text)
            row["checklistIdTextCoverage"] = {"expected": len(ids), "missing": missing_ids(text, ids)}
        files.append(row)

    yaml_text = (SOURCE / "ALife-Framework-v3.0-Master-Spec.yaml").read_text(encoding="utf-8-sig")
    yaml_error = None
    yaml_diagnostic = None
    try:
        yaml_spec = yaml.safe_load(yaml_text)
    except yaml.YAMLError as error:
        yaml_spec = None
        yaml_error = {"type": type(error).__name__, "message": str(error)}
        # Diagnostic only: do not alter the original or label it successfully parsed.
        patched = re.sub(r'(?m)^(\s*)(\[(?:OK|OVER|ADAPT|EXCL)\]):', lambda m: m.group(1) + json.dumps(m.group(2)) + ':', yaml_text)
        try:
            repaired = yaml.safe_load(patched)
            diagnostic_differences = value_differences(repaired, SPEC)
            yaml_diagnostic = {"change": "Quote four bracketed summary-count mapping keys in memory only",
                               "equalsJsonAfterDiagnosticRepair": not diagnostic_differences, "differences": diagnostic_differences}
        except yaml.YAMLError as second:
            yaml_diagnostic = {"errorAfterDiagnosticRepair": str(second)}
    checks = list(csv.DictReader((SOURCE / "ALife-Framework-v3.0-Master-Checklists.csv").open(encoding="utf-8-sig", newline="")))
    by_id = {row["ID"]: row for row in checks if row["Record_Type"] == "CAPABILITY_CHECK"}
    checklist_differences = []
    for item in SPEC["executable_checks_825"]:
        row = by_id.get(item["id"])
        if row is None:
            checklist_differences.append({"id": item["id"], "issue": "missing"})
            continue
        for csv_key, json_key in [("Suite_Or_Stage", "suite_id"), ("Title", "title"), ("Specification", "description"), ("Pass_Gate", "stat_gate"), ("Min_Paired_Seeds", "min_paired_seeds"), ("FWER_Family_M", "fwer_family_size")]:
            if row[csv_key] != str(item[json_key]):
                checklist_differences.append({"id": item["id"], "field": json_key, "csv": row[csv_key], "json": item[json_key]})
    cube = list(csv.DictReader((SOURCE / "ALife-Hybrid-Cube-10x10x10.csv").open(encoding="utf-8-sig", newline="")))
    cube_by_id = {row["Cell_ID"]: row for row in cube}
    cube_differences = []
    mapping = {"X_Index": "x_index", "X_Code": "x_code", "X_Model": "x_model", "Y_Index": "y_index", "Y_Code": "y_code", "Y_Precision": "y_precision", "Z_Index": "z_index", "Z_Code": "z_code", "Z_Geometry": "z_geometry", "Compatibility_Badge": "badge", "Status": "status", "Engineering_Rationale": "rationale"}
    for cell in SPEC["hybrid_cube_10x10x10"]["cells_1000"]:
        row = cube_by_id.get(cell["cell_id"])
        if row is None:
            cube_differences.append({"id": cell["cell_id"], "issue": "missing"})
        else:
            for csv_key, json_key in mapping.items():
                if row[csv_key] != str(cell[json_key]):
                    cube_differences.append({"id": cell["cell_id"], "field": json_key})
    xml_root = ET.parse(SOURCE / "ALife-Framework-v3.0-Master-Spec.xml").getroot()
    xml_ids = {node.attrib["id"] for node in xml_root.iter() if "id" in node.attrib}
    a = books["ALife-Framework-v3.0-Master-Workbook.xls"]
    b = books["ALife-Framework-v3.0-Master-Workbook.xlsx"]
    book_parity = {"sameSheetNames": list(a) == list(b), "differentSheets": [name for name in set(a) | set(b) if a.get(name) != b.get(name)]}
    workbook_checks = compare_rows(SPEC["executable_checks_825"], sheet_records(b["Checklists_825"]), "id",
        {"Suite_ID": "suite_id", "Suite_Name": "suite_name", "Group": "group", "Title": "title", "Status": "status",
         "Cost_Tag": "cost_tag", "Description": "description", "Primary_Contrast": "primary_contrast", "Control_Arms": "control_arms",
         "Min_Paired_Seeds": "min_paired_seeds", "FWER_Family_M": "fwer_family_size", "Stat_Gate": "stat_gate"})
    workbook_cube = compare_rows(SPEC["hybrid_cube_10x10x10"]["cells_1000"], sheet_records(b["HybridCube_1000"]), "cell_id", mapping, "Cell_ID")
    separate_cube_book = books["ALife-Hybrid-Cube-10x10x10.xlsx"]
    separate_cube_sheet = next(rows for rows in separate_cube_book.values() if rows and rows[0] and rows[0][0] == "Cell_ID")
    separate_cube = compare_rows(SPEC["hybrid_cube_10x10x10"]["cells_1000"], sheet_records(separate_cube_sheet), "cell_id", mapping, "Cell_ID")
    xml_check_rows = [{"ID": node.attrib["id"], "Description": node.text or "", **node.attrib} for node in xml_root.find("ExecutableChecks")]
    xml_check_fields = compare_rows(SPEC["executable_checks_825"], xml_check_rows, "id",
        {"suite": "suite_id", "status": "status", "cost": "cost_tag", "minSeeds": "min_paired_seeds", "fwerM": "fwer_family_size", "title": "title", "statGate": "stat_gate", "Description": "description"})
    model_sources = list(model_inventory)
    left_models = model_inventory[model_sources[0]]
    right_models = model_inventory[model_sources[1]]
    svg_parity = {"sources": model_sources, "modelCounts": [len(left_models), len(right_models)],
                  "sameModelOrder": [row["model"] for row in left_models] == [row["model"] for row in right_models],
                  "differentTextModels": [left["model"] for left, right in zip(left_models, right_models) if left["labels"] != right["labels"]]}
    (OUT / "source-svg-models.json").write_text(json.dumps(model_inventory, indent=2, ensure_ascii=False), encoding="utf-8")
    report = {"schema": "alife-format-audit/v1", "generatedAt": datetime.now(timezone.utc).isoformat(), "files": files,
              "checks": {"yamlEqualsJson": yaml_spec == SPEC, "yamlParseError": yaml_error, "yamlDiagnostic": yaml_diagnostic, "csvRecordTypes": dict(Counter(row["Record_Type"] for row in checks)),
                         "checklistComparedRows": len(by_id), "checklistFieldDifferences": checklist_differences,
                         "cubeComparedRows": len(cube_by_id), "cubeFieldDifferences": cube_differences,
                         "xmlChecklistIdsMissing": sorted(set(ids) - xml_ids), "xmlChecklistFieldParity": xml_check_fields,
                         "xmlTopLevelSections": [node.tag for node in xml_root],
                         "masterXlsXlsxCellParity": book_parity, "workbookChecklistParity": workbook_checks,
                         "workbookCubeParity": workbook_cube, "separateCubeWorkbookParity": separate_cube,
                         "htmlDiagramTextParity": svg_parity},
              "svgModels": {name: [{key: value for key, value in model.items() if key != "labels"} for model in models] for name, models in model_inventory.items()},
              "limits": ["Text ID presence is not semantic agreement; missing text may reflect typography or abbreviated labels.", "XLSX/XLS cell equality excludes styles and rendering.", "PDF/SVG visual architecture and prose require semantic review before final completion.", "No document closure claim is accepted by this audit."]}
    encoded = json.dumps(report, indent=2, ensure_ascii=False).encode("utf-8")
    digest = hashlib.sha256(encoded).hexdigest()
    history = OUT / "history/format-audit"
    history.mkdir(parents=True, exist_ok=True)
    target = history / (digest + ".json")
    if not target.exists():
        target.write_bytes(encoded)
    (OUT / "format-audit.json").write_bytes(encoded)
    print(json.dumps({"filesRead": len(files), "unchangedSourceFiles": sum(row["matchesPinnedSource"] for row in files),
        "yamlEqualsJson": report["checks"]["yamlEqualsJson"], "yamlParseError": yaml_error["type"] if yaml_error else None,
        "yamlDiagnosticDifferenceCount": len(yaml_diagnostic.get("differences", [])) if yaml_diagnostic else None,
        "checklistFieldDifferences": len(checklist_differences),
        "cubeFieldDifferences": len(cube_differences), "xmlMissingIds": len(report["checks"]["xmlChecklistIdsMissing"]),
        "xmlChecklistFieldDifferences": len(xml_check_fields["differences"]), "workbookChecklistDifferences": len(workbook_checks["differences"]),
        "workbookCubeDifferences": len(workbook_cube["differences"]), "separateCubeWorkbookDifferences": len(separate_cube["differences"]),
        "workbookParity": book_parity, "htmlDiagramTextParity": svg_parity,
        "pdfPages": {row["file"]: row["pages"] for row in files if "pages" in row},
        "report": str(OUT / "format-audit.json")}, indent=2, ensure_ascii=True))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # A failed run leaves an explicit receipt; it never masquerades as the
        # previous successful format-audit.json. Original documents stay read-only.
        OUT.mkdir(exist_ok=True)
        failure = {"schema": "alife-format-audit-error/v1", "generatedAt": datetime.now(timezone.utc).isoformat(),
                   "type": type(error).__name__, "message": str(error), "successfulReportUpdated": False}
        (OUT / "format-audit-error.json").write_text(json.dumps(failure, indent=2, ensure_ascii=False), encoding="utf-8")
        print(json.dumps(failure, ensure_ascii=True), file=sys.stderr)
        raise
