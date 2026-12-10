package np.schoolsoftware.erp.features.exams

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.arr
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.firstNonBlank
import np.schoolsoftware.erp.core.model.int
import np.schoolsoftware.erp.core.model.number
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.ErrorState
import np.schoolsoftware.erp.core.ui.FormField
import np.schoolsoftware.erp.core.ui.InlineNotice
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.SelectField
import np.schoolsoftware.erp.features.common.LookupOption
import np.schoolsoftware.erp.features.common.academicYearOptions
import np.schoolsoftware.erp.features.common.classRoomOptions
import np.schoolsoftware.erp.features.common.examTypeOptions
import np.schoolsoftware.erp.features.common.sectionOptions
import np.schoolsoftware.erp.features.common.subjectOptions

private data class MarkDraft(
    val theory: String = "",
    val practical: String = "",
    val remarks: String = "",
)

@Composable
fun MarksEntryScreen(onBack: () -> Unit) {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()

    var academicYears by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var classes by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var sections by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var examTypes by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var subjects by remember { mutableStateOf<List<LookupOption>>(emptyList()) }

    var academicYear by remember { mutableStateOf<LookupOption?>(null) }
    var classRoom by remember { mutableStateOf<LookupOption?>(null) }
    var section by remember { mutableStateOf<LookupOption?>(null) }
    var examType by remember { mutableStateOf<LookupOption?>(null) }
    var subject by remember { mutableStateOf<LookupOption?>(null) }

    var students by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var drafts by remember { mutableStateOf<Map<String, MarkDraft>>(emptyMap()) }
    var examId by remember { mutableStateOf("") }
    var subjectInfo by remember { mutableStateOf<JsonObject?>(null) }
    var message by remember { mutableStateOf("") }

    var loadingFilters by remember { mutableStateOf(true) }
    var loadingExamTypes by remember { mutableStateOf(false) }
    var loadingSubjects by remember { mutableStateOf(false) }
    var loadingMarks by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var saveError by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var reloadKey by remember { mutableIntStateOf(0) }

    LaunchedEffect(Unit) {
        loadingFilters = true
        loadError = null
        try {
            academicYears = app.api.academicYearOptions()
            classes = app.api.classRoomOptions()
            academicYear = academicYears.firstOrNull { it.isCurrent } ?: academicYears.firstOrNull()
        } catch (t: Throwable) {
            loadError = t.message ?: "Could not load classes."
        } finally {
            loadingFilters = false
        }
    }

    LaunchedEffect(academicYear?.id) {
        examTypes = emptyList()
        examType = null
        val yearId = academicYear?.id ?: return@LaunchedEffect
        loadingExamTypes = true
        try {
            examTypes = app.api.examTypeOptions(yearId)
        } catch (_: Throwable) {
            examTypes = emptyList()
        } finally {
            loadingExamTypes = false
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

    LaunchedEffect(academicYear?.id, classRoom?.id) {
        subjects = emptyList()
        subject = null
        val yearId = academicYear?.id ?: return@LaunchedEffect
        val classId = classRoom?.id ?: return@LaunchedEffect
        loadingSubjects = true
        try {
            subjects = app.api.subjectOptions(yearId, classId)
        } catch (_: Throwable) {
            subjects = emptyList()
        } finally {
            loadingSubjects = false
        }
    }

    LaunchedEffect(academicYear?.id, classRoom?.id, section?.id, examType?.id, subject?.id, reloadKey) {
        val yearId = academicYear?.id
        val classId = classRoom?.id
        val examTypeId = examType?.id
        val subjectId = subject?.id
        if (yearId.isNullOrBlank() || classId.isNullOrBlank() || examTypeId.isNullOrBlank() || subjectId.isNullOrBlank()) {
            students = emptyList()
            drafts = emptyMap()
            examId = ""
            subjectInfo = null
            return@LaunchedEffect
        }
        loadingMarks = true
        loadError = null
        saveError = null
        notice = null
        try {
            val query = linkedMapOf(
                "academic_year" to yearId,
                "class_room" to classId,
                "exam_type" to examTypeId,
                "subject" to subjectId,
            )
            if (!section?.id.isNullOrBlank()) query["section"] = section?.id.orEmpty()
            val data = app.api.get("examination/marks/marks_entry_data/", query).asObjectOrNull()
            message = data?.str("message").orEmpty()
            val exam = data?.get("exam").asObjectOrNull()
            examId = exam?.str("id").orEmpty()
            subjectInfo = data?.get("subject").asObjectOrNull()
            val rows = data?.arr("students").orEmpty().mapNotNull { it.asObjectOrNull() }
            val marks = data?.arr("marks").orEmpty().mapNotNull { it.asObjectOrNull() }
            val marksByStudent = marks.associateBy { it.str("student") }
            students = rows
            drafts = rows.associate { student ->
                val id = student.str("id")
                val existing = marksByStudent[id]
                id to MarkDraft(
                    theory = formatMark(existing?.get("theory_marks")),
                    practical = formatMark(existing?.get("practical_marks")),
                    remarks = existing?.str("remarks").orEmpty(),
                )
            }
        } catch (t: Throwable) {
            loadError = t.message ?: "Could not load marks."
            students = emptyList()
            drafts = emptyMap()
        } finally {
            loadingMarks = false
        }
    }

    fun updateDraft(studentId: String, update: (MarkDraft) -> MarkDraft) {
        drafts = drafts + (studentId to update(drafts[studentId] ?: MarkDraft()))
    }

    fun save() {
        if (saving || students.isEmpty() || examId.isBlank() || subject == null) return
        saving = true
        saveError = null
        notice = null
        scope.launch {
            try {
                val rows = JsonArray(
                    students.map { student ->
                        val id = student.str("id")
                        val draft = drafts[id] ?: MarkDraft()
                        buildJsonObject {
                            put("exam", examId.toIntOrNull() ?: 0)
                            put("student", id.toIntOrNull() ?: 0)
                            put("subject", subject?.id?.toIntOrNull() ?: 0)
                            put(
                                "theory_marks",
                                draft.theory.trim().toDoubleOrNull()?.let { kotlinx.serialization.json.JsonPrimitive(it) }
                                    ?: JsonNull,
                            )
                            put(
                                "practical_marks",
                                draft.practical.trim().toDoubleOrNull()?.let { kotlinx.serialization.json.JsonPrimitive(it) }
                                    ?: JsonNull,
                            )
                            put("remarks", draft.remarks.trim())
                        }
                    },
                )
                app.api.post("examination/marks/bulk_entry/", rows)
                notice = "Marks saved for ${students.size} student${if (students.size == 1) "" else "s"}."
                reloadKey += 1
            } catch (t: Throwable) {
                saveError = t.message ?: "Could not save marks."
            } finally {
                saving = false
            }
        }
    }

    val fullMarks = subjectInfo?.number("full_marks")?.takeIf { it > 0 } ?: 100.0
    val practicalMax = subjectInfo?.number("practical_marks") ?: 0.0
    val enteredCount = drafts.values.count { it.theory.isNotBlank() || it.practical.isNotBlank() }

    AppScaffold(
        title = "Marks entry",
        subtitle = "Exam marks by class and subject",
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
        if (loadError != null && students.isEmpty() && !loadingMarks) {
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
                        SelectField(
                            label = if (loadingExamTypes) "Exam type (loading…)" else "Exam type",
                            selectedLabel = examType?.label.orEmpty(),
                            options = examTypes.map { it.pair },
                            onSelected = { pair ->
                                examType = examTypes.firstOrNull { it.id == pair.first }
                            },
                            enabled = examTypes.isNotEmpty(),
                        )
                        SelectField(
                            label = if (loadingSubjects) "Subject (loading…)" else "Subject",
                            selectedLabel = subject?.label.orEmpty(),
                            options = subjects.map { it.pair },
                            onSelected = { pair ->
                                subject = subjects.firstOrNull { it.id == pair.first }
                            },
                            enabled = subjects.isNotEmpty(),
                        )
                    }
                }
            }

            if (notice != null) item { InlineNotice(notice.orEmpty()) }
            if (saveError != null) item { InlineNotice(saveError.orEmpty(), isError = true) }
            if (loadError != null && students.isNotEmpty()) {
                item { InlineNotice(loadError.orEmpty(), isError = true) }
            }
            if (message.isNotBlank()) item { InlineNotice(message) }

            when {
                subject == null || examType == null || classRoom == null -> item {
                    EmptyState(
                        title = "Select an exam and subject",
                        message = "Pick the academic year, class, exam type and subject to enter marks.",
                    )
                }

                loadingMarks -> item { LoadingState("Preparing marks sheet…") }

                students.isEmpty() -> item {
                    EmptyState(
                        title = "No students found",
                        message = "There are no active students in this class for the selected year.",
                    )
                }

                else -> {
                    item {
                        AppCard(contentPadding = PaddingValues(13.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(
                                    text = "Theory max ${fullMarks.toInt()}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                Text(
                                    text = "$enteredCount / ${students.size} entered",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Text(
                                    text = if (practicalMax > 0) "Practical max ${practicalMax.toInt()}" else "Practical",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                    items(students, key = { it.str("id") }) { student ->
                        StudentMarkCard(
                            student = student,
                            draft = drafts[student.str("id")] ?: MarkDraft(),
                            fullMarks = fullMarks,
                            practicalMax = practicalMax,
                            onChange = { update ->
                                updateDraft(student.str("id"), update)
                            },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun StudentMarkCard(
    student: JsonObject,
    draft: MarkDraft,
    fullMarks: Double,
    practicalMax: Double,
    onChange: ((MarkDraft) -> MarkDraft) -> Unit,
) {
    val name = student.firstNonBlank("full_name", "first_name").ifBlank { "Student" }
    val roll = student.str("roll_no")
    AppCard(contentPadding = PaddingValues(13.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = name,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                if (roll.isNotBlank()) {
                    Text(
                        text = "Roll $roll",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                FormField(
                    label = "Theory",
                    value = draft.theory,
                    onValueChange = { value ->
                        val filtered = value.filter { ch -> ch.isDigit() || ch == '.' }
                        onChange { it.copy(theory = clampToMax(filtered, fullMarks)) }
                    },
                    keyboardType = KeyboardType.Decimal,
                    placeholder = "0 – ${fullMarks.toInt()}",
                    modifier = Modifier.weight(1f),
                )
                FormField(
                    label = "Practical",
                    value = draft.practical,
                    onValueChange = { value ->
                        val filtered = value.filter { ch -> ch.isDigit() || ch == '.' }
                        onChange {
                            it.copy(
                                practical = if (practicalMax > 0) clampToMax(filtered, practicalMax) else filtered,
                            )
                        }
                    },
                    keyboardType = KeyboardType.Decimal,
                    placeholder = if (practicalMax > 0) "0 – ${practicalMax.toInt()}" else "Enter practical",
                    modifier = Modifier.weight(1f),
                )
            }
            val theoryNow = draft.theory.toDoubleOrNull() ?: 0.0
            val practicalNow = draft.practical.toDoubleOrNull() ?: 0.0
            val totalNow = theoryNow + practicalNow
            val totalMax = fullMarks + (if (practicalMax > 0) practicalMax else 0.0)
            Text(
                text = "Total: ${marksLabel(totalNow)} / ${marksLabel(totalMax)}  (theory + practical, auto)",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
            )
            FormField(
                label = "Remarks",
                value = draft.remarks,
                onValueChange = { value -> onChange { it.copy(remarks = value) } },
                placeholder = "Optional note for the report card",
            )
        }
    }
}

private fun formatMark(element: kotlinx.serialization.json.JsonElement?): String {
    if (element == null || element is JsonNull) return ""
    return element.toString().trim('"').let { value ->
        if (value.endsWith(".0")) value.dropLast(2) else value
    }
}

/** Nothing above the subject's configured max can be typed into a marks field. */
private fun clampToMax(raw: String, max: Double): String {
    val num = raw.toDoubleOrNull() ?: return raw
    if (num <= max) return raw
    return marksLabel(max)
}

/** 100.0 -> "100", 80.5 -> "80.5" */
private fun marksLabel(value: Double): String {
    return if (value % 1.0 == 0.0) value.toInt().toString() else value.toString()
}
