package np.schoolsoftware.erp.features.attendance

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.background
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.firstNonBlank
import np.schoolsoftware.erp.core.model.int
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppColors
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.ErrorState
import np.schoolsoftware.erp.core.ui.FormField
import np.schoolsoftware.erp.core.ui.InlineNotice
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.SelectField
import np.schoolsoftware.erp.features.common.LookupOption
import np.schoolsoftware.erp.features.common.academicYearOptions
import np.schoolsoftware.erp.core.model.NepaliDates
import np.schoolsoftware.erp.features.common.attendanceForDate
import np.schoolsoftware.erp.features.common.attendanceStudents
import np.schoolsoftware.erp.features.common.classRoomOptions
import np.schoolsoftware.erp.features.common.sectionOptions
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val ATTENDANCE_STATUSES = listOf("Present", "Absent", "Late", "Half-Day", "Leave")

private data class AttendanceDraft(
    val status: String = "Present",
    val remarks: String = "",
)

@Composable
fun AttendanceMarkerScreen(onBack: () -> Unit) {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()

    var academicYears by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var classes by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var sections by remember { mutableStateOf<List<LookupOption>>(emptyList()) }

    var academicYear by remember { mutableStateOf<LookupOption?>(null) }
    var classRoom by remember { mutableStateOf<LookupOption?>(null) }
    var section by remember { mutableStateOf<LookupOption?>(null) }

    var date by remember { mutableStateOf(SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())) }
    var dateBs by remember { mutableStateOf(NepaliDates.fromAd(date)) }
    var students by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var drafts by remember { mutableStateOf<Map<String, AttendanceDraft>>(emptyMap()) }

    var loadingFilters by remember { mutableStateOf(true) }
    var loadingStudents by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var saveError by remember { mutableStateOf<String?>(null) }
    var reloadKey by remember { mutableIntStateOf(0) }

    LaunchedEffect(Unit) {
        loadingFilters = true
        loadError = null
        try {
            academicYears = app.api.academicYearOptions()
            classes = app.api.classRoomOptions()
            academicYear = academicYears.firstOrNull { it.isCurrent }
                ?: academicYears.firstOrNull()
        } catch (t: Throwable) {
            loadError = t.message ?: "Could not load classes."
        } finally {
            loadingFilters = false
        }
    }

    LaunchedEffect(classRoom?.id) {
        sections = emptyList()
        section = null
        val classId = classRoom?.id ?: return@LaunchedEffect
        try {
            sections = app.api.sectionOptions(classId)
        } catch (_: Throwable) {
            sections = emptyList()
        }
    }

    LaunchedEffect(academicYear?.id, classRoom?.id, section?.id, date, reloadKey) {
        val classId = classRoom?.id ?: run {
            students = emptyList()
            drafts = emptyMap()
            return@LaunchedEffect
        }
        if (date.length < 10) return@LaunchedEffect
        loadingStudents = true
        loadError = null
        saveError = null
        try {
            val rows = app.api.attendanceStudents(academicYear?.id.orEmpty(), classId, section?.id.orEmpty())
            val existing = runCatching {
                app.api.attendanceForDate(date, classId)
            }.getOrDefault(emptyMap())
            students = rows
            drafts = rows.associate { student ->
                val id = student.str("id")
                val record = existing[id]
                id to AttendanceDraft(
                    status = record?.str("status")?.takeIf { it.isNotBlank() } ?: "Present",
                    remarks = record?.str("remarks").orEmpty(),
                )
            }
        } catch (t: Throwable) {
            loadError = t.message ?: "Could not load the student list."
        } finally {
            loadingStudents = false
        }
    }

    fun updateDraft(studentId: String, update: (AttendanceDraft) -> AttendanceDraft) {
        drafts = drafts + (studentId to update(drafts[studentId] ?: AttendanceDraft()))
    }

    fun save() {
        if (saving || students.isEmpty()) return
        saving = true
        saveError = null
        notice = null
        scope.launch {
            try {
                val records = JsonArray(
                    students.map { student ->
                        val id = student.str("id")
                        val draft = drafts[id] ?: AttendanceDraft()
                        buildJsonObject {
                            put("student", id.toIntOrNull() ?: 0)
                            put("date", date)
                            put("date_bs", dateBs)
                            put("status", draft.status)
                            put("is_student", true)
                            if (draft.remarks.isNotBlank()) put("remarks", draft.remarks.trim())
                        }
                    },
                )
                val response = app.api.post(
                    "attendance/attendances/bulk_save/",
                    buildJsonObject { put("records", records) },
                ).asObjectOrNull()
                val total = response?.int("total") ?: students.size
                notice = "Attendance saved for $total student${if (total == 1) "" else "s"}."
                reloadKey += 1
            } catch (t: Throwable) {
                saveError = t.message ?: "Could not save attendance."
            } finally {
                saving = false
            }
        }
    }

    val presentCount = drafts.values.count { it.status == "Present" || it.status == "Late" }
    val absentCount = drafts.values.count { it.status == "Absent" }

    AppScaffold(
        title = "Attendance",
        subtitle = "Daily student register",
        onBack = onBack,
        actions = {
            TextButton(onClick = { save() }, enabled = !saving && students.isNotEmpty()) {
                Text(if (saving) "Saving…" else "Save")
            }
        },
    ) { padding ->
        if (loadingFilters) {
            LoadingState("Loading classes…", Modifier.padding(padding))
            return@AppScaffold
        }
        if (loadError != null && students.isEmpty()) {
            ErrorState(loadError.orEmpty(), onRetry = {
                loadError = null
                reloadKey += 1
            }, modifier = Modifier.padding(padding))
            return@AppScaffold
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        SelectField(
                            label = "Academic year",
                            selectedLabel = academicYear?.label.orEmpty(),
                            options = academicYears.map { it.pair },
                            onSelected = { pair ->
                                academicYear = academicYears.firstOrNull { it.id == pair.first }
                            },
                        )
                        SelectField(
                            label = "Class",
                            selectedLabel = classRoom?.label.orEmpty(),
                            options = classes.map { it.pair },
                            onSelected = { pair ->
                                classRoom = classes.firstOrNull { it.id == pair.first }
                            },
                        )
                        if (sections.isNotEmpty()) {
                            SelectField(
                                label = "Section",
                                selectedLabel = section?.label ?: "All sections",
                                options = listOf("" to "All sections") + sections.map { it.pair },
                                onSelected = { pair ->
                                    section = sections.firstOrNull { it.id == pair.first }
                                },
                            )
                        }
                        FormField(
                            label = "Date (BS YYYY-MM-DD)",
                            value = dateBs,
                            onValueChange = {
                                dateBs = it.take(10)
                                date = NepaliDates.toApiDate(dateBs)
                            },
                            placeholder = "2082-10-17",
                        )
                    }
                }
            }

            if (notice != null) {
                item { InlineNotice(notice.orEmpty()) }
            }
            if (saveError != null) {
                item { InlineNotice(saveError.orEmpty(), isError = true) }
            }
            if (loadError != null && students.isNotEmpty()) {
                item { InlineNotice(loadError.orEmpty(), isError = true) }
            }

            if (students.isNotEmpty()) {
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        AppCard(modifier = Modifier.weight(1f), contentPadding = PaddingValues(12.dp)) {
                            Column {
                                Text(
                                    text = presentCount.toString(),
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.Bold,
                                    color = AppColors.Success,
                                )
                                Text(
                                    text = "Present / late",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                        AppCard(modifier = Modifier.weight(1f), contentPadding = PaddingValues(12.dp)) {
                            Column {
                                Text(
                                    text = absentCount.toString(),
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.Bold,
                                    color = AppColors.Danger,
                                )
                                Text(
                                    text = "Absent",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                        AppCard(modifier = Modifier.weight(1f), contentPadding = PaddingValues(12.dp)) {
                            Column {
                                Text(
                                    text = students.size.toString(),
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    text = "Students",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }

            when {
                classRoom == null -> item {
                    EmptyState(
                        title = "Choose a class",
                        message = "Pick the academic year and class to load the student register.",
                    )
                }

                loadingStudents -> item { LoadingState("Loading students…") }

                students.isEmpty() -> item {
                    EmptyState(
                        title = "No students found",
                        message = "There are no active students in this class for the selected year.",
                    )
                }

                else -> items(students, key = { it.str("id") }) { student ->
                    StudentAttendanceCard(
                        student = student,
                        draft = drafts[student.str("id")] ?: AttendanceDraft(),
                        onChangeStatus = { status ->
                            updateDraft(student.str("id")) { it.copy(status = status) }
                        },
                        onChangeRemarks = { remarks ->
                            updateDraft(student.str("id")) { it.copy(remarks = remarks) }
                        },
                    )
                }
            }
        }
    }
}

@Composable
private fun StudentAttendanceCard(
    student: JsonObject,
    draft: AttendanceDraft,
    onChangeStatus: (String) -> Unit,
    onChangeRemarks: (String) -> Unit,
) {
    val name = student.firstNonBlank("full_name", "first_name").ifBlank { "Student" }
    val roll = student.str("roll_no")
    val admissionNo = student.str("admission_no")
    val subtitle = listOfNotNull(
        roll.takeIf { it.isNotBlank() }?.let { "Roll $it" },
        admissionNo.takeIf { it.isNotBlank() }?.let { "Adm $it" },
    ).joinToString(" · ")

    AppCard(contentPadding = PaddingValues(13.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Column(
                    modifier = Modifier
                        .size(38.dp)
                        .background(AppColors.Primary.copy(alpha = 0.12f), CircleShape),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        text = name.take(1).uppercase(),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = AppColors.Primary,
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = name,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (subtitle.isNotBlank()) {
                        Text(
                            text = subtitle,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                if (draft.remarks.isNotBlank()) {
                    Icon(
                        Icons.Outlined.Check,
                        contentDescription = "Has remarks",
                        tint = AppColors.Success,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                ATTENDANCE_STATUSES.forEach { status ->
                    FilterChip(
                        selected = draft.status == status,
                        onClick = { onChangeStatus(status) },
                        label = { Text(status, style = MaterialTheme.typography.labelSmall) },
                        leadingIcon = if (draft.status == status) {
                            {
                                Icon(
                                    Icons.Outlined.Groups,
                                    contentDescription = null,
                                    modifier = Modifier.size(14.dp),
                                )
                            }
                        } else {
                            null
                        },
                    )
                }
            }

            FormField(
                label = "Remarks (optional)",
                value = draft.remarks,
                onValueChange = onChangeRemarks,
                placeholder = "Reason for absence, late arrival…",
            )
        }
    }
}
