package np.schoolsoftware.erp.features.exams

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.School
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import kotlinx.serialization.json.JsonObject
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.arr
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.bool
import np.schoolsoftware.erp.core.model.firstNonBlank
import np.schoolsoftware.erp.core.model.int
import np.schoolsoftware.erp.core.model.number
import np.schoolsoftware.erp.core.model.obj
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppColors
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.ErrorState
import np.schoolsoftware.erp.core.ui.InlineNotice
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.SectionTitle
import np.schoolsoftware.erp.core.ui.SelectField
import np.schoolsoftware.erp.features.common.LookupOption
import np.schoolsoftware.erp.features.common.academicYearOptions
import np.schoolsoftware.erp.features.common.classRoomOptions
import np.schoolsoftware.erp.features.common.examOptions
import np.schoolsoftware.erp.features.common.sectionOptions
import np.schoolsoftware.erp.features.navigation.RoleAccess

/**
 * The marksheet: the same progress report card the web app prints, read from
 * the same report endpoint so the two can never disagree about a grade.
 *
 * Staff pick a class and an exam, see the class result, and tap a pupil for
 * their card; the class travels as a query parameter because exams here are
 * school-wide. A signed-in pupil or parent gets no such pickers: the server
 * works out whose card it is from the account and hands over only that one.
 */
@Composable
fun MarksheetScreen(onBack: () -> Unit) {
    val app = LocalApp.current
    if (RoleAccess.canViewOwnMarksheet(app.session.role)) {
        OwnMarksheetView(onBack = onBack)
        return
    }

    var academicYears by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var classes by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var sections by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var exams by remember { mutableStateOf<List<LookupOption>>(emptyList()) }

    var academicYear by remember { mutableStateOf<LookupOption?>(null) }
    var classRoom by remember { mutableStateOf<LookupOption?>(null) }
    var section by remember { mutableStateOf<LookupOption?>(null) }
    var exam by remember { mutableStateOf<LookupOption?>(null) }

    var report by remember { mutableStateOf<JsonObject?>(null) }
    var selected by remember { mutableStateOf<JsonObject?>(null) }

    var loadingFilters by remember { mutableStateOf(true) }
    var loadingExams by remember { mutableStateOf(false) }
    var loadingReport by remember { mutableStateOf(false) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var reloadKey by remember { mutableIntStateOf(0) }

    LaunchedEffect(Unit) {
        loadingFilters = true
        loadError = null
        try {
            classes = app.api.classRoomOptions()
            academicYears = app.api.academicYearOptions()
            academicYear = academicYears.firstOrNull { it.isCurrent } ?: academicYears.firstOrNull()
            classRoom = classes.firstOrNull()
        } catch (t: Throwable) {
            loadError = t.message ?: "Could not load classes."
        } finally {
            loadingFilters = false
        }
    }

    LaunchedEffect(academicYear?.id) {
        exams = emptyList()
        exam = null
        val yearId = academicYear?.id ?: return@LaunchedEffect
        loadingExams = true
        try {
            exams = app.api.examOptions(yearId)
            exam = exams.firstOrNull()
        } catch (_: Throwable) {
            exams = emptyList()
        } finally {
            loadingExams = false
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

    LaunchedEffect(classRoom?.id, section?.id, exam?.id, reloadKey) {
        report = null
        selected = null
        val classId = classRoom?.id
        val examId = exam?.id
        if (classId.isNullOrBlank() || examId.isNullOrBlank()) {
            loadError = null
            return@LaunchedEffect
        }
        loadingReport = true
        loadError = null
        try {
            val query = linkedMapOf("class_room" to classId)
            if (!section?.id.isNullOrBlank()) query["section"] = section?.id.orEmpty()
            if (!academicYear?.id.isNullOrBlank()) query["academic_year"] = academicYear?.id.orEmpty()
            report = app.api
                .get("examination/exams/$examId/academic_report/", query)
                .asObjectOrNull()
        } catch (t: Throwable) {
            loadError = t.message ?: "Could not load the marksheet."
        } finally {
            loadingReport = false
        }
    }

    val examLine = report?.obj("exam")?.let { e ->
        listOf(e.str("name"), e.str("exam_type_name"), e.str("academic_year_name"))
            .filter { it.isNotBlank() }
            .joinToString(" · ")
    }.orEmpty()

    AppScaffold(
        title = if (selected != null) "Report card" else "Marksheet",
        subtitle = if (selected != null) {
            selected?.obj("profile")?.str("full_name").orEmpty().ifBlank { "Progress report" }
        } else {
            "Progress report card"
        },
        onBack = {
            // Inside a card the back arrow returns to the class list first;
            // only from the list does it leave the screen.
            if (selected != null) selected = null else onBack()
        },
    ) { padding ->
        if (loadingFilters) {
            LoadingState("Loading classes…", Modifier.padding(padding))
            return@AppScaffold
        }
        if (selected != null) {
            ReportCardView(
                student = selected!!,
                report = report!!,
                modifier = Modifier.padding(padding),
            )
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
                            label = if (loadingExams) "Exam (loading…)" else "Exam",
                            selectedLabel = exam?.label.orEmpty(),
                            options = exams.map { it.pair },
                            onSelected = { pair ->
                                exam = exams.firstOrNull { it.id == pair.first }
                            },
                            enabled = exams.isNotEmpty(),
                        )
                    }
                }
            }

            if (loadError != null) {
                item { InlineNotice(loadError.orEmpty(), isError = true) }
            }

            when {
                classRoom == null || exam == null -> item {
                    EmptyState(
                        title = "Pick a class and an exam",
                        message = "Choose the class and the exam to see its progress report cards.",
                    )
                }

                loadingReport -> item { LoadingState("Preparing marksheet…") }

                report == null -> item {
                    ErrorState(
                        message = loadError ?: "No report came back for this exam.",
                        onRetry = { reloadKey += 1 },
                    )
                }

                else -> {
                    val data = report!!
                    val students = data.arr("students").mapNotNull { it.asObjectOrNull() }
                    if (students.isEmpty()) {
                        item {
                            EmptyState(
                                title = "No students found",
                                message = "There are no active students in this class for the selected year.",
                            )
                        }
                    } else {
                        item { TotalsStrip(data.obj("totals")) }
                        item {
                            AppCard {
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    SectionTitle(title = "Students (${students.size})")
                                    Text(
                                        text = examLine,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                        items(students, key = { it.obj("profile")?.str("id") ?: it.toString() }) { student ->
                            StudentResultCard(
                                student = student,
                                onClick = { selected = student },
                            )
                        }
                    }
                }
            }
        }
    }
}

/* ------------------------------------------------------- own report card */

/**
 * A pupil's (or a parent's) own card. The login decides whose record this is,
 * so there is no class or student to choose: only the exam, and only that one
 * record comes back from `my_report`.
 */
@Composable
private fun OwnMarksheetView(onBack: () -> Unit) {
    val app = LocalApp.current

    var years by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var year by remember { mutableStateOf<LookupOption?>(null) }
    var exams by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var exam by remember { mutableStateOf<LookupOption?>(null) }

    var children by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var child by remember { mutableStateOf<JsonObject?>(null) }

    var pupilName by remember { mutableStateOf("") }
    var report by remember { mutableStateOf<JsonObject?>(null) }
    var loading by remember { mutableStateOf(true) }
    var loadingExams by remember { mutableStateOf(false) }
    var loadingReport by remember { mutableStateOf(false) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var reloadKey by remember { mutableIntStateOf(0) }

    /**
     * The session the pupil actually belongs to. Their record may still sit in
     * last year's session, and a card only exists for the session the exam was
     * held in, so the name on the profile wins over the "current" flag.
     */
    fun yearFor(pupil: JsonObject?): LookupOption? {
        val session = pupil?.str("academic_year_name").orEmpty()
        return years.firstOrNull { it.label == session }
            ?: years.firstOrNull { it.isCurrent }
            ?: years.firstOrNull()
    }

    LaunchedEffect(Unit) {
        loading = true
        loadError = null
        try {
            years = app.api.academicYearOptions()
            // One record for a pupil, every child of a parent.
            val kids = app.api.getPage("portal/children/", pageSize = 50).items
            if (kids.isEmpty()) {
                loadError = "No student is linked to this account."
            } else {
                children = kids
                child = kids.first()
                pupilName = child?.str("full_name").orEmpty()
                year = yearFor(child)
            }
        } catch (t: Throwable) {
            loadError = t.message ?: "Could not load your profile."
        } finally {
            loading = false
        }
    }

    LaunchedEffect(year?.id) {
        exams = emptyList()
        exam = null
        val yearId = year?.id ?: return@LaunchedEffect
        loadingExams = true
        try {
            exams = app.api.examOptions(yearId)
            exam = exams.firstOrNull()
        } catch (_: Throwable) {
            exams = emptyList()
        } finally {
            loadingExams = false
        }
    }

    LaunchedEffect(exam?.id, child?.str("id"), year?.id, reloadKey) {
        report = null
        val examId = exam?.id
        val yearId = year?.id
        if (examId.isNullOrBlank() || yearId.isNullOrBlank()) {
            loadError = null
            return@LaunchedEffect
        }
        loadingReport = true
        loadError = null
        try {
            val query = linkedMapOf("academic_year" to yearId)
            // Only a parent with several children names one; a pupil never does,
            // and the server refuses an id that is not theirs anyway.
            val childId = child?.str("id").orEmpty()
            if (children.size > 1 && childId.isNotBlank()) query["student"] = childId
            report = app.api
                .get("examination/exams/$examId/my_report/", query)
                .asObjectOrNull()
        } catch (t: Throwable) {
            loadError = t.message ?: "Could not load your marksheet."
        } finally {
            loadingReport = false
        }
    }

    AppScaffold(
        title = "My marksheet",
        subtitle = pupilName.ifBlank { "Progress report card" },
        onBack = onBack,
    ) { padding ->
        if (loading) {
            LoadingState("Loading your marksheet…", Modifier.padding(padding))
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
                        if (children.size > 1) {
                            SelectField(
                                label = "Student",
                                selectedLabel = child?.str("full_name").orEmpty(),
                                options = children.map { it.str("id") to it.str("full_name") },
                                onSelected = { pair ->
                                    val picked = children.firstOrNull { it.str("id") == pair.first }
                                    if (picked != null) {
                                        child = picked
                                        pupilName = picked.str("full_name")
                                        year = yearFor(picked)
                                    }
                                },
                            )
                        }
                        SelectField(
                            label = if (loadingExams) "Exam (loading…)" else "Exam",
                            selectedLabel = exam?.label.orEmpty(),
                            options = exams.map { it.pair },
                            onSelected = { pair ->
                                exam = exams.firstOrNull { it.id == pair.first }
                            },
                            enabled = exams.isNotEmpty(),
                        )
                    }
                }
            }

            if (loadError != null) {
                item { InlineNotice(loadError.orEmpty(), isError = true) }
            }

            when {
                loadingExams -> item { LoadingState("Loading exams…") }

                exam == null -> item {
                    EmptyState(
                        title = "No exams yet",
                        message = "No exam has been published for your session yet.",
                    )
                }

                loadingReport -> item { LoadingState("Preparing your report card…") }

                report == null -> item {
                    ErrorState(
                        message = loadError ?: "No report came back for this exam.",
                        onRetry = { reloadKey += 1 },
                    )
                }

                else -> {
                    val students = report!!.arr("students").mapNotNull { it.asObjectOrNull() }
                    val mine = students.firstOrNull()
                    if (mine == null) {
                        item {
                            EmptyState(
                                title = "No report card yet",
                                message = "Marks for this exam have not been entered for you yet.",
                            )
                        }
                    } else {
                        item {
                            ReportCardView(
                                student = mine,
                                report = report!!,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                }
            }
        }
    }
}

/* ------------------------------------------------------------- list cards */

@Composable
private fun TotalsStrip(totals: JsonObject?) {
    if (totals == null) return
    val topper = totals.obj("topper")
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        TotalCell("Total", totals.int("total").toString(), Modifier.weight(1f))
        TotalCell("Passed", totals.int("passed").toString(), Modifier.weight(1f))
        TotalCell("Failed", totals.int("failed").toString(), Modifier.weight(1f))
        TotalCell("Avg GPA", "%.2f".format(totals.number("avg_gpa")), Modifier.weight(1f))
    }
    if (topper != null) {
        Spacer(Modifier.height(8.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                imageVector = Icons.Outlined.EmojiEvents,
                contentDescription = null,
                tint = AppColors.Warning,
                modifier = Modifier.size(18.dp),
            )
            Text(
                text = "Topper: ${topper.str("student_name").ifBlank { "-"}}" +
                    "  ·  ${topper.number("pct").let { "%.1f%%".format(it) }}",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}

@Composable
private fun TotalCell(label: String, value: String, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(
            text = value,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
        )
    }
}

@Composable
private fun StudentResultCard(student: JsonObject, onClick: () -> Unit) {
    val profile = student.obj("profile") ?: JsonObject(emptyMap())
    val rep = student.obj("report") ?: JsonObject(emptyMap())
    val name = profile.firstNonBlank("full_name", "first_name").ifBlank { "Student" }
    val roll = profile.str("roll_no")
    val hasMarks = rep.bool("has_marks")
    val grade = if (hasMarks) rep.str("grade").ifBlank { "-" } else "NR"
    val status = rep.str("status")
    val fraction = (rep.number("pct") / 100.0).toFloat().coerceIn(0f, 1f)
    val failed = rep.arr("failed_subjects").mapNotNull {
        (it as? kotlinx.serialization.json.JsonPrimitive)?.content
    }
    val tint = when {
        status == "NG" -> AppColors.Danger
        status == "PASS" -> AppColors.Success
        else -> AppColors.Muted
    }

    AppCard(onClick = onClick) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = name,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = buildString {
                            if (roll.isNotBlank()) append("Roll $roll")
                            val rank = rep.int("rank")
                            if (rank > 0) {
                                if (isNotEmpty()) append("  ·  ")
                                append("Rank #$rank")
                            }
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(tint.copy(alpha = 0.14f))
                        .padding(horizontal = 9.dp, vertical = 4.dp),
                ) {
                    Text(
                        text = grade,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = tint,
                    )
                }
            }

            ResultRow("Total marks", if (hasMarks) "${rep.number("obtained").trimZeros()} / ${rep.number("full").trimZeros()}" else "-")
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(6.dp)
                    .clip(RoundedCornerShape(50))
                    .background(MaterialTheme.colorScheme.surfaceVariant),
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(fraction)
                        .height(6.dp)
                        .clip(RoundedCornerShape(50))
                        .background(tint),
                )
            }
            ResultRow("Percentage", if (hasMarks) "%.1f%%".format(rep.number("pct")) else "-")
            ResultRow("GPA", if (hasMarks) "%.2f".format(rep.number("gpa")) else "-")

            when {
                failed.isNotEmpty() -> TinyNote("NG: ${failed.joinToString(", ")}", AppColors.Danger)
                status == "NO_MARKS" -> TinyNote("No marks entered", MaterialTheme.colorScheme.onSurfaceVariant)
                else -> TinyNote("✓ All subjects passed", AppColors.Success)
            }
        }
    }
}

@Composable
private fun ResultRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.SemiBold,
        )
    }
}

@Composable
private fun TinyNote(text: String, color: Color) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .background(color.copy(alpha = 0.10f))
            .padding(horizontal = 8.dp, vertical = 5.dp),
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            color = color,
        )
    }
}

/* ------------------------------------------------------------ report card */

@Composable
private fun ReportCardView(student: JsonObject, report: JsonObject, modifier: Modifier = Modifier) {
    val app = LocalApp.current
    val mediaBase = remember(app) { app.preferences.mediaBaseUrl() }

    val profile = student.obj("profile") ?: JsonObject(emptyMap())
    val rep = student.obj("report") ?: JsonObject(emptyMap())
    val examInfo = report.obj("exam") ?: JsonObject(emptyMap())
    val school = report.obj("school")
    val grades = report.arr("grades").mapNotNull { it.asObjectOrNull() }
    val attendance = student.obj("attendance")
    val remark = student.obj("remark")
    val evaluations = student.arr("learning_evaluations").mapNotNull { it.asObjectOrNull() }
    val cas = student.obj("cas") ?: JsonObject(emptyMap())
    val extras = rep.arr("extras").mapNotNull { it.asObjectOrNull() }
    val rows = rep.arr("subject_rows").mapNotNull { it.asObjectOrNull() }
    val hasMarks = rep.bool("has_marks")

    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        ReportHeader(school = school, mediaBase = mediaBase)

        TitleBanner(examInfo = examInfo)

        AppCard {
            InfoGrid(
                pairs = studentInfoPairs(profile, examInfo, school),
            )
        }

        AppCard(contentPadding = PaddingValues(16.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                SectionTitle(title = "Subjects")
                if (rows.isEmpty()) {
                    Text(
                        text = "No subjects found for this class.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else {
                    SubjectMarksTable(rows = rows, grades = grades)
                }
            }
        }

        SummaryStrip(rep = rep, hasMarks = hasMarks)

        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Box(modifier = Modifier.weight(1f)) {
                AttendanceBox(attendance)
            }
            Box(modifier = Modifier.weight(1f)) {
                GradingBox(grades)
            }
        }

        if (extras.isNotEmpty()) {
            AppCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SectionTitle(title = "Extra / optional subjects")
                    extras.forEach { extra ->
                        InfoRowLine(
                            label = extra.str("subject_name") +
                                if (extra.bool("include_in_gpa")) "" else " (not in GPA)",
                            value = buildString {
                                append(extra.str("grade").ifBlank { "-" })
                                if (extra.get("grade_point") != null &&
                                    extra.get("grade_point") !is kotlinx.serialization.json.JsonNull
                                ) {
                                    append(" / GP %.1f".format(extra.number("grade_point")))
                                }
                            },
                        )
                    }
                }
            }
        }

        if (evaluations.isNotEmpty()) {
            AppCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SectionTitle(title = "Learning achievement")
                    evaluations.forEach { ev ->
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(
                                    text = ev.str("subject_name"),
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Text(
                                    text = achievementLabel(ev.str("achievement_level")),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    color = achievementColor(ev.str("achievement_level")),
                                )
                            }
                            if (ev.str("competency").isNotBlank()) {
                                Text(
                                    text = ev.str("competency"),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            if (ev.str("teacher_observation").isNotBlank()) {
                                Text(
                                    text = ev.str("teacher_observation"),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }
        }

        val activities = cas.arr("activities").mapNotNull { it.asObjectOrNull() }
        val marksByStudent = cas.obj("marks_by_student") ?: JsonObject(emptyMap())
        val mine = marksByStudent.obj(profile.str("id")) ?: JsonObject(emptyMap())
        if (activities.isNotEmpty()) {
            AppCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SectionTitle(title = "CAS / internal assessment")
                    activities.forEach { act ->
                        InfoRowLine(
                            label = "${act.str("subject_name")} - ${act.str("title")} " +
                                "(${act.str("activity_type")})",
                            value = "${mine.number(act.str("subject")).trimZeros()} / " +
                                act.number("max_marks").trimZeros(),
                        )
                    }
                }
            }
        }

        AppCard {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                SectionTitle(title = "Remarks")
                Text(
                    text = remarkText(remark, rep.str("grade"), grades),
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }

        SignatureRow(school = school, mediaBase = mediaBase)

        Text(
            text = "NOTE: One credit hour equals 32 working hours. Grading follows the " +
                "school's letter grade system with grade points (GP). NG = Non Graded " +
                "(failed in a subject). INT (CAS) shows internal/continuous assessment " +
                "marks. GPA is the credit-weighted average of subject grade points.",
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun ReportHeader(school: JsonObject?, mediaBase: String) {
    AppCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val logo = school?.str("logo").orEmpty().let { mediaUrl(mediaBase, it) }
            if (logo.isNotBlank()) {
                AsyncImage(
                    model = logo,
                    contentDescription = "School logo",
                    modifier = Modifier
                        .size(56.dp)
                        .clip(RoundedCornerShape(12.dp)),
                )
            } else {
                Box(
                    modifier = Modifier
                        .size(56.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(AppColors.Primary.copy(alpha = 0.12f)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Outlined.School,
                        contentDescription = null,
                        tint = AppColors.Primary,
                    )
                }
            }
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = school?.str("name").orEmpty().ifBlank { "School name" },
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
                val address = school?.str("address").orEmpty()
                if (address.isNotBlank()) {
                    Text(
                        text = address,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                val contact = listOf(
                    school?.str("phone")?.let { "Phone: $it" },
                    school?.str("email")?.let { "Email: $it" },
                    school?.str("website"),
                ).filterNotNull().filter { it.isNotBlank() && !it.endsWith(": ") }
                if (contact.isNotEmpty()) {
                    Text(
                        text = contact.joinToString("  |  "),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
private fun TitleBanner(examInfo: JsonObject) {
    val line = listOf(
        examInfo.str("name"),
        examInfo.str("exam_type_name").let { if (it.isBlank()) null else "($it)" },
        examInfo.str("academic_year_name").let {
            if (it.isBlank()) null else "Academic Year: $it"
        },
    ).filterNotNull().joinToString("  ·  ")

    AppCard(containerColor = AppColors.PrimaryDark) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(
                text = "PROGRESS REPORT CARD",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = Color.White,
                letterSpacing = 1.5.sp,
            )
            if (line.isNotBlank()) {
                Text(
                    text = line,
                    style = MaterialTheme.typography.bodySmall,
                    color = Color.White.copy(alpha = 0.85f),
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}

private fun studentInfoPairs(
    profile: JsonObject,
    examInfo: JsonObject,
    school: JsonObject?,
): List<Pair<String, String>> = listOf(
    "Student Name" to profile.str("full_name"),
    "Roll No." to profile.str("roll_no"),
    "Nepali Name" to profile.str("nepali_name"),
    "Class" to examInfo.str("class_room_name").ifBlank { profile.str("class_room_name") },
    "Section" to profile.str("section_name"),
    "Admission No." to profile.str("admission_no"),
    "Reg. No." to profile.str("registration_no"),
    "EMIS Code" to profile.str("emis_code"),
    "D.O.B. (BS)" to profile.str("date_of_birth_bs"),
    "D.O.B. (AD)" to profile.str("date_of_birth"),
    "Gender" to profile.str("gender"),
    "Father's Name" to profile.str("father_name"),
    "Occupation" to profile.str("father_occupation"),
    "Phone" to profile.str("father_phone"),
    "Mother's Name" to profile.str("mother_name"),
    "Guardian" to profile.str("guardian_name"),
    "Relation" to profile.str("guardian_relation"),
    "Address" to listOf(
        profile.str("address"),
        profile.str("perm_district"),
        profile.str("perm_municipality"),
        profile.str("perm_ward_no").takeIf { it.isNotBlank() }?.let { "Ward-$it" },
    ).filterNotNull().filter { it.isNotBlank() }.joinToString(", "),
    "Exam" to examInfo.str("name"),
    "Exam Type" to examInfo.str("exam_type_name"),
    "Batch/Group" to listOf(profile.str("batch_name"), profile.str("group_name"))
        .filter { it.isNotBlank() }.joinToString(" / "),
    "School" to school?.str("name").orEmpty(),
).filter { it.second.isNotBlank() }

@Composable
private fun InfoGrid(pairs: List<Pair<String, String>>) {
    if (pairs.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        pairs.chunked(2).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                row.forEach { (label, value) ->
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(1.dp),
                    ) {
                        Text(
                            text = label,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(
                            text = value,
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.Medium,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun InfoRowLine(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.weight(1f),
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.SemiBold,
        )
    }
}

/* ----------------------------------------------------------- marks table */

@Composable
private fun SubjectMarksTable(rows: List<JsonObject>, grades: List<JsonObject>) {
    val columns = listOf(
        Col("S.N.", 28f, TextAlign.Center),
        Col("SUBJECTS", 130f, TextAlign.Start),
        Col("CH", 34f, TextAlign.Center),
        Col("TH.OBT\nTH.FULL", 58f, TextAlign.Center),
        Col("TH.\nGL", 40f, TextAlign.Center),
        Col("PR.OBT\nPR.FULL", 58f, TextAlign.Center),
        Col("PR.\nGL", 40f, TextAlign.Center),
        Col("INT.\n(CAS)", 44f, TextAlign.Center),
        Col("TOTAL", 48f, TextAlign.Center),
        Col("FINAL\nGL", 46f, TextAlign.Center),
        Col("GP", 34f, TextAlign.Center),
        Col("REMARKS", 92f, TextAlign.Start),
    )

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
        ) {
            columns.forEach { col ->
                Text(
                    text = col.title,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = col.align,
                    modifier = Modifier.width(col.dpWidth.dp),
                )
            }
        }

        rows.forEachIndexed { index, row ->
            val theoryPass =
                row.number("theory_full") == 0.0 ||
                    row.number("theory_obtained") >= row.number("theory_pass_marks")
            val practicalFull = row.number("practical_full")
            val practicalPass =
                practicalFull == 0.0 ||
                    row.number("practical_obtained") >= row.number("practical_pass_marks")
            val theoryPct =
                if (row.number("theory_full") > 0) {
                    row.number("theory_obtained") / row.number("theory_full") * 100
                } else 0.0
            val practicalPct =
                if (practicalFull > 0) row.number("practical_obtained") / practicalFull * 100 else 0.0
            val ng = row.str("status") == "NG"

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .clip(RoundedCornerShape(8.dp))
                    .background(
                        if (ng) AppColors.Danger.copy(alpha = 0.06f)
                        else MaterialTheme.colorScheme.surface,
                    )
                    .padding(vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Cell(columns[0], (index + 1).toString())
                Cell(
                    columns[1],
                    row.str("subject_name") +
                        if (row.bool("is_optional")) " (OPTIONAL)" else "",
                )
                Cell(columns[2], row.number("credit_hours").trimZeros())
                Cell(
                    columns[3],
                    if (row.number("theory_full") > 0) {
                        "${row.number("theory_obtained").trimZeros()}/${row.number("theory_full").trimZeros()}"
                    } else "-",
                )
                Cell(
                    columns[4],
                    if (row.number("theory_full") == 0.0) {
                        "-"
                    } else if (!theoryPass) "NG" else gradeFor(theoryPct, grades),
                    color = if (row.number("theory_full") > 0 && !theoryPass) AppColors.Danger else null,
                )
                Cell(
                    columns[5],
                    if (practicalFull > 0) {
                        "${row.number("practical_obtained").trimZeros()}/${practicalFull.trimZeros()}"
                    } else "-",
                )
                Cell(
                    columns[6],
                    when {
                        practicalFull == 0.0 -> "-"
                        !practicalPass -> "NG"
                        else -> gradeFor(practicalPct, grades)
                    },
                    color = if (practicalFull > 0 && !practicalPass) AppColors.Danger else null,
                )
                Cell(
                    columns[7],
                    row.number("internal_obtained").takeIf { it > 0 }?.trimZeros() ?: "-",
                )
                Cell(columns[8], row.number("total_obtained").trimZeros(), bold = true)
                Cell(
                    columns[9],
                    row.str("grade").ifBlank { "-" },
                    color = if (ng) AppColors.Danger else AppColors.Success,
                    bold = true,
                )
                Cell(columns[10], row.number("grade_point").takeIf { it > 0 }?.let { "%.1f".format(it) } ?: "-")
                Cell(
                    columns[11],
                    if (ng) "Non Graded" else remarkForGrade(row.str("grade")),
                )
            }
        }
    }
}

private data class Col(val title: String, val width: Float, val align: TextAlign) {
    val dpWidth: Float get() = width
}

@Composable
private fun Cell(
    col: Col,
    text: String,
    color: Color? = null,
    bold: Boolean = false,
) {
    Text(
        text = text,
        style = MaterialTheme.typography.labelSmall,
        fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal,
        color = color ?: MaterialTheme.colorScheme.onSurface,
        textAlign = col.align,
        maxLines = 2,
        overflow = TextOverflow.Ellipsis,
        modifier = Modifier.width(col.dpWidth.dp),
    )
}

/* --------------------------------------------------------------- summary */

@Composable
private fun SummaryStrip(rep: JsonObject, hasMarks: Boolean) {
    AppCard {
        Row(modifier = Modifier.fillMaxWidth()) {
            SummaryCell(
                value = if (hasMarks) {
                    "${rep.number("obtained").trimZeros()} / ${rep.number("full").trimZeros()}"
                } else "-",
                label = "Total Marks",
                modifier = Modifier.weight(1f),
            )
            SummaryCell(
                value = if (hasMarks) "%.1f%%".format(rep.number("pct")) else "-",
                label = "Percentage",
                modifier = Modifier.weight(1f),
            )
            SummaryCell(
                value = if (hasMarks) "%.2f".format(rep.number("gpa")) else "-",
                label = "GPA",
                modifier = Modifier.weight(1f),
            )
            SummaryCell(
                value = if (hasMarks) rep.str("grade").ifBlank { "-" } else "-",
                label = "Grade",
                modifier = Modifier.weight(1f),
            )
            SummaryCell(
                value = rep.int("rank").takeIf { it > 0 }?.let { "#$it" } ?: "-",
                label = "Rank",
                modifier = Modifier.weight(1f),
            )
        }
    }
}

@Composable
private fun SummaryCell(value: String, label: String, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(
            text = value,
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/* -------------------------------------------------- attendance + grading */

@Composable
private fun AttendanceBox(attendance: JsonObject?) {
    AppCard {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            SectionTitle(title = "Attendance")
            if (attendance == null) {
                Text(
                    text = "No attendance summary for this exam.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                InfoRowLine("School Days", attendance.int("total_days").toString())
                InfoRowLine("Days Present", attendance.int("present_days").toString())
                InfoRowLine("Days Absent", attendance.int("absent_days").toString())
                InfoRowLine(
                    "Attendance %",
                    attendance.int("total_days").takeIf { it > 0 }
                        ?.let { "%.1f%%".format(attendance.number("pct")) } ?: "-",
                )
            }
        }
    }
}

@Composable
private fun GradingBox(grades: List<JsonObject>) {
    AppCard {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            SectionTitle(title = "Grading system")
            if (grades.isEmpty()) {
                Text(
                    text = "No grades configured.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = "Range",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.weight(1.4f),
                    )
                    Text(
                        text = "Grade",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.weight(0.8f),
                    )
                    Text(
                        text = "GP",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.weight(0.5f),
                    )
                }
                grades.forEach { grade ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(
                            text = "%.0f%% - %.0f%%".format(
                                grade.number("min_percentage"),
                                grade.number("max_percentage"),
                            ),
                            style = MaterialTheme.typography.labelSmall,
                            modifier = Modifier.weight(1.4f),
                        )
                        Text(
                            text = grade.str("name"),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.weight(0.8f),
                        )
                        Text(
                            text = "%.1f".format(grade.number("grade_point")),
                            style = MaterialTheme.typography.labelSmall,
                            modifier = Modifier.weight(0.5f),
                        )
                    }
                }
            }
        }
    }
}

/* ----------------------------------------------------------- signatures */

@Composable
private fun SignatureRow(school: JsonObject?, mediaBase: String) {
    AppCard {
        Row(modifier = Modifier.fillMaxWidth()) {
            SignatureBlock(
                label = "CLASS TEACHER",
                name = school?.str("accountant_name").orEmpty(),
                image = mediaUrl(mediaBase, school?.str("accountant_signature").orEmpty()),
                modifier = Modifier.weight(1f),
            )
            SignatureBlock(
                label = "CLASS GUARDIAN",
                name = school?.str("vice_principal_name").orEmpty(),
                image = mediaUrl(mediaBase, school?.str("vice_principal_signature").orEmpty()),
                modifier = Modifier.weight(1f),
            )
            SignatureBlock(
                label = "PRINCIPAL",
                name = school?.str("principal_name").orEmpty(),
                image = mediaUrl(mediaBase, school?.str("principal_signature").orEmpty()),
                modifier = Modifier.weight(1f),
            )
        }
    }
}

@Composable
private fun SignatureBlock(label: String, name: String, image: String, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier.padding(vertical = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (image.isNotBlank()) {
            AsyncImage(
                model = image,
                contentDescription = label,
                modifier = Modifier.height(34.dp),
            )
        } else {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp)
                    .height(1.dp)
                    .background(MaterialTheme.colorScheme.outline),
            )
        }
        if (name.isNotBlank()) {
            Text(
                text = name,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.SemiBold,
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
    }
}

/* ---------------------------------------------------------------- helpers */

private fun mediaUrl(mediaBase: String, path: String): String {
    if (path.isBlank()) return ""
    if (path.startsWith("http")) return path
    return mediaBase + (if (path.startsWith("/")) path else "/$path")
}

private fun Double.trimZeros(): String {
    val asLong = toLong()
    return if (asLong.toDouble() == this) asLong.toString() else "%.2f".format(this).trimEnd('0').trimEnd('.')
}

private fun gradeFor(pct: Double, grades: List<JsonObject>): String =
    grades.firstOrNull { pct >= it.number("min_percentage") && pct <= it.number("max_percentage") }
        ?.str("name")
        ?: "-"

/** The one-word verdict the printed card puts beside a letter grade. */
private fun remarkForGrade(grade: String): String = when (grade) {
    "A+" -> "Outstanding"
    "A" -> "Excellent"
    "B+" -> "Very Good"
    "B" -> "Good"
    "C+" -> "Satisfactory"
    "C" -> "Acceptable"
    "D" -> "Basic"
    else -> ""
}

private fun achievementLabel(level: String): String = when (level) {
    "beginning" -> "Beginning"
    "developing" -> "Developing"
    "proficient" -> "Proficient"
    "advanced" -> "Advanced"
    else -> level.replaceFirstChar { it.uppercase() }
}

private fun achievementColor(level: String): Color = when (level) {
    "beginning" -> AppColors.Danger
    "developing" -> AppColors.Warning
    "proficient" -> AppColors.Info
    "advanced" -> AppColors.Success
    else -> AppColors.Primary
}

/** Web card's fallback wording when a subject band is not configured. */
private val gradeRemarkBands = mapOf(
    "A+" to "Outstanding",
    "A" to "Excellent",
    "B+" to "Very Good",
    "B" to "Good",
    "C+" to "Satisfactory",
    "C" to "Acceptable",
    "D" to "Basic",
    "F" to "Non Graded",
    "NG" to "Non Graded",
)

/**
 * Exactly what the printed web card writes: every filled remark field joined,
 * or — with none saved — a sentence built from the obtained grade and band.
 */
private fun remarkText(remark: JsonObject?, grade: String, grades: List<JsonObject>): String {
    if (remark != null) {
        val parts = listOf(
            "academic_performance", "discipline", "behaviour", "leadership",
            "creativity", "communication", "homework", "participation",
            "attendance_comment", "final_remark",
        ).map { remark.str(it) }.filter { it.isNotBlank() }
        if (parts.isNotEmpty()) return parts.joinToString(" ")
    }
    val g = grade.trim()
    if (g.isEmpty() || g == "-") return "No remarks added."
    val band = grades.firstOrNull { it.str("name") == g }
        ?.str("description")?.takeIf { it.isNotBlank() }
        ?: gradeRemarkBands[g]
    return band?.let { "Obtained grade $g ($it)." } ?: "Obtained grade $g."
}
