package np.schoolsoftware.erp.features.modules

import android.widget.Toast
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.NepaliDates
import np.schoolsoftware.erp.core.model.arr
import np.schoolsoftware.erp.core.model.appJson
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.extractLabel
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.AppSearchField
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.ErrorState
import np.schoolsoftware.erp.core.ui.FormField
import np.schoolsoftware.erp.core.ui.InlineNotice
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.SectionTitle
import np.schoolsoftware.erp.core.ui.SelectField
import np.schoolsoftware.erp.core.ui.rememberApiState

@Composable
fun ModuleCreateScreen(
    moduleId: String,
    onBack: () -> Unit,
    onSaved: (String) -> Unit,
) {
    val module = ModuleCatalog.byId(moduleId)
    if (module == null) {
        AppScaffold(title = "New record", onBack = onBack) { padding ->
            EmptyState("Unknown module", modifier = Modifier.padding(padding))
        }
        return
    }
    ModuleFormScreen(
        module = module,
        recordId = null,
        onBack = onBack,
        onSaved = onSaved,
    )
}

@Composable
fun ModuleEditScreen(
    moduleId: String,
    recordId: String,
    onBack: () -> Unit,
    onSaved: () -> Unit,
) {
    val module = ModuleCatalog.byId(moduleId)
    if (module == null) {
        AppScaffold(title = "Edit record", onBack = onBack) { padding ->
            EmptyState("Unknown module", modifier = Modifier.padding(padding))
        }
        return
    }
    ModuleFormScreen(
        module = module,
        recordId = recordId,
        onBack = onBack,
        onSaved = { onSaved() },
    )
}

@Composable
private fun ModuleFormScreen(
    module: ModuleSpec,
    recordId: String?,
    onBack: () -> Unit,
    onSaved: (String) -> Unit,
) {
    val app = LocalApp.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val editing = recordId != null

    if (!ModuleCatalog.canWrite(module.id, app.session.role)) {
        AppScaffold(title = "Not allowed", onBack = onBack) { padding ->
            EmptyState(
                title = "Not allowed",
                message = "Your role cannot write to this module.",
                modifier = Modifier.padding(padding),
            )
        }
        return
    }

    val optionsState = rememberApiState("options-${module.id}") {
        app.api.options(module.endpoint)
    }
    val recordState = if (editing) {
        rememberApiState("record-${module.id}-$recordId") {
            app.api.get(module.recordPath(recordId))
        }
    } else {
        null
    }

    var fields by remember(module.id) { mutableStateOf<List<ModuleField>>(emptyList()) }
    var values by remember(module.id, recordId) { mutableStateOf<Map<String, String>>(emptyMap()) }
    // The record as loaded from the server. On an edit only values that differ
    // from this snapshot are PATCHed back.
    var originalValues by remember(module.id, recordId) { mutableStateOf<Map<String, String>>(emptyMap()) }
    var initialized by remember(module.id, recordId) { mutableStateOf(false) }
    var currentYearFilled by remember(module.id) { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(optionsState.data, recordState?.data) {
        val record = recordState?.data?.asObjectOrNull()
        // Singleton endpoints (settings rows) answer OPTIONS without a
        // serializer body, so there is no field metadata to parse. Their GET
        // does return the row, and its keys/values are the form: derive the
        // field list from that instead of showing "cannot be edited".
        val parsed = parseModuleFields(optionsState.data ?: record ?: return@LaunchedEffect)
            .ifEmpty { record?.let { parseModuleFieldsFromRecord(it) }.orEmpty() }
        if (parsed.isNotEmpty() && (!initialized || record != null)) {
            fields = parsed
            values = initialFormValues(parsed, record)
            originalValues = values
            initialized = true

            // Auto-fill current academic year dates when creating a new record
            if (!currentYearFilled && module.id == "academic-years" && recordId == null) {
                try {
                    val response = app.api.get(
                        "students/academic-years/",
                        mapOf("page_size" to "50"),
                    )
                    val results = response.asObjectOrNull()?.arr("results").orEmpty()
                    val currentYear = results
                        .mapNotNull { it.asObjectOrNull() }
                        .firstOrNull { it.str("is_current") == "true" }
                        ?: results.firstOrNull()?.asObjectOrNull()
                    val startDate = currentYear?.str("start_date")
                    val endDate = currentYear?.str("end_date")
                    if (startDate?.isNotBlank() == true && endDate?.isNotBlank() == true) {
                        // Convert AD dates from API to BS for display in the form
                        values = values.toMutableMap().apply {
                            put("start_date", NepaliDates.display(startDate!!))
                            put("end_date", NepaliDates.display(endDate!!))
                        }
                    }
                } catch (_: Exception) {
                    // Silently fail - user can enter dates manually
                }
                currentYearFilled = true
            }
        }
    }

    fun save() {
        error = null
        saving = true
        scope.launch {
            try {
                val payload = buildRecordPayload(
                    fields = fields,
                    values = values,
                    // Students only: the student endpoint is the one whose old
                    // duplicate-name check fired on untouched fields, and its
                    // serializer treats a missing field as "leave it alone".
                    // Other modules' validators (e.g. Sections) still expect the
                    // full form, so they keep posting everything.
                    baseline = if (editing && module.id == "students") originalValues else null,
                )
                if (editing && payload.isEmpty()) {
                    error = null
                    Toast.makeText(context, "No changes to save.", Toast.LENGTH_SHORT).show()
                    return@launch
                }
                val result = if (editing) {
                    app.api.patch(
                        module.recordPath(recordId ?: ""),
                        payload,
                    )
                } else {
                    app.api.post(module.endpoint, payload)
                }
                val savedObject = result.asObjectOrNull()
                val id = savedObject?.get("id")?.toString()?.trim('"')
                    ?: savedObject?.get("uuid")?.toString()?.trim('"')
                    ?: recordId
                val savedId = id.orEmpty()
                error = null
                val message = if (editing) {
                    "${module.title} updated successfully."
                } else {
                    "${module.title} saved successfully."
                }
                Toast.makeText(context, message, Toast.LENGTH_SHORT).show()
                onSaved(savedId)
            } catch (t: Throwable) {
                error = t.message ?: "Could not save this record."
            } finally {
                saving = false
            }
        }
    }

    AppScaffold(
        title = if (editing) "Edit ${module.title}" else "New ${module.title}",
        subtitle = module.group.label,
        onBack = onBack,
        actions = {
            TextButton(onClick = { save() }, enabled = !saving && fields.isNotEmpty()) {
                Text(if (saving) "Saving…" else "Save")
            }
        },
    ) { padding ->
        when {
            optionsState.loading || (editing && recordState?.loading == true) ->
                LoadingState("Preparing form…", Modifier.padding(padding))

            optionsState.error != null ->
                ErrorState(optionsState.error.orEmpty(), onRetry = { optionsState.reload() })

            recordState?.error != null ->
                ErrorState(recordState.error.orEmpty(), onRetry = { recordState.reload() })

            fields.isEmpty() -> EmptyState(
                title = "This module cannot be edited",
                message = "The server did not return a writable form for this endpoint.",
                modifier = Modifier.padding(padding),
            )

            else -> LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 30.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    AppCard(contentPadding = PaddingValues(14.dp)) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(
                                Icons.Outlined.ErrorOutline,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                            )
                            Text(
                                text = if (editing) {
                                    "Update the fields below. Required fields are marked with *."
                                } else {
                                    "Fill in the form below. Required fields are marked with *."
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }

                val editable = fields.filter { !it.readOnly }
                if (editable.any { it.required }) {
                    item { SectionTitle("Required information") }
                    items(editable.filter { it.required }, key = { "req-${it.name}" }) { field ->
                        FieldEditor(
                            field = field,
                            value = values[field.name].orEmpty(),
                            onChange = { values = values + (field.name to it) },
                            moduleId = module.id,
                        )
                    }
                }
                val optional = editable.filterNot { it.required }
                if (optional.isNotEmpty()) {
                    item { SectionTitle("Additional information") }
                    items(optional, key = { "opt-${it.name}" }) { field ->
                        FieldEditor(
                            field = field,
                            value = values[field.name].orEmpty(),
                            onChange = { values = values + (field.name to it) },
                            moduleId = module.id,
                        )
                    }
                }

                item {
                    InlineNotice(error.orEmpty(), isError = true)
                    Button(
                        onClick = { save() },
                        enabled = !saving,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        if (saving) {
                            CircularProgressIndicator(
                                modifier = Modifier.padding(end = 10.dp),
                                color = MaterialTheme.colorScheme.onPrimary,
                                strokeWidth = 2.dp,
                            )
                        }
                        Text(if (saving) "Saving…" else if (editing) "Update record" else "Create record")
                    }
                }
            }
        }
    }
}

@Composable
private fun FieldEditor(
    field: ModuleField,
    value: String,
    onChange: (String) -> Unit,
    moduleId: String,
) {
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        when {
            field.isBoolean -> {
                AppCard(contentPadding = PaddingValues(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = field.label + if (field.required) " *" else "",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Medium,
                            )
                            if (field.helpText.isNotBlank()) {
                                Text(
                                    field.helpText,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                        Switch(
                            checked = value.equals("true", true) || value == "1",
                            onCheckedChange = { onChange(if (it) "true" else "false") },
                        )
                    }
                }
            }

            field.isChoice -> {
                val options = buildList {
                    if (!field.required) add("" to "— None —")
                    addAll(field.choices.map { it.value to it.label })
                }
                val selected = options.firstOrNull { it.first == value }
                SelectField(
                    label = field.label + if (field.required) " *" else "",
                    selectedLabel = selected?.second.orEmpty(),
                    options = options,
                    onSelected = { onChange(it.first) },
                    placeholder = "Select ${field.label.lowercase()}",
                )
                if (field.helpText.isNotBlank()) {
                    Text(
                        field.helpText,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            field.referenceEndpoint != null -> {
                ReferencePickerField(field, value, onChange)
            }

            else -> {
                val isDate = field.type == "date" || field.type == "datetime"
                val dateSuffix = if (isDate) " (BS)" else ""
                val requiredMark = if (field.required) " *" else ""
                FormField(
                    label = field.label + dateSuffix + requiredMark,
                    value = value,
                    onValueChange = onChange,
                    placeholder = when (field.type) {
                        "date" -> "YYYY-MM-DD (BS)"
                        "datetime" -> "YYYY-MM-DD (BS)"
                        "integer" -> "0"
                        "decimal", "number" -> "0.00"
                        else -> field.helpText
                    },
                    singleLine = !field.isMultiline,
                    minLines = if (field.isMultiline) 4 else 1,
                    keyboardType = when {
                        field.isNumber -> KeyboardType.Decimal
                        else -> KeyboardType.Text
                    },
                )
                if (isDate && value.isNotBlank()) {
                    val adValue = NepaliDates.toApiDate(value)
                    if (adValue.length == 10 && adValue != value.trim().take(10)) {
                        Text(
                            text = "AD: $adValue (saved automatically)",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                }
                if (field.helpText.isNotBlank() && !field.isMultiline) {
                    Text(
                        field.helpText,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
private fun ReferencePickerField(
    field: ModuleField,
    value: String,
    onChange: (String) -> Unit,
) {
    val app = LocalApp.current
    var open by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    var appliedQuery by remember { mutableStateOf("") }

    LaunchedEffect(query) {
        if (query == appliedQuery) return@LaunchedEffect
        delay(300)
        appliedQuery = query
    }

    val endpoint = field.referenceEndpoint ?: return
    val optionsState = rememberApiState(Triple(field.name, appliedQuery, open)) {
        if (!open) {
            emptyList()
        } else {
            app.api.getPage(endpoint, page = 1, pageSize = 100, search = appliedQuery).items
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Text(
            text = field.label + if (field.required) " *" else "",
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        OutlinedButton(
            onClick = { open = true },
            modifier = Modifier.fillMaxWidth(),
        ) {
            Icon(Icons.Outlined.Link, contentDescription = null, modifier = Modifier.padding(end = 8.dp))
            Text(
                text = if (value.isBlank()) "Choose ${field.label}" else "Selected #$value — change",
                modifier = Modifier.weight(1f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        if (field.helpText.isNotBlank()) {
            Text(
                field.helpText,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }

    if (open) {
        AlertDialog(
            onDismissRequest = { open = false },
            title = { Text("Select ${field.label}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    AppSearchField(
                        value = query,
                        onValueChange = { query = it },
                        placeholder = "Search…",
                    )
                    when {
                        optionsState.loading -> Row(
                            modifier = Modifier.fillMaxWidth().padding(18.dp),
                            horizontalArrangement = Arrangement.Center,
                        ) {
                            CircularProgressIndicator(strokeWidth = 2.dp)
                        }
                        optionsState.error != null -> Text(
                            optionsState.error.orEmpty(),
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall,
                        )
                        optionsState.data.isNullOrEmpty() -> Text(
                            "No matching records.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        else -> LazyColumn(modifier = Modifier.heightIn(max = 360.dp)) {
                            items(optionsState.data.orEmpty(), key = { it.toString().hashCode() }) { item ->
                                val id = item["id"]?.toString()?.trim('"').orEmpty()
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            onChange(id)
                                            open = false
                                        }
                                        .padding(vertical = 11.dp, horizontal = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Icon(
                                        Icons.Outlined.Check,
                                        contentDescription = null,
                                        tint = if (id == value) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            extractLabel(item),
                                            style = MaterialTheme.typography.bodyMedium,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                        Text(
                                            "ID $id",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {},
            dismissButton = {
                TextButton(onClick = { open = false }) { Text("Close") }
            },
        )
    }
}
