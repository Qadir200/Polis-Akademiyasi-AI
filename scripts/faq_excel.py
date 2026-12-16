"""Bounded, in-memory XLSX exchange for the admin FAQ schema."""
import io
import json
import posixpath
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from datetime import date, timedelta

MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG = "http://schemas.openxmlformats.org/package/2006/relationships"
FIELDS = ("id", "category_code", "subcategory", "question", "answer",
          "alternative_questions", "keywords", "source_name", "source_url",
          "academic_year", "last_verified", "admission_scope", "valid_from",
          "valid_through", "notes", "status", "confidence")
ARRAYS = ("keywords", "alternative_questions")
DATES = ("last_verified", "valid_from", "valid_through")
NS = {"m": MAIN}
# key, header, column width: the Academy review sheet. The last four columns are left empty for the reviewer.
REVIEW = (("id", "FAQ", 10), ("risk", "Riskli", 9), ("reason", "Yoxlama səbəbi", 34), ("mvp", "MVP-də", 16),
          ("category", "Bölmə", 20), ("question", "Sual", 40), ("answer", "Mövcud cavab", 70), ("academic_year", "Tədris ili", 12),
          ("source_name", "Mənbə", 30), ("source_url", "Mənbə linki", 40), ("last_verified", "Son yoxlama", 13),
          ("decision", "Qərar", 14), ("correction", "Düzəliş", 60), ("reviewer", "Yoxlayan", 20), ("reviewed", "Tarix", 13))
STYLES = (f'<styleSheet xmlns="{MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>'
          '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills>'
          '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/>'
          '<xf applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
          '<xf fontId="1" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>')


def review(rows):
    sheet = ET.Element("worksheet", xmlns=MAIN)
    view = ET.SubElement(ET.SubElement(sheet, "sheetViews"), "sheetView", workbookViewId="0")
    ET.SubElement(view, "pane", ySplit="1", topLeftCell="A2", activePane="bottomLeft", state="frozen")
    columns = ET.SubElement(sheet, "cols")
    for number, (_, _, width) in enumerate(REVIEW, 1):
        ET.SubElement(columns, "col", min=str(number), max=str(number), width=str(width), customWidth="1")
    fill(sheet, [[header for _, header, _ in REVIEW]] + [[row.get(key) or "" for key, _, _ in REVIEW] for row in rows], styled=True)
    last = len(rows) + 1
    ET.SubElement(sheet, "autoFilter", ref=f"A1:{chr(64 + len(REVIEW))}{last}")
    column = chr(65 + [key for key, _, _ in REVIEW].index("decision"))
    rules = ET.SubElement(sheet, "dataValidations", count="1")
    rule = ET.SubElement(rules, "dataValidation", type="list", allowBlank="1", showErrorMessage="1", sqref=f"{column}2:{column}{last}")
    ET.SubElement(rule, "formula1").text = '"Təsdiq,Düzəliş,Silinsin"'
    return package(sheet, "Yoxlama", STYLES)


def encode(rows):
    sheet = ET.Element("worksheet", xmlns=MAIN)
    fill(sheet, [FIELDS] + [[row.get(key) for key in FIELDS] for row in rows])
    return package(sheet, "FAQ")


def fill(sheet, values, styled=False):
    data = ET.SubElement(sheet, "sheetData")
    for number, values_row in enumerate(values, 1):
        row = ET.SubElement(data, "row", r=str(number))
        for index, value in enumerate(values_row):
            if value is None:
                continue
            cell = ET.SubElement(row, "c", t="inlineStr", r=chr(65 + index) + str(number))
            if styled:
                cell.set("s", "2" if number == 1 else "1")
            text = ET.SubElement(ET.SubElement(cell, "is"), "t", {"xml:space": "preserve"})
            text.text = json.dumps(value, ensure_ascii=False) if isinstance(value, list) else str(value)


def package(sheet, name, styles=None):
    workbook = f'<workbook xmlns="{MAIN}" xmlns:r="{REL}"><sheets><sheet name="{name}" sheetId="1" r:id="rId1"/></sheets></workbook>'
    files = {
        "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
        "_rels/.rels": f'<Relationships xmlns="{PKG}"><Relationship Id="rId1" Type="{REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        "xl/workbook.xml": workbook,
        "xl/_rels/workbook.xml.rels": f'<Relationships xmlns="{PKG}"><Relationship Id="rId1" Type="{REL}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
        "xl/worksheets/sheet1.xml": ET.tostring(sheet, encoding="utf-8"),
    }
    if styles:
        files["[Content_Types].xml"] = files["[Content_Types].xml"].replace("</Types>", '<Override PartName="/xl/styles.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>')
        files["xl/_rels/workbook.xml.rels"] = files["xl/_rels/workbook.xml.rels"].replace("</Relationships>",
            f'<Relationship Id="rId2" Type="{REL}/styles" Target="styles.xml"/></Relationships>')
        files["xl/styles.xml"] = styles
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, value in files.items():
            archive.writestr(name, value)
    return output.getvalue()


def decode(payload):
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        entries = archive.infolist()
        names = set(archive.namelist())
        if len(entries) > 100 or len(names) != len(entries) or sum(e.file_size for e in entries) > 12_000_000:
            raise ValueError()

        def xml(path):
            raw = archive.read(path).decode("utf-8-sig")
            if re.search(r"<!DOCTYPE|<!ENTITY", raw, re.I):
                raise ValueError()
            return ET.fromstring(raw)

        book = xml("xl/workbook.xml")
        relationship_id = book.find("m:sheets/m:sheet", NS).attrib["{" + REL + "}id"]
        links = xml("xl/_rels/workbook.xml.rels")
        target = next(link.attrib["Target"] for link in links if link.get("Id") == relationship_id
                      and link.get("Type") == REL + "/worksheet" and link.get("TargetMode") != "External")
        path = posixpath.normpath(target.lstrip("/") if target.startswith("/") else "xl/" + target)
        if not re.fullmatch(r"xl/worksheets/[^/]+\.xml", path):
            raise ValueError()
        shared = []
        if "xl/sharedStrings.xml" in names:
            shared = ["".join(node.text or "" for node in entry.findall(".//m:t", NS))
                      for entry in xml("xl/sharedStrings.xml").findall("m:si", NS)]
        props = book.find("m:workbookPr", NS)
        date_base = date(1904, 1, 1) if props is not None and props.get("date1904") in ("1", "true") else date(1899, 12, 30)
        rows = xml(path).findall("m:sheetData/m:row", NS)
        if not 2 <= len(rows) <= 1001:
            raise ValueError()
        mapping = {}
        output = []
        for number, row in enumerate(rows):
            fields = {}
            for cell in row.findall("m:c", NS):
                if cell.find("m:f", NS) is not None:
                    raise ValueError()
                column = re.match(r"[A-Z]{1,3}(?=\d)", cell.attrib["r"]).group()
                kind = cell.get("t")
                value = cell.findtext("m:v", default="", namespaces=NS)
                if kind == "inlineStr":
                    value = "".join(t.text or "" for t in cell.findall(".//m:t", NS))
                elif kind == "s":
                    index = int(value)
                    if not 0 <= index < len(shared):
                        raise ValueError()
                    value = shared[index]
                if number == 0:
                    if value in mapping.values():
                        raise ValueError()
                    if value in FIELDS:
                        mapping[column] = value
                elif column in mapping and value != "":
                    key = mapping[column]
                    if key in ARRAYS:
                        value = json.loads(value) if value.lstrip().startswith("[") else value.splitlines()
                    elif key in DATES and kind in (None, "n") and re.fullmatch(r"\d{1,6}", value):
                        value = (date_base + timedelta(days=int(value))).isoformat()
                    fields[key] = value
            if number and fields:
                for field in ARRAYS:
                    fields.setdefault(field, [])
                output.append(fields)
        if not {"id", "question", "answer"}.issubset(mapping.values()):
            raise ValueError()
        return output


try:
    raw = sys.stdin.buffer.read(5_000_001)
    if len(raw) > 5_000_000:
        raise ValueError()
    if sys.argv[1] == "export":
        sys.stdout.buffer.write(encode(json.loads(raw)))
    elif sys.argv[1] == "review":
        sys.stdout.buffer.write(review(json.loads(raw)))
    else:
        sys.stdout.buffer.write(json.dumps(decode(raw), ensure_ascii=False).encode("utf-8"))
except Exception:
    sys.exit("Invalid FAQ XLSX")
