package np.schoolsoftware.erp.features.modules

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
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ChevronLeft
import androidx.compose.material.icons.outlined.ChevronRight
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonObject
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.displayValue
import np.schoolsoftware.erp.core.model.firstNonBlank
import np.schoolsoftware.erp.core.model.titleCandidate
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.AppSearchField
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.ErrorState
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.RecordCard
import np.schoolsoftware.erp.features.navigation.AppScreen

@Composable
fun ModuleListScreen(
    moduleId: String,
    onBack: () -> Unit,
    onOpenRecord: (String) -> Unit,
    onCreate: () -> Unit,
    onOpenScreen: (AppScreen) -> Unit,
) {
    val app = LocalApp.current
    val module = ModuleCatalog.byId(moduleId)
    if (module == null) {
        AppScaffold(title = "Module", onBack = onBack) { padding ->
            EmptyState(
                title = "Unknown module",
                message = "This module is not part of the current app catalog.",
                modifier = Modifier.padding(padding),
            )
        }
        return
    }

    // Settings modules hold a single row. They are loaded directly instead of
    // through the paged collection loader, which expects {count, results} and
    // would treat a bare object as an empty list.
    if (module.singleton) {
        SingletonModuleScreen(module, onBack, onOpenRecord)
        return
    }

    // Saveable so returning from a record (back) lands on the same search,
    // page and scroll position instead of resetting the list to the top.
    var search by rememberSaveable(module.id) { mutableStateOf("") }
    var appliedSearch by rememberSaveable(module.id) { mutableStateOf("") }
    var page by rememberSaveable(module.id) { mutableIntStateOf(1) }

    LaunchedEffect(search) {
        if (search == appliedSearch) return@LaunchedEffect
        delay(350)
        appliedSearch = search
        page = 1
    }

    val state = androidx.compose.runtime.remember(module.id, page, appliedSearch) {
        np.schoolsoftware.erp.core.ui.ApiState<np.schoolsoftware.erp.core.model.PageResult>()
    }
    LaunchedEffect(module.id, page, appliedSearch, state.reloadKey) {
        state.loading = true
        state.error = null
        try {
            state.data = app.api.getPage(
                path = module.endpoint,
                page = page,
                pageSize = module.pageSize,
                search = appliedSearch,
                query = module.query,
            )
        } catch (t: Throwable) {
            state.error = t.message ?: "Could not load this module."
        } finally {
            state.loading = false
        }
    }

    AppScaffold(
        title = module.title,
        subtitle = state.data?.let { "${it.count} record(s)" } ?: module.group.label,
        onBack = onBack,
        actions = {
            IconButton(onClick = { state.reload() }) {
                Icon(Icons.Outlined.Refresh, contentDescription = "Refresh")
            }
        },
        floatingActionButton = {
            if (module.canCreate && !module.readOnly &&
                ModuleCatalog.canWrite(module.id, app.session.role)
            ) {
                ExtendedFloatingActionButton(
                    onClick = onCreate,
                    icon = { Icon(Icons.Outlined.Add, contentDescription = null) },
                    text = { Text("New") },
                )
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Spacer(Modifier.height(4.dp))
            AppSearchField(
                value = search,
                onValueChange = { search = it },
                placeholder = "Search ${module.title.lowercase()}…",
            )
            Text(
                text = module.description.ifBlank { module.group.label },
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            when {
                state.loading -> LoadingState("Loading ${module.title.lowercase()}…")
                state.error != null -> ErrorState(state.error.orEmpty(), onRetry = { state.reload() })
                state.data?.items.isNullOrEmpty() -> EmptyState(
                    title = "No records yet",
                    message = if (module.readOnly) {
                        "Nothing has been recorded here yet."
                    } else {
                        "Add the first record with the New button."
                    },
                )
                else -> {
                    // The list scrolls itself: an outer verticalScroll would
                    // hand this LazyColumn infinite height and crash Compose.
                    LazyColumn(
                        modifier = Modifier.weight(1f).fillMaxWidth(),
                        state = rememberLazyListState(),
                        contentPadding = PaddingValues(bottom = 100.dp),
                        verticalArrangement = Arrangement.spacedBy(9.dp),
                    ) {
                        items(state.data?.items.orEmpty(), key = { item ->
                            item.firstNonBlank("id", "uuid", "pk", "name") + item.toString().hashCode()
                        }) { item ->
                            ModuleRecordRow(module, item) {
                                val id = item.firstNonBlank("id", "uuid", "pk")
                                if (id.isNotBlank()) onOpenRecord(id)
                            }
                        }
                        item {
                            PaginationBar(
                                page = page,
                                count = state.data?.count ?: 0,
                                pageSize = module.pageSize,
                                hasNext = !state.data?.next.isNullOrBlank(),
                                onPrevious = { if (page > 1) page -= 1 },
                                onNext = { page += 1 },
                            )
                        }
                    }
                }
            }
        }
    }
}

// Status / is_active values are not shown on the mobile pages - they are
// still present in the data (filters, defaults) but are not displayed.
private val STATUS_DISPLAY_KEYS = setOf("status", "status_display", "is_active")

@Composable
private fun ModuleRecordRow(module: ModuleSpec, item: JsonObject, onClick: () -> Unit) {
    // `titleCandidate` knows the per-module name keys (`member_name`,
    // `room_no`, `object_repr`, ...); the module catalog is the second
    // source of truth for modules that declare their own.  Only when a
    // record exposes no name at all does it fall back to an id - and then
    // the module's own title says which list you are looking at, instead of
    // the bare "Record #12" that used to appear on 27 screens.
    val title = module.titleKeys.firstNotNullOfOrNull { key ->
        item.displayValue(key).takeIf { it.isNotBlank() }
    } ?: item.titleCandidate().ifBlank {
        "${module.title} #${item.firstNonBlank("id", "uuid", "pk")}"
    }
    // Two students can share every name field, so the row also has to carry
    // what tells them apart - roll, father's name, admission number.
    val roll = item.displayValue("roll_no").toIntOrNull()
    val subtitleParts = module.subtitleKeys.mapNotNull { key ->
        item.displayValue(key).takeIf { it.isNotBlank() && key !in STATUS_DISPLAY_KEYS }
    }.plus(listOfNotNull(if (roll != null && roll > 0) "Roll $roll" else null))
    .distinct().take(5)
    // Status / is_active values are not displayed on the mobile pages.
    val badge = item.displayValue("payment_mode")
    val leading = when {
        item.firstNonBlank("admission_no").isNotBlank() -> item.firstNonBlank("admission_no")
        item.firstNonBlank("invoice_no").isNotBlank() -> item.firstNonBlank("invoice_no")
        item.firstNonBlank("payment_no").isNotBlank() -> item.firstNonBlank("payment_no")
        else -> title
    }
    RecordCard(
        title = title,
        subtitle = subtitleParts.joinToString(" · "),
        badge = badge,
        leading = leading,
        onClick = onClick,
    )
}

@Composable
private fun PaginationBar(
    page: Int,
    count: Int,
    pageSize: Int,
    hasNext: Boolean,
    onPrevious: () -> Unit,
    onNext: () -> Unit,
) {
    val totalPages = ((count + pageSize - 1) / pageSize).coerceAtLeast(1)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        OutlinedButton(onClick = onPrevious, enabled = page > 1) {
            Icon(Icons.Outlined.ChevronLeft, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(4.dp))
            Text("Prev")
        }
        Text(
            text = "Page $page of $totalPages · $count total",
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(horizontal = 8.dp),
        )
        OutlinedButton(onClick = onNext, enabled = hasNext) {
            Text("Next")
            Spacer(Modifier.width(4.dp))
            Icon(Icons.Outlined.ChevronRight, contentDescription = null, modifier = Modifier.size(18.dp))
        }
    }
}

@Composable
private fun SingletonModuleScreen(
    module: ModuleSpec,
    onBack: () -> Unit,
    onOpenRecord: (String) -> Unit,
) {
    val app = LocalApp.current
    var item by remember(module.id) { mutableStateOf<JsonObject?>(null) }
    var loading by remember(module.id) { mutableStateOf(true) }
    var error by remember(module.id) { mutableStateOf<String?>(null) }
    var reloadKey by remember(module.id) { mutableIntStateOf(0) }

    LaunchedEffect(module.id, reloadKey) {
        loading = true
        error = null
        try {
            item = app.api.get(module.endpoint, module.query).asObjectOrNull()
        } catch (t: Throwable) {
            error = t.message ?: "Could not load this module."
        } finally {
            loading = false
        }
    }

    AppScaffold(
        title = module.title,
        subtitle = module.group.label,
        onBack = onBack,
        actions = {
            IconButton(onClick = { reloadKey += 1 }) {
                Icon(Icons.Outlined.Refresh, contentDescription = "Refresh")
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Spacer(Modifier.height(4.dp))
            Text(
                text = module.description.ifBlank { module.group.label },
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            when {
                loading -> LoadingState("Loading ${module.title.lowercase()}…")
                error != null -> ErrorState(error.orEmpty(), onRetry = { reloadKey += 1 })
                item == null -> EmptyState(
                    title = "Nothing to show",
                    message = "The server did not return settings for this module.",
                )
                else -> {
                    val record = item!!
                    RecordCard(
                        title = record.titleCandidate(),
                        subtitle = "Tap to view and edit these settings",
                        leading = "⚙",
                        onClick = {
                            onOpenRecord(record.firstNonBlank("id", "uuid", "pk").ifBlank { "1" })
                        },
                    )
                }
            }
        }
    }
}
