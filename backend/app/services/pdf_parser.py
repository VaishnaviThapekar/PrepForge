"""PDF text extraction service built on PyMuPDF (fitz)."""

from __future__ import annotations

import asyncio
import re

import fitz  # PyMuPDF


class PDFExtractionError(ValueError):
    """Raised when uploaded PDF bytes are invalid, encrypted, or yield no text."""


def _clean_extracted_text(raw: str) -> str:
    """Normalize whitespace, preserve line breaks for bullets, strip null bytes."""
    text = raw.replace("\x00", "")
    # Normalize common bullet glyphs to a consistent marker for downstream LLM parsing
    text = re.sub(r"[•▪◦●‣⁃]", "- ", text)
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    # Collapse runs of 3+ blank lines to at most 1 blank line
    cleaned_lines: list[str] = []
    blank_count = 0
    for line in lines:
        if not line:
            blank_count += 1
            if blank_count <= 1:
                cleaned_lines.append("")
        else:
            blank_count = 0
            cleaned_lines.append(line)
    return "\n".join(cleaned_lines).strip()


def extract_text_from_pdf_bytes_sync(pdf_bytes: bytes) -> str:
    """Synchronously extract cleaned text from raw PDF bytes using PyMuPDF."""
    if not pdf_bytes:
        raise PDFExtractionError("Uploaded PDF file is empty.")

    if not pdf_bytes[:1024].lstrip().startswith(b"%PDF"):
        raise PDFExtractionError("File does not appear to be a valid PDF document.")

    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:
        raise PDFExtractionError(f"Unable to open PDF document: {exc}") from exc

    try:
        if doc.is_encrypted:
            raise PDFExtractionError(
                "Password-protected PDFs are not supported. Please upload an unlocked PDF."
            )

        page_texts: list[str] = []
        for page_index in range(len(doc)):
            page = doc.load_page(page_index)
            page_text = page.get_text("text", sort=True)
            if page_text and page_text.strip():
                page_texts.append(page_text)

        combined = _clean_extracted_text("\n\n".join(page_texts))
        if len(combined) < 40:
            raise PDFExtractionError(
                "Could not extract meaningful text from this PDF. "
                "If it is a scanned image, please upload a text-selectable PDF."
            )
        return combined
    finally:
        doc.close()


async def extract_text_from_pdf_bytes(pdf_bytes: bytes) -> str:
    """Asynchronously extract text from PDF bytes without blocking the event loop."""
    return await asyncio.to_thread(extract_text_from_pdf_bytes_sync, pdf_bytes)
