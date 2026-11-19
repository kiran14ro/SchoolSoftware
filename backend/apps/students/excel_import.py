"""Turn a spreadsheet of students into rows the StudentSerializer will accept.

The sheet a school hands over was typed by hand over the years, so its
columns say "Father's Name" or "कक्षा" where the model says father_phone and
current_class. Every header is therefore normalised (lower-cased,
punctuation dropped, Devanagari kept) and looked up in an alias table;
columns nobody recognised come back in the response instead of being
silently dropped.

Only .xlsx is read - openpyxl cannot open the pre-2007 .xls format, and the
error says that in one line rather than failing with a stack trace.

Each row is validated and saved on its own, so one bad row never takes the
sheet down with it: the good rows land, and the failures come back with
their row numbers. Rows whose admission_no already exists are skipped, which
makes re-importing the same sheet safe.
"""

import itertools
import re
from datetime import date, datetime

from django.db import IntegrityError, transaction

from .models import ClassRoom, Section, Student
from . import models as _models
from .serializers import StudentSerializer


class ImportFormatError(Exception):
    """The file as a whole is unusable: wrong format, no readable header."""


class RowError(Exception):
    """One row cannot be saved. The message travels with its row number."""


# ---------------------------------------------------------------------------
# 1. Header matching
# ---------------------------------------------------------------------------

def _norm(header):
    # Devanagari survives (U+0900-U+097F) so "कक्षा" reaches the table too.
    return re.sub(r'[^0-9a-zऀ-ॿ]+', '', str(header or '').strip().lower())


# Normalised header -> model field. '__name__' is a single full-name column
# (split into parts), '__scholarship__' a yes/no that switches the
# scholarship flag on, and '*_name' entries under class/section are resolved
# against the system's own classes and sections rather than stored as text.
ALIASES = {
    # identity
    'admissionno': 'admission_no', 'admission': 'admission_no',
    'admissionnumber': 'admission_no', 'admno': 'admission_no',
    'code': 'admission_no', 'studentcode': 'admission_no',
    'studentid': 'admission_no', 'studentno': 'admission_no',
    'rollno': 'roll_no', 'roll': 'roll_no', 'rollnumber': 'roll_no',
    'symbolno': 'symbol_no', 'symbol': 'symbol_no',
    'registrationno': 'registration_no', 'regno': 'registration_no',
    'emis': 'emis_code', 'emiscode': 'emis_code', 'emisno': 'emis_code',
    'emisnumber': 'emis_code', 'emisnum': 'emis_code',
    # names
    'firstname': 'first_name', 'fname': 'first_name', 'givenname': 'first_name',
    'middlename': 'middle_name', 'mname': 'middle_name',
    'lastname': 'last_name', 'lname': 'last_name', 'surname': 'last_name',
    'familyname': 'last_name',
    'name': '__name__', 'studentname': '__name__', 'fullname': '__name__',
    'studentsname': '__name__', 'studentfullname': '__name__',
    'नाम': '__name__', 'विद्यार्थीनाम': '__name__',
    'nepaliname': 'nepali_name', 'nameinnepali': 'nepali_name',
    # dates
    'dob': 'date_of_birth', 'dateofbirth': 'date_of_birth',
    'birthdate': 'date_of_birth',
    'dobad': 'date_of_birth_ad', 'dob_ad': 'date_of_birth_ad',
    'dateofbirthad': 'date_of_birth_ad', 'dateofbirth_ad': 'date_of_birth_ad',
    'dobenglish': 'date_of_birth_ad', 'dateofbirthenglish': 'date_of_birth_ad',
    'dobad': 'date_of_birth_ad', 'dob_ad': 'date_of_birth_ad',
    'dateofbirthad': 'date_of_birth_ad', 'dateofbirth_ad': 'date_of_birth_ad',
    'dobenglish': 'date_of_birth_ad', 'dateofbirthenglish': 'date_of_birth_ad',
    'dobbs': 'date_of_birth_bs', 'dateofbirthbs': 'date_of_birth_bs',
    'birthdatebs': 'date_of_birth_bs', 'bsdateofbirth': 'date_of_birth_bs',
    'admissiondate': 'admission_date', 'admittedon': 'admission_date',
    'admissiondatead': 'admission_date_ad', 'admissiondate_ad': 'admission_date_ad',
    'admissiondatebs': 'admission_date_bs',
    # personal
    'gender': 'gender', 'sex': 'gender', 'लिङ्ग': 'gender', 'लिंग': 'gender',
    'bloodgroup': 'blood_group', 'blood': 'blood_group',
    'birthplace': 'birth_place',
    'nationality': 'nationality', 'religion': 'religion', 'caste': 'caste',
    'mothertongue': 'mother_tongue',
    'phone': 'phone', 'mobile': 'phone', 'contact': 'phone',
    'contactno': 'phone', 'mobileno': 'phone', 'phonenumber': 'phone',
    'studentphone': 'phone', 'फोन': 'phone', 'मोबाइल': 'phone',
    'email': 'email', 'emailaddress': 'email',
    'address': 'address', 'fulladdress': 'address',
    'province': 'perm_province',
    'district': 'perm_district', 'जिल्ला': 'perm_district',
    'municipality': 'perm_municipality', 'palika': 'perm_municipality',
    'ward': 'perm_ward_no', 'wardno': 'perm_ward_no',
    # academics
    'class': 'class_name', 'classname': 'class_name',
    'currentclass': 'class_name', 'grade': 'class_name',
    'classorgrade': 'class_name', 'std': 'class_name',
    'standard': 'class_name', 'classroom': 'class_name',
    'कक्षा': 'class_name', 'कक्ष': 'class_name',
    'section': 'section_name', 'sec': 'section_name',
    'division': 'section_name', 'सेक्शन': 'section_name',
    'studenttype': 'student_type', 'type': 'student_type',
    'subtype': 'subtype', 'subtyp': 'subtype',
    # family
    'fathername': 'father_name', 'father': 'father_name',
    'fathersname': 'father_name', 'बुबाकोनाम': 'father_name',
    'fatherphone': 'father_phone', 'fathersphone': 'father_phone',
    'fphone': 'father_phone', 'fathercontact': 'father_phone',
    'fathermobile': 'father_phone', 'fathermobileno': 'father_phone',
    'fatheroccupation': 'father_occupation',
    'fatherjob': 'father_occupation',
    'mothername': 'mother_name', 'mother': 'mother_name',
    'mothersname': 'mother_name', 'आमाकोनाम': 'mother_name',
    'motherphone': 'mother_phone', 'mphone': 'mother_phone',
    'mothermobile': 'mother_phone', 'mothermobileno': 'mother_phone',
    'motheroccupation': 'mother_occupation',
    'guardianname': 'guardian_name', 'guardian': 'guardian_name',
    'guardianphone': 'guardian_phone', 'gphone': 'guardian_phone',
    'guardianmobile': 'guardian_phone', 'guardianmobileno': 'guardian_phone',
    'guardianrelation': 'guardian_relation',
    'previousschool': 'previous_school', 'prevschool': 'previous_school',
    'lastschool': 'previous_school',
    'tcno': 'tc_no',
    # money & status
    'annualincome': 'annual_income', 'income': 'annual_income',
    'familyincome': 'annual_income',
    'scholarshippercent': 'scholarship_percent',
    'scholarshippct': 'scholarship_percent',
    'scholarshippercentage': 'scholarship_percent',
    'scholarship': '__scholarship__', 'isscholarship': '__scholarship__',
    'active': 'is_active', 'isactive': 'is_active', 'status': 'is_active',
    'busholder': 'is_bus_holder', 'isbusholder': 'is_bus_holder',
    'bus': 'is_bus_holder',
    'hosteler': 'is_hosteler', 'ishosteler': 'is_hosteler',
    # A few more spellings schools actually use.
    'nameofstudent': '__name__', 'pupilname': '__name__',
    'studentfullname': '__name__', 'पूरानाम': '__name__',
    'विद्यार्थीकोनाम': '__name__',
    'castecategory': 'caste', 'category': 'caste',
    'fatheroccupation': 'father_occupation', 'motheroccupation': 'mother_occupation',
}

# Columns that can never be filled from a spreadsheet cell. They are skipped
# quietly (with the rest of the unrecognised headers) instead of producing a
# validation error on every row. academic_year is owned by the session picked
# in the UI, so an Excel column must never override it.
NON_IMPORT_FIELDS = {
    'id', 'created_at', 'updated_at', 'user', 'academic_year',
    'photo', 'citizenship_copy', 'birth_cert',
    'transport_route', 'transport_stop', 'transport_vehicle',
    'hostel_building', 'hostel_room', 'hostel_bed',
    'full_name', 'class_room_name', 'section_name',
    'student_type_name', 'batch_name', 'group_name',
}

# Virtual importer columns with special handling in _build_payload.
VIRTUAL_FIELDS = {'__name__', '__scholarship__', 'class_name', 'section_name'}


def _build_alias_table():
    """Curated aliases + every writable StudentSerializer field name.

    The hand-written table covers the friendly words ("Father's Name"), the
    dynamic part guarantees that ANY field the project can actually store is
    importable, even if nobody thought to add an alias for it yet.
    """
    table = dict(ALIASES)
    for name, field in StudentSerializer().fields.items():
        if name in NON_IMPORT_FIELDS or name in VIRTUAL_FIELDS or field.read_only:
            continue
        table.setdefault(_norm(name), name)
    return table


ALL_ALIASES = _build_alias_table()

# Headers that are obviously not student data (serial numbers, bus stops, ...).
# Silently ignored rather than reported as unmapped columns.
SKIP_HEADERS = {
    'sn', 's', 'sno', 'sno', 'sr', 'srno', 'sl', 'slno',
    'serialno', 'serialnumber', 'serial', 'serialnumber',
    'age', 'busstop', 'busstoppage', 'busstopname', 'busstopno',
}

# What the header probe looks for when a sheet opens with a title row
# ("Grade 10 — Session 2082") above the real header.
NAME_KEYS = {
    'name', 'studentname', 'fullname', 'studentsname', 'studentfullname',
    'nameofstudent', 'pupilname', 'student',
    'firstname', 'fname', 'givenname',
    'lastname', 'lname', 'surname', 'familyname',
    'नाम', 'विद्यार्थीनाम', 'विद्यार्थीकोनाम', 'पूरानाम',
}

# (column header, model field it feeds, format note, example) - the headers
# are model field names, which the alias table already understands, so the
# template can never disagree with the import.
TEMPLATE_COLUMNS = [
    ('admission_no', 'Optional and unique - leave blank to get ADM00001', 'ADM00042'),
    ('roll_no', 'Class roll number', '12'),
    ('symbol_no', 'NEB symbol number', '123456'),
    ('registration_no', 'NEB registration number', '789012'),
    ('emis_code', 'EMIS number', '5603900167300709'),
    ('first_name', 'Required (or use one full-name column)', 'Ram'),
    ('middle_name', 'Optional', 'Bahadur'),
    ('last_name', 'Required (or use one full-name column)', 'Shrestha'),
    ('nepali_name', 'Optional', 'राम बहादुर श्रेष्ठ'),
    ('date_of_birth', 'AD date. A year from 2030 on is read as BS', '2011-06-13'),
    ('date_of_birth_bs', 'BS date', '2068-02-30'),
    ('gender', 'M / F / O (also Male/Female/Other)', 'M'),
    ('blood_group', 'A+ through AB-', 'B+'),
    ('birth_place', 'Place of birth', 'Ghorahi'),
    ('nationality', '', 'Nepali'),
    ('religion', '', 'Hindu'),
    ('caste', '', 'Magar'),
    ('mother_tongue', '', 'Nepali'),
    ('phone', "Student's own contact", '9841000000'),
    ('email', 'Optional', 'ram@example.com'),
    ('address', 'Street address', 'Ward 5, Hattiban'),
    ('perm_province', 'One of the 7 provinces', 'Lumbini'),
    ('perm_district', 'District name', 'Dang'),
    ('perm_municipality', 'Palika name', 'Ghorahi Sub-Metropolitan'),
    ('perm_ward_no', 'Ward number', '5'),
    ('admission_date', 'AD date', '2025-04-15'),
    ('admission_date_bs', 'BS date', '2082-01-15'),
    ('class', 'Must already exist in the system', 'Ten'),
    ('section', 'Must already exist in the system', 'A'),
    ('student_type', 'Must already exist in Setup', 'Day Scholar'),
    ('subtype', 'Must already exist in Setup', 'Regular'),
    ('batch', 'Must already exist in Setup', '2082'),
    ('group', 'Must already exist in Setup', 'Science'),
    ('caste_setting', 'Must already exist in Setup', 'Magar'),
    ('hobby', 'Must already exist in Setup', 'Football'),
    ('guardian_group', 'Must already exist in Setup', 'Parents'),
    ('guardian_relation_setting', 'Must already exist in Setup', 'Father'),
    ('father_name', '', 'Hari Shrestha'),
    ('father_occupation', '', 'Farmer'),
    ('father_phone', '', '9841111111'),
    ('mother_name', '', 'Sita Shrestha'),
    ('mother_occupation', '', 'Teacher'),
    ('mother_phone', '', '9841222222'),
    ('guardian_name', '', 'Hari Shrestha'),
    ('guardian_relation', '', 'Father'),
    ('guardian_phone', '', '9841111111'),
    ('previous_school', '', 'Janata Secondary School'),
    ('tc_no', 'Transfer certificate number', 'TC-123'),
    ('annual_income', 'Number only', '250000'),
    ('is_scholarship', 'TRUE / FALSE', 'FALSE'),
    ('scholarship_percent', '0-100; any value marks the student on scholarship', '25'),
    ('is_active', 'TRUE / FALSE - blank means TRUE', 'TRUE'),
    ('is_bus_holder', 'TRUE / FALSE', 'FALSE'),
    ('is_hosteler', 'TRUE / FALSE', 'FALSE'),
]


def build_template():
    """A blank .xlsx: every accepted header, plus a sheet explaining formats."""
    import openpyxl
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    workbook = openpyxl.Workbook()
    sheet = workbook.active
    sheet.title = 'Students'
    sheet.append([header for header, _, _ in TEMPLATE_COLUMNS])

    fill = PatternFill('solid', fgColor='0F766E')
    for cell in sheet[1]:
        cell.font = Font(bold=True, color='FFFFFF')
        cell.fill = fill
        cell.alignment = Alignment(horizontal='center')
    sheet.freeze_panes = 'A2'
    for idx, (header, _, _) in enumerate(TEMPLATE_COLUMNS, start=1):
        sheet.column_dimensions[get_column_letter(idx)].width = max(13, len(header) + 3)

    guide = workbook.create_sheet('Guide')
    guide.append(['Column', 'How to fill it', 'Example'])
    for cell in guide[1]:
        cell.font = Font(bold=True)
    for header, note, example in TEMPLATE_COLUMNS:
        guide.append([header, note or '-', example])
    guide.append(['', '', ''])
    guide.append(['Rules', '', ''])
    guide[guide.max_row][0].font = Font(bold=True)
    for rule in [
        'The first row must be the header row (a title line above it is fine).',
        'Only .xlsx files - open an old .xls and Save As -> .xlsx first.',
        'first_name and last_name are required (or one Name column with the full name).',
        'Class and Section must already exist in the system, spelled as there.',
        'A row whose admission_no already exists is skipped, so re-importing is safe.',
        'Rows are validated one by one: bad rows are reported with their row number, good rows still import.',
        'Gender accepts M/F/O, Male/Female/Other, पुरुष/महिला. Yes/no columns accept TRUE/FALSE, yes/no, 1/0.',
        'Any date year from 2030 onwards is treated as a BS date.',
        'Every column that matches a field in the system is imported; unrecognised columns are skipped and listed after validation.',
    ]:
        guide.append([rule, '', ''])
    guide.column_dimensions['A'].width = 30
    guide.column_dimensions['B'].width = 74
    guide.column_dimensions['C'].width = 24
    return workbook


# ---------------------------------------------------------------------------
# 2. Reading the sheet
# ---------------------------------------------------------------------------

def _locate_header(probe):
    """Index of the header row within the first rows of the sheet.

    Sheets often open with a title over the real header, so the header is
    the first row that both mentions a name column and maps at least two
    columns through the alias table. Falls back to the first row that
    mentions a name at all (a lone "Name" column sheet maps only one).
    """
    fallback = None
    for idx, row in enumerate(probe):
        keys = {_norm(cell) for cell in row}
        has_name = bool(keys & NAME_KEYS)
        mapped = sum(1 for cell in row if _norm(cell) in ALL_ALIASES)
        if has_name and mapped >= 2:
            return idx
        if has_name and fallback is None:
            fallback = idx
        # No literal "Name" header but several other fields match: still a
        # header row. _read_sheet will fall back to a name-looking column.
        if not has_name and mapped >= 3 and fallback is None:
            fallback = idx
    return fallback


def _read_sheet(file):
    """(column map, unmapped headers, data row iterator starting at its Excel row)."""
    try:
        import openpyxl
    except ImportError:
        raise ImportFormatError('openpyxl is not installed on the server.')

    try:
        workbook = openpyxl.load_workbook(file, read_only=True, data_only=True)
    except Exception as exc:
        raise ImportFormatError(
            f'That file could not be opened as .xlsx ({exc}). '
            'Old .xls sheets: open in Excel and Save As -> .xlsx, then try again.'
        )
    if not workbook.worksheets:
        raise ImportFormatError('The workbook has no sheets.')

    row_iter = workbook.worksheets[0].iter_rows(values_only=True)
    probe = []
    for _ in range(15):
        try:
            probe.append(next(row_iter))
        except StopIteration:
            break
    if not probe:
        raise ImportFormatError('The sheet is empty.')

    header_idx = _locate_header(probe)
    if header_idx is None:
        raise ImportFormatError(
            "Could not find a header row with name columns in the first five rows. "
            "The header needs 'First Name' and 'Last Name' (or a single 'Name' column) - "
            'download the template to see the accepted headers.'
        )

    columns = {}
    unmapped = []
    for idx, cell in enumerate(probe[header_idx]):
        header = str(cell or '').strip()
        if not header:
            continue
        field = ALL_ALIASES.get(_norm(header))
        if field is None:
            if _norm(header) in SKIP_HEADERS:
                continue
            if header not in unmapped:
                unmapped.append(header)
        else:
            columns.setdefault(field, idx)

    has_name = '__name__' in columns or ('first_name' in columns and 'last_name' in columns)
    if not has_name:
        # The sheet may call the name column something we have never seen.
        # Fall back to the first unmapped column whose sample values look like
        # names (letters/spaces, not pure numbers/codes), so the rows still
        # land instead of the whole file being rejected.
        for idx, cell in enumerate(probe[header_idx]):
            key = _norm(cell)
            if key in ALL_ALIASES or key in SKIP_HEADERS:
                continue
            samples = [
                _text(row[idx])
                for row in probe[header_idx + 1:]
                if idx < len(row) and row[idx] is not None
            ][:8]
            named = [s for s in samples if s and re.match(r'^[\w\u0900-\u097f][\w\s.\-\u0900-\u097f]*$', s)]
            if len(named) >= max(1, len(samples) // 2) and any(not s.isdigit() for s in named):
                columns['__name__'] = idx
                # It is used now, so it is not an ignored column any more.
                used_header = str(cell or '').strip()
                if used_header in unmapped:
                    unmapped.remove(used_header)
                break

    has_name = '__name__' in columns or ('first_name' in columns and 'last_name' in columns)
    if not has_name:
        detail = f' Unrecognised headers on that row: {", ".join(unmapped)}.' if unmapped else ''
        raise ImportFormatError(
            "Missing name columns: the sheet needs 'First Name' and 'Last Name' "
            "(or a single 'Name' column)."
            f'{detail} Download the template to see the accepted headers.'
        )

    # Rows above the header (titles) are dropped; the rest stream from the
    # row after it, numbered as they appear in Excel so an error saying
    # "row 12" points at row 12 in the file.
    data_rows = itertools.chain(probe[header_idx + 1:], row_iter)
    return columns, unmapped, data_rows, header_idx + 2


# ---------------------------------------------------------------------------
# 3. Cell coercion
# ---------------------------------------------------------------------------

DATE_FORMATS = (
    '%Y-%m-%d', '%Y/%m/%d', '%Y.%m.%d',
    '%d-%m-%Y', '%d/%m/%Y', '%d.%m.%Y',
    '%d %B %Y', '%B %d, %Y',
)

GENDER_WORDS = {
    'm': 'M', 'male': 'M', 'boy': 'M', 'पुरुष': 'M', 'छोर': 'M',
    'f': 'F', 'female': 'F', 'girl': 'F', 'महिला': 'F', 'छोरी': 'F',
    'o': 'O', 'other': 'O', 'अन्य': 'O',
}

TRUE_WORDS = {'true', 'yes', 'y', '1', 't', 'on', 'active', 'हो'}
FALSE_WORDS = {'false', 'no', 'n', '0', 'f', 'off', 'inactive', 'छैन', 'छैनन्'}

BOOL_FIELDS = {'is_active', 'is_bus_holder', 'is_hosteler', 'is_scholarship'}
DECIMAL_FIELDS = {'annual_income', 'scholarship_percent'}
FK_FIELDS = {'student_type', 'subtype', 'batch', 'group', 'caste_setting',
             'hobby', 'guardian_group', 'guardian_relation_setting'}
FK_MODEL = {
    'student_type': 'StudentType', 'subtype': 'StudentSubtype',
    'batch': 'StudentBatch', 'group': 'StudentGroup',
    'caste_setting': 'StudentCaste', 'hobby': 'StudentHobby',
    'guardian_group': 'GuardianGroup',
    'guardian_relation_setting': 'GuardianRelation',
}


def _text(value):
    if value is None:
        return ''
    if isinstance(value, bool):
        return 'TRUE' if value else 'FALSE'
    if isinstance(value, float) and value.is_integer():
        return str(int(value))          # Excel holds 9841234567.0, not 9841234567
    if isinstance(value, datetime):
        return value.strftime('%Y-%m-%d')
    if isinstance(value, date):
        return value.isoformat()
    # Drop invisible characters (zero-width spaces, BOM) that creep in from
    # hand-typed sheets so codes and names stay clean.
    return str(value).strip().strip('\u200b\u200c\u200d\ufeff\u2060').strip()


def _as_bool(value, field):
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    key = str(value).strip().lower()
    if not key:
        return None
    if key in TRUE_WORDS:
        return True
    if key in FALSE_WORDS:
        return False
    raise RowError(f'{field}: "{value}" should be yes or no')


def _as_gender(value):
    key = str(value).strip().strip('.').lower()
    if key in GENDER_WORDS:
        return GENDER_WORDS[key]
    raise RowError(f'gender "{value}" should be M, F or O')


def _as_decimal(value, field):
    if isinstance(value, (int, float)):
        return float(value)
    cleaned = re.sub(r'[^\d.\-]', '', str(value))
    if not cleaned:
        return None
    try:
        return float(cleaned)
    except ValueError:
        raise RowError(f'{field}: "{value}" is not a number')


def _bs_to_ad(bs_text):
    """BS string -> AD date, or None. Best effort: the converter package is
    optional, and a malformed BS date is the row's problem, not the file's -
    the BS string itself is kept either way."""
    try:
        parts = [int(x) for x in re.split(r'[/-]', bs_text.strip())]
        if len(parts) != 3:
            return None
        from nepali_date_converter import nepali_to_english_converter
        return date.fromisoformat(nepali_to_english_converter(*parts))
    except Exception:
        return None


def _as_date(value):
    """(AD date, BS string) for one cell.

    A year from 2030 on is read as BS: nobody is born in AD 2030 yet, while
    today's BS date already is 2083.
    """
    parsed = None
    if isinstance(value, datetime):
        parsed = value.date()
    elif isinstance(value, date):
        parsed = value
    elif isinstance(value, (int, float)):
        try:
            from openpyxl.utils.datetime import from_excel
            serial = from_excel(value)
            parsed = serial.date() if isinstance(serial, datetime) else serial
        except Exception:
            return (None, None)
    else:
        text = str(value).strip().strip('\u200b\u200c\u200d\ufeff\u2060').strip()
        match = re.match(r'^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$', text)
        if match:
            year = int(match.group(1))
            if year >= 2030:
                return (_bs_to_ad(text), text)
            try:
                parsed = date(year, int(match.group(2)), int(match.group(3)))
            except ValueError:
                return (None, None)
        else:
            for fmt in DATE_FORMATS:
                try:
                    parsed = datetime.strptime(text, fmt).date()
                    break
                except ValueError:
                    continue
            if parsed is None:
                return (None, None)

    if parsed is None:
        return (None, None)

    if parsed.year >= 2030:
        bs = parsed.isoformat()
        return (_bs_to_ad(bs), bs)
    return (parsed, None)


# ---------------------------------------------------------------------------
# 4. Resolving names against the system
# ---------------------------------------------------------------------------

def _as_number(text):
    try:
        return float(re.sub(r'[^\d.]', '', text))
    except ValueError:
        return None


def _find_class(text, classes):
    wanted = text.strip().lower()
    if not wanted:
        return None
    for classroom in classes:
        if (classroom.name or '').strip().lower() == wanted:
            return classroom
    # The sheet says "Class 10" or "Grade 10" where the system says "10".
    stripped = re.sub(r'^(class|grade|std|standard)\s+', '', wanted).strip()
    if stripped and stripped != wanted:
        for classroom in classes:
            if (classroom.name or '').strip().lower() == stripped:
                return classroom
    number = _as_number(wanted)
    if number is not None:
        for classroom in classes:
            class_number = _as_number(classroom.name or '')
            if class_number is not None and class_number == number:
                return classroom
    return None


def _find_section(text, class_id, sections):
    wanted = text.strip().lower()
    if not wanted:
        return None
    if class_id:
        for section in sections:
            if (section.name or '').strip().lower() != wanted:
                continue
            if any(room.id == class_id for room in section.class_rooms.all()):
                return section
    for section in sections:
        if (section.name or '').strip().lower() == wanted:
            return section
    return None


# ---------------------------------------------------------------------------
# 5. One row -> serializer data
# ---------------------------------------------------------------------------

def _build_payload(raw, academic_year, classes, sections):
    payload = {'academic_year': academic_year.id}
    name_parts = None

    for field, value in raw.items():
        if field in NON_IMPORT_FIELDS:
            # File/image fields, auth user, helper ids and academic_year are
            # owned elsewhere - never let a spreadsheet column overwrite them.
            continue
        if field in ('section_name', 'section'):
            continue                        # needs the class, resolved below
        if field == '__name__':
            parts = _text(value).split()
            if parts:
                name_parts = parts
            continue
        if field in ('class_name', 'current_class'):
            classroom = _find_class(_text(value), classes)
            if classroom is None:
                raise RowError(
                    f'class "{_text(value)}" not found - add it first (Setup -> Classes)'
                )
            payload['current_class'] = classroom.id
            continue
        if field == '__scholarship__':
            flag = _as_bool(value, 'scholarship')
            if flag is not None:
                payload['is_scholarship'] = flag
            continue
        if field == 'gender':
            payload['gender'] = _as_gender(value)
            continue
        if field == 'blood_group':
            payload['blood_group'] = _text(value).upper().replace(' ', '')
            continue
        if field in ('date_of_birth', 'admission_date',
                    'date_of_birth_ad', 'admission_date_ad'):
            ad, bs = _as_date(value)
            target_bs = 'date_of_birth_bs' if field.startswith('date_of_birth') else 'admission_date_bs'
            target_ad = 'date_of_birth' if field.startswith('date_of_birth') else 'admission_date'
            # An explicit AD column never becomes a BS date.
            if field.endswith('_ad'):
                if ad:
                    payload[target_ad] = ad
            else:
                if bs:
                    payload.setdefault(target_bs, bs)
                if ad:
                    payload.setdefault(target_ad, ad)
            continue
        if field == 'date_of_birth_bs':
            bs = _text(value)
            payload['date_of_birth_bs'] = bs
            if 'date_of_birth' not in payload:
                ad = _bs_to_ad(bs)
                if ad:
                    payload['date_of_birth'] = ad
            continue
        if field == 'admission_date_bs':
            bs = _text(value)
            payload['admission_date_bs'] = bs
            if 'admission_date' not in payload:
                ad = _bs_to_ad(bs)
                if ad:
                    payload['admission_date'] = ad
            continue
        if field in BOOL_FIELDS:
            flag = _as_bool(value, field)
            if flag is not None:
                payload[field] = flag
            continue
        if field in DECIMAL_FIELDS:
            number = _as_decimal(value, field)
            if number is not None:
                payload[field] = number
            continue
        if field in FK_FIELDS:
            model = getattr(_models, FK_MODEL[field])
            wanted = _text(value).lower()
            obj = None
            if wanted.isdigit():
                obj = model.objects.filter(pk=int(wanted)).first()
            if obj is None:
                for candidate in model.objects.all():
                    if (getattr(candidate, 'name', '') or '').strip().lower() == wanted:
                        obj = candidate
                        break
            if obj is not None:
                payload[field] = obj.id
            # Unknown value: skip rather than fail the whole row.
            continue
        payload[field] = _text(value)

    # A single "Name" column: spread across first / middle / last, filling
    # only the parts the explicit columns left empty.
    if name_parts:
        if not (payload.get('first_name') or '').strip():
            payload['first_name'] = name_parts[0]
        if not (payload.get('last_name') or '').strip():
            payload['last_name'] = name_parts[-1]
        if len(name_parts) > 2 and not (payload.get('middle_name') or '').strip():
            payload['middle_name'] = ' '.join(name_parts[1:-1])

    if not (payload.get('first_name') or '').strip():
        raise RowError('first name is required')
    if not (payload.get('last_name') or '').strip():
        raise RowError('last name is required')

    section_value = raw.get('section_name') or raw.get('section')
    if section_value is not None and _text(section_value):
        section = _find_section(_text(section_value), payload.get('current_class'), sections)
        if section is None:
            raise RowError(
                f'section "{_text(section_value)}" not found - add it first (Setup -> Sections)'
            )
        payload['section'] = section.id

    if payload.get('scholarship_percent'):
        payload['is_scholarship'] = True

    return payload


def _fmt_errors(errors):
    """DRF's error dict -> one line a school clerk can act on."""
    parts = []
    for key, messages in errors.items():
        if isinstance(messages, (list, tuple)):
            for message in messages:
                parts.append(str(message) if key == 'non_field_errors' else f'{key}: {message}')
        else:
            parts.append(str(messages))
    return '; '.join(parts) or 'could not be saved'


# ---------------------------------------------------------------------------
# 6. The import itself
# ---------------------------------------------------------------------------

def import_students(file, academic_year, validate_only=False, update_existing=False):
    """Create (or only validate) one student per row of `file`.

    Returns the summary the view sends straight back: how many rows held
    data, how many students were created/updated (or would be, under
    validate_only), how many were skipped as duplicates, and every failure
    with its row number. Raises ImportFormatError when the file itself is
    unusable. With `update_existing`, rows whose admission number is already
    known refresh that student instead of being skipped.
    """
    columns, unmapped, data_rows, first_row_no = _read_sheet(file)

    classes = list(ClassRoom.objects.all())
    sections = list(Section.objects.prefetch_related('class_rooms').all())

    created = updated = skipped = total = 0
    errors = []

    for row_no, row in enumerate(data_rows, start=first_row_no):
        raw = {}
        for field, idx in columns.items():
            value = row[idx] if idx < len(row) else None
            if value is None or (isinstance(value, str) and not value.strip()):
                continue
            raw[field] = value
        if not raw:
            continue
        total += 1

        name = ''
        try:
            payload = _build_payload(raw, academic_year, classes, sections)
            name = f"{payload.get('first_name', '')} {payload.get('last_name', '')}".strip()

            admission_no = (payload.get('admission_no') or '').strip()
            existing = Student.objects.filter(admission_no=admission_no).first() if admission_no else None
            if existing and not update_existing:
                skipped += 1
                continue

            serializer = StudentSerializer(existing, data=payload, partial=bool(existing))
            if not serializer.is_valid():
                errors.append({
                    'row': row_no,
                    'student': name,
                    'error': _fmt_errors(serializer.errors),
                })
                continue
            if validate_only:
                if existing:
                    updated += 1
                else:
                    created += 1
                continue
            try:
                with transaction.atomic():
                    serializer.save()
            except IntegrityError as exc:
                errors.append({'row': row_no, 'student': name,
                               'error': f'could not be saved ({exc})'})
                continue
            if existing:
                updated += 1
            else:
                created += 1
        except RowError as exc:
            errors.append({'row': row_no, 'student': name, 'error': str(exc)})

    if total == 0:
        raise ImportFormatError('The sheet has a header row but no data under it.')

    return {
        'total_rows': total,
        'created': created,
        'updated': updated,
        'skipped': skipped,
        'validate_only': validate_only,
        'errors': errors,
        'unmapped_columns': unmapped,
    }
