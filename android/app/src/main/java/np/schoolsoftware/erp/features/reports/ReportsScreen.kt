package np.schoolsoftware.erp.features.reports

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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Assignment
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.TrendingUp
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.arr
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.displayValue
import np.schoolsoftware.erp.core.model.firstNonBlank
import np.schoolsoftware.erp.core.model.formatMoney
import np.schoolsoftware.erp.core.model.obj
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppColors
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.ErrorState
import np.schoolsoftware.erp.core.ui.GroupedBarChart
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.RecordCard
import np.schoolsoftware.erp.core.ui.SectionTitle
import np.schoolsoftware.erp.core.ui.StatCard
import np.schoolsoftware.erp.core.ui.rememberApiState

private enum class ReportTab(val label: String, val icon: ImageVector) {
    OVERVIEW("Overview", Icons.Outlined.TrendingUp),
    COLLECTION("Collection", Icons.Outlined.Payments),
    OUTSTANDING("Outstanding", Icons.Outlined.WarningAmber),
    FINES("Fines", Icons.Outlined.Assignment),
}

private data class ReportBundle(
    val main: JsonObject,
    val secondary: JsonObject? = null,
)

@Composable
fun ReportsScreen(onBack: (() -> Unit)?) {
    val app = LocalApp.current
    var tab by remember { mutableStateOf(ReportTab.OVERVIEW) }

    val state = rememberApiState("reports-$tab") {
        coroutineScope {
            when (tab) {
                ReportTab.OVERVIEW -> {
                    val dashboard = async { app.api.get("reports/dashboard/").asObjectOrNull() }
                    val collection = async { app.api.get("reports/collection/").asObjectOrNull() }
                    ReportBundle(dashboard.await() ?: JsonObject(emptyMap()), collection.await())
                }
                ReportTab.COLLECTION -> {
                    val collection = async { app.api.get("reports/collection/").asObjectOrNull() }
                    ReportBundle(collection.await() ?: JsonObject(emptyMap()))
                }
                ReportTab.OUTSTANDING -> {
                    val report = async { app.api.get("reports/outstanding/").asObjectOrNull() }
                    ReportBundle(report.await() ?: JsonObject(emptyMap()))
                }
                ReportTab.FINES -> {
                    val report = async { app.api.get("reports/applied-fines/").asObjectOrNull() }
                    ReportBundle(report.await() ?: JsonObject(emptyMap()))
                }
            }
        }
    }

    AppScaffold(
        title = "Reports & insights",
        subtitle = "Live financial and school reports",
        onBack = onBack,
        actions = {
            IconButton(onClick = { state.reload() }) {
                Icon(Icons.Outlined.Refresh, contentDescription = "Refresh")
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 9.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(ReportTab.entries.toList()) { item ->
                    FilterChip(
                        selected = tab == item,
                        onClick = { tab = item },
                        label = { Text(item.label) },
                        modifier = Modifier,
                        leadingIcon = {
                            Icon(item.icon, contentDescription = null, modifier = Modifier.padding(end = 2.dp))
                        },
                    )
                }
            }

            // Each tab scrolls itself: an outer verticalScroll would give the
            // LazyColumns below infinite height and crash the app.
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
            ) {
                when {
                    state.loading -> LoadingState("Building report…")
                    state.error != null -> ErrorState(state.error.orEmpty(), onRetry = { state.reload() })
                    else -> {
                        val bundle = state.data ?: ReportBundle(JsonObject(emptyMap()))
                        when (tab) {
                            ReportTab.OVERVIEW -> OverviewReport(bundle)
                            ReportTab.COLLECTION -> CollectionReport(bundle.main)
                            ReportTab.OUTSTANDING -> OutstandingReport(bundle.main)
                            ReportTab.FINES -> FinesReport(bundle.main)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun OverviewReport(bundle: ReportBundle) {
    val dashboard = bundle.main
    val collection = bundle.secondary ?: JsonObject(emptyMap())
    val attendance = dashboard.obj("today_attendance")
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    StatCard(
                        "Today collection",
                        money(dashboard, "today_collection"),
                        Icons.Outlined.Payments,
                        AppColors.Success,
                        Modifier.weight(1f),
                    )
                    StatCard(
                        "Outstanding",
                        money(dashboard, "due_amount"),
                        Icons.Outlined.WarningAmber,
                        AppColors.Danger,
                        Modifier.weight(1f),
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    StatCard(
                        "Students",
                        int(dashboard, "total_students"),
                        Icons.Outlined.Assignment,
                        AppColors.Primary,
                        Modifier.weight(1f),
                    )
                    StatCard(
                        "Attendance",
                        percent(attendance),
                        Icons.Outlined.TrendingUp,
                        AppColors.Info,
                        Modifier.weight(1f),
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    StatCard(
                        "Collected",
                        money(collection, "total_collected"),
                        Icons.Outlined.TrendingUp,
                        AppColors.Success,
                        Modifier.weight(1f),
                    )
                    StatCard(
                        "Invoices",
                        int(collection, "total_invoices"),
                        Icons.Outlined.Assignment,
                        AppColors.Purple,
                        Modifier.weight(1f),
                    )
                }
            }
        }

        val chart = monthlyChart(dashboard)
        if (chart.isNotEmpty()) {
            item {
                AppCard {
                    SectionTitle("Monthly collection")
                    Spacer(Modifier.height(10.dp))
                    GroupedBarChart(
                        values = chart,
                        firstLabel = "Collection",
                        secondLabel = "Cash",
                    )
                }
            }
        }

        val byClass = dashboard.arr("class_breakdown").mapNotNull { it.asObjectOrNull() }
        if (byClass.isNotEmpty()) {
            item { SectionTitle("Students by class") }
            items(byClass) { row ->
                AppCard(contentPadding = PaddingValues(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            row.firstNonBlank("name", "current_class__name").ifBlank { "Unassigned" },
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.Medium,
                        )
                        Text(
                            "${int(row, "total")} students · ${int(row, "male")} M / ${int(row, "female")} F",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }

        val modes = dashboard.arr("payment_modes").mapNotNull { it.asObjectOrNull() }
        if (modes.isNotEmpty()) {
            item { SectionTitle("Payment modes") }
            items(modes) { mode ->
                AppCard(contentPadding = PaddingValues(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            mode.firstNonBlank("name").replace('_', ' ').replaceFirstChar { it.uppercase() },
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        Text(
                            formatMoney(mode["amount"].let { (it as? JsonPrimitive)?.contentOrNull ?: "0" }),
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CollectionReport(data: JsonObject) {
    val monthly = data.arr("monthly_collection").mapNotNull { it.asObjectOrNull() }
    val byClass = data.arr("by_class").mapNotNull { it.asObjectOrNull() }
    val byHead = data.arr("by_fee_head").mapNotNull { it.asObjectOrNull() }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    StatCard("Billed", money(data, "total_amount"), Icons.Outlined.Assignment, AppColors.Primary, Modifier.weight(1f))
                    StatCard("Collected", money(data, "total_collected"), Icons.Outlined.Payments, AppColors.Success, Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    StatCard("Discount", money(data, "total_discount"), Icons.Outlined.TrendingUp, AppColors.Warning, Modifier.weight(1f))
                    StatCard("Fine", money(data, "total_fine"), Icons.Outlined.WarningAmber, AppColors.Danger, Modifier.weight(1f))
                }
            }
        }

        val chart = monthly.mapNotNull { row ->
            val label = row.firstNonBlank("month_bs", "month", "year_bs")
            if (label.isBlank()) null else Triple(
                label.takeLast(7),
                number(row, "total_amount"),
                number(row, "cash_amount"),
            )
        }
        if (chart.isNotEmpty()) {
            item {
                AppCard {
                    SectionTitle("Collection by month")
                    Spacer(Modifier.height(10.dp))
                    GroupedBarChart(values = chart, firstLabel = "Total", secondLabel = "Cash")
                }
            }
        }

        if (monthly.isNotEmpty()) {
            item { SectionTitle("Monthly collection") }
            items(monthly) { row ->
                AppCard(contentPadding = PaddingValues(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column {
                            Text(
                                row.firstNonBlank("month_bs", "month", "year_bs"),
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.Medium,
                            )
                            Text(
                                "${int(row, "receipt_count")} receipts · ${int(row, "student_count")} students",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Text(
                            formatMoney(row["total_amount"].let { (it as? JsonPrimitive)?.contentOrNull ?: "0" }),
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }
        }

        if (byClass.isNotEmpty()) {
            item { SectionTitle("Class-wise collection") }
            items(byClass) { row ->
                AppCard(contentPadding = PaddingValues(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            row.firstNonBlank("student__current_class__name", "class_name").ifBlank { "Unassigned" },
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        Text(
                            "${money(row, "collected")} / ${money(row, "total")}",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Medium,
                        )
                    }
                }
            }
        }

        if (byHead.isNotEmpty()) {
            item { SectionTitle("Fee head collection") }
            items(byHead) { row ->
                AppCard(contentPadding = PaddingValues(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            row.firstNonBlank("items__fee_head__name", "fee_head_name").ifBlank { "Fee" },
                            style = MaterialTheme.typography.bodyMedium,
                            modifier = Modifier.weight(1f),
                        )
                        Text(
                            money(row, "collected"),
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
        }

        if (monthly.isEmpty() && byClass.isEmpty() && byHead.isEmpty()) {
            item { EmptyState("No collection data", "This report has no rows for the current session.") }
        }
    }
}

@Composable
private fun OutstandingReport(data: JsonObject) {
    val summary = data.obj("summary")
    val rows = data.arr("results").mapNotNull { it.asObjectOrNull() }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                StatCard("Students", int(summary, "total_students"), Icons.Outlined.Assignment, AppColors.Primary, Modifier.weight(1f))
                StatCard("Outstanding", money(summary, "total_outstanding"), Icons.Outlined.WarningAmber, AppColors.Danger, Modifier.weight(1f))
            }
        }
        if (rows.isEmpty()) {
            item { EmptyState("No outstanding dues", "Every invoice in this session is settled.") }
        }
        items(rows) { row ->
            RecordCard(
                title = row.firstNonBlank("student_name", "student"),
                subtitle = listOf(
                    row.firstNonBlank("class_name"),
                    row.firstNonBlank("section_name"),
                    row.firstNonBlank("admission_no"),
                ).filter { it.isNotBlank() }.joinToString(" · "),
                badge = money(row, "outstanding"),
                leading = row.firstNonBlank("admission_no"),
                onClick = {},
            )
        }
    }
}

@Composable
private fun FinesReport(data: JsonObject) {
    val rows = data.arr("results").mapNotNull { it.asObjectOrNull() }
    val summary = data.obj("summary")
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                StatCard("Records", int(summary, "total_records"), Icons.Outlined.Assignment, AppColors.Primary, Modifier.weight(1f))
                StatCard("Fines", money(summary, "total_fine"), Icons.Outlined.WarningAmber, AppColors.Danger, Modifier.weight(1f))
            }
        }
        if (rows.isEmpty()) {
            item { EmptyState("No applied fines", "No fines were found for the current session.") }
        }
        items(rows) { row ->
            RecordCard(
                title = row.firstNonBlank("student_name", "student"),
                subtitle = listOf(
                    row.firstNonBlank("class_name"),
                    row.firstNonBlank("fee_head_name", "fee_head"),
                    row.firstNonBlank("month"),
                ).filter { it.isNotBlank() }.joinToString(" · "),
                badge = money(row, "fine"),
                leading = row.firstNonBlank("admission_no"),
                onClick = {},
            )
        }
    }
}

private fun monthlyChart(data: JsonObject): List<Triple<String, Double, Double>> {
    return data.arr("monthly_collection").mapNotNull { element ->
        val row = element.asObjectOrNull() ?: return@mapNotNull null
        val label = row.firstNonBlank("month_bs", "year_bs")
        if (label.isBlank()) return@mapNotNull null
        Triple(label.takeLast(7), number(row, "total_amount"), number(row, "cash_amount"))
    }.reversed().takeLast(12)
}

private fun number(obj: JsonObject?, key: String): Double {
    if (obj == null) return 0.0
    val value = obj[key] as? JsonPrimitive ?: return 0.0
    return value.contentOrNull?.toDoubleOrNull() ?: 0.0
}

private fun int(obj: JsonObject?, key: String): String {
    if (obj == null) return "—"
    val value = obj[key] as? JsonPrimitive ?: return "0"
    return value.contentOrNull.orEmpty().ifBlank { "0" }
}

private fun money(obj: JsonObject?, key: String): String {
    if (obj == null) return "—"
    val value = obj[key] as? JsonPrimitive ?: return "—"
    return formatMoney(value.contentOrNull.orEmpty())
}

private fun percent(obj: JsonObject?): String {
    if (obj == null) return "—"
    val value = obj["percentage"] as? JsonPrimitive ?: return "—"
    return "${value.contentOrNull.orEmpty()}%"
}
