package np.schoolsoftware.erp.features.setup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.arr
import np.schoolsoftware.erp.core.model.bool
import np.schoolsoftware.erp.core.model.extractId
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.ErrorState
import np.schoolsoftware.erp.core.ui.FormField
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.SelectField
import np.schoolsoftware.erp.core.ui.SetupCrudRow

// ------------------------------------------------------------------
// Data-backed setup tabs: Academic Session timeline, the generic CRUD
// tabs (class, section, subject, exam type, grade, division, fee
// head, discount, fine, departments, ...), Class Subject mapping,
// Subject Selection, certificates and HR settings.
// ------------------------------------------------------------------

// ======================== ACADEMIC SESSION ========================

@Composable
fun SessionTab() {
    val app = LocalApp.current.api
    var years by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var search by remember { mutableStateOf("") }
    var showForm by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf<JsonObject?>(null) }
    var formName by remember { mutableStateOf("") }
    var formStart by remember { mutableStateOf("") }
    var formEnd by remember { mutableStateOf("") }
    var deleteTarget by remember { mutableStateOf<JsonObject?>(null) }

    LaunchedEffect(Unit) {
        try {
            years = loadRecords(app, "students/academic-years/")
        } catch (t: Throwable) {
            error = t.message ?: "Could not load sessions"
        } finally {
            loading = false
        }
    }

    val sorted = remember(years) {
        years.sortedWith(compareByDescending<JsonObject> { it.bool("is_current") }.thenBy { it.str("name") })
    }
    val visible = sorted.filter { y ->
        val q = search.trim().lowercase()
        if (q.isBlank()) return@filter true
        y.str("name").lowercase().contains(q) || y.str("fiscal_year").lowercase().contains(q)
    }

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        if (loading) {
            LoadingState("Loading sessions…")
        } else if (error != null) {
            ErrorState(error.orEmpty(), onRetry = {
                loading = true
                try {
                    years = loadRecords(app, "students/academic-years/")
                } catch (t: Throwable) {
                    error = t.message ?: "Could not load sessions"
                } finally {
                    loading = false
                }
            })
        } else if (visible.isEmpty()) {
            EmptyState(
                title = if (search.isNotBlank()) "No sessions match" else "No sessions yet",
                message = if (search.isNotBlank()) "Try a different search." else "Academic sessions organize your school year.",
            )
        } else {
            visible.forEach { y ->
                SessionRow(
                    year = y,
                    onEdit = {
                        editing = y
                        formName = y.str("name")
                        formStart = y.str("start_date_bs")
                        formEnd = y.str("end_date_bs")
                        showForm = true
                    },
                    onDelete = { deleteTarget = y },
                    onSetActive = {
                        try {
                            app.api.patch(
                                "students/academic-years/" + y.extractId() + "/",
                                buildJsonObject {
                                    put("is_current", JsonPrimitive(true))
                                },
                            )
                            try {
                                years = loadRecords(app, "students/academic-years/")
                            } catch (_: Exception) {}
                        } catch (_: Exception) {}
                    },
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Button(onClick = {
                editing = null
                formName = ""
                formStart = ""
                formEnd = ""
                showForm = true
            }) {
                Text("✨ Add Session")
            }
            Button(
                onClick = {
                    try {
                        years = loadRecords(app, "students/academic-years/")
                    } catch (_: Exception) {}
                },
            ) {
                Text("↻ Refresh")
            }
        }

        if (showForm) {
            SessionForm(
                editing = editing,
                onDismiss = { showForm = false; editing = null },
                onSubmit = {
                    val payload = buildJsonObject {
                        put("name", JsonPrimitive(formName.trim()))
                        put("start_date_bs", JsonPrimitive(formStart.replace("/", "-")))
                        put("end_date_bs", JsonPrimitive(formEnd.replace("/", "-")))
                    }
                    try {
                        if (editing != null) {
                            app.api.patch("students/academic-years/" + editing!!.extractId() + "/", payload)
                        } else {
                            app.api.post("students/academic-years/", payload)
                        }
                        showForm = false
                        editing = null
                        try {
                            years = loadRecords(app, "students/academic-years/")
                        } catch (_: Exception) {}
                    } catch (_: Exception) {}
                },
            )
        }

        if (deleteTarget != null) {
            AlertDialog(
                onDismissRequest = { deleteTarget = null },
                title = { Text("Delete session?") },
                text = { Text("This cannot be undone.") },
                confirmButton = {
                    TextButton(onClick = {
                        try {
                            app.api.delete("students/academic-years/" + deleteTarget!!.extractId() + "/")
                        } catch (_: Exception) {}
                        deleteTarget = null
                        try {
                            years = loadRecords(app, "students/academic-years/")
                        } catch (_: Exception) {}
                    }) { Text("Delete") }
                },
                dismissButton = {
                    TextButton(onClick = { deleteTarget = null }) { Text("Cancel") }
                },
            )
        }
    }
}

@Composable
private fun SessionRow(
    year: JsonObject,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    onSetActive: () -> Unit,
) {
    val isCurrent = year.bool("is_current")
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier
                .padding(horizontal = 6.dp)
                .size(44.dp)
                .clipMarker(),
            contentAlignment = Alignment.Center,
        ) {
            Text(if (isCurrent) "👑" else "📅", fontSize = 20.sp)
        }
        Column(modifier = Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    year.str("name"),
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (isCurrent) {
                    Text("👑", fontSize = 12.sp)
                }
            }
            Text(
                "BS CALENDAR  " + year.str("start_date_bs") + " — " + year.str("end_date_bs"),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                "AD CALENDAR  " + year.str("start_date") + " — " + year.str("end_date"),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (isCurrent) {
                Text(
                    "✓ Currently running session — every page uses this",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
        }
        Column(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            if (!isCurrent) {
                Button(onClick = onSetActive) {
                    Text("✓ Set as Active")
                }
            }
            TextButton(onClick = onEdit) {
                Text("Edit")
            }
            TextButton(onClick = onDelete) {
                Text("Delete")
            }
        }
    }
}

@Composable
private fun SessionForm(
    editing: JsonObject?,
    onDismiss: () -> Unit,
    onSubmit: (String, String, String) -> Unit,
) {
    var name by remember { mutableStateOf(editing?.str("name") ?: "") }
    var start by remember { mutableStateOf(editing?.str("start_date_bs") ?: "") }
    var end by remember { mutableStateOf(editing?.str("end_date_bs") ?: "") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (editing != null) "Edit Session" else "New Academic Session") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                FormField(label = "Session Name", value = name, onValueChange = { name = it }, placeholder = "e.g. 2083/2084", singleLine = true)
                FormField(label = "Start Date (BS)", value = start, onValueChange = { start = it }, placeholder = "2083-01-02", singleLine = true)
                FormField(label = "End Date (BS)", value = end, onValueChange = { end = it }, placeholder = "2084-01-01", singleLine = true)
            }
        },
        confirmButton = {
            TextButton(onClick = {
                if (name.isBlank()) return@TextButton
                onSubmit(name, start, end)
            }) { Text("Cancel") }
        },
        dismissButton = {
            TextButton(onClick = {
                if (name.isBlank()) return@TextButton
                onSubmit(name, start, end)
            }) { Text("Save") }
        },
    )
}
