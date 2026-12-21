
"""Generate a read-only AeroInspect AI inspection PDF."""

from collections import Counter, defaultdict
from datetime import datetime, timezone
from html import escape
from io import BytesIO
from pathlib import Path

from PIL import (
    Image as PILImage,
    ImageOps,
    UnidentifiedImageError,
)

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import (
    getSampleStyleSheet,
    ParagraphStyle,
)
from reportlab.platypus import (
    Image as PDFImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from sqlmodel import Session, col, select

from ..models import (
    Inspection,
    InspectionImage,
    ImageAnalysis,
    ImageDetection,
)

from ..routers.images import UPLOAD_ROOT


# ============================================================
# CONFIGURATION
# ============================================================

ROOT = Path(UPLOAD_ROOT).resolve()

PAGE_WIDTH = A4[0] - 88

PREVIEW_LIMIT = 12


# ============================================================
# SAFE TEXT AND FILE HANDLING
# ============================================================

def _safe_text(value, limit=120):

    text = (
        str(value)
        if value is not None
        else "Not provided"
    )

    if len(text) > limit:
        text = text[:limit] + "..."

    return escape(text)


def _resolve_upload_path(path):

    if not path:
        return None

    target = (
        ROOT / str(path)
    ).resolve()

    if not target.is_relative_to(ROOT):
        return None

    if not target.is_file():
        return None

    return target


# ============================================================
# PREPARE IMAGE FOR PDF
# ============================================================

def _preview_flowable(path):

    candidate = _resolve_upload_path(path)

    if candidate is None:
        return None

    try:

        with PILImage.open(candidate) as image:

            # Avoid embedding excessively large images.
            if image.width * image.height > 35_000_000:
                return None

            image = ImageOps.exif_transpose(image)

            image.thumbnail((1100, 760))

            if image.mode in ("RGBA", "LA"):

                canvas = PILImage.new(
                    "RGB",
                    image.size,
                    "white",
                )

                canvas.paste(
                    image,
                    mask=image.getchannel("A"),
                )

                image = canvas

            else:
                image = image.convert("RGB")

            output = BytesIO()

            image.save(
                output,
                format="JPEG",
                quality=78,
                optimize=True,
            )

            output.seek(0)

            width, height = image.size

            scale = min(
                460 / width,
                215 / height,
            )

            return PDFImage(
                output,
                width=width * scale,
                height=height * scale,
            )

    except (
        OSError,
        ValueError,
        UnidentifiedImageError,
        PILImage.DecompressionBombError,
    ):
        return None


# ============================================================
# PAGE FOOTER
# ============================================================

def _page_footer(canvas, doc):

    canvas.saveState()

    canvas.setStrokeColor(
        colors.HexColor("#D4DDE7")
    )

    canvas.line(
        44,
        39,
        A4[0] - 44,
        39,
    )

    canvas.setFont(
        "Helvetica",
        8,
    )

    canvas.setFillColor(
        colors.HexColor("#63758A")
    )

    canvas.drawString(
        44,
        25,
        "AeroInspect AI | Preliminary computer-vision findings",
    )

    canvas.drawRightString(
        A4[0] - 44,
        25,
        f"Page {doc.page}",
    )

    canvas.restoreState()


# ============================================================
# GENERATE INSPECTION PDF
# ============================================================

def generate_inspection_pdf(
    session: Session,
    inspection_id: int,
    max_previews: int = 8,
) -> bytes:

    # --------------------------------------------------------
    # 1. LOAD INSPECTION
    # --------------------------------------------------------

    inspection = session.get(
        Inspection,
        inspection_id,
    )

    if inspection is None:
        raise ValueError(
            "Inspection not found"
        )

    images = session.exec(
        select(InspectionImage)
        .where(
            InspectionImage.inspection_id
            == inspection_id
        )
        .order_by(InspectionImage.id)
    ).all()

    image_ids = [
        image.id
        for image in images
        if image.id is not None
    ]

    # --------------------------------------------------------
    # 2. LATEST ANALYSIS PER IMAGE
    # --------------------------------------------------------

    analyses = (
        session.exec(
            select(ImageAnalysis)
            .where(
                col(ImageAnalysis.image_id).in_(
                    image_ids
                )
            )
            .order_by(
                ImageAnalysis.id.desc()
            )
        ).all()
        if image_ids
        else []
    )

    latest_by_image = {}

    for analysis in analyses:

        latest_by_image.setdefault(
            analysis.image_id,
            analysis,
        )

    analysis_ids = [
        analysis.id
        for analysis in latest_by_image.values()
        if analysis.id is not None
    ]

    # --------------------------------------------------------
    # 3. LOAD CURRENT PREDICTIONS
    # --------------------------------------------------------

    detections = (
        session.exec(
            select(ImageDetection)
            .where(
                col(ImageDetection.analysis_id).in_(
                    analysis_ids
                )
            )
        ).all()
        if analysis_ids
        else []
    )

    detection_map = defaultdict(list)

    for detection in detections:

        detection_map[
            detection.analysis_id
        ].append(detection)

    counts = Counter(
        detection.defect_type
        for detection in detections
    )

    # --------------------------------------------------------
    # 4. PDF STYLES
    # --------------------------------------------------------

    styles = getSampleStyleSheet()

    styles.add(
        ParagraphStyle(
            name="AeroTitle",
            parent=styles["Title"],
            fontName="Helvetica-Bold",
            fontSize=19,
            leading=23,
            textColor=colors.HexColor(
                "#12324E"
            ),
            spaceAfter=8,
        )
    )

    styles.add(
        ParagraphStyle(
            name="AeroHeading",
            parent=styles["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=11,
            leading=15,
            textColor=colors.HexColor(
                "#0B6D85"
            ),
            spaceBefore=14,
            spaceAfter=8,
        )
    )

    styles.add(
        ParagraphStyle(
            name="AeroBody",
            parent=styles["BodyText"],
            fontSize=9,
            leading=13,
            textColor=colors.HexColor(
                "#24384C"
            ),
            spaceAfter=5,
        )
    )

    styles.add(
        ParagraphStyle(
            name="AeroSmall",
            parent=styles["BodyText"],
            fontSize=8,
            leading=11,
            textColor=colors.HexColor(
                "#526477"
            ),
            spaceAfter=4,
        )
    )

    styles.add(
        ParagraphStyle(
            name="AeroCell",
            parent=styles["BodyText"],
            fontSize=8,
            leading=11,
            textColor=colors.HexColor(
                "#24384C"
            ),
        )
    )

    # --------------------------------------------------------
    # 5. PDF HELPERS
    # --------------------------------------------------------

    def para(
        value,
        style="AeroBody",
    ):

        return Paragraph(
            _safe_text(value),
            styles[style],
        )

    def table(rows, widths):

        result = Table(
            rows,
            colWidths=widths,
            hAlign="LEFT",
            repeatRows=1,
        )

        result.setStyle(
            TableStyle([
                (
                    "BACKGROUND",
                    (0, 0),
                    (-1, 0),
                    colors.HexColor("#E8F1F7"),
                ),
                (
                    "GRID",
                    (0, 0),
                    (-1, -1),
                    0.4,
                    colors.HexColor("#D4DDE7"),
                ),
                (
                    "VALIGN",
                    (0, 0),
                    (-1, -1),
                    "TOP",
                ),
                (
                    "LEFTPADDING",
                    (0, 0),
                    (-1, -1),
                    7,
                ),
                (
                    "RIGHTPADDING",
                    (0, 0),
                    (-1, -1),
                    7,
                ),
                (
                    "TOPPADDING",
                    (0, 0),
                    (-1, -1),
                    6,
                ),
                (
                    "BOTTOMPADDING",
                    (0, 0),
                    (-1, -1),
                    6,
                ),
            ])
        )

        return result

    # --------------------------------------------------------
    # 6. INITIALIZE PDF
    # --------------------------------------------------------

    output = BytesIO()

    doc = SimpleDocTemplate(
        output,
        pagesize=A4,
        rightMargin=44,
        leftMargin=44,
        topMargin=45,
        bottomMargin=54,
        title=(
            f"AeroInspect AI - "
            f"Inspection {inspection_id}"
        ),
        author="AeroInspect AI",
    )

    story = [
        Paragraph(
            "AeroInspect AI",
            styles["AeroTitle"],
        ),
        para(
            "Infrastructure inspection report - "
            "AI-assisted, not verified",
            "AeroSmall",
        ),
        para(
            "Report generated: "
            f"{datetime.now(timezone.utc):%d %B %Y, %H:%M UTC}",
            "AeroSmall",
        ),
    ]

    # --------------------------------------------------------
    # 7. INSPECTION DETAILS
    # --------------------------------------------------------

    story.append(
        Paragraph(
            "1. Inspection details",
            styles["AeroHeading"],
        )
    )

    story.append(
        table([
            [
                para("Field", "AeroCell"),
                para("Value", "AeroCell"),
            ],
            [
                para("Inspection ID", "AeroCell"),
                para(inspection.id, "AeroCell"),
            ],
            [
                para("Asset name", "AeroCell"),
                para(
                    inspection.asset_name,
                    "AeroCell",
                ),
            ],
            [
                para("Location", "AeroCell"),
                para(
                    getattr(
                        inspection,
                        "location",
                        None,
                    ),
                    "AeroCell",
                ),
            ],
            [
                para("Status", "AeroCell"),
                para(
                    getattr(
                        inspection,
                        "status",
                        None,
                    ),
                    "AeroCell",
                ),
            ],
        ], [
            140,
            PAGE_WIDTH - 140,
        ])
    )

    # --------------------------------------------------------
    # 8. FINDINGS OVERVIEW
    # --------------------------------------------------------

    analyzed = len(
        latest_by_image
    )

    story.append(
        Paragraph(
            "2. Findings overview",
            styles["AeroHeading"],
        )
    )

    story.append(
        table([
            [
                para("Metric", "AeroCell"),
                para("Count", "AeroCell"),
            ],
            [
                para(
                    "Uploaded images",
                    "AeroCell",
                ),
                para(
                    len(images),
                    "AeroCell",
                ),
            ],
            [
                para(
                    "Analyzed images",
                    "AeroCell",
                ),
                para(
                    analyzed,
                    "AeroCell",
                ),
            ],
            [
                para(
                    "Images not yet analyzed",
                    "AeroCell",
                ),
                para(
                    len(images) - analyzed,
                    "AeroCell",
                ),
            ],
            [
                para(
                    "AI-predicted defects",
                    "AeroCell",
                ),
                para(
                    len(detections),
                    "AeroCell",
                ),
            ],
        ], [
            PAGE_WIDTH - 100,
            100,
        ])
    )

    # --------------------------------------------------------
    # 9. DEFECT DISTRIBUTION
    # --------------------------------------------------------

    story.append(
        Paragraph(
            "3. Predicted defect categories",
            styles["AeroHeading"],
        )
    )

    known_types = {
        "crack",
        "spalling",
        "moisture",
    }

    defect_types = [
        "crack",
        "spalling",
        "moisture",
    ] + sorted(
        name
        for name in counts
        if name not in known_types
    )

    category_rows = [
        [
            para("Category", "AeroCell"),
            para("Predictions", "AeroCell"),
        ],
    ]

    for name in defect_types:

        category_rows.append([
            para(
                name.title(),
                "AeroCell",
            ),
            para(
                counts[name],
                "AeroCell",
            ),
        ])

    story.append(
        table(
            category_rows,
            [
                PAGE_WIDTH - 100,
                100,
            ],
        )
    )

    # --------------------------------------------------------
    # 10. IMAGE EVIDENCE
    # --------------------------------------------------------

    story.append(
        Paragraph(
            "4. Image evidence",
            styles["AeroHeading"],
        )
    )

    if not images:

        story.append(
            para(
                "No inspection images have been uploaded."
            )
        )

    else:

        limit = min(
            max_previews,
            PREVIEW_LIMIT,
        )

        if len(images) > limit:

            story.append(
                para(
                    f"Showing image evidence for "
                    f"the first {limit} of "
                    f"{len(images)} images. "
                    "Summary counts above include "
                    "all uploaded images.",
                    "AeroSmall",
                )
            )

        for index, image in enumerate(
            images[:limit],
            start=1,
        ):

            analysis = latest_by_image.get(
                image.id
            )

            findings = (
                detection_map.get(
                    analysis.id,
                    [],
                )
                if analysis
                else []
            )

            story.append(
                Paragraph(
                    f"Image {index}: "
                    f"{_safe_text(image.original_filename, 85)}",
                    styles["AeroHeading"],
                )
            )

            if analysis:

                analysis_info = (
                    f"#{analysis.id} "
                    f"({analysis.model_name}, "
                    f"threshold "
                    f"{analysis.confidence_threshold:.0%})"
                )

            else:
                analysis_info = "Not analyzed"

            story.append(
                para(
                    f"Image ID: {image.id} | "
                    f"Latest analysis: {analysis_info}",
                    "AeroSmall",
                )
            )

            if analysis:

                finding_counts = Counter(
                    d.defect_type
                    for d in findings
                )

                summary = ", ".join(
                    f"{name}: {count}"
                    for name, count
                    in sorted(
                        finding_counts.items()
                    )
                )

                story.append(
                    para(
                        f"Predicted defects: "
                        f"{len(findings)}. "
                        + (
                            summary
                            if summary
                            else (
                                "No predictions above "
                                "the chosen threshold."
                            )
                        )
                    )
                )

            # Prefer annotated image if available.
            image_path = (
                analysis.annotated_path
                if analysis
                else image.storage_path
            )

            preview = _preview_flowable(
                image_path
            )

            # Fall back to original photograph.
            if preview is None and analysis is not None:

                preview = _preview_flowable(
                    image.storage_path
                )

            if preview:

                story.append(preview)

                story.append(
                    Spacer(1, 6)
                )

            else:

                story.append(
                    para(
                        "Image preview unavailable.",
                        "AeroSmall",
                    )
                )

            # Display a bounded detection table.
            if findings:

                rows = [[
                    para("Type", "AeroCell"),
                    para("Confidence", "AeroCell"),
                    para(
                        "Box [x1,y1,x2,y2] (px)",
                        "AeroCell",
                    ),
                ]]

                for detection in findings[:8]:

                    rows.append([
                        para(
                            detection.defect_type.title(),
                            "AeroCell",
                        ),
                        para(
                            f"{detection.confidence:.1%}",
                            "AeroCell",
                        ),
                        para(
                            f"{detection.x1:.0f}, "
                            f"{detection.y1:.0f}, "
                            f"{detection.x2:.0f}, "
                            f"{detection.y2:.0f}",
                            "AeroCell",
                        ),
                    ])

                story.append(
                    table(
                        rows,
                        [
                            115,
                            90,
                            PAGE_WIDTH - 205,
                        ],
                    )
                )

                if len(findings) > 8:

                    story.append(
                        para(
                            "Showing first 8 of "
                            f"{len(findings)} "
                            "predictions for this image.",
                            "AeroSmall",
                        )
                    )

    # --------------------------------------------------------
    # 11. LIMITATIONS
    # --------------------------------------------------------

    story.append(
        Paragraph(
            "5. Interpretation and limitations",
            styles["AeroHeading"],
        )
    )

    story.append(
        para(
            "This report contains computer-vision "
            "predictions, not confirmed damage "
            "measurements. Confidence scores indicate "
            "model confidence, not validated accuracy "
            "or structural severity. Image coordinates "
            "are pixel locations, not GPS coordinates. "
            "A qualified inspector must review the "
            "original imagery and all important findings "
            "before making maintenance or safety "
            "decisions."
        )
    )

    # --------------------------------------------------------
    # 12. GENERATE PDF BYTES
    # --------------------------------------------------------

    doc.build(
        story,
        onFirstPage=_page_footer,
        onLaterPages=_page_footer,
    )

    return output.getvalue()
