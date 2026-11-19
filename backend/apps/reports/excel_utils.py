import io
from django.http import HttpResponse
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side


def export_outstanding_excel(data):
    wb = Workbook()
    ws = wb.active
    ws.title = "Outstanding Report"

    headers = ['S.N.', 'Admission No', 'Student Name', 'Class',
               'Total Invoice', 'Paid', 'Discount', 'Fine', 'Outstanding', 'Credit']

    header_font = Font(bold=True, color='FFFFFF', size=11)
    header_fill = PatternFill(start_color='0f766e', end_color='0f766e', fill_type='solid')
    thin_border = Border(
        left=Side(style='thin'), right=Side(style='thin'),
        top=Side(style='thin'), bottom=Side(style='thin')
    )

    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal='center')
        cell.border = thin_border

    for row_idx, item in enumerate(data.get('results', []), 2):
        values = [
            row_idx - 1,
            item.get('admission_no', ''),
            item.get('student_name', ''),
            item.get('class_name', ''),
            item.get('total_invoice', 0),
            item.get('total_paid', 0),
            item.get('discount', 0),
            item.get('fine', 0),
            item.get('outstanding', 0),
            item.get('credit', 0),
        ]
        for col, value in enumerate(values, 1):
            cell = ws.cell(row=row_idx, column=col, value=value)
            cell.border = thin_border
            if isinstance(value, (int, float)) and col >= 5:
                cell.number_format = '#,##0'

    summary = data.get('summary', {})
    row = len(data.get('results', [])) + 3
    ws.cell(row=row, column=4, value='Total Outstanding:').font = Font(bold=True)
    ws.cell(row=row, column=5, value=summary.get('total_outstanding', 0)).number_format = '#,##0'
    ws.cell(row=row + 1, column=4, value='Total Credit:').font = Font(bold=True)
    ws.cell(row=row + 1, column=5, value=summary.get('total_credit', 0)).number_format = '#,##0'

    column_widths = [6, 15, 25, 15, 15, 15, 12, 10, 15, 12]
    for col, width in enumerate(column_widths, 1):
        ws.column_dimensions[chr(64 + col)].width = width

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)

    response = HttpResponse(buffer.getvalue(),
                            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    response['Content-Disposition'] = 'attachment; filename="outstanding_report.xlsx"'
    return response
