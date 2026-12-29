"""ATS-friendly single-column vector PDF generator.

Uses PyMuPDF (fitz) when installed for rich layout, and falls back seamlessly
to a zero-dependency pure-Python PDF 1.4 writer with standard Helvetica fonts
so downloads always produce a real, text-selectable, ATS-parseable PDF file.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class ResumeExperienceItem(BaseModel):
    role: str = ""
    company: str = ""
    duration: str = ""
    highlights: list[str] = Field(default_factory=list)


class ResumeProjectItem(BaseModel):
    name: str = ""
    tech_stack: list[str] = Field(default_factory=list)
    summary: str = ""
    highlights: list[str] = Field(default_factory=list)


class ResumeEducationItem(BaseModel):
    institution: str = ""
    degree: str = ""
    graduation_year: str = ""
    grade: str = ""


class ResumeBuilderPayload(BaseModel):
    full_name: str = "Your Name"
    headline: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    github: str = ""
    linkedin: str = ""
    portfolio: str = ""
    summary: str = ""
    skills: list[str] = Field(default_factory=list)
    experience: list[ResumeExperienceItem] = Field(default_factory=list)
    projects: list[ResumeProjectItem] = Field(default_factory=list)
    education: list[ResumeEducationItem] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    template: Literal["classic", "modern", "compact"] = "classic"


# ---------------------------------------------------------------------------
# Pure-Python PDF 1.4 helpers (zero external dependencies)
# ---------------------------------------------------------------------------

_PAGE_WIDTH = 595.28   # A4 pt
_PAGE_HEIGHT = 841.89  # A4 pt

_ASCII_MAP = str.maketrans(
    {
        "\u2013": "-",
        "\u2014": "--",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2022": "-",
        "\u2026": "...",
        "\u00a0": " ",
        "\u2212": "-",
    }
)


def _pdf_escape(text: str) -> str:
    """Normalize to WinAnsi/ASCII-safe text and escape PDF string literals."""
    normalized = text.translate(_ASCII_MAP).encode("latin-1", "replace").decode("latin-1")
    return normalized.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _estimate_char_width(font_size: float, bold: bool = False) -> float:
    return font_size * (0.52 if bold else 0.48)


def _wrap_text(text: str, max_width: float, font_size: float, bold: bool = False) -> list[str]:
    cleaned = " ".join(text.split())
    if not cleaned:
        return []
    max_chars = max(12, int(max_width / _estimate_char_width(font_size, bold)))
    words = cleaned.split(" ")
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = word if not current else f"{current} {word}"
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                lines.append(current)
            # Hard-split extraordinarily long single tokens (e.g. URLs)
            while len(word) > max_chars:
                lines.append(word[:max_chars])
                word = word[max_chars:]
            current = word
    if current:
        lines.append(current)
    return lines


def _build_pdf_bytes(page_streams: list[str]) -> bytes:
    """Assemble a valid multi-page PDF 1.4 binary with Helvetica Type1 fonts."""
    objects: list[bytes] = []

    def add_obj(body: bytes) -> int:
        objects.append(body)
        return len(objects)

    # 1: Catalog (placeholder kids patched after pages built)
    catalog_id = add_obj(b"")
    # 2: Pages node (placeholder)
    pages_id = add_obj(b"")
    # 3: Regular Helvetica
    font_reg_id = add_obj(
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
    )
    # 4: Bold Helvetica
    font_bold_id = add_obj(
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
    )

    page_ids: list[int] = []
    for stream_str in page_streams:
        stream_bytes = stream_str.encode("latin-1", "replace")
        content_id = add_obj(
            f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream"
        )
        page_id = add_obj(
            (
                f"<< /Type /Page /Parent {pages_id} 0 R "
                f"/MediaBox [0 0 {_PAGE_WIDTH:.2f} {_PAGE_HEIGHT:.2f}] "
                f"/Resources << /Font << /F1 {font_reg_id} 0 R /F2 {font_bold_id} 0 R >> >> "
                f"/Contents {content_id} 0 R >>"
            ).encode("ascii")
        )
        page_ids.append(page_id)

    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects[pages_id - 1] = (
        f"<< /Type /Pages /Kids [ {kids} ] /Count {len(page_ids)} >>".encode("ascii")
    )
    objects[catalog_id - 1] = (
        f"<< /Type /Catalog /Pages {pages_id} 0 R >>".encode("ascii")
    )

    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for idx, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out.extend(f"{idx} 0 obj\n".encode("ascii"))
        out.extend(body)
        out.extend(b"\nendobj\n")

    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))

    out.extend(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root {catalog_id} 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(out)


def generate_ats_resume_pdf(payload: ResumeBuilderPayload) -> bytes:
    """Render a clean, single-column, ATS-parseable A4 PDF from structured resume data."""
    compact = payload.template == "compact"
    modern = payload.template == "modern"

    margin_x = 38.0 if compact else 44.0
    margin_top = 36.0 if compact else 44.0
    margin_bottom = 34.0 if compact else 42.0
    content_width = _PAGE_WIDTH - (2 * margin_x)

    body_size = 8.8 if compact else 9.6
    line_h = 11.4 if compact else 13.0
    section_gap = 9.0 if compact else 12.5
    header_size = 18.0 if compact else 21.0
    heading_size = 9.4 if compact else 10.2

    # Accent RGB (muted indigo for Modern, crisp charcoal for Classic/Compact)
    accent_rgb = (0.31, 0.36, 0.78) if modern else (0.10, 0.10, 0.12)
    muted_rgb = (0.36, 0.37, 0.42)
    text_rgb = (0.08, 0.08, 0.10)

    pages: list[list[str]] = [[]]
    y = _PAGE_HEIGHT - margin_top

    def ensure_space(needed: float) -> None:
        nonlocal y
        if y - needed < margin_bottom:
            pages.append([])
            y = _PAGE_HEIGHT - margin_top

    def emit_text(
        text: str,
        x: float,
        ypos: float,
        size: float,
        bold: bool = False,
        rgb: tuple[float, float, float] = text_rgb,
    ) -> None:
        font = "F2" if bold else "F1"
        r, g, b = rgb
        pages[-1].append(
            f"BT /{font} {size:.2f} Tf {r:.3f} {g:.3f} {b:.3f} rg "
            f"1 0 0 1 {x:.2f} {ypos:.2f} Tm ({_pdf_escape(text)}) Tj ET"
        )

    def emit_rule(ypos: float, width: float = 0.65, rgb: tuple[float, float, float] = accent_rgb) -> None:
        r, g, b = rgb
        pages[-1].append(
            f"q {width:.2f} w {r:.3f} {g:.3f} {b:.3f} RG "
            f"{margin_x:.2f} {ypos:.2f} m {_PAGE_WIDTH - margin_x:.2f} {ypos:.2f} l S Q"
        )

    def add_section_heading(title: str) -> None:
        nonlocal y
        y -= section_gap
        ensure_space(26.0)
        emit_text(title.upper(), margin_x, y, heading_size, bold=True, rgb=accent_rgb)
        y -= 4.0
        emit_rule(y, width=0.8 if modern else 0.55, rgb=accent_rgb if modern else (0.25, 0.25, 0.28))
        y -= line_h + 1.0

    def add_bullet(text: str) -> None:
        nonlocal y
        cleaned = text.strip()
        if not cleaned:
            return
        bullet_indent = 10.0
        lines = _wrap_text(cleaned, content_width - bullet_indent, body_size)
        ensure_space(len(lines) * line_h + 2.0)
        for i, line in enumerate(lines):
            if i == 0:
                emit_text("-", margin_x + 2.0, y, body_size, bold=True, rgb=accent_rgb)
            emit_text(line, margin_x + bullet_indent, y, body_size, bold=False, rgb=text_rgb)
            y -= line_h

    # --- Header ---
    name = (payload.full_name or "Your Name").strip()
    emit_text(name, margin_x, y, header_size, bold=True, rgb=text_rgb)
    y -= header_size * 0.78

    if payload.headline.strip():
        emit_text(payload.headline.strip(), margin_x, y, body_size + 0.5, bold=False, rgb=accent_rgb)
        y -= line_h

    contact_parts = [
        p.strip()
        for p in [
            payload.email,
            payload.phone,
            payload.location,
            payload.github,
            payload.linkedin,
            payload.portfolio,
        ]
        if p and p.strip()
    ]
    if contact_parts:
        contact_line = "  |  ".join(contact_parts)
        for line in _wrap_text(contact_line, content_width, body_size - 0.6):
            emit_text(line, margin_x, y, body_size - 0.6, rgb=muted_rgb)
            y -= line_h - 1.5

    y -= 2.0
    emit_rule(y, width=1.1, rgb=accent_rgb)
    y -= 4.0

    # --- Summary ---
    if payload.summary.strip():
        add_section_heading("Summary")
        for line in _wrap_text(payload.summary.strip(), content_width, body_size):
            ensure_space(line_h)
            emit_text(line, margin_x, y, body_size, rgb=text_rgb)
            y -= line_h

    # --- Skills ---
    skills = [s.strip() for s in payload.skills if s.strip()]
    if skills:
        add_section_heading("Technical Skills")
        skills_text = ", ".join(skills)
        for line in _wrap_text(skills_text, content_width, body_size):
            ensure_space(line_h)
            emit_text(line, margin_x, y, body_size, rgb=text_rgb)
            y -= line_h

    # --- Experience ---
    exp_items = [e for e in payload.experience if e.role.strip() or e.company.strip()]
    if exp_items:
        add_section_heading("Experience")
        for idx, exp in enumerate(exp_items):
            if idx > 0:
                y -= 4.5
            ensure_space(line_h * 2)
            header = " - ".join([p for p in [exp.role.strip(), exp.company.strip()] if p])
            emit_text(header, margin_x, y, body_size + 0.3, bold=True, rgb=text_rgb)
            if exp.duration.strip():
                dur = exp.duration.strip()
                dur_x = _PAGE_WIDTH - margin_x - (len(dur) * _estimate_char_width(body_size - 0.4))
                emit_text(dur, max(margin_x + 220, dur_x), y, body_size - 0.4, rgb=muted_rgb)
            y -= line_h
            for h in exp.highlights:
                add_bullet(h)

    # --- Projects ---
    proj_items = [p for p in payload.projects if p.name.strip() or p.highlights]
    if proj_items:
        add_section_heading("Projects")
        for idx, proj in enumerate(proj_items):
            if idx > 0:
                y -= 4.5
            ensure_space(line_h * 2)
            title = proj.name.strip() or "Project"
            stack = ", ".join([s.strip() for s in proj.tech_stack if s.strip()])
            line_text = f"{title}  ({stack})" if stack else title
            for wrapped in _wrap_text(line_text, content_width, body_size + 0.3, bold=True):
                emit_text(wrapped, margin_x, y, body_size + 0.3, bold=True, rgb=text_rgb)
                y -= line_h
            if proj.summary.strip():
                for sline in _wrap_text(proj.summary.strip(), content_width, body_size - 0.2):
                    ensure_space(line_h)
                    emit_text(sline, margin_x, y, body_size - 0.2, rgb=muted_rgb)
                    y -= line_h - 0.8
            for h in proj.highlights:
                add_bullet(h)

    # --- Education ---
    edu_items = [e for e in payload.education if e.institution.strip() or e.degree.strip()]
    if edu_items:
        add_section_heading("Education")
        for idx, edu in enumerate(edu_items):
            if idx > 0:
                y -= 3.0
            ensure_space(line_h * 2)
            emit_text(edu.institution.strip() or "Institution", margin_x, y, body_size + 0.2, bold=True)
            if edu.graduation_year.strip():
                yr = edu.graduation_year.strip()
                yr_x = _PAGE_WIDTH - margin_x - (len(yr) * _estimate_char_width(body_size - 0.4))
                emit_text(yr, max(margin_x + 260, yr_x), y, body_size - 0.4, rgb=muted_rgb)
            y -= line_h
            sub = "  |  ".join([p for p in [edu.degree.strip(), edu.grade.strip()] if p])
            if sub:
                emit_text(sub, margin_x, y, body_size - 0.2, rgb=muted_rgb)
                y -= line_h

    # --- Certifications ---
    certs = [c.strip() for c in payload.certifications if c.strip()]
    if certs:
        add_section_heading("Certifications & Achievements")
        for cert in certs:
            add_bullet(cert)

    page_streams = ["\n".join(cmds) for cmds in pages if cmds]
    return _build_pdf_bytes(page_streams)
