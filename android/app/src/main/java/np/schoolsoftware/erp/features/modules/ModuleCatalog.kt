package np.schoolsoftware.erp.features.modules

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalance
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.Assignment
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Campaign
import androidx.compose.material.icons.outlined.DirectionsBus
import androidx.compose.material.icons.outlined.Hotel
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material.icons.outlined.MenuBook
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.People
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.TrendingUp
import androidx.compose.material.icons.outlined.Work
import androidx.compose.ui.graphics.vector.ImageVector

enum class ModuleGroup(
    val label: String,
    val icon: ImageVector,
    val roles: Set<String>,
) {
    STUDENTS(
        "Students & Admissions",
        Icons.Outlined.People,
        setOf("ADMIN", "ACCOUNTANT", "TEACHER", "RECEPTIONIST"),
    ),
    ATTENDANCE(
        "Attendance",
        Icons.Outlined.CalendarMonth,
        setOf("ADMIN", "ACCOUNTANT", "TEACHER"),
    ),
    FEES(
        "Fees & Payments",
        Icons.Outlined.Payments,
        setOf("ADMIN", "ACCOUNTANT", "RECEPTIONIST"),
    ),
    EXAMS(
        "Examination",
        Icons.Outlined.Assignment,
        setOf("ADMIN", "ACCOUNTANT", "TEACHER"),
    ),
    ACCOUNTING(
        "Accounting",
        Icons.Outlined.AccountBalance,
        setOf("ADMIN", "ACCOUNTANT"),
    ),
    INCOME(
        "Income",
        Icons.Outlined.TrendingUp,
        setOf("ADMIN", "ACCOUNTANT"),
    ),
    HR(
        "HR & Payroll",
        Icons.Outlined.Work,
        setOf("ADMIN", "ACCOUNTANT"),
    ),
    LIBRARY(
        "Library",
        Icons.Outlined.MenuBook,
        setOf("ADMIN", "ACCOUNTANT", "LIBRARIAN", "TEACHER", "STUDENT"),
    ),
    INVENTORY(
        "Inventory & Assets",
        Icons.Outlined.Inventory2,
        setOf("ADMIN", "ACCOUNTANT"),
    ),
    TRANSPORT(
        "Transport",
        Icons.Outlined.DirectionsBus,
        setOf("ADMIN", "ACCOUNTANT", "RECEPTIONIST"),
    ),
    HOSTEL(
        "Hostel",
        Icons.Outlined.Hotel,
        setOf("ADMIN", "ACCOUNTANT"),
    ),
    COMMUNICATION(
        "Communication",
        Icons.Outlined.Campaign,
        setOf("ADMIN", "ACCOUNTANT", "TEACHER", "LIBRARIAN", "RECEPTIONIST", "STAFF"),
    ),
    SCHOOL(
        "School Setup",
        Icons.Outlined.Settings,
        setOf("ADMIN", "ACCOUNTANT"),
    ),
    SYSTEM(
        "System & Security",
        Icons.Outlined.AdminPanelSettings,
        setOf("ADMIN", "ACCOUNTANT"),
    ),
}

data class ModuleSpec(
    val id: String,
    val title: String,
    val endpoint: String,
    val group: ModuleGroup,
    val description: String = "",
    val titleKeys: List<String> = DEFAULT_TITLE_KEYS,
    val subtitleKeys: List<String> = DEFAULT_SUBTITLE_KEYS,
    val canCreate: Boolean = true,
    val canEdit: Boolean = true,
    val canDelete: Boolean = true,
    val readOnly: Boolean = false,
    /** Endpoint addresses a single object instead of a collection. */
    val singleton: Boolean = false,
    val query: Map<String, String> = emptyMap(),
    val pageSize: Int = 50,
    val roles: Set<String> = group.roles,
) {
    val icon: ImageVector get() = group.icon

    /** URL for a single record, or the singleton endpoint itself. */
    fun recordPath(recordId: String): String =
        if (singleton) endpoint.trimEnd('/') + "/"
        else endpoint.trimEnd('/') + "/" + recordId + "/"
}

private val DEFAULT_TITLE_KEYS = listOf(
    "full_name", "name", "title", "student_name", "employee_name", "book_title",
    "payment_no", "invoice_no", "voucher_no", "receipt_no", "admission_no",
    "employee_code", "application_no", "payslip_no", "code", "username",
)
private val DEFAULT_SUBTITLE_KEYS = listOf(
    "class_room_name", "class_name", "section_name", "father_name", "admission_no",
    "student_name", "category_name",
    "designation_name", "department_name", "academic_year_name",
    "date", "date_bs", "amount", "balance", "description",
)

private fun readOnlyModule(
    id: String,
    title: String,
    endpoint: String,
    group: ModuleGroup,
    description: String = "",
    titleKeys: List<String> = DEFAULT_TITLE_KEYS,
    subtitleKeys: List<String> = DEFAULT_SUBTITLE_KEYS,
    query: Map<String, String> = emptyMap(),
    /** Narrower than the group when the API only trusts some of those roles. */
    roles: Set<String>? = null,
) = ModuleSpec(
    id = id,
    title = title,
    endpoint = endpoint,
    group = group,
    description = description,
    titleKeys = titleKeys,
    subtitleKeys = subtitleKeys,
    canCreate = false,
    canEdit = false,
    canDelete = false,
    readOnly = true,
    query = query,
    roles = roles ?: group.roles,
)

object ModuleCatalog {

    private val modules: List<ModuleSpec> = listOf(
        // ---------------------------------------------------------------- students
        ModuleSpec(
            "students", "Students", "students/", ModuleGroup.STUDENTS, "Student records, profiles and enrolment",
            pageSize = 1000,
        ),
        ModuleSpec("admissions", "Admission Applications", "students/admission-applications/", ModuleGroup.STUDENTS, "Applications waiting for admission"),
        ModuleSpec("guardians", "Guardians", "students/guardians/", ModuleGroup.STUDENTS, "Parent and guardian directory"),
        ModuleSpec("academic-years", "Academic Years", "students/academic-years/", ModuleGroup.STUDENTS, "School sessions and active year"),
        ModuleSpec("classrooms", "Classes", "students/classrooms/", ModuleGroup.STUDENTS, "Class and grade setup"),
        ModuleSpec("sections", "Sections", "students/sections/", ModuleGroup.STUDENTS, "Sections mapped to classes"),
        ModuleSpec(
            "class-subject-mappings",
            "Class Subject Mapping",
            "students/class-subject-mappings/",
            ModuleGroup.STUDENTS,
            description = "Map subjects to classes with exam types and marks",
            pageSize = 500,
        ),
        readOnlyModule(
            "subject-selection-mandatory",
            "Mandatory Subjects",
            "examination/subjects/",
            ModuleGroup.STUDENTS,
            description = "Subjects every class must study",
            query = mapOf("is_optional" to "false"),
        ),
        readOnlyModule(
            "subject-selection-optional",
            "Optional Subjects",
            "examination/subjects/",
            ModuleGroup.STUDENTS,
            description = "Elective subjects students can choose",
            query = mapOf("is_optional" to "true"),
        ),
        ModuleSpec("student-types", "Student Types", "students/types/", ModuleGroup.STUDENTS),
        ModuleSpec("student-batches", "Batches", "students/batches/", ModuleGroup.STUDENTS),
        ModuleSpec("student-groups", "Student Groups", "students/groups/", ModuleGroup.STUDENTS),
        ModuleSpec("student-subtypes", "Student Subtypes", "students/subtypes/", ModuleGroup.STUDENTS),
        ModuleSpec("castes", "Castes", "students/castes/", ModuleGroup.STUDENTS),
        ModuleSpec("hobbies", "Hobbies", "students/hobbies/", ModuleGroup.STUDENTS),
        ModuleSpec("guardian-relations", "Guardian Relations", "students/guardian-relations/", ModuleGroup.STUDENTS),
        ModuleSpec("guardian-groups", "Guardian Groups", "students/guardian-groups/", ModuleGroup.STUDENTS),
        ModuleSpec("faculties", "Faculties", "students/faculties/", ModuleGroup.STUDENTS),
        ModuleSpec("levels", "Levels", "students/levels/", ModuleGroup.STUDENTS),
        ModuleSpec("programs", "Programs", "students/programs/", ModuleGroup.STUDENTS),
        ModuleSpec("document-names", "Document Names", "students/document-names/", ModuleGroup.STUDENTS),
        ModuleSpec("student-documents", "Student Documents", "students/documents/", ModuleGroup.STUDENTS),
        ModuleSpec("student-medical", "Medical Records", "students/medical/", ModuleGroup.STUDENTS),
        readOnlyModule("student-history", "Student History", "students/history/", ModuleGroup.STUDENTS),
        ModuleSpec("promotions", "Promotions", "students/promotions/", ModuleGroup.STUDENTS),
        ModuleSpec("teacher-subjects", "Teacher Subjects", "students/teacher-subjects/", ModuleGroup.STUDENTS),
        ModuleSpec("scholarships", "Scholarships", "students/scholarships/", ModuleGroup.STUDENTS),

        // ---------------------------------------------------------------- attendance
        ModuleSpec("attendance-records", "Attendance Records", "attendance/attendances/", ModuleGroup.ATTENDANCE, "Daily student and staff attendance"),
        ModuleSpec("leave-requests", "Leave Requests", "attendance/leaves/", ModuleGroup.ATTENDANCE),
        ModuleSpec("holiday-assignments", "Holidays", "attendance/holidays/", ModuleGroup.ATTENDANCE),
        readOnlyModule("attendance-summaries", "Attendance Summaries", "attendance/summaries/", ModuleGroup.ATTENDANCE),

        // ---------------------------------------------------------------- fees
        ModuleSpec("fee-heads", "Fee Heads", "fees/heads/", ModuleGroup.FEES),
        ModuleSpec("fee-structure", "Fee Structure", "fees/structure/", ModuleGroup.FEES),
        ModuleSpec(
            "invoices", "Invoices", "fees/invoices/", ModuleGroup.FEES,
            titleKeys = listOf("invoice_no", "student_name"),
            subtitleKeys = listOf("student_name", "class_name", "balance", "status"),
        ),
        ModuleSpec(
            "payments", "Payments", "payments/", ModuleGroup.FEES,
            titleKeys = listOf("payment_no", "student_name"),
            subtitleKeys = listOf("student_name", "amount", "payment_mode", "date"),
            canEdit = false,
            canDelete = false,
        ),
        ModuleSpec("refunds", "Refunds", "fees/refunds/", ModuleGroup.FEES),
        ModuleSpec("expenses", "Expenses", "fees/expenses/", ModuleGroup.FEES),
        ModuleSpec("fee-categories", "Fee Categories", "fees/categories/", ModuleGroup.FEES),
        ModuleSpec("discounts", "Discounts", "fees/discounts/", ModuleGroup.FEES),
        ModuleSpec("fines", "Fines", "fees/fines/", ModuleGroup.FEES),
        ModuleSpec("carry-forward-dues", "Carry Forward Dues", "fees/carry-forward-dues/", ModuleGroup.FEES),
        ModuleSpec("student-fee-setups", "Student Fee Setups", "fees/student-fee-setups/", ModuleGroup.FEES),
        ModuleSpec(
            "receipt-settings",
            "Receipt Settings",
            "fees/receipt-settings/",
            ModuleGroup.FEES,
            description = "Receipt number format and printed footer",
            canCreate = false,
            canDelete = false,
            singleton = true,
        ),
        ModuleSpec("advance-payments", "Advance Payments", "fees/advance-payments/", ModuleGroup.FEES),
        ModuleSpec("facilities", "Facilities", "fees/facilities/", ModuleGroup.FEES),
        ModuleSpec("student-facilities", "Student Facilities", "fees/student-facilities/", ModuleGroup.FEES),
        ModuleSpec("gateway-configs", "Payment Gateways", "payments/gateway-configs/", ModuleGroup.FEES),
        readOnlyModule("online-transactions", "Online Transactions", "payments/online-transactions/", ModuleGroup.FEES),

        // ---------------------------------------------------------------- exams
        ModuleSpec("exams", "Exams", "examination/exams/", ModuleGroup.EXAMS),
        ModuleSpec("exam-types", "Exam Types", "examination/exam-types/", ModuleGroup.EXAMS),
        ModuleSpec("subjects", "Subjects", "examination/subjects/", ModuleGroup.EXAMS),
        ModuleSpec("marks", "Marks", "examination/marks/", ModuleGroup.EXAMS, titleKeys = listOf("student_name"), subtitleKeys = listOf("subject_name", "exam_name", "total_marks", "grade")),
        ModuleSpec("grades", "Grades", "examination/grades/", ModuleGroup.EXAMS),
        ModuleSpec("progress-cards", "Progress Cards", "examination/progress-cards/", ModuleGroup.EXAMS, titleKeys = listOf("student_name"), subtitleKeys = listOf("exam_name", "percentage", "grade", "gpa")),
        ModuleSpec("remarks", "Remarks", "examination/remarks/", ModuleGroup.EXAMS),
        ModuleSpec("extra-subject-marks", "Extra Subject Marks", "examination/extra-subject-marks/", ModuleGroup.EXAMS),
        ModuleSpec("exam-routines", "Exam Routines", "examination/exam-routines/", ModuleGroup.EXAMS),
        ModuleSpec("class-routines", "Class Routines", "examination/class-routines/", ModuleGroup.EXAMS),
        ModuleSpec("cas-activities", "CAS Activities", "examination/cas-activities/", ModuleGroup.EXAMS),
        ModuleSpec("cas-marks", "CAS Marks", "examination/cas-marks/", ModuleGroup.EXAMS),
        ModuleSpec("learning-evaluations", "Learning Evaluations", "examination/learning-evaluations/", ModuleGroup.EXAMS),
        ModuleSpec("divisions", "Divisions", "examination/divisions/", ModuleGroup.EXAMS),
        ModuleSpec("exam-placements", "Exam Placements", "examination/exam-placements/", ModuleGroup.EXAMS),
        ModuleSpec("cas-terms", "CAS Terms", "cas/terms/", ModuleGroup.EXAMS),
        ModuleSpec("cas-rubrics", "CAS Rubrics", "cas/rubrics/", ModuleGroup.EXAMS),
        ModuleSpec("learning-indicators", "Learning Indicators", "cas/indicators/", ModuleGroup.EXAMS),
        ModuleSpec("assessment-frameworks", "Assessment Frameworks", "cas/frameworks/", ModuleGroup.EXAMS),
        ModuleSpec("cas-batches", "CAS Batches", "cas/batches/", ModuleGroup.EXAMS),
        ModuleSpec("cas-assessments", "CAS Assessments", "cas/assessments/", ModuleGroup.EXAMS),
        ModuleSpec("remedial-assessments", "Remedial Assessments", "cas/remedials/", ModuleGroup.EXAMS),
        ModuleSpec("mark-derivations", "Mark Derivation", "examination/mark-derivations/", ModuleGroup.EXAMS, "How final subject marks are derived"),
        ModuleSpec("evaluation-components", "Evaluation Components", "examination/evaluation-components/", ModuleGroup.EXAMS, "Weighted parts of a subject mark"),
        ModuleSpec(
            "result-publish-settings",
            "Result Publish Settings",
            "examination/result-publish-settings/",
            ModuleGroup.EXAMS,
            description = "What a published result shows to parents and students",
            canCreate = false,
            canDelete = false,
            singleton = true,
        ),
        ModuleSpec("cas-titles", "CAS Titles", "examination/cas-titles/", ModuleGroup.EXAMS, "Titles used by the Continuous Assessment System"),

        // ---------------------------------------------------------------- accounting
        ModuleSpec("chart-of-accounts", "Chart of Accounts", "accounting/chart-of-accounts/", ModuleGroup.ACCOUNTING),
        ModuleSpec("vouchers", "Vouchers", "accounting/vouchers/", ModuleGroup.ACCOUNTING, titleKeys = listOf("voucher_no", "narration"), subtitleKeys = listOf("date", "total_amount", "voucher_type")),
        ModuleSpec("voucher-items", "Voucher Items", "accounting/voucher-items/", ModuleGroup.ACCOUNTING),
        ModuleSpec("bank-accounts", "Bank Accounts", "accounting/bank-accounts/", ModuleGroup.ACCOUNTING),
        ModuleSpec("bank-reconciliations", "Bank Reconciliations", "accounting/bank-reconciliations/", ModuleGroup.ACCOUNTING),
        readOnlyModule("ledger-reports", "Ledger Reports", "accounting/ledger-reports/", ModuleGroup.ACCOUNTING),
        ModuleSpec("account-seeds", "Account Seeds", "accounting/account-seeds/", ModuleGroup.ACCOUNTING),

        // ---------------------------------------------------------------- income
        ModuleSpec("income-categories", "Income Categories", "income/categories/", ModuleGroup.INCOME),
        ModuleSpec("income-transactions", "Income Transactions", "income/transactions/", ModuleGroup.INCOME, titleKeys = listOf("category_name", "reference_no"), subtitleKeys = listOf("amount", "date", "payment_mode", "description")),

        // ---------------------------------------------------------------- HR
        ModuleSpec("employees", "Employees", "hr/employees/", ModuleGroup.HR),
        ModuleSpec("departments", "Departments", "hr/departments/", ModuleGroup.HR),
        ModuleSpec("designations", "Designations", "hr/designations/", ModuleGroup.HR),
        ModuleSpec("subject-assignments", "Subject Assignments", "hr/subject-assignments/", ModuleGroup.HR),
        ModuleSpec("salary-structures", "Salary Structures", "hr/salary-structures/", ModuleGroup.HR),
        ModuleSpec("payslips", "Payslips", "hr/payslips/", ModuleGroup.HR),
        ModuleSpec("allowances", "Allowances", "hr/allowances/", ModuleGroup.HR),
        ModuleSpec("deductions", "Deductions", "hr/deductions/", ModuleGroup.HR),
        ModuleSpec("staff-deductions", "Staff Deductions", "hr/staff-deductions/", ModuleGroup.HR),
        ModuleSpec("payroll-deductions", "Payroll Deductions", "hr/payroll-deductions/", ModuleGroup.HR),
        ModuleSpec("staff-loans", "Staff Loans", "hr/staff-loans/", ModuleGroup.HR),
        ModuleSpec("leave-types", "Leave Types", "hr/leave-types/", ModuleGroup.HR),
        ModuleSpec("employee-leaves", "Employee Leaves", "hr/employee-leaves/", ModuleGroup.HR),
        readOnlyModule("payment-batches", "Salary Payment Batches", "hr/payment-batches/", ModuleGroup.HR),
        ModuleSpec("salary-advances", "Salary Advances", "hr/salary-advances/", ModuleGroup.HR),
        ModuleSpec("staff-types", "Staff Types", "hr/staff-types/", ModuleGroup.HR),
        ModuleSpec("employment-types", "Employment Types", "hr/employment-types/", ModuleGroup.HR),
        ModuleSpec("shifts", "Shifts", "hr/shifts/", ModuleGroup.HR),
        ModuleSpec("staff-document-types", "Staff Document Types", "hr/staff-document-types/", ModuleGroup.HR),
        ModuleSpec("training-types", "Training Types", "hr/training-types/", ModuleGroup.HR),
        ModuleSpec("performance-criteria", "Performance Criteria", "hr/performance-criteria/", ModuleGroup.HR),
        ModuleSpec("contract-types", "Contract Types", "hr/contract-types/", ModuleGroup.HR),
        ModuleSpec("exit-types", "Exit Types", "hr/exit-types/", ModuleGroup.HR),
        ModuleSpec("qualifications", "Qualifications", "hr/qualifications/", ModuleGroup.HR),
        ModuleSpec("staff-documents", "Staff Documents", "hr/staff-documents/", ModuleGroup.HR),
        ModuleSpec("trainings", "Trainings", "hr/trainings/", ModuleGroup.HR),
        ModuleSpec("performances", "Performance Evaluations", "hr/performances/", ModuleGroup.HR),
        ModuleSpec("contracts", "Contracts", "hr/contracts/", ModuleGroup.HR),
        ModuleSpec("transfers", "Transfers", "hr/transfers/", ModuleGroup.HR),
        ModuleSpec("exits", "Exits", "hr/exits/", ModuleGroup.HR),
        ModuleSpec("clearances", "Clearances", "hr/clearances/", ModuleGroup.HR),
        ModuleSpec("assets", "Assets", "hr/assets/", ModuleGroup.HR),
        ModuleSpec("asset-assignments", "Asset Assignments", "hr/asset-assignments/", ModuleGroup.HR),
        ModuleSpec("leave-balances", "Leave Balances", "hr/leave-balances/", ModuleGroup.HR),

        // ---------------------------------------------------------------- library
        ModuleSpec("books", "Books", "library/books/", ModuleGroup.LIBRARY, titleKeys = listOf("title"), subtitleKeys = listOf("author_name", "isbn", "category_name", "available_copies")),
        ModuleSpec("book-copies", "Book Copies", "library/copies/", ModuleGroup.LIBRARY, titleKeys = listOf("accession_no", "book_title"), subtitleKeys = listOf("status", "condition")),
        ModuleSpec("library-members", "Library Members", "library/members/", ModuleGroup.LIBRARY),
        ModuleSpec("book-issues", "Book Issues", "library/issues/", ModuleGroup.LIBRARY, titleKeys = listOf("book_title", "member_name"), subtitleKeys = listOf("issue_date", "due_date", "status")),
        ModuleSpec("library-fines", "Library Fines", "library/fines/", ModuleGroup.LIBRARY),
        ModuleSpec("reservations", "Reservations", "library/reservations/", ModuleGroup.LIBRARY),
        ModuleSpec("publishers", "Publishers", "library/publishers/", ModuleGroup.LIBRARY),
        ModuleSpec("authors", "Authors", "library/authors/", ModuleGroup.LIBRARY),
        ModuleSpec("library-categories", "Library Categories", "library/categories/", ModuleGroup.LIBRARY),
        ModuleSpec("library-subjects", "Library Subjects", "library/subjects/", ModuleGroup.LIBRARY),
        ModuleSpec("languages", "Languages", "library/languages/", ModuleGroup.LIBRARY),
        ModuleSpec("locations", "Locations", "library/locations/", ModuleGroup.LIBRARY),
        ModuleSpec("racks", "Racks", "library/racks/", ModuleGroup.LIBRARY),
        ModuleSpec("shelves", "Shelves", "library/shelves/", ModuleGroup.LIBRARY),
        ModuleSpec("membership-rules", "Membership Rules", "library/membership-rules/", ModuleGroup.LIBRARY),
        ModuleSpec("lost-books", "Lost Books", "library/lost-books/", ModuleGroup.LIBRARY),
        ModuleSpec("damage-records", "Damage Records", "library/damage-records/", ModuleGroup.LIBRARY),
        ModuleSpec("library-suppliers", "Library Suppliers", "library/suppliers/", ModuleGroup.LIBRARY),
        ModuleSpec("acquisitions", "Acquisitions", "library/acquisitions/", ModuleGroup.LIBRARY),
        ModuleSpec("donations", "Donations", "library/donations/", ModuleGroup.LIBRARY),
        ModuleSpec("stock-verifications", "Stock Verifications", "library/stock-verifications/", ModuleGroup.LIBRARY),
        ModuleSpec("library-visits", "Library Visits", "library/visits/", ModuleGroup.LIBRARY),
        ModuleSpec("library-settings", "Library Settings", "library/settings/", ModuleGroup.LIBRARY),
        readOnlyModule("library-audit-logs", "Library Audit Logs", "library/audit-logs/", ModuleGroup.LIBRARY),

        // ---------------------------------------------------------------- inventory
        ModuleSpec("products", "Products", "inventory/products/", ModuleGroup.INVENTORY),
        ModuleSpec("product-categories", "Product Categories", "inventory/categories/", ModuleGroup.INVENTORY),
        ModuleSpec("stock-movements", "Stock Movements", "inventory/stock-movements/", ModuleGroup.INVENTORY),
        ModuleSpec("purchases", "Purchases", "inventory/purchases/", ModuleGroup.INVENTORY),
        ModuleSpec("stock-adjustments", "Stock Adjustments", "inventory/stock-adjustments/", ModuleGroup.INVENTORY),
        ModuleSpec("inventory-suppliers", "Suppliers", "inventory/suppliers/", ModuleGroup.INVENTORY),
        ModuleSpec("asset-depreciations", "Asset Depreciations", "inventory/asset-depreciations/", ModuleGroup.INVENTORY),

        // ---------------------------------------------------------------- transport
        ModuleSpec("vehicles", "Vehicles", "transport/vehicles/", ModuleGroup.TRANSPORT, titleKeys = listOf("vehicle_no", "name"), subtitleKeys = listOf("model", "capacity", "driver_name", "status")),
        ModuleSpec("drivers", "Drivers", "transport/drivers/", ModuleGroup.TRANSPORT),
        ModuleSpec("routes", "Routes", "transport/routes/", ModuleGroup.TRANSPORT),
        ModuleSpec("stops", "Stops", "transport/stops/", ModuleGroup.TRANSPORT),
        ModuleSpec("trips", "Trips", "transport/trips/", ModuleGroup.TRANSPORT),
        ModuleSpec("transport-allocations", "Transport Allocations", "transport/transport-allocations/", ModuleGroup.TRANSPORT, titleKeys = listOf("student_name"), subtitleKeys = listOf("route_name", "stop_name", "vehicle_no", "is_active")),
        ModuleSpec("fuel-logs", "Fuel Logs", "transport/fuel-logs/", ModuleGroup.TRANSPORT),
        ModuleSpec("transport-fee-setups", "Transport Fees", "transport/transport-fee-setups/", ModuleGroup.TRANSPORT),
        ModuleSpec("transport-settings", "Transport Settings", "transport/transport-settings/", ModuleGroup.TRANSPORT),
        ModuleSpec("fare-slabs", "Fare Slabs", "transport/fare-slabs/", ModuleGroup.TRANSPORT),

        // ---------------------------------------------------------------- hostel
        ModuleSpec("hostel-buildings", "Hostel Buildings", "hostel/buildings/", ModuleGroup.HOSTEL),
        ModuleSpec("hostel-rooms", "Hostel Rooms", "hostel/rooms/", ModuleGroup.HOSTEL),
        ModuleSpec("hostel-beds", "Hostel Beds", "hostel/beds/", ModuleGroup.HOSTEL),
        ModuleSpec("hostel-allocations", "Hostel Allocations", "hostel/allocations/", ModuleGroup.HOSTEL, titleKeys = listOf("student_name"), subtitleKeys = listOf("building_name", "room_no", "bed_no", "is_active")),
        ModuleSpec("food-menu", "Food Menu", "hostel/food-menu/", ModuleGroup.HOSTEL),
        ModuleSpec("hostel-attendance", "Hostel Attendance", "hostel/attendance/", ModuleGroup.HOSTEL),
        ModuleSpec("hostel-fee-setups", "Hostel Fees", "hostel/fee-setups/", ModuleGroup.HOSTEL),
        readOnlyModule("hostel-occupancy", "Occupancy", "hostel/occupancy/", ModuleGroup.HOSTEL),

        // ---------------------------------------------------------------- communication
        ModuleSpec("notifications", "Notifications", "notification/notifications/", ModuleGroup.COMMUNICATION),
        readOnlyModule("sms-logs", "SMS Logs", "notification/sms-logs/", ModuleGroup.COMMUNICATION),
        readOnlyModule("email-logs", "Email Logs", "notification/email-logs/", ModuleGroup.COMMUNICATION),
        ModuleSpec("sms-templates", "SMS Templates", "notification/sms-templates/", ModuleGroup.COMMUNICATION),
        ModuleSpec("email-templates", "Email Templates", "notification/email-templates/", ModuleGroup.COMMUNICATION),
        ModuleSpec(
            "sms-settings",
            "SMS Settings",
            "notification/sms-settings/",
            ModuleGroup.COMMUNICATION,
            description = "SMS gateway provider, API key and sender ID",
            canCreate = false,
            canDelete = false,
            singleton = true,
        ),
        ModuleSpec(
            "email-settings",
            "Email Settings",
            "notification/email-settings/",
            ModuleGroup.COMMUNICATION,
            description = "SMTP host, port, encryption and credentials",
            canCreate = false,
            canDelete = false,
            singleton = true,
        ),
        ModuleSpec(
            "notification-settings",
            "Notification Settings",
            "notification/notification-settings/",
            ModuleGroup.COMMUNICATION,
            description = "Push notifications and in-app alerts",
            canCreate = false,
            canDelete = false,
            singleton = true,
        ),
        ModuleSpec("bell-schedules", "Bell Schedules", "bell/schedules/", ModuleGroup.COMMUNICATION, titleKeys = listOf("name", "label"), subtitleKeys = listOf("time", "days", "is_active")),
        ModuleSpec("bell-sounds", "Bell Sounds", "bell/sounds/", ModuleGroup.COMMUNICATION),
        ModuleSpec("notices", "Notices", "bell/notices/", ModuleGroup.COMMUNICATION),
        ModuleSpec("certificates", "Certificates", "certificates/", ModuleGroup.COMMUNICATION),
        ModuleSpec("certificate-templates", "Certificate Templates", "certificates/templates/", ModuleGroup.COMMUNICATION),

        // ---------------------------------------------------------------- school setup
        ModuleSpec(
            "school-profile",
            "School Profile",
            "school/school-profile/1/",
            ModuleGroup.SCHOOL,
            description = "School name, address, contact details and branding",
            canCreate = false,
            canDelete = false,
            singleton = true,
        ),
        ModuleSpec("fiscal-years", "Fiscal Years", "school/fiscal-years/", ModuleGroup.SCHOOL),
        ModuleSpec("school-holidays", "Holidays", "school/holidays/", ModuleGroup.SCHOOL),
        ModuleSpec("working-days", "Working Days", "school/working-days/", ModuleGroup.SCHOOL),
        ModuleSpec("time-slots", "Time Slots", "school/time-slots/", ModuleGroup.SCHOOL),
        ModuleSpec("sessions", "Sessions", "school/sessions/", ModuleGroup.SCHOOL),
        ModuleSpec("routines", "Routines", "school/routines/", ModuleGroup.SCHOOL),
        ModuleSpec("branches", "Branches", "school/branches/", ModuleGroup.SCHOOL),
        ModuleSpec("quick-actions", "Quick Actions", "school/quick-actions/", ModuleGroup.SCHOOL),
        ModuleSpec(
            "hr-settings",
            "HR Settings",
            "hr/settings/",
            ModuleGroup.SCHOOL,
            description = "School-wide HR policies and settings",
            canCreate = false,
            canDelete = false,
            singleton = true,
        ),

        // ---------------------------------------------------------------- system
        ModuleSpec("users", "Users", "auth/users/", ModuleGroup.SYSTEM),
        ModuleSpec("roles", "Roles", "auth/roles/", ModuleGroup.SYSTEM),
        ModuleSpec("permissions", "Permissions", "auth/permissions/", ModuleGroup.SYSTEM),
        readOnlyModule("audit-logs", "Audit Logs", "audit/logs/", ModuleGroup.SYSTEM),
        readOnlyModule("login-history", "Login History", "audit/login-history/", ModuleGroup.SYSTEM),
        readOnlyModule("user-sessions", "User Sessions", "audit/sessions/", ModuleGroup.SYSTEM),
        readOnlyModule("security-logs", "Security Logs", "audit/security/", ModuleGroup.SYSTEM),
        readOnlyModule("activity-logs", "Activity Logs", "audit/activities/", ModuleGroup.SYSTEM),
        // Backups are admin-only in the API (READ and WRITE both ADMIN), so the
        // accountant must not see the entry either - otherwise the screen opens
        // on "You do not have permission to perform this action."
        readOnlyModule("backups", "Database Backups", "backup/", ModuleGroup.SYSTEM,
                       roles = setOf("ADMIN")),
        ModuleSpec(
            "ai-settings",
            "AI Settings / Features",
            "ai/settings/",
            ModuleGroup.SYSTEM,
            description = "AI provider, model and feature toggles",
            canCreate = false,
            canDelete = false,
            singleton = true,
        ),
        ModuleSpec("ai-agents", "AI Agents", "ai/agents/", ModuleGroup.SYSTEM),
        ModuleSpec("ai-tasks", "AI Tasks", "ai/tasks/", ModuleGroup.SYSTEM),
        ModuleSpec("ai-notifications", "AI Notifications", "ai/notifications/", ModuleGroup.SYSTEM),
    )

    val all: List<ModuleSpec> = modules

    fun byId(id: String): ModuleSpec? = modules.firstOrNull { it.id == id }

    private val GROUP_WRITE_ROLES = mapOf(
        ModuleGroup.STUDENTS to setOf("ADMIN", "RECEPTIONIST"),
        ModuleGroup.ATTENDANCE to setOf("ADMIN", "TEACHER"),
        ModuleGroup.EXAMS to setOf("ADMIN", "TEACHER"),
        ModuleGroup.FEES to setOf("ADMIN", "ACCOUNTANT"),
        ModuleGroup.ACCOUNTING to setOf("ADMIN", "ACCOUNTANT"),
        ModuleGroup.INCOME to setOf("ADMIN", "ACCOUNTANT"),
        ModuleGroup.HR to setOf("ADMIN", "ACCOUNTANT"),
        ModuleGroup.LIBRARY to setOf("ADMIN", "LIBRARIAN"),
        ModuleGroup.INVENTORY to setOf("ADMIN"),
        ModuleGroup.TRANSPORT to setOf("ADMIN"),
        ModuleGroup.HOSTEL to setOf("ADMIN"),
        ModuleGroup.COMMUNICATION to setOf("ADMIN", "TEACHER", "RECEPTIONIST"),
        ModuleGroup.SCHOOL to setOf("ADMIN"),
        ModuleGroup.SYSTEM to setOf("ADMIN", "ACCOUNTANT"),
    )

    fun canView(moduleId: String, role: String): Boolean {
        if (role == "ADMIN") return byId(moduleId) != null
        return byId(moduleId)?.roles?.contains(role) == true
    }

    fun canWrite(moduleId: String, role: String): Boolean {
        val module = byId(moduleId) ?: return false
        if (role == "ADMIN") return true
        if (module.readOnly) return false
        return role in module.roles && role in (GROUP_WRITE_ROLES[module.group].orEmpty())
    }

    fun visibleFor(role: String): List<ModuleSpec> {
        if (role == "ADMIN") return modules
        return modules.filter { role in it.roles }
    }

    fun groupedFor(role: String): Map<ModuleGroup, List<ModuleSpec>> {
        return visibleFor(role)
            .groupBy { it.group }
            .toSortedMap(compareBy { it.ordinal })
    }

    fun search(query: String, role: String): List<ModuleSpec> {
        val visible = visibleFor(role)
        if (query.isBlank()) return visible
        val term = query.trim().lowercase()
        return visible.filter {
            it.title.lowercase().contains(term) ||
                it.description.lowercase().contains(term) ||
                it.group.label.lowercase().contains(term) ||
                it.id.contains(term)
        }
    }
}
