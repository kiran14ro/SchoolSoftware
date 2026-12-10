package np.schoolsoftware.erp.features.setup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.JsonObject
import np.schoolsoftware.erp.core.model.displayValue
import np.schoolsoftware.erp.core.model.extractId
import np.schoolsoftware.erp.core.model.firstNonBlank
import np.schoolsoftware.erp.core.model.titleCandidate

// ------------------------------------------------------------------
// Helpers shared by every Setup tab. Mirrors the web setup helpers:
// loading paged records, one lookup list per lookup endpoint, and
// the small row widget used in every CRUD list.
// ------------------------------------------------------------------

/** Load the first page of records for `path`. */
suspend fun loadRecords(
    api: np.schoolsoftware.erp.core.network.ApiClient,
    path: String,
    query: Map<String, String> = emptyMap(),
): List<JsonObject> {
    val page = api.getPage(path, page = 1, pageSize = 500, query = query)
    return page.items
}

/** One lookup list per lookup endpoint, keyed by endpoint path. */
suspend fun loadLookups(
    api: np.schoolsoftware.erp.core.network.ApiClient,
    endpoints: List<String>,
): Map<String, List<Pair<String, String>>> {
    return endpoints.associateWith { ep ->
        try {
            loadRecords(api, ep).map { it ->
                Pair(extractId(it), it.firstNonBlank("name", "title", "code")) }
        } catch (_: Exception) {
            emptyList()
        }
    }
}

/** A short, readable subtitle for a record, from the tab's subtitle keys. */
fun recordSubtitleFor(item: JsonObject, keys: List<String>): String {
    return keys.mapNotNull { key ->
        val value = item.displayValue(key)
        if (value.isNotBlank()) value else null
    }.joinToString(" · ")
}

/** A row for a CRUD record: icon, title, subtitle and edit/delete actions. */
@Composable
fun SetupCrudRow(
    item: JsonObject,
    subtitle: String,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(
            modifier = Modifier.size(40.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text("📄", fontSize = 18.sp)
        }
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            Text(
                item.titleCandidate().ifBlank { "Record" },
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (subtitle.isNotBlank()) {
                Text(
                    subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        IconButton(onClick = onEdit) {
            Icon(Icons.Outlined.Edit, contentDescription = "Edit")
        }
        IconButton(onClick = onDelete) {
            Icon(Icons.Outlined.Delete, contentDescription = "Delete")
        }
    }
}
