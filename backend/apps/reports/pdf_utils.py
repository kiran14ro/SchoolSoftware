import io
from decimal import Decimal

from django.http import HttpResponse
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, Image
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT


def generate_invoice_pdf(invoice):
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4,
                            leftMargin=20*mm, rightMargin=20*mm,
                            topMargin=20*mm, bottomMargin=20*mm)

    styles = getSampleStyleSheet()
    elements = []

    title_style = ParagraphStyle('Title2', parent=styles['Title'], fontSize=18, spaceAfter=6)
    normal_style = ParagraphStyle('Normal2', parent=styles['Normal'], fontSize=10)

    elements.append(Paragraph("INVOICE", title_style))
    elements.append(Paragraph(f"<b>Invoice No:</b> {invoice.invoice_no}", normal_style))
    elements.append(Paragraph(f"<b>Date:</b> {invoice.issue_date}", normal_style))
    elements.append(Paragraph(f"<b>Due Date:</b> {invoice.due_date}", normal_style))
    elements.append(Paragraph(f"<b>Student:</b> {invoice.student.full_name}", normal_style))
    elements.append(Paragraph(f"<b>Class:</b> {invoice.student.current_class}", normal_style))
    elements.append(Spacer(1, 10))

    table_data = [['#', 'Fee Head', 'Month', 'Amount (Rs.)']]
    for idx, item in enumerate(invoice.items.select_related('fee_head').all(), 1):
        table_data.append([
            str(idx),
            item.fee_head.name,
            item.month or '-',
            f"{item.amount:,.0f}"
        ])

    table_data.append(['', '', 'Subtotal', f"{invoice.total_amount:,.0f}"])
    if invoice.discount > 0:
        table_data.append(['', '', 'Discount', f"-{invoice.discount:,.0f}"])
    # Show the gross fine and the waiver separately so the printed breakdown
    # actually foots to Net Payable (which subtracts the waiver once).
    if invoice.fine > 0:
        table_data.append(['', '', 'Fine', f"+{invoice.fine:,.0f}"])
    waived = sum((item.fine_waived or 0) for item in invoice.items.all())
    if waived > 0:
        table_data.append(['', '', 'Fine Waiver', f"-{waived:,.0f}"])
    net = invoice.total_amount - invoice.discount + invoice.fine - waived
    table_data.append(['', '', 'Net Payable', f"{net:,.0f}"])
    table_data.append(['', '', 'Paid', f"{invoice.amount_paid:,.0f}"])
    table_data.append(['', '', 'Balance Due', f"{max(net - invoice.amount_paid, 0):,.0f}"])

    table = Table(table_data, colWidths=[30, 180, 100, 100])
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0f766e')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTSIZE', (0, 0), (-1, -1), 10),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('ALIGN', (2, 0), (-1, -1), 'RIGHT'),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        ('ROWBACKGROUNDS', (0, 1), (-1, -4), [colors.white, colors.HexColor('#f0fdfa')]),
        ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
        ('BACKGROUND', (0, -1), (-1, -1), colors.HexColor('#d1fae5')),
    ]))

    elements.append(table)
    doc.build(elements)

    buffer.seek(0)
    return buffer


def generate_receipt_pdf(payment):
    from apps.payments.services import build_payment_receipt, amount_in_words

    receipt = build_payment_receipt(payment)
    summary = receipt['summary']
    student_info = receipt.get('student', {}) or {}

    def _n(value):
        try:
            return Decimal(str(value or 0))
        except Exception:
            return Decimal('0')

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4,
                            leftMargin=15*mm, rightMargin=15*mm,
                            topMargin=15*mm, bottomMargin=15*mm)

    styles = getSampleStyleSheet()
    elements = []

    school_name_style = ParagraphStyle('SchoolName', parent=styles['Title'], fontSize=16, spaceAfter=2, alignment=TA_CENTER, textColor=colors.HexColor('#1e40af'))
    school_sub_style = ParagraphStyle('SchoolSub', parent=styles['Normal'], fontSize=8, alignment=TA_CENTER, textColor=colors.grey)
    title_style = ParagraphStyle('ReceiptTitle', parent=styles['Title'], fontSize=14, spaceAfter=4, spaceBefore=6, alignment=TA_CENTER, textColor=colors.HexColor('#1e40af'))
    normal_style = ParagraphStyle('Normal2', parent=styles['Normal'], fontSize=9, leading=13)
    small_style = ParagraphStyle('Small', parent=styles['Normal'], fontSize=7, leading=10, textColor=colors.HexColor('#64748b'))
    bold_style = ParagraphStyle('Bold', parent=styles['Normal'], fontSize=9, leading=13)
    center_style = ParagraphStyle('Center', parent=styles['Normal'], fontSize=9, alignment=TA_CENTER)
    amount_words_style = ParagraphStyle('AmountWords', parent=styles['Normal'], fontSize=8, leading=11, textColor=colors.HexColor('#475569'), spaceBefore=6)
    footer_style = ParagraphStyle('Footer', parent=styles['Normal'], fontSize=7, alignment=TA_CENTER, textColor=colors.HexColor('#94a3b8'), spaceBefore=8)

    # === HEADER ===
    school = getattr(payment, '_school', None)
    school_name = school.name if school else 'School Name'
    school_address = school.address if school else ''
    school_phone = school.phone if school else ''
    school_email = school.email if school else ''
    school_website = school.website if school else ''

    elements.append(Paragraph(school_name, school_name_style))
    if school_address or school_phone:
        contact_parts = [p for p in [school_address, school_phone] if p]
        elements.append(Paragraph(' | '.join(contact_parts), school_sub_style))
    if school_email or school_website:
        contact2 = [p for p in [school_email, school_website] if p]
        elements.append(Paragraph(' | '.join(contact2), school_sub_style))
    elements.append(Spacer(1, 4))

    # Title
    elements.append(Paragraph("STUDENT FEE RECEIPT", title_style))
    elements.append(Spacer(1, 6))

    # === RECEIPT META (session-aware receipt number, not payment_no) ===
    payment_time = payment.created_at.strftime('%I:%M %p') if payment.created_at else ''
    meta_data = [
        ['Receipt No:', receipt['receipt_no'], 'Date (BS):', payment.date_bs or '-'],
        ['Date (AD):', str(payment.date), 'Payment Time:', payment_time],
        ['Payment Mode:', payment.get_payment_mode_display(), 'Collected By:', getattr(payment, '_received_by_name', '-')],
    ]
    if payment.transaction_id:
        meta_data.append(['Transaction ID:', payment.transaction_id, '', ''])

    meta_table = Table(meta_data, colWidths=[70, 140, 70, 140])
    meta_table.setStyle(TableStyle([
        ('FONTSIZE', (0, 0), (-1, -1), 8),
        ('FONTNAME', (0, 0), (0, -1), 'Helvetica-Bold'),
        ('FONTNAME', (2, 0), (2, -1), 'Helvetica-Bold'),
        ('TEXTCOLOR', (0, 0), (0, -1), colors.HexColor('#64748b')),
        ('TEXTCOLOR', (2, 0), (2, -1), colors.HexColor('#64748b')),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ('TOPPADDING', (0, 0), (-1, -1), 2),
    ]))
    elements.append(meta_table)
    elements.append(Spacer(1, 6))

    # === STUDENT INFO (from the authoritative receipt) ===
    student_name = student_info.get('name') or (payment.student.full_name if payment.student else '-')
    class_name = student_info.get('class_name') or '-'
    admission_no = student_info.get('admission_no') or '-'
    roll_no = student_info.get('roll_no') or ''
    father_name = student_info.get('guardian') or ''
    guardian_phone = student_info.get('phone') or ''
    academic_year = receipt.get('academic_year') or '-'

    student_data = [
        ['Student Name:', student_name, 'Class:', class_name],
        ['Admission No:', admission_no, 'Roll No:', roll_no or '-'],
        ['Guardian Name:', father_name or '-', 'Mobile:', guardian_phone or '-'],
        ['Academic Year:', academic_year, '', ''],
    ]
    student_table = Table(student_data, colWidths=[70, 140, 55, 165])
    student_table.setStyle(TableStyle([
        ('FONTSIZE', (0, 0), (-1, -1), 8),
        ('FONTNAME', (0, 0), (0, -1), 'Helvetica-Bold'),
        ('FONTNAME', (2, 0), (2, -1), 'Helvetica-Bold'),
        ('TEXTCOLOR', (0, 0), (0, -1), colors.HexColor('#64748b')),
        ('TEXTCOLOR', (2, 0), (2, -1), colors.HexColor('#64748b')),
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#f8fafc')),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
        ('LINEBELOW', (0, 0), (-1, -2), 0.25, colors.HexColor('#e2e8f0')),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ('TOPPADDING', (0, 0), (-1, -1), 3),
        ('LEFTPADDING', (0, 0), (-1, -1), 6),
    ]))
    elements.append(student_table)
    elements.append(Spacer(1, 8))

    section_title = ParagraphStyle('SectionTitle', parent=styles['Normal'], fontSize=10,
                                       fontName='Helvetica-Bold', textColor=colors.HexColor('#1e40af'),
                                       spaceBefore=6, spaceAfter=4)

    def _money_table(data, widths):
        table = Table(data, colWidths=widths)
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1e40af')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('FONTSIZE', (0, 0), (-1, 0), 6),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 1), (-1, -1), 7),
            ('ALIGN', (0, 0), (0, -1), 'CENTER'),
            ('ALIGN', (3, 0), (-1, -1), 'RIGHT'),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f8fafc')]),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
            ('TOPPADDING', (0, 0), (-1, -1), 3),
        ]))
        return table

    # === 1. PREVIOUS OUTSTANDING DUES (only when this payment settled any) ==
    if receipt['previous_dues']:
        elements.append(Paragraph('1. PREVIOUS OUTSTANDING DUES', section_title))
        prev_data = [['#', 'Fee Head', 'Month', 'Due Before', 'Paid Now', 'Due After']]
        for idx, row in enumerate(receipt['previous_dues'], 1):
            prev_data.append([
                str(idx),
                f"{row['fee_head']}" + (f" ({row['from_session']})" if row.get('from_session') else ''),
                row['month'] or '-',
                f"Rs. {_n(row['due_before']):,.0f}",
                f"Rs. {_n(row['paid_now']):,.0f}",
                f"Rs. {_n(row['due_after']):,.0f}",
            ])
        prev_data.append(['', '', 'Previous Due Paid',
                          f"Rs. {_n(summary['prev_due_before']):,.0f}",
                          f"Rs. {_n(summary['prev_paid']):,.0f}",
                          f"Rs. {_n(summary['prev_due_after']):,.0f}"])
        elements.append(_money_table(prev_data, [18, 130, 55, 70, 70, 70]))
        elements.append(Spacer(1, 4))

    # === 2. CURRENT MONTH FEES (charges touched by this payment) ============
    if receipt['current_items']:
        elements.append(Paragraph('2. CURRENT MONTH FEES', section_title))

        MONTH_ORDER = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra']
        FEE_HEAD_ORDER = ['Tuition Fee', 'Exam Fee', 'Computer Lab Fee', 'Library Fee', 'Admission Fee']
        by_head: dict[str, list[dict]] = {}
        for row in receipt['current_items']:
            head = row.get('fee_head') or 'Other'
            by_head.setdefault(head, []).append(row)

        sorted_heads = sorted(by_head.keys(), key=lambda h: FEE_HEAD_ORDER.index(h) if h in FEE_HEAD_ORDER else 999)

        fee_data = [['#', 'Fee Head', 'Month', 'Gross', 'Discount', 'Fine', 'Net', 'Paid Now', 'Due']]
        fee_style = [
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1e40af')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('FONTSIZE', (0, 0), (-1, 0), 6),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 1), (-1, -1), 7),
            ('ALIGN', (0, 0), (0, -1), 'CENTER'),
            ('ALIGN', (3, 0), (-1, -1), 'RIGHT'),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
            ('TOPPADDING', (0, 0), (-1, -1), 3),
        ]

        idx = 1
        for head in sorted_heads:
            rows = by_head[head]
            months = [r.get('month') or '-' for r in rows if r.get('month') or '-']
            unique_months = []
            for m in months:
                if m not in unique_months:
                    unique_months.append(m)
            unique_months.sort(key=lambda m: MONTH_ORDER.index(m) if m in MONTH_ORDER else 999)
            month_text = ', '.join(unique_months)

            gross = sum(_n(r['gross']) for r in rows)
            disc = sum(_n(r['discount']) for r in rows)
            fine = sum(_n(r['fine']) for r in rows)
            net = sum(_n(r['net']) for r in rows)
            paid = sum(_n(r['paid_now']) for r in rows)
            due = sum(_n(r['due_after']) for r in rows)

            fee_data.append([
                str(idx),
                head,
                month_text,
                f"Rs. {gross:,.0f}",
                f"- Rs. {disc:,.0f}" if disc > 0 else 'Rs. 0',
                f"+ Rs. {fine:,.0f}" if fine > 0 else 'Rs. 0',
                f"Rs. {net:,.0f}",
                f"Rs. {paid:,.0f}",
                f"Rs. {due:,.0f}",
            ])
            fee_style.append(('BACKGROUND', (0, idx), (-1, idx), colors.white if idx % 2 == 0 else colors.HexColor('#f8fafc')))
            idx += 1

        fee_table = Table(fee_data, colWidths=[18, 80, 120, 50, 45, 40, 50, 50, 50])
        fee_table.setStyle(TableStyle(fee_style))
        elements.append(fee_table)
        elements.append(Spacer(1, 4))

    # === 3. PAYMENT SUMMARY (equations always balance) ======================
    #   total_payable = prev_due_before + current_net
    #   cash + advance_consumed == prev_paid + current_paid + new_advance
    cash_received = _n(summary['cash_received'])
    summary_data = [
        ['Previous Due Paid', f"Rs. {_n(summary['prev_paid']):,.0f}"],
        ['Current Fee Paid', f"Rs. {_n(summary['current_paid']):,.0f}"],
    ]
    if _n(summary['advance_consumed']) > 0:
        summary_data.append(['Advance Adjusted (prior balance)', f"Rs. {_n(summary['advance_consumed']):,.0f}"])
    summary_data += [
        ['Total Payable (this bill)', f"Rs. {_n(summary['total_payable']):,.0f}"],
        ['Amount Received', f"Rs. {cash_received:,.0f}"],
    ]
    if _n(summary['new_advance']) > 0:
        summary_data.append(['Advance Kept', f"Rs. {_n(summary['new_advance']):,.0f}"])
    summary_data.append(['Remaining Due', f"Rs. {_n(summary['remaining_due']):,.0f}"])
    summary_table = Table(summary_data, colWidths=[300, 130])
    summary_table.setStyle(TableStyle([
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('FONTNAME', (0, 0), (0, -1), 'Helvetica-Bold'),
        ('FONTNAME', (1, 0), (1, -1), 'Helvetica-Bold'),
        ('ALIGN', (1, 0), (1, -1), 'RIGHT'),
        ('LINEBELOW', (0, 3), (-1, 3), 1, colors.HexColor('#1e40af')),
        ('LINEBELOW', (0, 5), (-1, 5), 1, colors.HexColor('#dc2626')),
        ('TEXTCOLOR', (1, 1), (1, 1), colors.HexColor('#059669')),
        ('TEXTCOLOR', (1, 5), (1, 5), colors.HexColor('#dc2626')),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ('TOPPADDING', (0, 0), (-1, -1), 3),
        ('BACKGROUND', (0, 4), (-1, 4), colors.HexColor('#eff6ff')),
    ]))
    elements.append(Paragraph("PAYMENT SUMMARY", ParagraphStyle('SumTitle', parent=styles['Normal'], fontSize=10, fontName='Helvetica-Bold', textColor=colors.HexColor('#1e40af'), spaceBefore=4, spaceAfter=4)))
    elements.append(summary_table)
    elements.append(Spacer(1, 6))

    # === AMOUNT IN WORDS (always from the cash amount received) ===
    elements.append(Paragraph(f"<b>Amount in Words:</b> {amount_in_words(cash_received)}", amount_words_style))

    # === REMARKS ===
    if payment.remarks:
        elements.append(Paragraph(f"<b>Remarks:</b> {payment.remarks}", small_style))
    elements.append(Spacer(1, 12))

    # === SIGNATURES ===
    sig_data = [['', '', '']]
    sig_table = Table([
        ['_________________', '', '_________________', '', '_________________'],
        ['Received By', '', 'Cashier', '', 'Authorized Signature'],
    ], colWidths=[130, 20, 130, 20, 130])
    sig_table.setStyle(TableStyle([
        ('FONTSIZE', (0, 0), (-1, -1), 7),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 1), (-1, 1), 'Helvetica-Bold'),
        ('TEXTCOLOR', (0, 1), (-1, 1), colors.HexColor('#64748b')),
        ('TOPPADDING', (0, 0), (-1, -1), 2),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2),
    ]))
    elements.append(sig_table)
    elements.append(Spacer(1, 10))

    # === FOOTER ===
    school_footer = school.receipt_footer if school else ''
    elements.append(Paragraph(school_footer or 'Thank you for your payment!', ParagraphStyle('FooterText', parent=styles['Normal'], fontSize=8, alignment=TA_CENTER, textColor=colors.HexColor('#1e40af'))))
    elements.append(Paragraph('This is a computer-generated receipt. Please retain for your records.', footer_style))

    doc.build(elements)
    buffer.seek(0)
    return buffer
