import io
from django.http import HttpResponse
from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

from .models import Exam, Subject, MarksEntry, Grade, Division
from apps.students.models import Student, ClassRoom, Section
from apps.school.models import SchoolProfile


NG_COLOR = 'c0392b'
BLUE_DARK = '1a5276'
BLUE_MED = '2e86c1'
GREEN = '1a7a3a'
LIGHT_BG = 'f8fbfd'
INFO_BG = 'f4f8fb'
BORDER_CLR = 'cccccc'


def _build_styles():
    return {
        'school_font': Font(name='Calibri', bold=True, size=16, color=BLUE_DARK),
        'subtitle_font': Font(name='Calibri', size=10, color='555555'),
        'info_font': Font(name='Calibri', size=10, color='333333'),
        'title_font': Font(name='Calibri', bold=True, size=12, color='FFFFFF'),
        'title_fill': PatternFill(start_color=BLUE_DARK, end_color=BLUE_DARK, fill_type='solid'),
        'header_font': Font(name='Calibri', bold=True, size=9, color='FFFFFF'),
        'header_fill': PatternFill(start_color=BLUE_MED, end_color=BLUE_MED, fill_type='solid'),
        'sub_header_font': Font(name='Calibri', bold=True, size=8, color=BLUE_DARK),
        'sub_header_fill': PatternFill(start_color='d6eaf8', end_color='d6eaf8', fill_type='solid'),
        'data_font': Font(name='Calibri', size=9),
        'data_font_bold': Font(name='Calibri', size=9, bold=True),
        'ng_font': Font(name='Calibri', size=9, color=NG_COLOR, bold=True),
        'pass_font': Font(name='Calibri', size=9, color=GREEN, bold=True),
        'fail_font': Font(name='Calibri', size=9, color=NG_COLOR, bold=True),
        'center_align': Alignment(horizontal='center', vertical='center', wrap_text=True),
        'left_align': Alignment(horizontal='left', vertical='center', wrap_text=True),
        'thin_border': Border(
            left=Side(style='thin', color=BORDER_CLR),
            right=Side(style='thin', color=BORDER_CLR),
            top=Side(style='thin', color=BORDER_CLR),
            bottom=Side(style='thin', color=BORDER_CLR),
        ),
        'even_fill': PatternFill(start_color=LIGHT_BG, end_color=LIGHT_BG, fill_type='solid'),
        'info_fill': PatternFill(start_color=INFO_BG, end_color=INFO_BG, fill_type='solid'),
        'overall_fill': PatternFill(start_color=BLUE_DARK, end_color=BLUE_DARK, fill_type='solid'),
    }


def _apply_row_style(ws, row, cols, font, align, border, fill=None):
    for c in cols:
        cell = ws.cell(row=row, column=c)
        if font:
            cell.font = font
        if align:
            cell.alignment = align
        if border:
            cell.border = border
        if fill:
            cell.fill = fill


def generate_marks_ledger_xlsx(exam_id, student_ids, academic_year_id, class_room_id, section_id, user=None):
    exam = Exam.objects.select_related('exam_type', 'academic_year', 'class_room').filter(id=exam_id).first()
    if not exam:
        raise ValueError('Exam not found.')

    if exam.academic_year_id != int(academic_year_id):
        raise ValueError('Exam does not belong to the selected academic session.')
    if exam.class_room_id and exam.class_room_id != int(class_room_id):
        raise ValueError('Exam does not belong to the selected class.')

    students = Student.objects.filter(
        id__in=student_ids,
        academic_year_id=academic_year_id,
        current_class_id=class_room_id,
        is_active=True,
    )
    if section_id:
        students = students.filter(section_id=section_id)

    valid_ids = set(students.values_list('id', flat=True))
    if set(student_ids) - valid_ids:
        raise ValueError('Some selected students do not belong to the current context.')

    students = list(students.order_by('roll_no', 'admission_no'))
    student_id_list = [s.id for s in students]

    subjects = list(Subject.objects.filter(
        class_rooms=class_room_id, is_optional=False
    ).order_by('order', 'name'))

    marks_qs = MarksEntry.objects.filter(
        exam=exam, student_id__in=student_id_list, subject__in=subjects
    ).select_related('subject')
    marks_by_student = {}
    for m in marks_qs:
        marks_by_student.setdefault(m.student_id, {})[m.subject_id] = m

    grades = list(Grade.objects.all())
    divisions = list(Division.objects.all())
    school = SchoolProfile.objects.first()

    st = _build_styles()
    wb = Workbook()
    ws = wb.active
    ws.title = "Marks Ledger"

    total_data_cols = 4 + len(subjects) * 3 + 7

    row = 1
    if school and school.name:
        ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=total_data_cols)
        _set(ws, row, 1, school.name, st['school_font'], align=Alignment(horizontal='center', vertical='center'))
        row += 1
    if school and school.address:
        ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=total_data_cols)
        _set(ws, row, 1, school.address, st['subtitle_font'], align=Alignment(horizontal='center', vertical='center'))
        row += 1

    contact_parts = []
    if school:
        if school.phone:
            contact_parts.append(f"Phone: {school.phone}")
        if school.email:
            contact_parts.append(f"Email: {school.email}")
        if school.website:
            contact_parts.append(f"Website: {school.website}")
    if contact_parts:
        ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=total_data_cols)
        _set(ws, row, 1, ' | '.join(contact_parts),
             Font(name='Calibri', size=8, color='777777'),
             align=Alignment(horizontal='center', vertical='center'))
        row += 1
    row += 1

    ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=total_data_cols)
    _set(ws, row, 1, 'MARKS LEDGER', st['title_font'], st['title_fill'],
         Alignment(horizontal='center', vertical='center'))
    ws.row_dimensions[row].height = 28
    row += 1

    class_obj = ClassRoom.objects.filter(id=class_room_id).first()
    section_obj = Section.objects.filter(id=section_id).first() if section_id else None
    class_name = class_obj.name if class_obj else ''
    section_name = section_obj.name if section_obj else 'All'
    exam_name = exam.name
    exam_type_name = exam.exam_type.name if exam.exam_type else ''
    today_str = timezone.localdate().strftime('%Y-%m-%d')
    user_name = ''
    if user and user.is_authenticated:
        user_name = user.get_full_name() or user.username

    info_text = (f"Class: {class_name} | Section: {section_name} | Exam: {exam_name} ({exam_type_name}) "
                 f"| Date: {today_str} | Generated By: {user_name} | Students: {len(students)}")
    ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=total_data_cols)
    info_fill = PatternFill(start_color=INFO_BG, end_color=INFO_BG, fill_type='solid')
    info_border = Border(
        left=Side(style='thin', color='d6eaf8'), right=Side(style='thin', color='d6eaf8'),
        top=Side(style='thin', color='d6eaf8'), bottom=Side(style='thin', color='d6eaf8'))
    _set(ws, row, 1, info_text, st['info_font'], info_fill,
         Alignment(horizontal='center', vertical='center'), info_border)
    ws.row_dimensions[row].height = 22
    row += 1

    hdr1 = row
    hdr2 = row + 1

    fixed = ['S.N.', 'Student Name', 'Admission No.', 'Roll No.']
    for ci, h in enumerate(fixed, 1):
        ws.merge_cells(start_row=hdr1, start_column=ci, end_row=hdr2, end_column=ci)
        _set(ws, hdr1, ci, h, st['header_font'], st['header_fill'], st['center_align'], st['thin_border'])
        ws.cell(row=hdr2, column=ci).border = st['thin_border']

    col = len(fixed) + 1
    subject_col_map = {}
    for sub in subjects:
        has_practical = float(sub.practical_marks or 0) > 0
        sub_cols = ['Theory', 'Practical', 'Total'] if has_practical else ['Obtained', 'Full', 'Grade']
        ws.merge_cells(start_row=hdr1, start_column=col, end_row=hdr1, end_column=col + len(sub_cols) - 1)
        _set(ws, hdr1, col, sub.name, st['header_font'], st['header_fill'], st['center_align'], st['thin_border'])

        subject_col_map[sub.id] = {'has_practical': has_practical, 'cols': {}}
        for i, sc in enumerate(sub_cols):
            c = col + i
            _set(ws, hdr2, c, sc, st['sub_header_font'], st['sub_header_fill'], st['center_align'], st['thin_border'])
            subject_col_map[sub.id]['cols'][sc.lower()] = c
        col += len(sub_cols)

    overall_headers = ['Total Obtained', 'Total Full', 'Percentage', 'GPA', 'Overall Grade', 'Result', 'Failed Subjects']
    overall_fill = PatternFill(start_color=BLUE_DARK, end_color=BLUE_DARK, fill_type='solid')
    for oh in overall_headers:
        ws.merge_cells(start_row=hdr1, start_column=col, end_row=hdr2, end_column=col)
        _set(ws, hdr1, col, oh, st['header_font'], overall_fill, st['center_align'], st['thin_border'])
        ws.cell(row=hdr2, column=col).border = st['thin_border']
        col += 1

    row = hdr2 + 1

    for idx, student in enumerate(students):
        total_theory = 0.0
        total_practical = 0.0
        total_full = 0.0
        all_pass = True
        has_marks = False
        failed_subjects = []
        subject_grades = {}

        for sub in subjects:
            m = marks_by_student.get(student.id, {}).get(sub.id)
            t = float(m.theory_marks or 0) if m else 0
            p = float(m.practical_marks or 0) if m else 0
            if m and (m.theory_marks is not None or m.practical_marks is not None):
                has_marks = True
            total_theory += t
            total_practical += p
            total_full += float(sub.full_marks or 0) + float(sub.practical_marks or 0)

            theory_full = float(sub.full_marks or 0)
            practical_full = float(sub.practical_marks or 0)
            theory_pass = theory_full == 0 or t >= float(sub.pass_marks or 0)
            practical_pass = practical_full == 0 or p >= float(sub.practical_pass_marks or 0)

            if not theory_pass or not practical_pass:
                all_pass = False
                failed_subjects.append(sub.name)

            sub_total = t + p
            sub_full = theory_full + practical_full
            if sub_full > 0:
                sub_pct = (sub_total / sub_full) * 100
                if not theory_pass or not practical_pass:
                    subject_grades[sub.id] = 'NG'
                else:
                    grade_obj = next((g for g in grades if g.min_percentage <= sub_pct <= g.max_percentage), None)
                    subject_grades[sub.id] = grade_obj.name if grade_obj else '-'
            else:
                subject_grades[sub.id] = '-'

        grand_total = total_theory + total_practical
        pct = (grand_total / total_full * 100) if total_full > 0 else 0

        if not all_pass:
            overall_grade = 'NG'
            gpa = 0
        else:
            total_gp = 0.0
            total_ch = 0.0
            for sub in subjects:
                m = marks_by_student.get(student.id, {}).get(sub.id)
                if m and m.grade_point is not None:
                    total_gp += float(m.grade_point) * float(sub.credit_hours or 0)
                    total_ch += float(sub.credit_hours or 0)
            gpa = round(total_gp / total_ch, 2) if total_ch > 0 else 0
            grade_obj = next((g for g in grades if g.min_percentage <= pct <= g.max_percentage), None)
            overall_grade = grade_obj.name if grade_obj else '-'

        division = next((d.name for d in divisions if d.min_percentage <= pct <= d.max_percentage), '-')

        is_even = idx % 2 == 0
        row_fill = st['even_fill'] if is_even else None
        max_col = total_data_cols

        all_cols = list(range(1, max_col + 1))
        if row_fill:
            _apply_row_fill(ws, row, all_cols, row_fill)

        _set(ws, row, 1, idx + 1, st['data_font'], align=st['center_align'], border=st['thin_border'])
        _set(ws, row, 2, student.full_name, st['data_font_bold'], align=st['left_align'], border=st['thin_border'])
        _set(ws, row, 3, student.admission_no or '', st['data_font'], align=st['center_align'], border=st['thin_border'])
        _set(ws, row, 4, student.roll_no or '', st['data_font'], align=st['center_align'], border=st['thin_border'])

        for sub in subjects:
            m = marks_by_student.get(student.id, {}).get(sub.id)
            t = float(m.theory_marks or 0) if m else 0
            p = float(m.practical_marks or 0) if m else 0
            has_practical = float(sub.practical_marks or 0) > 0
            sc = subject_col_map[sub.id]['cols']

            if has_practical:
                theory_val = t if m and m.theory_marks is not None else None
                practical_val = p if m and m.practical_marks is not None else None
                total_val = t + p if m else None

                theory_fnt = st['ng_font'] if theory_val is not None and theory_val < float(sub.pass_marks or 0) else st['data_font']
                _set(ws, row, sc['theory'], theory_val if theory_val is not None else 'N/A',
                     theory_fnt, align=st['center_align'], border=st['thin_border'])

                practical_fnt = st['ng_font'] if practical_val is not None and practical_val < float(sub.practical_pass_marks or 0) else st['data_font']
                _set(ws, row, sc['practical'], practical_val if practical_val is not None else 'N/A',
                     practical_fnt, align=st['center_align'], border=st['thin_border'])

                _set(ws, row, sc['total'], total_val if total_val is not None else '-',
                     st['data_font_bold'], align=st['center_align'], border=st['thin_border'])
            else:
                theory_full = float(sub.full_marks or 0)
                theory_pass = theory_full == 0 or t >= float(sub.pass_marks or 0)
                obt_fnt = st['ng_font'] if not theory_pass else st['data_font']
                _set(ws, row, sc['obtained'], t if m and m.theory_marks is not None else '-',
                     obt_fnt, align=st['center_align'], border=st['thin_border'])
                _set(ws, row, sc['full'], float(sub.full_marks or 0),
                     st['data_font'], align=st['center_align'], border=st['thin_border'])
                gr_fnt = st['ng_font'] if subject_grades.get(sub.id) == 'NG' else st['data_font_bold']
                _set(ws, row, sc['grade'], subject_grades.get(sub.id, '-'),
                     gr_fnt, align=st['center_align'], border=st['thin_border'])

        ocol = len(fixed) + len(subjects) * 3 + 1
        _set(ws, row, ocol, grand_total, st['data_font_bold'], align=st['center_align'], border=st['thin_border'])
        _set(ws, row, ocol + 1, total_full, st['data_font'], align=st['center_align'], border=st['thin_border'])
        _set(ws, row, ocol + 2, round(pct, 2), st['data_font'], align=st['center_align'], border=st['thin_border'], num_fmt='0.00')
        _set(ws, row, ocol + 3, gpa if has_marks else '-', st['data_font_bold'], align=st['center_align'], border=st['thin_border'])

        gr_fnt = st['ng_font'] if overall_grade == 'NG' else st['data_font_bold']
        _set(ws, row, ocol + 4, overall_grade if has_marks else '-', gr_fnt, align=st['center_align'], border=st['thin_border'])

        result_text = 'PASS' if all_pass and has_marks else ('FAIL' if has_marks else '-')
        res_fnt = st['pass_font'] if result_text == 'PASS' else (st['fail_font'] if result_text == 'FAIL' else st['data_font'])
        _set(ws, row, ocol + 5, result_text, res_fnt, align=st['center_align'], border=st['thin_border'])

        fail_fnt = st['fail_font'] if failed_subjects else st['data_font']
        _set(ws, row, ocol + 6, ', '.join(failed_subjects) if failed_subjects else '-',
             fail_fnt, align=st['left_align'], border=st['thin_border'])

        row += 1

    row += 1
    total_count = len(students)
    passed_count = sum(1 for s in students if _check_student_pass(s.id, subjects, marks_by_student))
    failed_count = total_count - passed_count
    avg_gpa = sum(_calc_student_gpa(s.id, subjects, marks_by_student, grades, all_pass=_check_student_pass(s.id, subjects, marks_by_student)) for s in students) / total_count if total_count else 0

    summary_font = Font(name='Calibri', bold=True, size=10, color=BLUE_DARK)
    summary_val_font = Font(name='Calibri', size=10)
    _set(ws, row, 1, 'Summary', Font(name='Calibri', bold=True, size=12, color=BLUE_DARK))
    row += 1
    _set(ws, row, 1, 'Total Students:', summary_font)
    _set(ws, row, 2, total_count, summary_val_font)
    row += 1
    _set(ws, row, 1, 'Passed:', summary_font)
    _set(ws, row, 2, passed_count, summary_val_font)
    row += 1
    _set(ws, row, 1, 'Failed:', summary_font)
    _set(ws, row, 2, failed_count, summary_val_font)
    row += 1
    pass_rate = round((passed_count / total_count * 100), 1) if total_count else 0
    _set(ws, row, 1, 'Pass Rate:', summary_font)
    _set(ws, row, 2, f'{pass_rate}%', summary_val_font)
    row += 1
    _set(ws, row, 1, 'Average GPA:', summary_font)
    _set(ws, row, 2, round(avg_gpa, 2), summary_val_font)

    row += 2
    sig_row = row
    sig_cols = [2, int(total_data_cols / 2), total_data_cols - 1]
    sig_labels = ['Class Teacher', 'Exam Coordinator', 'Principal']
    for sc, label in zip(sig_cols, sig_labels):
        _set(ws, sig_row + 3, sc, '___________________', align=Alignment(horizontal='center'))
        _set(ws, sig_row + 4, sc, label, Font(name='Calibri', bold=True, size=9), align=Alignment(horizontal='center'))

    ws.freeze_panes = ws.cell(row=hdr2 + 1, column=5)

    ws.sheet_properties.pageSetUpPr = None
    ws.page_setup.orientation = 'landscape'
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_margins.left = 0.4
    ws.page_margins.right = 0.4
    ws.page_margins.top = 0.5
    ws.page_margins.bottom = 0.5

    col_widths = {1: 5, 2: 25, 3: 14, 4: 10}
    for sub in subjects:
        has_practical = float(sub.practical_marks or 0) > 0
        if has_practical:
            col_widths[len(fixed) + len(list(subjects)[:list(subjects).index(sub)]) * 3 + 1] = 9
            col_widths[len(fixed) + len(list(subjects)[:list(subjects).index(sub)]) * 3 + 2] = 10
            col_widths[len(fixed) + len(list(subjects)[:list(subjects).index(sub)]) * 3 + 3] = 8
        else:
            col_widths[len(fixed) + len(list(subjects)[:list(subjects).index(sub)]) * 3 + 1] = 9
            col_widths[len(fixed) + len(list(subjects)[:list(subjects).index(sub)]) * 3 + 2] = 7
            col_widths[len(fixed) + len(list(subjects)[:list(subjects).index(sub)]) * 3 + 3] = 8

    for c in range(1, total_data_cols + 1):
        letter = get_column_letter(c)
        if c <= 4:
            ws.column_dimensions[letter].width = [0, 5, 25, 14, 10][c]
        elif c > total_data_cols - 7:
            idx = c - (total_data_cols - 7)
            ws.column_dimensions[letter].width = [13, 10, 10, 7, 13, 8, 25][idx]
        else:
            ws.column_dimensions[letter].width = 9

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    return buffer.getvalue()


def _set(ws, row, col, value, font=None, fill=None, align=None, border=None, num_fmt=None):
    cell = ws.cell(row=row, column=col, value=value)
    if font:
        cell.font = font
    if fill:
        cell.fill = fill
    if align:
        cell.alignment = align
    if border:
        cell.border = border
    if num_fmt:
        cell.number_format = num_fmt


def _apply_row_fill(ws, row, cols, fill):
    for c in cols:
        ws.cell(row=row, column=c).fill = fill


def _check_student_pass(student_id, subjects, marks_by_student):
    for sub in subjects:
        m = marks_by_student.get(student_id, {}).get(sub.id)
        t = float(m.theory_marks or 0) if m else 0
        p = float(m.practical_marks or 0) if m else 0
        theory_full = float(sub.full_marks or 0)
        practical_full = float(sub.practical_marks or 0)
        theory_pass = theory_full == 0 or t >= float(sub.pass_marks or 0)
        practical_pass = practical_full == 0 or p >= float(sub.practical_pass_marks or 0)
        if not theory_pass or not practical_pass:
            return False
    return True


def _calc_student_gpa(student_id, subjects, marks_by_student, grades, all_pass=True):
    if not all_pass:
        return 0
    total_gp = 0.0
    total_ch = 0.0
    for sub in subjects:
        m = marks_by_student.get(student_id, {}).get(sub.id)
        if m and m.grade_point is not None:
            total_gp += float(m.grade_point) * float(sub.credit_hours or 0)
            total_ch += float(sub.credit_hours or 0)
    return round(total_gp / total_ch, 2) if total_ch > 0 else 0
