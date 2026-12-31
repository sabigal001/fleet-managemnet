from io import BytesIO
from decimal import Decimal

from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def _naira(value: Decimal | float | int) -> str:
    return f"NGN {Decimal(value):,.2f}"


def generate_fleet_pdf(company, logs, summary: dict, date_label: str) -> bytes:
    """
    Pure-Python PDF report builder using ReportLab (no Cairo/WeasyPrint native deps).
    Safe for PythonAnywhere free and paid tiers.
    """
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"{company.name} Fleet Log Report",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "FleetTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=18,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=4,
    )
    meta_style = ParagraphStyle(
        "FleetMeta",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        textColor=colors.HexColor("#475569"),
    )
    section_style = ParagraphStyle(
        "FleetSection",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=11,
        textColor=colors.HexColor("#0F172A"),
        spaceBefore=12,
        spaceAfter=6,
    )

    elements = [
        Paragraph(f"{company.name} — Fleet Activity Report", title_style),
        Paragraph(
            f"Company ID: <b>{company.company_code}</b> &nbsp;|&nbsp; Period: <b>{date_label}</b> &nbsp;|&nbsp; "
            f"Generated: {timezone.localtime().strftime('%Y-%m-%d %H:%M')}",
            meta_style,
        ),
        Spacer(1, 10),
    ]

    # Financial Summary Card Table
    summary_data = [
        ["Gross Revenue", "Total Expenses / Fuel", "Net Profit", "Approved Logs"],
        [
            _naira(summary["total_revenue"]),
            _naira(summary["total_expenses"]),
            _naira(summary["net_profit"]),
            str(summary["approved_count"]),
        ],
    ]
    summary_table = Table(summary_data, colWidths=[45 * mm, 45 * mm, 45 * mm, 42 * mm])
    summary_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 8.5),
                ("ALIGN", (0, 0), (-1, -1), "LEFT"),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#F1F5F9")),
                ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 1), (-1, 1), 10),
                ("TEXTCOLOR", (2, 1), (2, 1), colors.HexColor("#047857")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
            ]
        )
    )
    elements.append(summary_table)

    elements.append(Paragraph("Itemized Approved Logs", section_style))

    table_rows = [["Date", "Truck", "Title / Notes", "Driver", "Revenue", "Expenses", "Net Profit"]]
    for log in logs:
        plate = log.truck.plate_number
        if log.truck.color:
            plate = f"{plate}\n({log.truck.color})"
        title_text = (log.title or "").strip()
        route_str = ""
        if getattr(log, "origin", "") or getattr(log, "destination", ""):
            route_str = f"\n{log.origin or '?'} -> {log.destination or '?'}"
        notes_short = (log.notes or "-")[:42]
        custom_bits = []
        if getattr(log, "custom_data", None):
            for k, v in list(log.custom_data.items())[:3]:
                custom_bits.append(f"{k}: {v}")
        custom_str = f"\n{', '.join(custom_bits)}" if custom_bits else ""
        rcpt_count = log.receipts.count()
        rcpt_tag = f"\n[{rcpt_count} receipt(s)]" if rcpt_count else ""
        desc = f"{title_text}{route_str}\n{notes_short}{custom_str}{rcpt_tag}" if title_text else f"{route_str.lstrip()}\n{notes_short}{custom_str}{rcpt_tag}"
        table_rows.append(
            [
                log.log_date.strftime("%Y-%m-%d"),
                plate,
                desc[:80],
                log.driver.full_name,
                _naira(log.revenue_ngn),
                _naira(log.expense_ngn),
                _naira(log.net_profit_ngn),
            ]
        )

    if len(table_rows) == 1:
        table_rows.append(["—", "—", "No approved logs in this period.", "—", "—", "—", "—"])

    log_table = Table(
        table_rows,
        colWidths=[19 * mm, 22 * mm, 36 * mm, 24 * mm, 25 * mm, 25 * mm, 26 * mm],
        repeatRows=1,
    )
    log_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 8),
                ("FONTSIZE", (0, 1), (-1, -1), 7.5),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#CBD5E1")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(log_table)

    elements.append(Spacer(1, 12))
    elements.append(
        Paragraph(
            "Generated by FleetLog — Low-Data Commercial Truck Fleet Management PWA.",
            meta_style,
        )
    )

    doc.build(elements)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
