package np.schoolsoftware.erp.features.modules

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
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
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.displayValue
import np.schoolsoftware.erp.core.model.extractLabel
import np.schoolsoftware.erp.core.model.fieldEntries
import np.schoolsoftware.erp.core.model.firstNonBlank
import np.schoolsoftware.erp.core.model.formatMoney
import np.schoolsoftware.erp.core.model.humanizeKey
import np.schoolsoftware.erp.core.model.isDateLikeKey
import np.schoolsoftware.erp.core.model.NepaliDates
import np.schoolsoftware.erp.core.model.prettyJson
import np.schoolsoftware.erp.core.model.recordBadge
import np.schoolsoftware.erp.core.model.recordSubtitle
import np.schoolsoftware.erp.core.model.recordTitle
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.DetailGrid
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.ErrorState
import np.schoolsoftware.erp.core.ui.GradientHero
import np.schoolsoftware.erp.core.ui.InfoRow
import np.schoolsoftware.erp.core.ui.InlineNotice
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.SectionTitle
import np.schoolsoftware.erp.core.ui.StatusPill
import np.schoolsoftware.erp.core.ui.rememberApiState

@Composable
fun ModuleDetailScreen(
    moduleId: String,
    recordId: String,
    onBack: () -> Unit,
    onEdit: () -> Unit,
    onDeleted: () -> Unit,
    onOpenRelated: (String, String) -> Unit,
) {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()
    val module = ModuleCatalog.byId(moduleId)
    if (module == null) {
        AppScaffold(title = "Record", onBack = onBack) { padding ->
            EmptyState("Unknown module", modifier = Modifier.padding(padding))
        }
        return
    }

    val canWrite = ModuleCatalog.canWrite(module.id, app.session.role)

    val detailPath = module.recordPath(recordId)
    val state = rememberApiState("detail-${module.id}-$recordId") {
        app.api.get(detailPath)
    }
    var confirmDelete by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var deleteError by remember { mutableStateOf<String?>(null) }

    fun delete() {
        deleting = true
        deleteError = null
        scope.launch {
            try {
                app.api.delete(detailPath)
                confirmDelete = false
                onDeleted()
            } catch (t: Throwable) {
                deleteError = t.message ?: "Could not delete this record."
            } finally {
                deleting = false
            }
        }
    }

    val record = state.data?.asObjectOrNull()

    AppScaffold(
        title = module.title,
        subtitle = record?.recordTitle() ?: "Record #$recordId",
        onBack = onBack,
        actions = {
            if (record != null && module.canEdit && !module.readOnly && canWrite) {
                IconButton(onClick = onEdit) {
                    Icon(Icons.Outlined.Edit, contentDescription = "Edit")
                }
            }
            if (record != null && module.canDelete && !module.readOnly && !module.singleton && canWrite) {
                IconButton(onClick = { confirmDelete = true }) {
                    Icon(Icons.Outlined.Delete, contentDescription = "Delete")
                }
            }
            IconButton(onClick = { state.reload() }) {
                Icon(Icons.Outlined.Refresh, contentDescription = "Refresh")
            }
        },
    ) { padding ->
        when {
            state.loading -> LoadingState("Loading record…", Modifier.padding(padding))
            state.error != null -> ErrorState(state.error.orEmpty(), onRetry = { state.reload() })
            record == null -> EmptyState(
                title = "Record not found",
                message = "It may have been deleted or you may not have access.",
                modifier = Modifier.padding(padding),
            )
            else -> {
                val arrays = record.entries.filter { it.value is JsonArray && (it.value as JsonArray).isNotEmpty() }
                val scalarEntries = record.fieldEntries().filter { it.second !is JsonArray && it.second !is JsonObject }
                val objectEntries = record.fieldEntries().filter { it.second is JsonObject }

                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(padding),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 32.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    item {
                        GradientHero {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                androidx.compose.foundation.layout.Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Text(
                                        text = record.recordTitle(),
                                        style = MaterialTheme.typography.titleLarge,
                                        color = androidx.compose.ui.graphics.Color.White,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    val subtitle = record.recordSubtitle()
                                    if (subtitle.isNotBlank()) {
                                        Text(
                                            text = subtitle,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = androidx.compose.ui.graphics.Color.White.copy(alpha = 0.8f),
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }
                                val badge = record.recordBadge()
                                if (badge.isNotBlank()) StatusPill(badge)
                            }
                        }
                    }

                    if (scalarEntries.isNotEmpty()) {
                        item { SectionTitle("Details") }
                        item {
                            AppCard {
                                DetailGrid(
                                    entries = scalarEntries.map { (key, value) ->
                                        val raw = displayValueOf(key, value)
                                        val display = if (key.contains("amount") || key.contains("balance") ||
                                            key.contains("fee") || key.contains("salary") ||
                                            key.contains("paid") || key.contains("due") ||
                                            key.contains("price") || key.contains("cost")
                                        ) {
                                            val numeric = raw.toDoubleOrNull()
                                            if (numeric != null) formatMoney(numeric) else raw
                                        } else {
                                            raw
                                        }
                                        humanizeKey(key) to display
                                    },
                                )
                            }
                        }
                    }

                    val related = relatedRecord(module.id, record)
                    if (related != null) {
                        item {
                            OutlinedButton(
                                onClick = { onOpenRelated(related.first, related.second) },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Icon(Icons.Outlined.Link, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.size(8.dp))
                                Text("Open ${related.first.replaceFirstChar { it.uppercase() }} record")
                            }
                        }
                    }

                    if (objectEntries.isNotEmpty()) {
                        item { SectionTitle("Linked data") }
                        objectEntries.take(3).forEach { (key, value) ->
                            item(key = "object-$key") {
                                AppCard {
                                    Text(
                                        humanizeKey(key),
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                    Spacer(Modifier.height(6.dp))
                                    Text(
                                        value.prettyJson(),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                    }

                    arrays.forEach { (key, value) ->
                        val array = value as JsonArray
                        item(key = "array-$key") {
                            SectionTitle("${humanizeKey(key)} (${array.size})")
                        }
                        array.take(12).forEachIndexed { index, element ->
                            val obj = element.asObjectOrNull()
                            item(key = "array-$key-$index") {
                                if (obj != null) {
                                    NestedRecordCard(obj)
                                } else {
                                    AppCard {
                                        Text(
                                            element.toString().trim('"'),
                                            style = MaterialTheme.typography.bodySmall,
                                        )
                                    }
                                }
                            }
                        }
                    }

                    item {
                        InlineNotice(deleteError.orEmpty(), isError = true)
                    }
                }
            }
        }
    }

    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { if (!deleting) confirmDelete = false },
            title = { Text("Delete ${module.title.lowercase()} record?") },
            text = { Text("This action cannot be undone. The server may reject deletion if this record is still in use.") },
            confirmButton = {
                TextButton(onClick = { delete() }, enabled = !deleting) {
                    Text(if (deleting) "Deleting…" else "Delete", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDelete = false }, enabled = !deleting) {
                    Text("Cancel")
                }
            },
        )
    }
}

@Composable
private fun NestedRecordCard(record: JsonObject) {
    AppCard(contentPadding = PaddingValues(13.dp)) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            androidx.compose.foundation.layout.Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(3.dp),
            ) {
                Text(
                    extractLabel(record),
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                val subtitle = record.recordSubtitle()
                if (subtitle.isNotBlank()) {
                    Text(
                        subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            val badge = record.recordBadge()
            if (badge.isNotBlank()) StatusPill(badge)
        }
        val fields = record.fieldEntries()
            .filter { (_, value) -> value is JsonPrimitive }
            .take(5)
        if (fields.isNotEmpty()) {
            Spacer(Modifier.height(8.dp))
            fields.forEach { (key, value) ->
                InfoRow(humanizeKey(key), displayValueOf(key, value))
            }
        }
    }
}

private fun displayValueOf(key: String, value: kotlinx.serialization.json.JsonElement): String {
    if (isDateLikeKey(key)) {
        val raw = if (value is JsonPrimitive) value.contentOrNull.orEmpty() else ""
        return NepaliDates.display(raw)
    }
    return when (value) {
        is JsonPrimitive -> value.contentOrNull.orEmpty()
        else -> value.toString()
    }
}

private fun relatedRecord(moduleId: String, record: JsonObject): Pair<String, String>? {
    val candidates = listOf(
        "student" to "students",
        "employee" to "hr/employees",
        "book" to "library/books",
        "member" to "library/members",
        "vehicle" to "transport/vehicles",
    )
    for ((field, target) in candidates) {
        if (target == moduleId) continue
        val element = record[field] ?: continue
        val id = when (element) {
            is JsonPrimitive -> element.contentOrNull.orEmpty()
            else -> element.asObjectOrNull()?.firstNonBlank("id") ?: ""
        }
        if (id.isNotBlank() && id.toLongOrNull() != null) return target to id
    }
    return null
}
