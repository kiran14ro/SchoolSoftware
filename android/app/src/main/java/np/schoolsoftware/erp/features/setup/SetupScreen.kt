package np.schoolsoftware.erp.features.setup

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.style.TextTransform
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.bool
import np.schoolsoftware.erp.core.model.extractId
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.ui.SelectField

// ------------------------------------------------------------------
// The /setup page: hero header, academic session banner, group stat
// cards, group cards and the group panel with tab chips.
// ------------------------------------------------------------------

@Composable
fun SetupScreen() {
    val app = LocalApp.current
    var groupKey by rememberSaveable { mutableStateOf(SetupCatalog.groups.first().key) }
    var tabKey by rememberSaveable { mutableStateOf(SetupCatalog.groups.first().tabs.first().key) }
    var schoolName by remember { mutableStateOf("Little Angel School") }

    LaunchedEffect(Unit) {
        try {
            val profile = app.api.get("school/school-profile/1/").asObjectOrNull()
            val name = profile?.str("name")
            if (!name.isNullOrBlank()) schoolName = name
        } catch (_: Exception) {}
    }

    val groups = SetupCatalog.groups
    val group = SetupCatalog.group(groupKey)
    val tab = SetupCatalog.tab(group.key, tabKey)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp),
    ) {
        SetupHero(schoolName, groups.size)
        SetupSessionBanner(app)
        SetupStatCards()
        SetupGroupCards(selected = groupKey, onSelect = { groupKey = it })
        SetupGroupPanel(group = group, tab = tab, onSelectTab = { tabKey = it })
    }
}

@Composable
private fun SetupHero(schoolName: String, groupCount: Int) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(28.dp))
            .background(
                Brush.linearGradient(
                    listOf(Color(0xFF0EA5E9), Color(0xFF6366F1), Color(0xFF8B5CF6)),
                ),
            )
            .padding(20.dp),
    ) {
        Column {
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("⚙️")
                Text("✨")
                Text("💫")
                Text("🛠️")
            }
            Spacer(Modifier.height(6.dp))
            Text(
                "SETUP",
                style = MaterialTheme.typography.labelMedium,
                color = Color.White.copy(alpha = 0.85f),
                letterSpacing = 3.sp,
                fontWeight = FontWeight.ExtraBold,
            )
            Text(
                schoolName,
                style = MaterialTheme.typography.headlineSmall,
                color = Color.White,
                fontWeight = FontWeight.Bold,
            )
            Text(
                "Centralized configuration for your school management system 💙",
                style = MaterialTheme.typography.bodyMedium,
                color = Color.White.copy(alpha = 0.92f),
            )
            Spacer(Modifier.height(10.dp))
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .padding(horizontal = 12.dp, vertical = 10.dp)
                    .clip(RoundedCornerShape(50))
                    .background(Color.White.copy(alpha = 0.2f)),
            ) {
                Text("🎓", fontSize = 14.sp)
                Text("$groupCount Groups", style = MaterialTheme.typography.labelMedium, color = Color.White, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun SetupSessionBanner(app: np.schoolsoftware.erp.core.network.ApiClient) {
    var years by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }

    LaunchedEffect(Unit) {
        try {
            years = loadRecords(app, "students/academic-years/")
        } catch (_: Exception) {} finally {
            loading = false
        }
    }

    val current = years.firstOrNull { it.bool("is_current") }

    if (loading) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(MaterialTheme.colorScheme.surface)
                .padding(16.dp),
        ) {
            repeat(3) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(14.dp)
                        .clip(RoundedCornerShape(7.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant),
                )
            }
        }
    } else if (current == null) {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
            border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(44.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(Color(0xFFF43F5E).copy(alpha = 0.12f)),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("⚠️", fontSize = 20.sp)
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text("No academic session yet", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Text("Create an academic year before configuring classes, sections and results.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    } else {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
            border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(44.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(Color(0xFF0EA5E9).copy(alpha = 0.12f)),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("🎓", fontSize = 20.sp)
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text("Academic Session", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("${current.str("name")} 👑", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                if (years.size > 1) {
                    SelectField(
                        label = "Switch",
                        selectedLabel = current.str("name"),
                        options = years.map { it.extractId() to it.str("name") },
                        onSelected = { id ->
                            val target = years.firstOrNull { it.extractId() == id }
                            if (target != null) {
                                try {
                                    app.api.patch(
                                        "students/academic-years/" + id + "/",
                                        buildJsonObject {
                                            put("is_current", JsonPrimitive(true))
                                        },
                                    )
                                    try {
                                        years = loadRecords(app, "students/academic-years/")
                                    } catch (_: Exception) {}
                                } catch (_: Exception) {}
                            }
                        },
                    )
                }
                Text("⚙️ Manage", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun SetupStatCards() {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        SetupCatalog.groups.forEach { g ->
            SetupStatCard(g.icon, g.label, g.tabs.size, g.desc)
        }
    }
}

@Composable
private fun SetupStatCard(emoji: String, label: String, value: Int, hint: String) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surface,
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(emoji, fontSize = 18.sp)
                Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Text("$value", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            Text(hint, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun SetupGroupCards(selected: String, onSelect: (String) -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        SetupCatalog.groups.forEach { g ->
            val isSel = g.key == selected
            Surface(
                onClick = { onSelect(g.key) },
                shape = RoundedCornerShape(20.dp),
                color = if (isSel) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
                border = androidx.compose.foundation.BorderStroke(
                    1.dp,
                    if (isSel) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                ),
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(g.icon)
                        Text(
                            g.label,
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Spacer(Modifier.weight(1f))
                        Text("${g.tabs.size}", style = MaterialTheme.typography.labelMedium)
                    }
                    Text(
                        g.desc,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

@Composable
private fun SetupGroupPanel(group: SetupGroup, tab: SetupTab, onSelectTab: (String) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column {
                Text(
                    "Configuration",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textTransform = TextTransform.Uppercase,
                )
                Text(
                    "${group.icon} ${group.label}",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                )
            }
            Spacer(Modifier.weight(1f))
            Text("${group.tabs.size} sections", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            group.tabs.forEach { t ->
                Text(
                    "${t.icon} ${t.label}",
                    style = MaterialTheme.typography.labelMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(if (t.key == tab.key) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant)
                        .clickable { onSelectTab(t.key) }
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                )
            }
        }
        SetupTabBody(tab)
    }
}

@Composable
private fun SetupTabBody(tab: SetupTab) {
    when (tab.key) {
        "session" -> SessionTab()
        "class-subject" -> ClassSubjectTab()
        "subject-selection" -> SubjectSelectionTab()
        "remarks" -> RemarksTab()
        "mark-derivation" -> MarkDerivationTab()
        "evaluation" -> EvaluationTab()
        "result-publish" -> ResultPublishTab()
        "cas-title" -> CastTitleTab()
        "receipt" -> ReceiptTab()
        "sms" -> SmsTab()
        "email" -> EmailTab()
        "notifications" -> NotificationsTab()
        "id-card" -> IdCardTab()
        "report-card" -> ReportCardTab()
        "provider" -> AiProviderTab()
        "features" -> AiFeaturesTab()
        "permissions" -> AiPermissionsTab()
        else -> GenericCrudTab(tab)
    }
}
