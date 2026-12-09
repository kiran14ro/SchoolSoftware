package np.schoolsoftware.erp.features.exams

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.LinearGradient
import androidx.compose.ui.geometry.Offset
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
 * Cute pastel marksheet — same progress report card the web app prints, read
 * from the same report endpoint so the two can never disagree about a grade.
 *
 * Staff pick a class and an exam, see the class result, and tap a pupil for
 * their card; the class travels as a query parameter because exams here are
 * school-wide. A signed-in pupil or parent gets no such pickers: the server
 * works out whose card it is from the account and hands over only that one.
 */

// ── Cute pastel palette (matches the add-expense datatable look) ──────────
private val CuteRose = Color(0xFFFEC6CC)   // light rose background
private val CuteRoseDark = Color(0xFFFB7185) // rose accent
private val CuteSky = Color(0xFFBFDBFE)     // light sky background
private val CuteSkyDark = Color(0xFF60A5FA) // sky accent
private val CuteMint = Color(0xFFCCFBF1)    // light mint background
private val CuteMintDark = Color(0xFF34D399)// mint accent
private val CuteAmber = Color(0xFFFDE68A)   // light amber background
private val CuteAmberDark = Color(0xFFFBBF24)// amber accent
private val CuteViolet = Color(0xFFE9D5FF)  // light violet background
private val CuteVioletDark = Color(0xFF8B5CF6)// violet accent
private val CuteMuted = Color(0xFF94A3B8)

private val CuteCardRadius = RoundedCornerShape(20.dp)
private val CuteSmallRadius = RoundedCornerShape(12.dp)

/** A pastel gradient banner for the report header. */
private val CuteBannerBrush = Brush.linearGradient(
    colors = listOf(CuteRose, CuteRoseDark, CuteSky),
    start = androidx.compose.ui.geometry.Offset(0f, 0f),
    end = androidx.compose.ui.geometry.Offset(1f, 1f),
)

/** A pastel chip for category badges. */
@Composable
private fun CuteChip(text: String, color: Color) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .background(color.copy(alpha = 0.18f))
            .padding(horizontal = 8.dp, vertical = 3.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.Bold,
            color = color,
        )
    }
}

/** Cute stat cell with pastel background. */
@Composable
private fun CuteStatCell(label: String, value: String, color: Color, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier.padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(10.dp))
                .background(color.copy(alpha = 0.15f))
                .padding(horizontal = 10.dp, vertical = 6.dp),
        ) {
            Text(
                text = value,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = color,
            )
        }
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

/** Cute section title with emoji ribbon. */
@Composable
private fun CuteSectionTitle(title: String, emoji: String = "📋", color: Color = CuteRoseDark) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = emoji,
            style = MaterialTheme.typography.bodyLarge,
        )
        Text(
            text = title,
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.Bold,
            color = color,
        )
    }
}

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
                        item { CuteTotalsStrip(data.obj("totals")) }
                        item {
                            AppCard {
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    CuteSectionTitle("Students (${students.size})", "👨‍🎓", CuteRoseDark)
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

    var exams by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var exam by remember { mutableStateOf<LookupOption?>(null) }
    /** exam id -> its own academic-year id, so my_report is asked about the
     * exam's session and never about anything the phone decides. */
    var examYearIds by remember { mutableStateOf<Map<String, String>>(emptyMap()) }
    /** exam id -> session name, used to pre-pick the pupil's own session. */
    var examYearNames by remember { mutableStateOf<Map<String, String>>(emptyMap()) }

    var children by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var child by remember { mutableStateOf<JsonObject?>(null) }

    var pupilName by remember { mutableStateOf("") }
    var report by remember { mutableStateOf<JsonObject?>(null) }
    var loading by remember { mutableStateOf(true) }
    var loadingExams by remember { mutableStateOf(false) }
    var loadingReport by remember { mutableStateOf(false) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var reloadKey by remember { mutableIntStateOf(0) }

    LaunchedEffect(Unit) {
        loading = true
        loadError = null
        try {
            val role = app.session.role
            if (role == "STUDENT") {
                // A signed-in pupil IS the child - no need to load portal/children/.
                // Use the logged-in user's own profile as the pupil record.
                val profile = app.session.user
                if (profile != null) {
                    children = listOf(profile)
                    child = profile
                    pupilName = profile.firstNonBlank("full_name", "first_name").orEmpty()
                } else {
                    loadError = "Could not load your profile."
                }
            } else {
                // Parent or other roles: load linked children from the portal.
                val kids = app.api.getPage("portal/children/", pageSize = 50).items
                if (kids.isEmpty()) {
                    loadError = "No student is linked to this account."
                } else {
                    children = kids
                    child = kids.first()
                    pupilName = child?.str("full_name").orEmpty()
                }
            }
        } catch (t: Throwable) {
            loadError = t.message ?: "Could not load your profile."
        } finally {
            loading = false
        }
    }

    LaunchedEffect(reloadKey) {
        // A pupil may read the exam list, but NOT the academic-year table:
        // the role map answers that with 403 "You do not have permission...",
        // which used to abort this whole screen and leave "No exams yet".
        // The session therefore comes from the exams themselves.
        loadingExams = true
        try {
            val raw = app.api.getPage("examination/exams/", pageSize = 500).items
            examYearIds = raw.associate { it.str("id") to it.str("academic_year") }
            examYearNames = raw.associate { it.str("id") to it.str("academic_year_name") }
            exams = raw.mapNotNull { item ->
                val id = item.str("id")
                if (id.isBlank()) null else LookupOption(
                    id = id,
                    label = listOf(item.str("name"), item.str("exam_type_name"))
                        .filter { it.isNotBlank() }
                        .joinToString(" · "),
                )
            }
        } catch (t: Throwable) {
            exams = emptyList()
            loadError = loadError ?: t.message ?: "Could not load exams."
        } finally {
            loadingExams = false
        }
    }

    // Once both halves arrive, pre-pick the exam from the pupil's own session.
    LaunchedEffect(exams, child?.str("academic_year_name")) {
        if (exams.isEmpty()) return@LaunchedEffect
        val session = child?.str("academic_year_name").orEmpty()
        exam = if (session.isBlank()) {
            exams.firstOrNull()
        } else {
            exams.firstOrNull { examYearNames[it.id] == session } ?: exams.firstOrNull()
        }
    }

    LaunchedEffect(exam?.id, child?.str("id"), reloadKey) {
        report = null
        val examId = exam?.id
        if (examId.isNullOrBlank()) {
            loadError = null
            return@LaunchedEffect
        }
        loadingReport = true
        loadError = null
        try {
            val query = linkedMapOf<String, String>()
            examYearIds[examId]?.takeIf { it.isNotBlank() }?.let { query["academic_year"] = it }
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
                                selfScroll = false,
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
private fun CuteTotalsStrip(totals: JsonObject?) {
    if (totals == null) return
    val topper = totals.obj("topper")
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        CuteStatCell("Total", totals.int("total").toString(), CuteSkyDark, Modifier.weight(1f))
        CuteStatCell("Passed", totals.int("passed").toString(), CuteMintDark, Modifier.weight(1f))
        CuteStatCell("Failed", totals.int("failed").toString(), CuteRoseDark, Modifier.weight(1f))
        CuteStatCell("Avg GPA", "%.2f".format(totals.number("avg_gpa")), CuteVioletDark, Modifier.weight(1f))
    }
    if (topper != null) {
        Spacer(Modifier.height(8.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CuteChip("🏆 Topper", CuteAmberDark)
            Text(
                text = topper.str("student_name").ifBlank { "-"} +
                    "  ·  ${topper.number("pct").let { "%.1f%%".format(it) }}",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurface,
            )
        }
    }
}

/** Cute student result card for the list view. */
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
        status == "NG" -> CuteRoseDark
        status == "PASS" -> CuteMintDark
        else -> CuteSkyDark
    }

    AppCard(
        modifier = Modifier.clickable { onClick() },
    ) {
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
                        fontWeight = FontWeight.Bold,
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
                CuteChip(if (hasMarks) grade else "NR", tint)
            }

            CuteResultRow("Total marks", if (hasMarks) "${rep.number("obtained").trimZeros()} / ${rep.number("full").trimZeros()}" else "-")
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
                    .clip(RoundedCornerShape(4.dp))
                    .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.3f)),
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(fraction)
                        .height(8.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(tint),
                )
            }
            CuteResultRow("Percentage", if (hasMarks) "%.1f%%".format(rep.number("pct")) else "-")
            CuteResultRow("GPA", if (hasMarks) "%.2f".format(rep.number("gpa")) else "-")

            when {
                failed.isNotEmpty() -> CuteTinyNote("NG: ${failed.joinToString(", ")}", CuteRoseDark)
                status == "NO_MARKS" -> CuteTinyNote("No marks entered", MaterialTheme.colorScheme.onSurfaceVariant)
                else -> CuteTinyNote("✓ All subjects passed", CuteMintDark)
            }
        }
    }
}

@Composable
private fun CuteResultRow(label: String, value: String) {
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
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurface,
        )
    }
}

@Composable
private fun CuteTinyNote(text: String, color: Color) {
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
private fun ReportCardView(
    student: JsonObject,
    report: JsonObject,
    modifier: Modifier = Modifier,
    /** False when an outer LazyColumn already scrolls - a vertically scrollable
     *  child inside a scrollable item crashes Compose with "infinity maximum
     *  height constraints". The staff report renders standalone and keeps its
     *  own scrolling; the pupil's own marksheet renders as a list item. */
    selfScroll: Boolean = true,
) {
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
            .then(if (selfScroll) Modifier.fillMaxSize().verticalScroll(rememberScrollState())
                  else Modifier.fillMaxWidth()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        CuteReportHeader(school = school, mediaBase = mediaBase)

        CuteTitleBanner(examInfo = examInfo)

        AppCard {
            InfoGrid(
                pairs = studentInfoPairs(profile, examInfo, school),
            )
        }

        AppCard(contentPadding = PaddingValues(16.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                CuteSectionTitle("Subjects", "📚", CuteSkyDark)
                if (rows.isEmpty()) {
                    Text(
                        text = "No subjects found for this class.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else {
                    CuteSubjectMarksTable(rows = rows, grades = grades)
                }
            }
        }

        CuteSummaryStrip(rep = rep, hasMarks = hasMarks)

        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Box(modifier = Modifier.weight(1f)) {
                CuteAttendanceBox(attendance)
            }
            Box(modifier = Modifier.weight(1f)) {
                CuteGradingBox(grades)
            }
        }

        if (extras.isNotEmpty()) {
            AppCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    CuteSectionTitle("Extra / optional subjects", "✨", CuteAmberDark)
                    extras.forEach { extra ->
                        CuteInfoRowLine(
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
                    CuteSectionTitle("Learning achievement", "🎯", CuteVioletDark)
                    evaluations.forEach { ev ->
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(
                                    text = ev.str("subject_name"),
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    text = achievementLabel(ev.str("achievement_level")),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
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
                    CuteSectionTitle("CAS / internal assessment", "📝", CuteSkyDark)
                    activities.forEach { act ->
                        CuteInfoRowLine(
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
                CuteSectionTitle("Remarks", "💬", CuteRoseDark)
                Text(
                    text = remarkText(remark, rep.str("grade"), grades),
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }

        CuteSignatureRow(school = school, mediaBase = mediaBase)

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
private fun CuteReportHeader(school: JsonObject?, mediaBase: String) {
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
                        .clip(CuteCardRadius),
                )
            } else {
                Box(
                    modifier = Modifier
                        .size(56.dp)
                        .clip(CuteCardRadius)
                        .background(CuteSky.copy(alpha = 0.4f)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Outlined.School,
                        contentDescription = null,
                        tint = CuteSkyDark,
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
private fun CuteTitleBanner(examInfo: JsonObject) {
    val line = listOf(
        examInfo.str("name"),
        examInfo.str("exam_type_name").let { if (it.isBlank()) null else "($it)" },
        examInfo.str("academic_year_name").let {
            if (it.isBlank()) null else "Academic Year: $it"
        },
    ).filterNotNull().joinToString("  ·  ")

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(CuteCardRadius)
            .background(CuteBannerBrush),
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(
                text = "🎓 PROGRESS REPORT CARD",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = Color.White,
                letterSpacing = 1.5.sp,
            )
            if (line.isNotBlank()) {
                Text(
                    text = line,
                    style = MaterialTheme.typography.bodySmall,
                    color = Color.White.copy(alpha = 0.9f),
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
private fun CuteInfoRowLine(label: String, value: String) {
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
            fontWeight = FontWeight.Bold,
        )
    }
}

/* ----------------------------------------------------------- marks table */

@Composable
private fun CuteSubjectMarksTable(rows: List<JsonObject>, grades: List<JsonObject>) {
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
                    color = CuteRoseDark,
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
            val ng = row.str("status") == "NG"

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .clip(CuteCardRadius)
                    .background(
                        if (index % 2 == 0) Color.White else CuteRose.copy(alpha = 0.3f),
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
                    } else if (!theoryPass) "NG" else gradeFor(theoryPct(row), grades),
                    color = if (row.number("theory_full") > 0 && !theoryPass) CuteRoseDark else null,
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
                        else -> gradeFor(practicalPct(row, practicalFull), grades)
                    },
                    color = if (practicalFull > 0 && !practicalPass) CuteRoseDark else null,
                )
                Cell(
                    columns[7],
                    row.number("internal_obtained").takeIf { it > 0 }?.trimZeros() ?: "-",
                )
                Cell(columns[8], row.number("total_obtained").trimZeros(), bold = true)
                Cell(
                    columns[9],
                    row.str("grade").ifBlank { "-" },
                    color = if (ng) CuteRoseDark else CuteMintDark,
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

private fun theoryPct(row: JsonObject): Double =
    if (row.number("theory_full") > 0) row.number("theory_obtained") / row.number("theory_full") * 100 else 0.0

private fun practicalPct(row: JsonObject, practicalFull: Double): Double =
    if (practicalFull > 0) row.number("practical_obtained") / practicalFull * 100 else 0.0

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
private fun CuteSummaryStrip(rep: JsonObject, hasMarks: Boolean) {
    AppCard {
        Row(modifier = Modifier.fillMaxWidth()) {
            CuteStatCell(
                label = "Total Marks",
                value = if (hasMarks) "${rep.number("obtained").trimZeros()} / ${rep.number("full").trimZeros()}" else "-",
                color = CuteSkyDark,
                modifier = Modifier.weight(1f),
            )
            CuteStatCell(
                label = "Percentage",
                value = if (hasMarks) "%.1f%%".format(rep.number("pct")) else "-",
                color = CuteMintDark,
                modifier = Modifier.weight(1f),
            )
            CuteStatCell(
                label = "GPA",
                value = if (hasMarks) "%.2f".format(rep.number("gpa")) else "-",
                color = CuteVioletDark,
                modifier = Modifier.weight(1f),
            )
            CuteStatCell(
                label = "Grade",
                value = if (hasMarks) rep.str("grade").ifBlank { "-" } else "-",
                color = CuteRoseDark,
                modifier = Modifier.weight(1f),
            )
            CuteStatCell(
                label = "Rank",
                value = rep.int("rank").takeIf { it > 0 }?.let { "#$it" } ?: "-",
                color = CuteAmberDark,
                modifier = Modifier.weight(1f),
            )
        }
    }
}

/* -------------------------------------------------- attendance + grading */

@Composable
private fun CuteAttendanceBox(attendance: JsonObject?) {
    AppCard {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            CuteSectionTitle("Attendance", "📅", CuteSkyDark)
            if (attendance == null) {
                Text(
                    text = "No attendance summary for this exam.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                CuteInfoRowLine("School Days", attendance.int("total_days").toString())
                CuteInfoRowLine("Days Present", attendance.int("present_days").toString())
                CuteInfoRowLine("Days Absent", attendance.int("absent_days").toString())
                CuteInfoRowLine(
                    "Attendance %",
                    attendance.int("total_days").takeIf { it > 0 }
                        ?.let { "%.1f%%".format(attendance.number("pct")) } ?: "-",
                )
            }
        }
    }
}

@Composable
private fun CuteGradingBox(grades: List<JsonObject>) {
    AppCard {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            CuteSectionTitle("Grading system", "📊", CuteVioletDark)
            if (grades.isEmpty()) {
                Text(
                    text = "No grades configured.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                grades.forEach { grade ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        CuteChip(
                            "${grade.number("min_percentage").toInt()}% - ${grade.number("max_percentage").toInt()}%",
                            gradeColor(grade.str("name")),
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = grade.str("name"),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = gradeColor(grade.str("name")),
                        )
                        Text(
                            text = "GP ${"%.1f".format(grade.number("grade_point"))}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

/** Pastel color for a grade chip. */
private fun gradeColor(grade: String): Color = when (grade) {
    "A+" -> CuteMintDark
    "A" -> CuteSkyDark
    "B+" -> CuteVioletDark
    "B" -> CuteSkyDark
    "C+" -> CuteAmberDark
    "C" -> CuteRoseDark
    "D" -> CuteRoseDark
    "E" -> CuteRoseDark
    "NG" -> CuteRoseDark
    else -> CuteMuted
}

/* ----------------------------------------------------------- signatures */

@Composable
private fun CuteSignatureRow(school: JsonObject?, mediaBase: String) {
    AppCard {
        Row(modifier = Modifier.fillMaxWidth()) {
            CuteSignatureBlock(
                label = "CLASS TEACHER",
                name = school?.str("accountant_name").orEmpty(),
                image = mediaUrl(mediaBase, school?.str("accountant_signature").orEmpty()),
                modifier = Modifier.weight(1f),
            )
            CuteSignatureBlock(
                label = "CLASS GUARDIAN",
                name = school?.str("vice_principal_name").orEmpty(),
                image = mediaUrl(mediaBase, school?.str("vice_principal_signature").orEmpty()),
                modifier = Modifier.weight(1f),
            )
            CuteSignatureBlock(
                label = "PRINCIPAL",
                name = school?.str("principal_name").orEmpty(),
                image = mediaUrl(mediaBase, school?.str("principal_signature").orEmpty()),
                modifier = Modifier.weight(1f),
            )
        }
    }
}

@Composable
private fun CuteSignatureBlock(label: String, name: String, image: String, modifier: Modifier = Modifier) {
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
                    .background(MaterialTheme.colorScheme.outline.copy(alpha = 0.3f)),
            )
        }
        if (name.isNotBlank()) {
            Text(
                text = name,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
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
    "beginning" -> CuteRoseDark
    "developing" -> CuteAmberDark
    "proficient" -> CuteSkyDark
    "advanced" -> CuteMintDark
    else -> CuteMuted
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
