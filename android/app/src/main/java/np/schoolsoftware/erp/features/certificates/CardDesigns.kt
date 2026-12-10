package np.schoolsoftware.erp.features.certificates

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.unit.dp
import kotlinx.serialization.json.JsonObject
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.arr
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.displayValue
import np.schoolsoftware.erp.core.model.firstNonBlank
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.AppSearchField
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.RecordCard

/**
 * The web /setup "ID Card" and "Report Card" tabs are client-side document
 * designers (they print via an HTML iframe in the browser). On mobile there
 * is no web view, so these screens reproduce the selection lists and the
 * preview of the generated document from live backend data.
 */

@Composable
fun IdCardDesignScreen(onBack: () -> Unit) {
    var search by remember { mutableStateOf("") }
    var students by remember { mutableStateOf<List<JsonObject>?>(null) }
    var selected by remember { mutableStateOf<JsonObject?>(null) }
    val app = LocalApp.current

    LaunchedEffect(Unit) {
        val response = app.api.get("students/", mapOf("page_size" to "500"))
        students = response.asObjectOrNull()?.arr("results")?.filterIsInstance<JsonObject>()
    }

    AppScaffold(title = "Student ID Card", onBack = onBack) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            AppSearchField(value = search, onValueChange = { search = it }, placeholder = "Search students…")
            if (selected != null) {
                IdCardPreview(student = selected!!, onBack = onBack)
            } else if (students == null) {
                LoadingState("Loading students…")
            } else {
                val list = students.orEmpty().filter { it.displayValue("full_name").contains(search, ignoreCase = true) || it.displayValue("admission_no").contains(search, ignoreCase = true) }
                if (list.isEmpty()) {
                    EmptyState(title = "No students found", message = "There are no students to show.")
                } else {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                        items(list, key = { it.firstNonBlank("id") }) { item ->
                            RecordCard(
                                title = item.displayValue("full_name"),
                                subtitle = item.firstNonBlank("admission_no", "roll_no", "class_room_name"),
                                leading = item.firstNonBlank("admission_no"),
                                onClick = { selected = item },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun IdCardPreview(student: JsonObject, onBack: () -> Unit) {
    AppScaffold(title = "ID Card", onBack = onBack) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp),
                contentAlignment = Alignment.Center,
            ) {
                Column(
                    modifier = Modifier
                        .size(280.dp, 176.dp)
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text("🎓", style = MaterialTheme.typography.headlineMedium)
                    Text(student.displayValue("full_name").ifBlank { "Student" }, style = MaterialTheme.typography.titleLarge)
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("ADM: ${student.displayValue("admission_no")}")
                        Text("Class: ${student.displayValue("current_class")}")
                    }
                    Text("Section: ${student.displayValue("section_name")}")
                }
            }
            TextButton(onClick = onBack) { Text("Back") }
        }
    }
}

@Composable
fun ReportCardDesignScreen(onBack: () -> Unit) {
    var search by remember { mutableStateOf("") }
    var students by remember { mutableStateOf<List<JsonObject>?>(null) }
    var selected by remember { mutableStateOf<JsonObject?>(null) }
    val app = LocalApp.current

    LaunchedEffect(Unit) {
        val response = app.api.get("students/", mapOf("page_size" to "500"))
        students = response.asObjectOrNull()?.arr("results")?.filterIsInstance<JsonObject>()
    }

    AppScaffold(title = "Report Card", onBack = onBack) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            AppSearchField(value = search, onValueChange = { search = it }, placeholder = "Search students…")
            if (selected != null) {
                ReportCardPreview(student = selected!!, onBack = onBack)
            } else if (students == null) {
                LoadingState("Loading students…")
            } else {
                val list = students.orEmpty().filter { it.displayValue("full_name").contains(search, ignoreCase = true) || it.displayValue("admission_no").contains(search, ignoreCase = true) }
                if (list.isEmpty()) {
                    EmptyState(title = "No students found", message = "There are no students to show.")
                } else {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                        items(list, key = { it.firstNonBlank("id") }) { item ->
                            RecordCard(
                                title = item.displayValue("full_name"),
                                subtitle = item.firstNonBlank("admission_no", "roll_no", "class_room_name"),
                                leading = item.firstNonBlank("admission_no"),
                                onClick = { selected = item },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReportCardPreview(student: JsonObject, onBack: () -> Unit) {
    AppScaffold(title = "Report Card", onBack = onBack) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp),
                contentAlignment = Alignment.Center,
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(16.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text("📊", style = MaterialTheme.typography.headlineMedium)
                    Text(student.displayValue("full_name").ifBlank { "Student" }, style = MaterialTheme.typography.titleLarge)
                    Text("Class: ${student.displayValue("current_class")} · Section: ${student.displayValue("section_name")}")
                    Text("Admission: ${student.displayValue("admission_no")}")
                }
            }
            TextButton(onClick = onBack) { Text("Back") }
        }
    }
}
