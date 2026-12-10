package np.schoolsoftware.erp.features.homework

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.PhotoLibrary
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import coil3.compose.AsyncImage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.asList
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.bool
import np.schoolsoftware.erp.core.model.int
import np.schoolsoftware.erp.core.model.obj
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppColors
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.ErrorState
import np.schoolsoftware.erp.core.ui.FormField
import np.schoolsoftware.erp.core.ui.InlineNotice
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.SectionTitle
import np.schoolsoftware.erp.core.ui.SelectField
import np.schoolsoftware.erp.features.common.LookupOption
import np.schoolsoftware.erp.features.common.classRoomOptions
import np.schoolsoftware.erp.features.common.sectionOptions
import np.schoolsoftware.erp.features.navigation.RoleAccess
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * Homework, both sides of the desk.
 *
 * Staff pick a class (and optionally one section), write the task, and may
 * attach a photo of it - camera or gallery. Creating it is what notifies the
 * class: the server fans a Notification out to every matching pupil, so no
 * second "send" step exists.
 *
 * A pupil sees only their own class's tasks (decided by the server from the
 * login, not by anything on screen), hands a photo in the same way, and gets
 * the teacher's review back on the card. Parents watch the same list without
 * the hand-in button.
 */
@Composable
fun HomeworkScreen(onBack: () -> Unit) {
    val role = LocalApp.current.session.role
    when {
        RoleAccess.canManageHomework(role) -> StaffHomeworkView(onBack = onBack)
        RoleAccess.canSubmitHomework(role) -> PortalHomeworkView(onBack = onBack, canSubmit = true)
        else -> PortalHomeworkView(onBack = onBack, canSubmit = false)
    }
}

/* ------------------------------------------------------------ photo utils */

private const val MAX_PHOTO_DIM = 1600

/**
 * Decode a photo at a fraction of its size and re-encode as JPEG. A phone
 * camera hands over 12MP files; uploading those over mobile data is slow and
 * the server only ever displays them at a few hundred pixels.
 */
private fun compressPhoto(open: () -> java.io.InputStream?): ByteArray? = try {
    val bounds = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open()?.use { android.graphics.BitmapFactory.decodeStream(it, null, bounds) }
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
        null
    } else {
        var sample = 1
        while (bounds.outWidth / (sample * 2) >= MAX_PHOTO_DIM &&
            bounds.outHeight / (sample * 2) >= MAX_PHOTO_DIM
        ) {
            sample *= 2
        }
        val decoded = open()?.use {
            android.graphics.BitmapFactory.decodeStream(
                it, null,
                android.graphics.BitmapFactory.Options().apply { inSampleSize = sample },
            )
        }
        if (decoded == null) {
            null
        } else {
            val out = ByteArrayOutputStream()
            decoded.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, out)
            decoded.recycle()
            out.toByteArray()
        }
    }
} catch (_: Throwable) {
    null
}

private fun today(offsetDays: Int = 0): String {
    val cal = Calendar.getInstance()
    cal.add(Calendar.DAY_OF_YEAR, offsetDays)
    return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(cal.time)
}

private fun prettyDate(iso: String): String {
    if (iso.isBlank()) return ""
    return try {
        SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(iso)?.let {
            SimpleDateFormat("MMM d, yyyy", Locale.US).format(it)
        } ?: iso
    } catch (_: Throwable) {
        iso
    }
}

/* --------------------------------------------------------------- badges */

@Composable
private fun Badge(text: String, color: Color) {
    Surface(color = color, shape = RoundedCornerShape(999.dp)) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            color = Color.White,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
        )
    }
}

/* ------------------------------------------------------- notifications */

/**
 * The in-app notification feed: what the server pushed when homework was set
 * (pupil) or handed in (teacher). Shown only while unread ones exist.
 */
@Composable
private fun NotificationsCard(onChanged: () -> Unit = {}) {
    val app = LocalApp.current
    var notices by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(reload) {
        loading = true
        error = null
        try {
            notices = app.api
                .getPage(
                    "notification/notifications/",
                    pageSize = 20,
                    query = mapOf("is_read" to "false"),
                )
                .items
                .mapNotNull { it.asObjectOrNull() }
        } catch (t: Throwable) {
            error = t.message
        } finally {
            loading = false
        }
    }

    if (loading) return
    if (notices.isEmpty() && error == null) return

    AppCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SectionTitle(
                title = "Notifications",
                action = if (notices.isEmpty()) null else "Mark all read",
                onAction = if (notices.isEmpty()) {
                    null
                } else {
                    {
                        scope.launch {
                            try {
                                app.api.post(
                                    "notification/notifications/mark_all_read/",
                                    buildJsonObject {},
                                )
                                reload += 1
                                onChanged()
                            } catch (t: Throwable) {
                                error = t.message
                            }
                        }
                    }
                },
            )
            error?.let { InlineNotice(it, isError = true) }
            notices.take(5).forEach { notice ->
                val id = notice.str("id")
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            text = notice.str("title"),
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            text = notice.str("message"),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 3,
                        )
                    }
                    Spacer(Modifier.width(8.dp))
                    TextButton(
                        onClick = {
                            scope.launch {
                                try {
                                    app.api.post(
                                        "notification/notifications/$id/mark_read/",
                                        buildJsonObject {},
                                    )
                                    notices = notices.filterNot { it.str("id") == id }
                                    onChanged()
                                } catch (t: Throwable) {
                                    error = t.message
                                }
                            }
                        },
                    ) {
                        Text("Read")
                    }
                }
            }
        }
    }
}

/* ------------------------------------------------------------ staff side */

@Composable
private fun StaffHomeworkView(onBack: () -> Unit) {
    val app = LocalApp.current

    var classes by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var classRoom by remember { mutableStateOf<LookupOption?>(null) }
    var sections by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var section by remember { mutableStateOf<LookupOption?>(null) }

    var rows by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableIntStateOf(0) }

    var showingCreate by remember { mutableStateOf(false) }
    var selectedId by remember { mutableStateOf<String?>(null) }

    // System back closes the open create form or detail first; only the
    // plain list step leaves the homework screen.
    BackHandler(enabled = showingCreate || selectedId != null) {
        if (showingCreate) showingCreate = false else selectedId = null
    }

    LaunchedEffect(Unit) {
        loading = true
        loadError = null
        try {
            classes = app.api.classRoomOptions()
            classRoom = classes.firstOrNull()
        } catch (t: Throwable) {
            loadError = t.message ?: "Could not load classes."
        } finally {
            loading = false
        }
    }

    LaunchedEffect(classRoom?.id) {
        sections = emptyList()
        section = null
        val classId = classRoom?.id ?: return@LaunchedEffect
        sections = try {
            app.api.sectionOptions(classId)
        } catch (_: Throwable) {
            emptyList()
        }
    }

    LaunchedEffect(classRoom?.id, section?.id, reload) {
        val query = buildMap {
            classRoom?.id?.let { put("class_room", it) }
            section?.id?.let { put("section", it) }
        }
        try {
            rows = app.api
                .get("homework/homeworks/", query)
                .asList()
                .mapNotNull { it.asObjectOrNull() }
            loadError = null
        } catch (t: Throwable) {
            loadError = t.message ?: "Could not load homework."
        }
    }

    AppScaffold(
        title = "Homework",
        subtitle = "Set tasks and collect hand-ins",
        onBack = onBack,
        floatingActionButton = {
            if (selectedId == null && !showingCreate) {
                FloatingActionButton(
                    onClick = { showingCreate = true },
                    containerColor = AppColors.Primary,
                    contentColor = Color.White,
                ) {
                    Icon(Icons.Outlined.Add, contentDescription = "New homework")
                }
            }
        },
    ) { padding ->
        if (showingCreate) {
            CreateHomeworkView(
                onBack = { showingCreate = false },
                onCreated = {
                    showingCreate = false
                    reload += 1
                },
                modifier = Modifier.padding(padding),
            )
            return@AppScaffold
        }
        if (selectedId != null) {
            StaffDetailView(
                homeworkId = selectedId.orEmpty(),
                onBack = { selectedId = null },
                modifier = Modifier.padding(padding),
            )
            return@AppScaffold
        }
        if (loading) {
            LoadingState("Loading classes…", Modifier.padding(padding))
            return@AppScaffold
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                NotificationsCard()
            }
            item {
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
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
                    }
                }
            }
            if (loadError != null) {
                item { InlineNotice(loadError.orEmpty(), isError = true) }
            }
            if (rows.isEmpty()) {
                item {
                    EmptyState(
                        title = "No homework yet",
                        message = "Tap + to set the first task for this class.",
                    )
                }
            }
            items(rows, key = { it.str("id") }) { hw ->
                StaffHomeworkCard(hw = hw, onClick = { selectedId = hw.str("id") })
            }
        }
    }
}

@Composable
private fun StaffHomeworkCard(hw: JsonObject, onClick: () -> Unit) {
    val submitted = hw.int("submission_count")
    AppCard(onClick = onClick) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = hw.str("title"),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.weight(1f),
                )
                if (hw.str("due_date").isNotBlank()) {
                    Badge("Due ${prettyDate(hw.str("due_date"))}", AppColors.Warning)
                }
            }
            val subject = hw.str("subject")
            Text(
                text = buildString {
                    append(hw.str("class_room_name"))
                    hw.str("section_name").takeIf { it.isNotBlank() }?.let {
                        append(" · ")
                        append(it)
                    }
                    if (subject.isNotBlank()) {
                        append(" · ")
                        append(subject)
                    }
                },
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                text = if (submitted == 1) "1 hand-in" else "$submitted hand-ins",
                style = MaterialTheme.typography.labelMedium,
                color = if (submitted > 0) AppColors.Success else MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

/* -------------------------------------------------------- create (staff) */

@Composable
private fun CreateHomeworkView(
    onBack: () -> Unit,
    onCreated: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val app = LocalApp.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var classes by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var classRoom by remember { mutableStateOf<LookupOption?>(null) }
    var sections by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var section by remember { mutableStateOf<LookupOption?>(null) }

    var title by remember { mutableStateOf("") }
    var subject by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var dueDate by remember { mutableStateOf("") }

    var photoBytes by remember { mutableStateOf<ByteArray?>(null) }
    var photoModel by remember { mutableStateOf<Any?>(null) }
    var pendingCameraFile by remember { mutableStateOf<File?>(null) }

    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    val cameraLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.TakePicture(),
    ) { ok ->
        if (ok) {
            val file = pendingCameraFile ?: return@rememberLauncherForActivityResult
            scope.launch {
                photoBytes = withContext(Dispatchers.IO) {
                    compressPhoto { FileInputStream(file) }
                }
                photoModel = file
            }
        }
    }
    val galleryLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
            scope.launch {
                photoBytes = withContext(Dispatchers.IO) {
                    compressPhoto {
                        context.contentResolver.openInputStream(uri)
                    }
                }
                photoModel = uri
            }
        }
    }

    LaunchedEffect(Unit) {
        try {
            classes = app.api.classRoomOptions()
            classRoom = classes.firstOrNull()
        } catch (t: Throwable) {
            error = t.message
        }
    }
    LaunchedEffect(classRoom?.id) {
        sections = emptyList()
        section = null
        val classId = classRoom?.id ?: return@LaunchedEffect
        sections = try {
            app.api.sectionOptions(classId)
        } catch (_: Throwable) {
            emptyList()
        }
    }

    fun save() {
        if (title.isBlank()) {
            error = "Give the homework a title."
            return
        }
        if (classRoom == null) {
            error = "Pick the class this homework is for."
            return
        }
        saving = true
        error = null
        scope.launch {
            try {
                app.api.upload(
                    path = "homework/homeworks/",
                    fields = buildMap {
                        put("title", title.trim())
                        if (subject.isNotBlank()) put("subject", subject.trim())
                        if (description.isNotBlank()) put("description", description.trim())
                        if (dueDate.isNotBlank()) put("due_date", dueDate.trim())
                        put("class_room", classRoom?.id.orEmpty())
                        section?.id?.let { put("section", it) }
                    },
                    fileField = "photo",
                    fileName = "homework.jpg",
                    bytes = photoBytes,
                )
                onCreated()
            } catch (t: Throwable) {
                error = t.message ?: "Could not save the homework."
                saving = false
            }
        }
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            AppCard {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    FormField(label = "Title *", value = title, onValueChange = { title = it },
                        placeholder = "Chapter 3 questions")
                    FormField(label = "Subject", value = subject, onValueChange = { subject = it },
                        placeholder = "Mathematics")
                    FormField(
                        label = "Instructions",
                        value = description,
                        onValueChange = { description = it },
                        placeholder = "Solve exercises 1 to 10 in your copy.",
                        singleLine = false,
                        minLines = 3,
                    )
                    SelectField(
                        label = "Class *",
                        selectedLabel = classRoom?.label.orEmpty(),
                        options = classes.map { it.pair },
                        onSelected = { pair -> classRoom = classes.firstOrNull { it.id == pair.first } },
                    )
                    if (sections.isNotEmpty()) {
                        SelectField(
                            label = "Section",
                            selectedLabel = section?.label ?: "All sections",
                            options = listOf("" to "All sections") + sections.map { it.pair },
                            onSelected = { pair -> section = sections.firstOrNull { it.id == pair.first } },
                        )
                    }
                    FormField(
                        label = "Due date",
                        value = dueDate,
                        onValueChange = { dueDate = it },
                        placeholder = "yyyy-MM-dd",
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { dueDate = today() },
                            modifier = Modifier.weight(1f),
                        ) { Text("Today") }
                        OutlinedButton(
                            onClick = { dueDate = today(1) },
                            modifier = Modifier.weight(1f),
                        ) { Text("Tomorrow") }
                        OutlinedButton(
                            onClick = { dueDate = today(7) },
                            modifier = Modifier.weight(1f),
                        ) { Text("In 1 week") }
                    }
                }
            }
        }
        item {
            AppCard {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    SectionTitle("Photo of the task (optional)")
                    if (photoModel != null) {
                        AsyncImage(
                            model = photoModel,
                            contentDescription = "Homework photo",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(180.dp)
                                .clip(RoundedCornerShape(12.dp)),
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                val file = File(
                                    File(context.cacheDir, "homework").apply { mkdirs() },
                                    "hw_${System.currentTimeMillis()}.jpg",
                                )
                                pendingCameraFile = file
                                val uri = FileProvider.getUriForFile(
                                    context,
                                    "${context.packageName}.fileprovider",
                                    file,
                                )
                                cameraLauncher.launch(uri)
                            },
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(Icons.Outlined.CameraAlt, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Camera")
                        }
                        OutlinedButton(
                            onClick = { galleryLauncher.launch(
                                androidx.activity.result.PickVisualMediaRequest(
                                    ActivityResultContracts.PickVisualMedia.ImageOnly,
                                ),
                            ) },
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(Icons.Outlined.PhotoLibrary, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Gallery")
                        }
                    }
                    if (photoBytes != null) {
                        TextButton(onClick = { photoBytes = null; photoModel = null }) {
                            Text("Remove photo")
                        }
                    }
                }
            }
        }
        error?.let { item { InlineNotice(it, isError = true) } }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedButton(onClick = onBack, enabled = !saving, modifier = Modifier.weight(1f)) {
                    Text("Cancel")
                }
                Button(onClick = { save() }, enabled = !saving, modifier = Modifier.weight(1f)) {
                    Text(if (saving) "Saving…" else "Give homework")
                }
            }
        }
        item {
            Text(
                text = "Every pupil in the chosen class is notified as soon as you save.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

/* --------------------------------------------------- staff detail + review */

@Composable
private fun StaffDetailView(
    homeworkId: String,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()

    var homework by remember { mutableStateOf<JsonObject?>(null) }
    var submissions by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableIntStateOf(0) }

    var reviewing by remember { mutableStateOf<JsonObject?>(null) }
    var remark by remember { mutableStateOf("") }
    var savingReview by remember { mutableStateOf(false) }

    LaunchedEffect(homeworkId, reload) {
        loading = true
        error = null
        try {
            homework = app.api.get("homework/homeworks/$homeworkId/").asObjectOrNull()
            submissions = app.api
                .get("homework/homeworks/$homeworkId/submissions/")
                .asList()
                .mapNotNull { it.asObjectOrNull() }
        } catch (t: Throwable) {
            error = t.message ?: "Could not load the homework."
        } finally {
            loading = false
        }
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (loading) {
            item { LoadingState("Loading…") }
            return@LazyColumn
        }
        val hw = homework
        if (hw == null) {
            item { ErrorState(message = error ?: "Not found.", onRetry = { reload += 1 }) }
            return@LazyColumn
        }
        item {
            AppCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = hw.str("title"),
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.weight(1f),
                        )
                        if (hw.str("due_date").isNotBlank()) {
                            Badge("Due ${prettyDate(hw.str("due_date"))}", AppColors.Warning)
                        }
                    }
                    Text(
                        text = buildString {
                            append(hw.str("class_room_name"))
                            hw.str("section_name").takeIf { it.isNotBlank() }?.let {
                                append(" · "); append(it)
                            }
                            hw.str("subject").takeIf { it.isNotBlank() }?.let {
                                append(" · "); append(it)
                            }
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (hw.str("description").isNotBlank()) {
                        Text(
                            text = hw.str("description"),
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                    hw.str("photo_url").takeIf { it.isNotBlank() }?.let { url ->
                        AsyncImage(
                            model = url,
                            contentDescription = "Task photo",
                            contentScale = ContentScale.Fit,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(200.dp)
                                .clip(RoundedCornerShape(12.dp)),
                        )
                    }
                }
            }
        }
        error?.let { item { InlineNotice(it, isError = true) } }
        item {
            SectionTitle(
                title = if (submissions.size == 1) "1 hand-in" else "${submissions.size} hand-ins",
            )
        }
        if (submissions.isEmpty()) {
            item {
                EmptyState(
                    title = "Nothing handed in yet",
                    message = "Pupil photos will appear here as they submit.",
                )
            }
        }
        items(submissions, key = { it.str("id") }) { sub ->
            SubmissionCard(
                sub = sub,
                onReview = {
                    reviewing = sub
                    remark = sub.str("teacher_remark")
                },
            )
        }
    }

    reviewing?.let { sub ->
        AlertDialog(
            onDismissRequest = { if (!savingReview) reviewing = null },
            title = { Text("Review ${sub.str("student_name")}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Remark shown to the pupil:",
                        style = MaterialTheme.typography.bodySmall,
                    )
                    FormField(
                        label = "Remark",
                        value = remark,
                        onValueChange = { remark = it },
                        placeholder = "Good job - neatly done.",
                        singleLine = false,
                        minLines = 3,
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = !savingReview,
                    onClick = {
                        savingReview = true
                        scope.launch {
                            try {
                                app.api.post(
                                    "homework/homeworks/$homeworkId/review/",
                                    buildJsonObject {
                                        put("submission", sub.str("id"))
                                        put("remark", remark)
                                        put("is_reviewed", true)
                                    },
                                )
                                reviewing = null
                                reload += 1
                            } catch (t: Throwable) {
                                error = t.message
                            } finally {
                                savingReview = false
                            }
                        }
                    },
                ) { Text(if (savingReview) "Saving…" else "Mark reviewed") }
            },
            dismissButton = {
                TextButton(onClick = { reviewing = null }, enabled = !savingReview) {
                    Text("Cancel")
                }
            },
        )
    }
}

@Composable
private fun SubmissionCard(sub: JsonObject, onReview: () -> Unit) {
    AppCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.weight(1f)) {
                    Text(
                        text = sub.str("student_name"),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        text = buildString {
                            append("Roll ")
                            append(sub.str("student_roll").ifBlank { "-" })
                            if (sub.str("class_room_name").isNotBlank()) {
                                append(" · ")
                                append(sub.str("class_room_name"))
                            }
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (sub.bool("is_reviewed")) {
                    Badge("Reviewed", AppColors.Success)
                } else {
                    Badge("New", AppColors.Warning)
                }
            }
            sub.str("photo_url").takeIf { it.isNotBlank() }?.let { url ->
                AsyncImage(
                    model = url,
                    contentDescription = "Hand-in photo",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(220.dp)
                        .clip(RoundedCornerShape(12.dp)),
                )
            }
            if (sub.str("note").isNotBlank()) {
                Text(
                    text = "“${sub.str("note")}”",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            if (sub.bool("is_reviewed") && sub.str("teacher_remark").isNotBlank()) {
                Text(
                    text = "Your remark: ${sub.str("teacher_remark")}",
                    style = MaterialTheme.typography.bodySmall,
                    color = AppColors.Success,
                )
            }
            Row(horizontalArrangement = Arrangement.End, modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(onClick = onReview) {
                    Text(if (sub.bool("is_reviewed")) "Update review" else "Review")
                }
            }
        }
    }
}

/* -------------------------------------------------------- pupil + parent */

@Composable
private fun PortalHomeworkView(onBack: () -> Unit, canSubmit: Boolean) {
    val app = LocalApp.current

    var rows by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableIntStateOf(0) }
    var selectedId by remember { mutableStateOf<String?>(null) }

    // System back opens the detail step-by-step, matching the top-bar arrow.
    BackHandler(enabled = selectedId != null) { selectedId = null }

    LaunchedEffect(reload) {
        loading = true
        loadError = null
        try {
            rows = app.api
                .get("homework/homeworks/")
                .asList()
                .mapNotNull { it.asObjectOrNull() }
        } catch (t: Throwable) {
            loadError = t.message ?: "Could not load homework."
        } finally {
            loading = false
        }
    }

    AppScaffold(
        title = if (canSubmit) "My homework" else "Homework",
        subtitle = if (canSubmit) "Tasks for your class" else "Your child's tasks",
        onBack = if (selectedId == null) onBack else ({ selectedId = null }),
    ) { padding ->
        if (selectedId != null) {
            PortalDetailView(
                homeworkId = selectedId.orEmpty(),
                canSubmit = canSubmit,
                onBack = { selectedId = null },
                onSubmitted = { reload += 1 },
                modifier = Modifier.padding(padding),
            )
            return@AppScaffold
        }
        if (loading) {
            LoadingState("Loading homework…", Modifier.padding(padding))
            return@AppScaffold
        }
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item { NotificationsCard(onChanged = { reload += 1 }) }
            if (loadError != null) {
                item { InlineNotice(loadError.orEmpty(), isError = true) }
            }
            if (rows.isEmpty()) {
                item {
                    EmptyState(
                        title = "No homework yet",
                        message = "New tasks from your teacher will show up here.",
                    )
                }
            }
            items(rows, key = { it.str("id") }) { hw ->
                val submitted = hw.obj("my_submission") != null
                AppCard(onClick = { selectedId = hw.str("id") }) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(
                                text = hw.str("title"),
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                            )
                            val subject = hw.str("subject")
                            Text(
                                text = buildString {
                                    append(hw.str("class_room_name"))
                                    hw.str("section_name").takeIf { it.isNotBlank() }?.let {
                                        append(" · "); append(it)
                                    }
                                    if (subject.isNotBlank()) {
                                        append(" · "); append(subject)
                                    }
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            if (hw.str("due_date").isNotBlank()) {
                                Text(
                                    text = "Due ${prettyDate(hw.str("due_date"))}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = AppColors.Warning,
                                )
                            }
                        }
                        if (submitted) {
                            val reviewed = hw.obj("my_submission")?.bool("is_reviewed") == true
                            Badge(if (reviewed) "Reviewed" else "Submitted",
                                if (reviewed) AppColors.Success else AppColors.Info)
                        } else {
                            Badge("Pending", AppColors.Warning)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PortalDetailView(
    homeworkId: String,
    canSubmit: Boolean,
    onBack: () -> Unit,
    onSubmitted: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val app = LocalApp.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var homework by remember { mutableStateOf<JsonObject?>(null) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableIntStateOf(0) }

    var photoBytes by remember { mutableStateOf<ByteArray?>(null) }
    var photoModel by remember { mutableStateOf<Any?>(null) }
    var pendingCameraFile by remember { mutableStateOf<File?>(null) }
    var submitting by remember { mutableStateOf(false) }

    val cameraLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.TakePicture(),
    ) { ok ->
        if (ok) {
            val file = pendingCameraFile ?: return@rememberLauncherForActivityResult
            scope.launch {
                photoBytes = withContext(Dispatchers.IO) { compressPhoto { FileInputStream(file) } }
                photoModel = file
            }
        }
    }
    val galleryLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
            scope.launch {
                photoBytes = withContext(Dispatchers.IO) {
                    compressPhoto { context.contentResolver.openInputStream(uri) }
                }
                photoModel = uri
            }
        }
    }

    LaunchedEffect(homeworkId, reload) {
        loading = true
        error = null
        try {
            homework = app.api.get("homework/homeworks/$homeworkId/").asObjectOrNull()
        } catch (t: Throwable) {
            error = t.message ?: "Could not load the homework."
        } finally {
            loading = false
        }
    }

    fun submit() {
        val bytes = photoBytes ?: run {
            error = "Take or choose a photo of your homework first."
            return
        }
        submitting = true
        error = null
        scope.launch {
            try {
                app.api.upload(
                    path = "homework/homeworks/$homeworkId/submit/",
                    fileField = "photo",
                    fileName = "handin.jpg",
                    bytes = bytes,
                )
                photoBytes = null
                photoModel = null
                reload += 1
                onSubmitted()
            } catch (t: Throwable) {
                error = t.message ?: "Could not send your homework."
            } finally {
                submitting = false
            }
        }
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (loading) {
            item { LoadingState("Loading…") }
            return@LazyColumn
        }
        val hw = homework
        if (hw == null) {
            item { ErrorState(message = error ?: "Not found.", onRetry = { reload += 1 }) }
            return@LazyColumn
        }
        val submission = hw.obj("my_submission")

        item {
            AppCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = hw.str("title"),
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.weight(1f),
                        )
                        if (hw.str("due_date").isNotBlank()) {
                            Badge("Due ${prettyDate(hw.str("due_date"))}", AppColors.Warning)
                        }
                    }
                    Text(
                        text = buildString {
                            append(hw.str("class_room_name"))
                            hw.str("section_name").takeIf { it.isNotBlank() }?.let {
                                append(" · "); append(it)
                            }
                            hw.str("subject").takeIf { it.isNotBlank() }?.let {
                                append(" · "); append(it)
                            }
                            hw.str("created_by_name").takeIf { it.isNotBlank() }?.let {
                                append(" · from ")
                                append(it)
                            }
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (hw.str("description").isNotBlank()) {
                        Text(
                            text = hw.str("description"),
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                    hw.str("photo_url").takeIf { it.isNotBlank() }?.let { url ->
                        AsyncImage(
                            model = url,
                            contentDescription = "Task photo",
                            contentScale = ContentScale.Fit,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(200.dp)
                                .clip(RoundedCornerShape(12.dp)),
                        )
                    }
                }
            }
        }

        if (submission != null) {
            item {
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            SectionTitle("Your hand-in")
                            if (submission.bool("is_reviewed")) {
                                Badge("Reviewed", AppColors.Success)
                            } else {
                                Badge("Submitted", AppColors.Info)
                            }
                        }
                        submission.str("photo_url").takeIf { it.isNotBlank() }?.let { url ->
                            AsyncImage(
                                model = url,
                                contentDescription = "Your homework photo",
                                contentScale = ContentScale.Fit,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(220.dp)
                                    .clip(RoundedCornerShape(12.dp)),
                            )
                        }
                        if (submission.bool("is_reviewed") &&
                            submission.str("teacher_remark").isNotBlank()
                        ) {
                            Text(
                                text = "Teacher: ${submission.str("teacher_remark")}",
                                style = MaterialTheme.typography.bodyMedium,
                                color = AppColors.Success,
                            )
                        }
                    }
                }
            }
        }

        if (canSubmit) {
            item {
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        SectionTitle(
                            if (submission == null) "Hand in your homework" else "Hand in again",
                        )
                        if (photoModel != null) {
                            AsyncImage(
                                model = photoModel,
                                contentDescription = "Selected photo",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(180.dp)
                                    .clip(RoundedCornerShape(12.dp)),
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = {
                                    val file = File(
                                        File(context.cacheDir, "homework").apply { mkdirs() },
                                        "hw_${System.currentTimeMillis()}.jpg",
                                    )
                                    pendingCameraFile = file
                                    val uri = FileProvider.getUriForFile(
                                        context,
                                        "${context.packageName}.fileprovider",
                                        file,
                                    )
                                    cameraLauncher.launch(uri)
                                },
                                modifier = Modifier.weight(1f),
                            ) {
                                Icon(Icons.Outlined.CameraAlt, null, Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Camera")
                            }
                            OutlinedButton(
                                onClick = {
                                    galleryLauncher.launch(
                                        androidx.activity.result.PickVisualMediaRequest(
                                            ActivityResultContracts.PickVisualMedia.ImageOnly,
                                        ),
                                    )
                                },
                                modifier = Modifier.weight(1f),
                            ) {
                                Icon(Icons.Outlined.PhotoLibrary, null, Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Gallery")
                            }
                        }
                        error?.let { InlineNotice(it, isError = true) }
                        Button(
                            onClick = { submit() },
                            enabled = !submitting && photoBytes != null,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                if (submitting) "Sending…"
                                else if (submission == null) "Submit homework" else "Resubmit",
                            )
                        }
                    }
                }
            }
        } else {
            error?.let { item { InlineNotice(it, isError = true) } }
        }
    }
}
