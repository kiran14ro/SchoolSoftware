package np.schoolsoftware.erp.features.dashboard

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Assignment
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.ChevronRight
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.MenuBook
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.TrendingUp
import androidx.compose.material.icons.outlined.TrendingDown
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material.icons.outlined.Work
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.arr
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.displayValue
import np.schoolsoftware.erp.core.model.extractLabel
import np.schoolsoftware.erp.core.model.firstNonBlank
import np.schoolsoftware.erp.core.model.formatMoney
import np.schoolsoftware.erp.core.model.humanizeKey
import np.schoolsoftware.erp.core.model.NepaliDates
import np.schoolsoftware.erp.core.model.obj
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppColors
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.ErrorState
import np.schoolsoftware.erp.core.ui.GradientHero
import np.schoolsoftware.erp.core.ui.GroupedBarChart
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.RecordCard
import np.schoolsoftware.erp.core.ui.SectionTitle
import np.schoolsoftware.erp.core.ui.StatCard
import np.schoolsoftware.erp.core.ui.rememberApiState
import np.schoolsoftware.erp.features.navigation.AppScreen
import np.schoolsoftware.erp.features.navigation.RoleAccess
import np.schoolsoftware.erp.features.modules.ModuleCatalog
import java.util.Calendar

private data class DashStat(
    val label: String,
    val value: String,
    val icon: ImageVector,
    val tint: Color,
    val hint: String? = null,
    val screen: AppScreen? = null,
)

@Composable
fun DashboardScreen(
    onOpenScreen: (AppScreen) -> Unit,
    onOpenModule: (String) -> Unit,
) {
    val app = LocalApp.current
    val role = app.session.role

    val state = rememberApiState("dashboard-$role") {
        loadDashboard(app, role)
    }

    val stats = remember(role, state.data) {
        buildStats(role, state.data)
    }
    val quickActions = remember(role) { quickActionsFor(role) }

    AppScaffold(
        title = greetingWithName(app.session.displayName),
        subtitle = app.session.displayName,
    ) { padding ->
        when {
            state.loading -> LoadingState("Loading your dashboard…", Modifier.padding(padding))
            state.error != null -> ErrorState(state.error.orEmpty(), onRetry = { state.reload() })
            else -> {
                val dashboard = state.data ?: JsonObject(emptyMap())
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(padding),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 28.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    item {
                        GradientHero {
                            Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                Text(
                                    "Namaste, ${app.session.displayName.firstWord()}",
                                    style = MaterialTheme.typography.titleLarge,
                                    color = Color.White,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    "${app.session.roleLabel} workspace · ${app.session.serverUrl.hostLabel()}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = Color.White.copy(alpha = 0.8f),
                                )
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = todayLabel(),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color.White.copy(alpha = 0.75f),
                                )
                                Text(
                                    text = "Nepali Bikram Sambat: ${NepaliDates.fromAd(todayIso())}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color.White.copy(alpha = 0.75f),
                                )
                            }
                        }
                    }

                    if (stats.isNotEmpty()) {
                        item {
                            StatGrid(stats) { screen -> onOpenScreen(screen) }
                        }
                    }

                    item {
                        SectionTitle(
                            title = "Quick actions",
                            action = "All modules",
                            onAction = { onOpenScreen(AppScreen.Modules) },
                        )
                        Spacer(Modifier.height(8.dp))
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                            items(quickActions) { action ->
                                QuickActionChip(action) { action.screen?.let(onOpenScreen) }
                            }
                        }
                    }

                    val chartValues = incomeExpensePoints(dashboard)
                    if (chartValues.isNotEmpty()) {
                        item {
                            AppCard {
                                SectionTitle("Income & expense")
                                Spacer(Modifier.height(10.dp))
                                GroupedBarChart(values = chartValues)
                            }
                        }
                    }

                    val recent = recentSection(role, dashboard)
                    if (recent != null) {
                        item {
                            SectionTitle(recent.first)
                        }
                        items(recent.second.take(6)) { item ->
                            RecordCard(
                                title = extractLabel(item),
                                subtitle = item.firstNonBlank(
                                    "student_name", "status_display", "status", "date", "date_bs",
                                    "amount", "class_name", "title", "description",
                                ),
                                badge = item.firstNonBlank("status_display", "status", "payment_mode"),
                                leading = item.firstNonBlank("payment_no", "admission_no", "title", "name"),
                                onClick = {
                                    val destination = destinationFor(role, recent.first)
                                    when (destination) {
                                        is AppScreen.ModuleList -> onOpenModule(destination.moduleId)
                                        null -> Unit
                                        else -> onOpenScreen(destination)
                                    }
                                },
                            )
                        }
                    }

                    val children = dashboard.arr("children").mapNotNull { it.asObjectOrNull() }
                    if (children.isNotEmpty()) {
                        item { SectionTitle("My children") }
                        items(children) { child ->
                            RecordCard(
                                title = child.str("full_name"),
                                subtitle = listOf(
                                    child.str("current_class_name"),
                                    child.str("section_name"),
                                    child.str("admission_no"),
                                ).filter { it.isNotBlank() }.joinToString(" · "),
                                leading = child.str("full_name"),
                                onClick = { onOpenScreen(AppScreen.Portal) },
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }

                    if (dashboard.arr("today_birthdays").isNotEmpty()) {
                        item { SectionTitle("Birthdays today") }
                        dashboard.arr("today_birthdays").take(4).forEach { element ->
                            val birthday = element.asObjectOrNull() ?: return@forEach
                            item {
                                AppCard(contentPadding = PaddingValues(12.dp)) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(
                                            Icons.Outlined.Event,
                                            contentDescription = null,
                                            tint = AppColors.Warning,
                                            modifier = Modifier.padding(end = 10.dp),
                                        )
                                        Text(
                                            birthday.str("name"),
                                            style = MaterialTheme.typography.bodyMedium,
                                            fontWeight = FontWeight.Medium,
                                        )
                                    }
                                }
                            }
                        }
                    }

                    item {
                        Text(
                            text = "Data is live from ${app.session.serverUrl}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

private suspend fun loadDashboard(app: np.schoolsoftware.erp.AppContainer, role: String): JsonObject {
    val candidates = when (role) {
        "ACCOUNTANT" -> listOf("reports/accountant-dashboard/", "reports/dashboard/")
        "TEACHER" -> listOf("portal/teacher/dashboard/", "reports/dashboard/")
        "STUDENT", "PARENT" -> listOf("portal/dashboard/")
        "STAFF" -> listOf("portal/staff/dashboard/")
        "RECEPTIONIST" -> listOf("portal/receptionist/dashboard/")
        "LIBRARIAN" -> listOf("library/dashboard/")
        else -> listOf("reports/dashboard/")
    }
    var lastError: Throwable? = null
    candidates.forEach { path ->
        try {
            val result = app.api.get(path)
            return result.asObjectOrNull() ?: JsonObject(emptyMap())
        } catch (t: Throwable) {
            lastError = t
        }
    }
    throw lastError ?: IllegalStateException("Dashboard is unavailable.")
}

private fun buildStats(role: String, data: JsonObject?): List<DashStat> {
    val d = data ?: return emptyList()
    val portalStats = d.obj("stats")
    val attendance = d.obj("today_attendance")
    val staffAttendance = d.obj("attendance")
    val catalogue = d.obj("catalogue")
    val circulation = d.obj("circulation")
    val fines = d.obj("fines")
    return when (role) {
        "ACCOUNTANT" -> listOf(
            DashStat("Students", intText(d, "total_students"), Icons.Outlined.Groups, AppColors.Primary, screen = AppScreen.ModuleList("students")),
            DashStat("Today collection", moneyText(d, "today_collection"), Icons.Outlined.Payments, AppColors.Success, screen = AppScreen.FeeCollection),
            DashStat("Outstanding", moneyText(d, "total_due"), Icons.Outlined.WarningAmber, AppColors.Danger, screen = AppScreen.ModuleList("invoices")),
            DashStat("Expenses", moneyText(d, "total_expenses"), Icons.Outlined.TrendingDown, AppColors.Warning, screen = AppScreen.ModuleList("expenses")),
        )
        "TEACHER" -> listOf(
            DashStat("Students", intText(d, "total_students"), Icons.Outlined.Groups, AppColors.Primary, screen = AppScreen.ModuleList("students")),
            DashStat("Subjects", intText(d, "total_subjects"), Icons.Outlined.Assignment, AppColors.Purple),
            DashStat("Classes", intText(d, "total_classes"), Icons.Outlined.School, AppColors.Info),
            DashStat("Present today", intText(attendance, "present"), Icons.Outlined.CalendarMonth, AppColors.Success, screen = AppScreen.AttendanceMarker),
        )
        "STUDENT", "PARENT" -> listOf(
            DashStat("Children", intText(portalStats, "totalChildren"), Icons.Outlined.Person, AppColors.Primary, screen = AppScreen.Portal),
            DashStat("Present today", intText(portalStats, "todayAttendance"), Icons.Outlined.CalendarMonth, AppColors.Success, screen = AppScreen.Portal),
            DashStat("Pending fees", moneyText(portalStats, "pendingFees"), Icons.Outlined.Payments, AppColors.Danger, screen = AppScreen.Portal),
            DashStat("Payments", moneyText(portalStats, "totalPayments"), Icons.Outlined.TrendingUp, AppColors.Success, screen = AppScreen.Portal),
        )
        "STAFF" -> listOf(
            DashStat("Attendance", percentText(staffAttendance, "percentage"), Icons.Outlined.CalendarMonth, AppColors.Success),
            DashStat("Pending leaves", intText(d, "pending_leaves"), Icons.Outlined.Event, AppColors.Warning),
            DashStat("Payslips", d.arr("payslips").size.toString(), Icons.Outlined.Work, AppColors.Info),
            DashStat("Library books", d.arr("library_issues").size.toString(), Icons.Outlined.School, AppColors.Purple),
        )
        "RECEPTIONIST" -> listOf(
            DashStat("Students", intText(portalStats, "total_students"), Icons.Outlined.Groups, AppColors.Primary, screen = AppScreen.ModuleList("students")),
            DashStat("Applications", intText(portalStats, "pending_applications"), Icons.Outlined.Assignment, AppColors.Warning, screen = AppScreen.ModuleList("admissions")),
            DashStat("Today collection", moneyText(portalStats, "today_collection"), Icons.Outlined.Payments, AppColors.Success, screen = AppScreen.FeeCollection),
            DashStat("Receipts", intText(portalStats, "today_receipts"), Icons.Outlined.TrendingUp, AppColors.Info),
        )
        "LIBRARIAN" -> listOf(
            DashStat("Books", intText(catalogue, "total_books"), Icons.Outlined.School, AppColors.Primary, screen = AppScreen.ModuleList("books")),
            DashStat("Issued", intText(circulation, "active_issues"), Icons.Outlined.Assignment, AppColors.Info, screen = AppScreen.ModuleList("book-issues")),
            DashStat("Overdue", intText(circulation, "overdue_issues"), Icons.Outlined.WarningAmber, AppColors.Danger, screen = AppScreen.ModuleList("book-issues")),
            DashStat("Pending fines", moneyText(fines, "total_pending_amount"), Icons.Outlined.Payments, AppColors.Warning, screen = AppScreen.ModuleList("library-fines")),
        )
        else -> listOf(
            DashStat("Students", intText(d, "total_students"), Icons.Outlined.Groups, AppColors.Primary, screen = AppScreen.ModuleList("students")),
            DashStat("Today collection", moneyText(d, "today_collection"), Icons.Outlined.Payments, AppColors.Success, screen = AppScreen.FeeCollection),
            DashStat("Outstanding", moneyText(d, "due_amount"), Icons.Outlined.WarningAmber, AppColors.Danger, screen = AppScreen.ModuleList("invoices")),
            DashStat("Attendance", percentText(attendance, "percentage"), Icons.Outlined.CalendarMonth, AppColors.Info, screen = AppScreen.AttendanceMarker),
        )
    }
}

private fun quickActionsFor(role: String): List<DashStat> = buildList {
    if (RoleAccess.canMarkAttendance(role)) {
        add(DashStat("Attendance", "Open", Icons.Outlined.CalendarMonth, AppColors.Success, screen = AppScreen.AttendanceMarker))
    }
    if (RoleAccess.canEnterMarks(role)) {
        add(DashStat("Marks entry", "Open", Icons.Outlined.Assignment, AppColors.Purple, screen = AppScreen.MarksEntry))
    }
    if (RoleAccess.canCollectFee(role)) {
        add(DashStat("Collect fee", "Open", Icons.Outlined.Payments, AppColors.Warning, screen = AppScreen.FeeCollection))
    }
    if (RoleAccess.canViewReports(role)) {
        add(DashStat("Reports", "Open", Icons.Outlined.TrendingUp, AppColors.Info, screen = AppScreen.Reports))
    }
    if (RoleAccess.canUsePortal(role)) {
        add(DashStat("My portal", "Open", Icons.Outlined.Person, AppColors.Primary, screen = AppScreen.Portal))
    }
    if (RoleAccess.canViewHomework(role)) {
        add(
            DashStat(
                if (RoleAccess.canManageHomework(role)) "Homework" else "My homework",
                "Open",
                Icons.Outlined.MenuBook,
                AppColors.Warning,
                screen = AppScreen.Homework,
            ),
        )
    }
    add(DashStat("AI assistant", "Ask", Icons.Outlined.AutoAwesome, AppColors.Primary, screen = AppScreen.AiChat))
}

@Composable
private fun StatGrid(stats: List<DashStat>, onOpen: (AppScreen) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
        stats.chunked(2).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                row.forEach { stat ->
                    StatCard(
                        label = stat.label,
                        value = stat.value,
                        icon = stat.icon,
                        tint = stat.tint,
                        hint = stat.hint,
                        modifier = Modifier.weight(1f),
                        onClick = stat.screen?.let { screen -> { onOpen(screen) } },
                    )
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun QuickActionChip(action: DashStat, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = action.tint.copy(alpha = 0.1f),
        contentColor = MaterialTheme.colorScheme.onSurface,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 13.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(7.dp),
        ) {
            Icon(action.icon, contentDescription = null, tint = action.tint, modifier = Modifier.size(17.dp))
            Text(action.label, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Medium)
        }
    }
}

private fun incomeExpensePoints(data: JsonObject): List<Triple<String, Double, Double>> {
    val rows = data.arr("income_expense_data")
    return rows.mapNotNull { element ->
        val obj = element.asObjectOrNull() ?: return@mapNotNull null
        // The backend's month label is a plain string ("Baisakh"). Older
        // builds sent the Django choice tuple as `["Baisakh", "Baisakh"]`,
        // which no label reader understood, so unwrap either shape here
        // rather than dropping the whole series.
        val label = monthLabel(obj)
        if (label.isBlank()) return@mapNotNull null
        Triple(
            label,
            obj.numberOf("income", "amount", "total", "count"),
            obj.numberOf("expense", "collected", "due"),
        )
    }.takeLast(12)
}

/** A readable month label from either a string or a `[name, name]` pair. */
private fun monthLabel(obj: JsonObject): String {
    val month = obj["month"]
    if (month is JsonArray) {
        val first = month.firstOrNull() ?: return ""
        return if (first is JsonPrimitive) first.contentOrNull.orEmpty().trim() else ""
    }
    return obj.firstNonBlank("month", "name", "label", "category")
}

private fun recentSection(role: String, data: JsonObject): Pair<String, List<JsonObject>>? {
    val candidates = when (role) {
        "LIBRARIAN" -> listOf("recent_issues", "overdue_list", "books_by_category")
        "STUDENT", "PARENT" -> listOf("children")
        "TEACHER" -> listOf("upcoming_exams", "payslips")
        "STAFF" -> listOf("leaves", "payslips", "library_issues")
        "RECEPTIONIST" -> listOf("recent_students", "recent_applications")
        else -> listOf("recent_payments", "top_due_students", "recent_expenses")
    }
    for (key in candidates) {
        val rows = data.arr(key).mapNotNull { it.asObjectOrNull() }
        if (rows.isNotEmpty()) {
            return humanizeKey(key) to rows
        }
    }
    return null
}

private fun destinationFor(role: String, section: String): AppScreen? = when {
    section.contains("payment") -> if (RoleAccess.canCollectFee(role)) AppScreen.FeeCollection else null
    else -> {
        val moduleId = when {
            section.contains("student") -> "students"
            section.contains("expense") -> "expenses"
            section.contains("issue") -> "book-issues"
            section.contains("payslip") -> "payslips"
            section.contains("leave") -> "employee-leaves"
            section.contains("exam") -> "exams"
            else -> null
        }
        if (moduleId != null && ModuleCatalog.canView(moduleId, role)) {
            AppScreen.ModuleList(moduleId)
        } else null
    }
}

private fun JsonObject.numberOf(vararg keys: String): Double {
    for (key in keys) {
        val value = this[key]
        if (value is JsonPrimitive) {
            value.contentOrNull?.toDoubleOrNull()?.let { return it }
        }
    }
    return 0.0
}

private fun intText(obj: JsonObject?, key: String): String {
    if (obj == null) return "—"
    val value = obj[key] ?: return "—"
    return (value as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() } ?: "0"
}

private fun moneyText(obj: JsonObject?, key: String): String {
    if (obj == null) return "—"
    val value = obj[key] ?: return "—"
    val raw = (value as? JsonPrimitive)?.contentOrNull.orEmpty()
    return if (raw.isBlank()) "—" else formatMoney(raw)
}

private fun percentText(obj: JsonObject?, key: String): String {
    if (obj == null) return "—"
    val raw = (obj[key] as? JsonPrimitive)?.contentOrNull.orEmpty()
    return if (raw.isBlank()) "—" else "$raw%"
}

private fun timeGreeting(): String {
    val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
    return when {
        hour < 12 -> "Good morning"
        hour < 17 -> "Good afternoon"
        else -> "Good evening"
    }
}

/** Time-based greeting carrying the signed-in user's name: "Good morning, Aarav Thapa". */
private fun greetingWithName(displayName: String): String {
    val name = displayName.trim().ifBlank { "student" }
    return "${timeGreeting()}, $name"
}

private fun nepaliToday(): String {
    val c = Calendar.getInstance()
    val iso = "%04d-%02d-%02d".format(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
    return "Bikram Sambat ${NepaliDates.fromAd(iso)}"
}

private fun todayLabel(): String {
    val calendar = Calendar.getInstance()
    val months = listOf(
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
    )
    val days = listOf("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday")
    return "${days[calendar.get(Calendar.DAY_OF_WEEK) - 1]}, " +
        "${calendar.get(Calendar.DAY_OF_MONTH)} ${months[calendar.get(Calendar.MONTH)]} " +
        "${calendar.get(Calendar.YEAR)}"
}

private fun String.firstWord(): String = trim().split(" ").firstOrNull().orEmpty().ifBlank { this }

private fun String.hostLabel(): String = replace("http://", "").replace("https://", "")
    .substringBefore("/")
    .ifBlank { "school server" }
