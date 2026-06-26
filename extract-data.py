from pathlib import Path
from zipfile import ZipFile
import json
import re

from lxml import etree


MATH_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"
WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
NS = {"w": WORD_NS, "m": MATH_NS}

LB = "\u3010"
RB = "\u3011"
TAGS = {
    "answer": LB + "\u7b54\u6848" + RB,
    "analysis": LB + "\u5206\u6790" + RB,
    "solution": LB + "\u8be6\u89e3" + RB,
    "tips": LB + "\u70b9\u775b" + RB,
}

SUPERSCRIPTS = str.maketrans("0123456789+-=()n", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿ")
SUBSCRIPTS = str.maketrans("0123456789+-=()n", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₙ")
SKIP_NAMES = {
    "ctrlPr",
    "dPr",
    "fPr",
    "groupChrPr",
    "limLoc",
    "naryPr",
    "phantPr",
    "radPr",
    "rPr",
    "sSubPr",
    "sSubSupPr",
    "sSupPr",
}


def local_name(node):
    return etree.QName(node).localname


def simple_expr(text):
    return bool(re.fullmatch(r"[\w\u4e00-\u9fff.]+", text or ""))


def wrap(text):
    text = text.strip()
    if not text or simple_expr(text) or (text.startswith("(") and text.endswith(")")):
        return text
    return f"({text})"


def compact(text):
    return re.sub(r"\s+", " ", text).strip()


def direct_text(node):
    return "".join(node.itertext()).strip()


def math_text(node):
    name = local_name(node)

    if name in SKIP_NAMES:
        return ""
    if name in {"t"}:
        return node.text or ""
    if name in {"r"}:
        return "".join(math_text(child) for child in node)
    if name in {"oMath", "oMathPara", "e", "num", "den", "lim", "sub", "sup", "deg"}:
        return "".join(math_text(child) for child in node)

    if name == "rad":
        deg_node = node.find("m:deg", NS)
        expr_node = node.find("m:e", NS)
        degree = math_text(deg_node).strip() if deg_node is not None else ""
        expr = math_text(expr_node).strip() if expr_node is not None else ""
        if degree == "3":
            return f"∛{wrap(expr)}"
        if degree:
            return f"{degree}√{wrap(expr)}"
        return f"√{wrap(expr)}"

    if name == "f":
        num = math_text(node.find("m:num", NS)).strip()
        den = math_text(node.find("m:den", NS)).strip()
        return f"{wrap(num)}/{wrap(den)}"

    if name == "sSup":
        base = math_text(node.find("m:e", NS)).strip()
        sup = math_text(node.find("m:sup", NS)).strip()
        pretty_sup = sup.translate(SUPERSCRIPTS) if re.fullmatch(r"[0-9+\-=()n]+", sup) else f"^({sup})"
        return f"{wrap(base)}{pretty_sup}"

    if name == "sSub":
        base = math_text(node.find("m:e", NS)).strip()
        sub = math_text(node.find("m:sub", NS)).strip()
        pretty_sub = sub.translate(SUBSCRIPTS) if re.fullmatch(r"[0-9+\-=()n]+", sub) else f"_({sub})"
        return f"{wrap(base)}{pretty_sub}"

    if name == "sSubSup":
        base = math_text(node.find("m:e", NS)).strip()
        sub = math_text(node.find("m:sub", NS)).strip()
        sup = math_text(node.find("m:sup", NS)).strip()
        pretty_sub = sub.translate(SUBSCRIPTS) if re.fullmatch(r"[0-9+\-=()n]+", sub) else f"_({sub})"
        pretty_sup = sup.translate(SUPERSCRIPTS) if re.fullmatch(r"[0-9+\-=()n]+", sup) else f"^({sup})"
        return f"{wrap(base)}{pretty_sub}{pretty_sup}"

    if name == "d":
        dpr = node.find("m:dPr", NS)
        expr = math_text(node.find("m:e", NS)).strip()
        beg = ""
        end = ""
        if dpr is not None:
            beg_node = dpr.find("m:begChr", NS)
            end_node = dpr.find("m:endChr", NS)
            beg = beg_node.get(f"{{{MATH_NS}}}val", "") if beg_node is not None else ""
            end = end_node.get(f"{{{MATH_NS}}}val", "") if end_node is not None else ""
        if not beg and not end:
            beg, end = "(", ")"
        return f"{beg}{expr}{end}"

    if name == "nary":
        symbol = ""
        pr = node.find("m:naryPr", NS)
        if pr is not None:
            chr_node = pr.find("m:chr", NS)
            if chr_node is not None:
                symbol = chr_node.get(f"{{{MATH_NS}}}val", "")
        sub = math_text(node.find("m:sub", NS)).strip()
        sup = math_text(node.find("m:sup", NS)).strip()
        expr = math_text(node.find("m:e", NS)).strip()
        limits = ""
        if sub:
            limits += f"_({sub})"
        if sup:
            limits += f"^({sup})"
        return f"{symbol}{limits}{expr}"

    if name == "bar":
        expr = math_text(node.find("m:e", NS)).strip()
        return f"overline({expr})"

    if name == "groupChr":
        expr = math_text(node.find("m:e", NS)).strip()
        return f"({expr})"

    return "".join(math_text(child) for child in node)


def paragraph_text(pnode):
    parts = []
    for child in pnode:
        name = local_name(child)
        if name == "r":
            parts.append("".join(t.text or "" for t in child.xpath(".//w:t", namespaces=NS)))
        elif name in {"oMath", "oMathPara"}:
            parts.append(math_text(child))
        else:
            text = direct_text(child)
            if text:
                parts.append(text)
    return compact("".join(parts))


def read_paragraphs(docx_path):
    xml = ZipFile(docx_path).read("word/document.xml")
    root = etree.fromstring(xml)
    paragraphs = []
    for pnode in root.xpath("//w:body/w:p", namespaces=NS):
        text = paragraph_text(pnode)
        if text:
            paragraphs.append(text)
    return paragraphs


def parse_items(paragraphs):
    items = []
    cur = None
    section = None

    for text in paragraphs[1:]:
        match = re.match(r"^([0-9]+)", text)
        is_question = bool(match and len(text) > len(match.group(1)) and ord(text[len(match.group(1))]) in (0xFF0E, 46))
        if is_question:
            if cur:
                items.append(cur)
            cur = {
                "id": int(match.group(1)),
                "question": text,
                "answer": "",
                "analysis": [],
                "solution": [],
                "tips": [],
                "expanded": False,
                "status": "ungraded",
            }
            section = "question"
            continue

        if not cur:
            continue

        matched_tag = False
        for key, tag in TAGS.items():
            if text.startswith(tag):
                value = text[len(tag) :].strip()
                if key == "answer":
                    cur["answer"] = value or "见解析"
                elif value:
                    cur[key].append(value)
                section = key
                matched_tag = True
                break
        if matched_tag:
            continue

        if section in ("analysis", "solution", "tips"):
            cur[section].append(text)
        elif section == "answer":
            cur["answer"] = (cur["answer"] + " " + text).strip()
        else:
            cur["question"] += " " + text

    if cur:
        items.append(cur)
    return items


def main():
    docx_path = next(Path(".").glob("*.docx"))
    items = parse_items(read_paragraphs(docx_path))
    output = "window.HOMEWORK_PROBLEMS = " + json.dumps(items, ensure_ascii=False, indent=2) + ";\n"
    Path("homework-checker/data.js").write_text(output, encoding="utf-8")
    print(f"generated {len(items)} items")


if __name__ == "__main__":
    main()
