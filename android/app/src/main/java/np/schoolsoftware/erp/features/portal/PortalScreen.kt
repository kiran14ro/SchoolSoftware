package np.schoolsoftware.erp.features.portal

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.asList
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.fieldEntries
import np.schoolsoftware.erp.core.model.firstNonBlank
import np.schoolsoftware.erp.core.model.formatMoney
import np.schoolsoftware.erp.core.model.humanizeKey
import np.schoolsoftware.erp.core.model.isDateLikeKey
import np.schoolsoftware.erp.core.model.NepaliDates
import np.schoolsoftware.erp.core.model.recordBadge
import np.schoolsoftware.erp.core.model.recordSubtitle
import np.schoolsoftware.erp.core.model.recordTitle
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.DetailGrid
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.ErrorState
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.SectionTitle
import np.schoolsoftware.erp.core.ui.StatusPill
import np.schoolsoftware.erp.core.ui.rememberApiState

private enum class PortalTab(val label: String, val endpoint: String) {
    OVERVIEW("Overview", ""),
    FEES("Fees", "portal/invoices/"),
    ATTENDANCE("Attendance", "portal/attendance/"),
    RESULTS("Results", "portal/exam-results/"),
    PROGRESS("Progress", "portal/progress/"),
    PAYMENTS("Payments", "portal/payments/"),
    LIBRARY("Library", "portal/library/"),
    TRANSPORT("Transport", "portal/transport/"),
    HOSTEL("Hostel", "portal/hostel/"),
}

@Composable
fun PortalScreen(onBack: (() -> Unit)?) {
    val app = LocalApp.current
    val role = app.session.role
    when (role) {
        "STUDENT", "PARENT" -> StudentPortalScreen(onBack)
        "TEACHER" -> GenericPortalScreen(
            title = "Teacher portal",
            subtitle = "Your dashboard",
            endpoint = "portal/teacher/dashboard/",
            onBack = onBack,
        )
        "STAFF" -> GenericPortalScreen(
            title = "Staff portal",
            subtitle = "Your dashboard",
            endpoint = "portal/staff/dashboard/",
            onBack = onBack,
        )
        "RECEPTIONIST" -> GenericPortalScreen(
            title = "Front desk",
            subtitle = "Admissions and collections",
            endpoint = "portal/receptionist/dashboard/",
            onBack = onBack,
        )
        else -> GenericPortalScreen(
            title = "Portal",
            subtitle = "Your workspace",
            endpoint = "auth/profile/",
            onBack = onBack,
        )
    }
}

@Composable
private fun StudentPortalScreen(onBack: (() -> Unit)?) {
    val app = LocalApp.current
    var tab by remember { mutableStateOf(PortalTab.OVERVIEW) }

    val dashboard = rememberApiState("portal-dashboard") {
        app.api.get("portal/dashboard/")
    }
    val section = if (tab == PortalTab.OVERVIEW) {
        null
    } else {
        rememberApiState(tab.endpoint) { app.api.get(tab.endpoint) }
    }

    AppScaffold(
        title = "Student portal",
        subtitle = app.session.displayName,
        onBack = onBack,
        actions = {
            IconButton(onClick = {
                dashboard.reload()
                section?.reload()
            }) {
                Icon(Icons.Outlined.Refresh, contentDescription = "Refresh")
            }
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 30.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(7.dp),
                ) {
                    PortalTab.entries.forEach { entry ->
                        FilterChip(
                            selected = tab == entry,
                            onClick = { tab = entry },
                            label = { Text(entry.label, style = MaterialTheme.typography.labelMedium) },
                        )
                    }
                }
            }

            if (tab == PortalTab.OVERVIEW) {
                when {
                    dashboard.loading -> item { LoadingState("Loading your dashboard…") }
                    dashboard.error != null -> item {
                        ErrorState(dashboard.error.orEmpty(), onRetry = { dashboard.reload() })
                    }
                    else -> {
                        val data = dashboard.data.asObjectOrNull()
                        val stats = data?.get("stats").asObjectOrNull()
                        val children = data?.get("children").asList().mapNotNull { it.asObjectOrNull() }
                        if (stats != null) {
                            item { PortalStats(stats) }
                        }
                        if (children.isNotEmpty()) {
                            item { SectionTitle("Children") }
                            items(children, key = { it.str("id") }) { child ->
                                ChildCard(child)
                            }
                        } else {
                            item {
                                EmptyState(
                                    title = "No student linked",
                                    message = "Ask the school office to link this account to a student.",
                                )
                            }
                        }
                        if (children.size > 1) {
                            item {
                                Text(
                                    text = "Fee, attendance and result tabs show the first child only. " +
                                        "Open the student module for full records.",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            } else {
                val state = section
                when {
                    state == null -> Unit
                    state.loading -> item { LoadingState("Loading ${tab.label.lowercase()}…") }
                    state.error != null -> item {
                        ErrorState(state.error.orEmpty(), onRetry = { state.reload() })
                    }
                    else -> {
                        val element = state.data
                        val list = element.asList()
                        if (list.isEmpty()) {
                            item {
                                EmptyState(
                                    title = "Nothing in ${tab.label.lowercase()}",
                                    message = "No records have been shared with the portal yet.",
                                )
                            }
                        } else {
                            items(list) { record ->
                                val obj = record.asObjectOrNull()
                                if (obj != null) PortalRecordCard(obj) else PortalScalarCard(record)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PortalStats(stats: JsonObject) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        stats.entries.chunked(2).forEach { row ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                row.forEach { (key, value) ->
                    val text = portalValueText(key, value)
                    AppCard(
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(13.dp),
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(
                                text = text,
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = humanizeKey(key),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
                if (row.size == 1) {
                    androidx.compose.foundation.layout.Spacer(Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun ChildCard(child: JsonObject) {
    val name = child.firstNonBlank("full_name", "first_name").ifBlank { "Student" }
    val className = child.firstNonBlank("current_class_name", "class_room_name")
    val section = child.str("section_name")
    val admission = child.str("admission_no")
    AppCard {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = name,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.weight(1f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                StatusPill(child.str("status").ifBlank { if (child.str("is_active") == "true") "Active" else "" })
            }
            Text(
                text = listOfNotNull(
                    className.takeIf { it.isNotBlank() },
                    section.takeIf { it.isNotBlank() },
                    admission.takeIf { it.isNotBlank() }?.let { "Adm $it" },
                ).joinToString(" · "),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            val guardian = child.firstNonBlank("father_name", "guardian_name", "mother_name")
            if (guardian.isNotBlank()) {
                Text(
                    text = "Guardian: $guardian",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun PortalRecordCard(record: JsonObject) {
    val title = record.recordTitle()
    val subtitle = record.recordSubtitle()
    val badge = record.recordBadge()
    val details = portalDetails(record)
    AppCard {
        Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (subtitle.isNotBlank() && subtitle != title) {
                        Text(
                            text = subtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                if (badge.isNotBlank()) StatusPill(badge)
            }
            if (details.isNotEmpty()) {
                DetailGrid(details)
            }
        }
    }
}

@Composable
private fun PortalScalarCard(element: JsonElement) {
    val text = when (element) {
        is JsonPrimitive -> element.content
        else -> element.toString()
    }
    if (text.isBlank()) return
    AppCard {
        Text(text = text, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun GenericPortalScreen(
    title: String,
    subtitle: String,
    endpoint: String,
    onBack: (() -> Unit)?,
) {
    val app = LocalApp.current
    val state = rememberApiState(endpoint) { app.api.get(endpoint) }

    AppScaffold(
        title = title,
        subtitle = subtitle,
        onBack = onBack,
        actions = {
            IconButton(onClick = { state.reload() }) {
                Icon(Icons.Outlined.Refresh, contentDescription = "Refresh")
            }
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 30.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            when {
                state.loading -> item { LoadingState("Loading dashboard…") }
                state.error != null -> item {
                    ErrorState(state.error.orEmpty(), onRetry = { state.reload() })
                }
                else -> {
                    val data = state.data.asObjectOrNull()
                    if (data == null) {
                        item { PortalScalarCard(state.data ?: JsonPrimitive("")) }
                    } else {
                        val scalars = portalDetails(data)
                        if (scalars.isNotEmpty()) {
                            item {
                                AppCard { DetailGrid(scalars) }
                            }
                        }
                        data.entries.forEach { (key, value) ->
                            when (value) {
                                is JsonArray -> {
                                    val rows = value.mapNotNull { it.asObjectOrNull() }
                                    if (rows.isNotEmpty()) {
                                        item { SectionTitle(humanizeKey(key)) }
                                        items(rows) { row -> PortalRecordCard(row) }
                                    }
                                }
                                is JsonObject -> {
                                    val nested = portalDetails(value)
                                    if (nested.isNotEmpty()) {
                                        item { SectionTitle(humanizeKey(key)) }
                                        item { AppCard { DetailGrid(nested) } }
                                    }
                                }
                                else -> Unit
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun portalDetails(record: JsonObject): List<Pair<String, String>> =
    record.fieldEntries()
        .mapNotNull { (key, value) ->
            val text = when (value) {
                is JsonPrimitive -> value.content
                is JsonArray -> value.joinToString(", ") { item ->
                    if (item is JsonObject) item.firstNonBlank("name", "label", "title", "full_name")
                    else item.toString().trim('"')
                }
                is JsonObject -> value.firstNonBlank("name", "label", "title", "full_name")
                else -> ""
            }.trim()
            if (key == "photo" || key == "profile_pic" || text.isBlank()) null
            else key to if (isDateLikeKey(key)) NepaliDates.display(text) else text
        }
        .take(12)

private fun portalValueText(key: String, value: JsonElement): String {
    val raw = when (value) {
        is JsonPrimitive -> value.content
        is JsonArray -> value.joinToString(", ") { it.toString().trim('"') }
        else -> value.toString()
    }
    val lower = key.lowercase()
    if (isDateLikeKey(key)) return NepaliDates.display(raw)
    if (raw.toDoubleOrNull() != null && (lower.contains("fee") || lower.contains("payment") ||
            lower.contains("amount") || lower.contains("balance"))
    ) {
        return formatMoney(raw)
    }
    return raw
}
