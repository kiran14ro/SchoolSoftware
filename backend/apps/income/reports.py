"""Income report export helpers (xlsx / csv / pdf)."""
from decimal import Decimal

from django.http import HttpResponse


def _rows_to_tuples(rows, group_by):
    if group_by == 'detail':
        header = ['Income No', 'Receipt No', 'Date', 'BS Date', 'Category',
                  'Source', 'Payer', 'Payment Method', 'Amount', 'Status']
        data = [
            (r['income_no'], r['receipt_no'], r['date'], r['date_bs'],
             r['category'], r['source'], r['payer'], r['payment_method'],
             r['amount'], r['status'])
            for r in rows
        ]
        return header, data
    if group_by == 'daily':
        header = ['Date', 'Total (Rs.)', 'Count']
        data = [(r['day'], str(r['total']), r['count']) for r in rows]
    elif group_by == 'monthly':
        header = ['Month', 'Total (Rs.)', 'Count']
        data = [(r['month'], str(r['total']), r['count']) for r in rows]
    elif group_by == 'category':
        header = ['Category', 'Code', 'Total (Rs.)', 'Count']
        data = [(r['category__name'], r['category__code'], str(r['total']), r['count']) for r in rows]
    elif group_by == 'account':
        header = ['Account', 'Code', 'Total (Rs.)', 'Count']
        data = [(r['income_account__name'], r['income_account__code'], str(r['total']), r['count']) for r in rows]
    elif group_by == 'payment_method':
        header = ['Payment Method', 'Total (Rs.)', 'Count']
        data = [(r['payment_method'], str(r['total']), r['count']) for r in rows]
    elif group_by == 'source':
        header = ['Source Type', 'Source Name', 'Total (Rs.)', 'Count']
        data = [(r['source_type'], r['source_name'], str(r['total']), r['count']) for r in rows]
    elif group_by == 'session':
        header = ['Academic Session', 'Total (Rs.)', 'Count']
        data = [(r['academic_year__name'], str(r['total']), r['count']) for r in rows]
    elif group_by == 'fiscal_year':
        header = ['Fiscal Year', 'Total (Rs.)', 'Count']
        data = [(r['fiscal_year__name'], str(r['total']), r['count']) for r in rows]
    elif group_by == 'student':
        header = ['Admission No', 'Student', 'Total (Rs.)', 'Count']
        data = [(r['student__admission_no'], r['student__full_name'], str(r['total']), r['count']) for r in rows]
    else:
        header = ['Label', 'Total (Rs.)', 'Count']
        data = [(r.get('category__name') or r.get('day') or r.get('month') or r.get('payment_method') or str(r.get('student__full_name') or ''), str(r.get('total', r.get('amount', 0))), r.get('count', '')) for r in rows]
    return header, data


def export_income_report(payload, fmt):
    title = payload['title']
    group_by = payload['group_by']
    rows = payload['rows']
    grand_total = payload['grand_total']
    header, data = _rows_to_tuples(rows, group_by)

    if fmt == 'csv':
        return _csv_response(title, header, data, grand_total)
    if fmt == 'xlsx':
        return _xlsx_response(title, header, data, grand_total)
    if fmt == 'pdf':
        return _pdf_response(title, header, data, grand_total)
    raise ValueError(f'Unsupported export format: {fmt}')


def _csv_response(title, header, data, grand_total):
    import csv
    import io
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([title])
    writer.writerow([])
    writer.writerow(header)
    writer.writerows(data)
    writer.writerow([])
    writer.writerow(['Grand Total', grand_total])
    content = '\ufeff' + buf.getvalue()
    response = HttpResponse(content, content_type='text/csv; charset=utf-8')
    response['Content-Disposition'] = f'attachment; filename="income_report_{title.lower().replace(" ", "_")}.csv"'
    return response


def _xlsx_response(title, header, data, grand_total):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    ws = wb.active
    ws.title = 'Income Report'
    ws.append([title])
    ws['A1'].font = Font(bold=True, size=14)
    ws.append([])
    ws.append(header)
    for cell in ws[3]:
        cell.font = Font(bold=True)
        cell.fill = PatternFill(start_color='DDEEFF', end_color='DDEEFF', fill_type='solid')
    for row in data:
        ws.append(list(row))
    ws.append([])
    ws.append(['Grand Total', grand_total])

    for idx, width in enumerate([26] * len(header), start=1):
        ws.column_dimensions[get_column_letter(idx)].width = width

    import io
    buf = io.BytesIO()
    wb.save(buf)
    response = HttpResponse(buf.getvalue(),
                            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    response['Content-Disposition'] = f'attachment; filename="income_report.xlsx"'
    return response


def _pdf_response(title, header, data, grand_total):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.units import mm
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
    from reportlab.lib.styles import getSampleStyleSheet

    import io
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4),
                            leftMargin=10 * mm, rightMargin=10 * mm,
                            topMargin=12 * mm, bottomMargin=12 * mm)
    styles = getSampleStyleSheet()
    elements = [Paragraph(title, styles['Title']), Spacer(1, 6)]
    table_data = [header] + [list(r) for r in data]
    table_data.append(['Grand Total', grand_total])
    table = Table(table_data, repeatRows=1)
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#DDEEFF')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.black),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 8),
        ('GRID', (0, 0), (-1, -1), 0.4, colors.grey),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F5F8FF')]),
        ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
    ]))
    elements.append(table)
    doc.build(elements)
    response = HttpResponse(buf.getvalue(), content_type='application/pdf')
    response['Content-Disposition'] = f'attachment; filename="income_report.pdf"'
    return response