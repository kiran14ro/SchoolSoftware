"""Reusable design helpers for the SchoolSoftware presentation.

All slides are built from native PowerPoint shapes and text boxes so the
resulting .pptx stays fully editable in PowerPoint, Keynote and Google Slides.
"""

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.oxml.xmlchemy import OxmlElement
from pptx.util import Inches, Pt

# ---------------------------------------------------------------------------
# Design tokens (taken from the project's documented color theme)
# ---------------------------------------------------------------------------

C = {
    "primary": "2563EB",
    "secondary": "3B82F6",
    "navy": "1E3A8A",
    "navy_deep": "12235A",
    "success": "10B981",
    "warning": "F59E0B",
    "danger": "EF4444",
    "violet": "7C3AED",
    "cyan": "06B6D4",
    "bg": "F8FAFC",
    "card": "FFFFFF",
    "text": "1F2937",
    "muted": "64748B",
    "faint": "94A3B8",
    "border": "E5E7EB",
    "soft_blue": "EFF6FF",
    "soft_green": "ECFDF5",
    "soft_amber": "FFFBEB",
    "soft_red": "FEF2F2",
    "soft_violet": "F5F3FF",
    "white": "FFFFFF",
}

FONT_HEAD = "Arial"
FONT_BODY = "Arial"

SW, SH = 13.333, 7.5


# ---------------------------------------------------------------------------
# Low-level helpers
# ---------------------------------------------------------------------------

def rgb(hex_color):
    return RGBColor.from_string(hex_color)


def new_deck():
    prs = Presentation()
    prs.slide_width = Inches(SW)
    prs.slide_height = Inches(SH)
    prs.core_properties.title = "SchoolSoftware - Complete School Management ERP"
    prs.core_properties.subject = "Project presentation: architecture, modules, implementation and deployment"
    prs.core_properties.author = "SchoolSoftware Team"
    prs.core_properties.keywords = "Django, React, TypeScript, School ERP, Fee Management, PostgreSQL"
    return prs


def blank(prs):
    return prs.slides.add_slide(prs.slide_layouts[6])


def alpha(fill_or_color_element, value):
    """Set transparency alpha (0 = opaque, 100000 = invisible) on a color."""
    srgb = fill_or_color_element.find(qn("a:srgbClr"))
    if srgb is None:
        return
    node = OxmlElement("a:alpha")
    node.set("val", str(int(value)))
    srgb.append(node)


def fill(shape, color, transparency=None):
    shape.fill.solid()
    shape.fill.fore_color.rgb = rgb(color)
    if transparency is not None:
        alpha(shape.fill._xPr.solidFill, transparency)


def line(shape, color=None, width=1.0, transparency=None):
    if color is None:
        shape.line.fill.background()
        return
    shape.line.color.rgb = rgb(color)
    shape.line.width = Pt(width)
    if transparency is not None:
        alpha(shape.line._get_or_add_ln().solidFill, transparency)


def shadow(shape, blur=110000, dist=27000, opacity=11000):
    """Subtle soft shadow; keeps cards from looking flat."""
    spPr = shape._element.spPr
    effects = spPr.find(qn("a:effectLst"))
    if effects is None:
        effects = OxmlElement("a:effectLst")
        spPr.append(effects)
    outer = OxmlElement("a:outerShdw")
    outer.set("blurRad", str(blur))
    outer.set("dist", str(dist))
    outer.set("dir", "5400000")
    outer.set("rotWithShape", "0")
    clr = OxmlElement("a:srgbClr")
    clr.set("val", C["navy_deep"])
    a = OxmlElement("a:alpha")
    a.set("val", str(opacity))
    clr.append(a)
    outer.append(clr)
    effects.append(outer)


def box(slide, x, y, w, h, color, radius=0.0, stroke=None, stroke_w=1.0,
        transparency=None, shdw=False):
    kind = MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE
    s = slide.shapes.add_shape(kind, Inches(x), Inches(y), Inches(w), Inches(h))
    if radius:
        s.adjustments[0] = radius
    fill(s, color, transparency)
    line(s, stroke, stroke_w)
    if shdw:
        shadow(s)
    return s


def oval(slide, x, y, w, h, color, transparency=None, stroke=None, stroke_w=1.0):
    s = slide.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x), Inches(y), Inches(w), Inches(h))
    fill(s, color, transparency)
    line(s, stroke, stroke_w)
    return s


def connector(slide, x1, y1, x2, y2, color, width=2.0, dashed=False):
    s = slide.shapes.add_connector(
        MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1), Inches(x2), Inches(y2)
    )
    line(s, color, width)
    if dashed:
        pr = s.line._get_or_add_ln()
        pr.set("prstDash", "dash")
    return s


def arrow(slide, x, y, w, h, color=C["secondary"], direction="right"):
    kinds = {
        "right": MSO_SHAPE.RIGHT_ARROW,
        "left": MSO_SHAPE.LEFT_ARROW,
        "down": MSO_SHAPE.DOWN_ARROW,
    }
    s = slide.shapes.add_shape(kinds[direction], Inches(x), Inches(y), Inches(w), Inches(h))
    fill(s, color)
    line(s, None)
    return s


def txt(slide, x, y, w, h, text, size=14, color=None, bold=False, font=None,
        align=PP_ALIGN.LEFT, valign=MSO_ANCHOR.TOP, italic=False,
        spacing=1.12, margin=0.0, caps=False):
    s = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = s.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = Inches(margin)
    tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = valign
    lines = str(text).split("\n")
    for i, value in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = value.upper() if caps else value
        p.alignment = align
        p.line_spacing = spacing
        for run in p.runs:
            run.font.name = font or FONT_BODY
            run.font.size = Pt(size)
            run.font.bold = bold
            run.font.italic = italic
            run.font.color.rgb = rgb(color or C["text"])
    return s


def rich_text(slide, x, y, w, h, parts, size=14, align=PP_ALIGN.LEFT,
              valign=MSO_ANCHOR.TOP, spacing=1.1):
    """parts: list of (text, color, bold, size_or_None)."""
    s = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = s.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = 0
    tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = valign
    p = tf.paragraphs[0]
    p.alignment = align
    p.line_spacing = spacing
    for text, color, bold, sz in parts:
        run = p.add_run()
        run.text = text
        run.font.name = FONT_BODY
        run.font.size = Pt(sz or size)
        run.font.bold = bold
        run.font.color.rgb = rgb(color or C["text"])
    return s


def bullets(slide, x, y, w, h, items, size=12.5, color=None, bullet_color=None,
            gap=7, bullet="•", spacing=1.12):
    s = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = s.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = 0
    tf.margin_top = tf.margin_bottom = 0
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.space_after = Pt(gap)
        p.line_spacing = spacing
        r1 = p.add_run()
        r1.text = bullet + "  "
        r1.font.name = FONT_BODY
        r1.font.size = Pt(size)
        r1.font.bold = True
        r1.font.color.rgb = rgb(bullet_color or C["primary"])
        r2 = p.add_run()
        if isinstance(item, tuple):
            label, detail = item
            r2.text = label
            r2.font.bold = True
            r3 = p.add_run()
            r3.text = detail
            r3.font.bold = False
            r3.font.color.rgb = rgb(color or C["text"])
            r3.font.name = FONT_BODY
            r3.font.size = Pt(size)
        else:
            r2.text = str(item)
            r2.font.bold = False
            r2.font.color.rgb = rgb(color or C["text"])
        r2.font.name = FONT_BODY
        r2.font.size = Pt(size)
    return s


def chip(slide, x, y, w, h, label, bg=None, fg=None, size=10.5, bold=True):
    box(slide, x, y, w, h, bg or C["soft_blue"], radius=0.32)
    txt(slide, x + 0.05, y, w - 0.1, h, label, size=size, color=fg or C["primary"],
        bold=bold, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
    return None


def notes(slide, text):
    try:
        slide.notes_slide.notes_text_frame.text = text
    except Exception:
        pass


# ---------------------------------------------------------------------------
# Slide-level layouts
# ---------------------------------------------------------------------------

def background(slide, color=C["bg"]):
    box(slide, 0, 0, SW, SH, color)


def footer(slide, number, section="SchoolSoftware  |  Project Presentation",
           dark=False):
    col = "94A3B8" if dark else C["faint"]
    txt(slide, 0.62, 7.08, 8.0, 0.24, section, size=8.5, color=col)
    txt(slide, 11.6, 7.08, 1.1, 0.24, f"{number:02d}", size=9, color=col,
        bold=True, align=PP_ALIGN.RIGHT)
    connector(slide, 0.62, 7.02, 12.7, 7.02, "334155" if dark else C["border"], 0.75)


def header(slide, number, section, title, subtitle=None, accent=None):
    background(slide)
    accent = accent or C["primary"]
    box(slide, 0.62, 0.48, 0.10, 0.44, accent, radius=0.12)
    txt(slide, 0.86, 0.45, 9.0, 0.24, section.upper(), size=9.5, color=accent,
        bold=True, caps=True)
    txt(slide, 0.62, 0.76, 12.1, 0.58, title, size=27, color=C["navy_deep"],
        bold=True, font=FONT_HEAD)
    if subtitle:
        txt(slide, 0.64, 1.36, 11.9, 0.32, subtitle, size=12, color=C["muted"])
    connector(slide, 0.62, 1.70, 12.7, 1.70, C["border"], 1)
    footer(slide, number)


def cover(slide, kicker, title, subtitle, meta):
    background(slide, C["navy_deep"])
    box(slide, 8.3, -1.5, 7.2, 7.2, C["navy"], transparency=52000)
    box(slide, 10.4, 2.0, 5.2, 5.2, C["primary"], transparency=84000)
    oval(slide, 9.55, 0.72, 2.25, 2.25, C["secondary"], transparency=82000)
    oval(slide, 11.55, 4.7, 1.55, 1.55, C["success"], transparency=80000)
    box(slide, 0.85, 1.26, 0.12, 0.62, C["secondary"], radius=0.1)
    txt(slide, 1.12, 1.30, 8.5, 0.3, kicker.upper(), size=11, color="93C5FD",
        bold=True, caps=True)
    txt(slide, 0.85, 2.02, 10.8, 1.55, title, size=42, color=C["white"],
        bold=True, font=FONT_HEAD, spacing=1.02)
    box(slide, 0.88, 3.78, 2.2, 0.055, C["secondary"], radius=0.2)
    txt(slide, 0.85, 4.08, 9.9, 0.9, subtitle, size=17, color="CBD5E1",
        spacing=1.24)
    for i, item in enumerate(meta):
        chip(slide, 0.87 + i * 2.52, 5.72, 2.3, 0.42, item,
             bg="213A78", fg="DBEAFE", size=10)
    txt(slide, 0.87, 6.75, 8.0, 0.3, "A complete, production-ready school ERP",
        size=11, color="94A3B8", italic=True)


def divider(slide, number, index, section, headline, description, tags):
    background(slide, C["navy_deep"])
    box(slide, 7.9, -2.0, 8.6, 8.6, C["navy"], transparency=56000)
    txt(slide, 8.25, 0.65, 4.3, 3.0, index, size=132, color="2E4C94", bold=True,
        font=FONT_HEAD, align=PP_ALIGN.RIGHT)
    box(slide, 0.85, 1.55, 0.12, 0.55, C["secondary"], radius=0.1)
    txt(slide, 1.12, 1.60, 6.0, 0.3, section.upper(), size=11, color="93C5FD",
        bold=True, caps=True)
    txt(slide, 0.85, 2.30, 9.7, 1.4, headline, size=34, color=C["white"],
        bold=True, font=FONT_HEAD, spacing=1.05)
    txt(slide, 0.88, 4.05, 8.9, 0.9, description, size=14, color="CBD5E1",
        spacing=1.25)
    for i, tag in enumerate(tags):
        chip(slide, 0.88 + i * 1.92, 5.42, 1.75, 0.4, tag, bg="213A78",
             fg="BFDBFE", size=9.5)
    footer(slide, number, dark=True)


def card(slide, x, y, w, h, title, body=None, accent=None, icon=None,
         items=None, title_size=14, body_size=11.5, fill_color=None):
    accent = accent or C["primary"]
    box(slide, x, y, w, h, fill_color or C["card"], radius=0.055,
        stroke=C["border"], stroke_w=0.75, shdw=True)
    box(slide, x, y + 0.18, 0.065, h - 0.36, accent, radius=0.2)
    tx = x + 0.26
    if icon:
        box(slide, x + 0.26, y + 0.22, 0.42, 0.42, accent, radius=0.24)
        txt(slide, x + 0.26, y + 0.22, 0.42, 0.42, icon, size=14, color=C["white"],
            bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        tx = x + 0.82
    txt(slide, tx, y + 0.22, w - (tx - x) - 0.22, 0.45, title, size=title_size,
        color=C["navy_deep"], bold=True, font=FONT_HEAD)
    if body:
        txt(slide, x + 0.27, y + 0.74, w - 0.52, h - 0.9, body, size=body_size,
            color=C["muted"], spacing=1.16)
    if items:
        bullets(slide, x + 0.27, y + 0.76, w - 0.52, h - 0.9, items,
                size=body_size, gap=5)
    return None


def kpi(slide, x, y, w, h, value, label, accent=None, note=None):
    accent = accent or C["primary"]
    box(slide, x, y, w, h, C["card"], radius=0.06, stroke=C["border"],
        stroke_w=0.75, shdw=True)
    box(slide, x + 0.2, y + 0.2, 0.46, 0.06, accent, radius=0.2)
    txt(slide, x + 0.2, y + 0.42, w - 0.4, 0.62, value, size=29,
        color=C["navy_deep"], bold=True, font=FONT_HEAD)
    txt(slide, x + 0.2, y + 1.10, w - 0.4, 0.4, label, size=11, color=C["text"],
        bold=True)
    if note:
        txt(slide, x + 0.2, y + 1.48, w - 0.4, 0.34, note, size=9.5,
            color=C["muted"])


def table(slide, x, y, w, h, headers, rows, widths=None, head_bg=None,
          body_size=10.5, head_size=10.5, row_h=None, aligns=None):
    nrows, ncols = len(rows) + 1, len(headers)
    shape = slide.shapes.add_table(nrows, ncols, Inches(x), Inches(y), Inches(w), Inches(h))
    t = shape.table
    if widths:
        total = sum(widths)
        for i, width in enumerate(widths):
            t.columns[i].width = Inches(w * width / total)
    if row_h:
        for i, rh in enumerate(row_h):
            t.rows[i].height = Inches(rh)
    for j, label in enumerate(headers):
        cell = t.cell(0, j)
        cell.fill.solid()
        cell.fill.fore_color.rgb = rgb(head_bg or C["navy"])
        cell.margin_left = cell.margin_right = Inches(0.12)
        cell.margin_top = cell.margin_bottom = Inches(0.05)
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        tf = cell.text_frame
        tf.clear()
        p = tf.paragraphs[0]
        p.text = label
        p.alignment = (aligns[j] if aligns else PP_ALIGN.LEFT)
        for r in p.runs:
            r.font.name = FONT_BODY
            r.font.size = Pt(head_size)
            r.font.bold = True
            r.font.color.rgb = rgb(C["white"])
    for i, row in enumerate(rows, start=1):
        for j, value in enumerate(row):
            cell = t.cell(i, j)
            cell.fill.solid()
            cell.fill.fore_color.rgb = rgb(C["white"] if i % 2 else "F1F5F9")
            cell.margin_left = cell.margin_right = Inches(0.12)
            cell.margin_top = cell.margin_bottom = Inches(0.04)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            tf = cell.text_frame
            tf.clear()
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.text = str(value)
            p.alignment = (aligns[j] if aligns else PP_ALIGN.LEFT)
            for r in p.runs:
                r.font.name = FONT_BODY
                r.font.size = Pt(body_size)
                r.font.color.rgb = rgb(C["text"] if j == 0 else C["muted"])
                r.font.bold = (j == 0)
    return shape


def flow(slide, x, y, w, h, steps, accent=None, size=11.5):
    """Horizontal process flow with numbered rounded boxes and arrows."""
    accent = accent or C["primary"]
    n = len(steps)
    gap = 0.34
    bw = (w - gap * (n - 1)) / n
    for i, (title, detail) in enumerate(steps):
        sx = x + i * (bw + gap)
        box(slide, sx, y, bw, h, C["card"], radius=0.08, stroke=C["border"],
            stroke_w=0.75, shdw=True)
        box(slide, sx, y, bw, 0.075, accent, radius=0.2)
        chip(slide, sx + 0.16, y + 0.20, 0.34, 0.30, str(i + 1), bg=accent,
             fg=C["white"], size=10)
        txt(slide, sx + 0.16, y + 0.62, bw - 0.32, 0.44, title, size=size,
            color=C["navy_deep"], bold=True)
        txt(slide, sx + 0.16, y + 1.08, bw - 0.32, h - 1.2, detail, size=9.6,
            color=C["muted"], spacing=1.10)
        if i < n - 1:
            arrow(slide, sx + bw + 0.07, y + h / 2 - 0.09, 0.20, 0.18,
                  color=C["secondary"])


def stat_strip(slide, x, y, w, h, pairs, accent=None):
    """A compact row of inline statistics: value + label."""
    accent = accent or C["primary"]
    n = len(pairs)
    cw = w / n
    for i, (value, label) in enumerate(pairs):
        px = x + i * cw
        if i:
            connector(slide, px, y + 0.16, px, y + h - 0.16, C["border"], 0.8)
        txt(slide, px + 0.18, y + 0.01, cw - 0.34, 0.38, value, size=20,
            color=accent, bold=True, font=FONT_HEAD)
        txt(slide, px + 0.18, y + 0.40, cw - 0.34, 0.26, label, size=9.3,
            color=C["muted"])


def side_note(slide, x, y, w, h, title, body, accent=None):
    accent = accent or C["warning"]
    box(slide, x, y, w, h, C["soft_amber"], radius=0.06, stroke="FDE68A", stroke_w=0.75)
    txt(slide, x + 0.22, y + 0.16, w - 0.44, 0.28, title, size=11,
        color="92400E", bold=True)
    txt(slide, x + 0.22, y + 0.50, w - 0.44, h - 0.62, body, size=10,
        color="78350F", spacing=1.12)
