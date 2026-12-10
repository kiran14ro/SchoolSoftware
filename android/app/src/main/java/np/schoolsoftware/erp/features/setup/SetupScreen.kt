package np.schoolsoftware.erp.features.setup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.RecordCard
import np.schoolsoftware.erp.features.modules.ModuleCatalog
import np.schoolsoftware.erp.features.modules.ModuleCreateScreen
import np.schoolsoftware.erp.features.modules.ModuleEditScreen
import np.schoolsoftware.erp.features.modules.ModuleListScreen

/**
 * Android counterpart of the web `/setup` page.
 *
 * The tab registry lives in [SetupCatalog] (same groups, labels and order as
 * `frontend/src/setup/registry.tsx`). Each tab is backed by a module in
 * [ModuleCatalog]; the list and form screens are the shared generic module
 * screens, so a tab here edits exactly the same API endpoint as the Modules
 * page. Tabs that only exist in the web app (ID card / report card designers)
 * say so instead of opening an empty screen.
 */
@Composable
fun SetupScreen(onBack: (() -> Unit)? = null) {
    var groupKey by rememberSaveable { mutableStateOf<String?>(null) }
    var tabKey by rememberSaveable { mutableStateOf<String?>(null) }
    var overrideModuleId by rememberSaveable { mutableStateOf<String?>(null) }
    var recordId by rememberSaveable { mutableStateOf<String?>(null) }
    var creating by rememberSaveable { mutableStateOf(false) }

    val group = groupKey?.let { SetupCatalog.group(it) }
    val tab = if (group != null && tabKey != null) {
        group.tabs.firstOrNull { it.key == tabKey }
    } else {
        null
    }
    val moduleId = overrideModuleId ?: if (group != null && tab != null) {
        setupModuleId(group.key, tab.key)
    } else {
        null
    }

    when {
        moduleId != null && recordId != null -> ModuleEditScreen(
            moduleId = moduleId,
            recordId = recordId.orEmpty(),
            onBack = { recordId = null },
            onSaved = { recordId = null },
        )

        moduleId != null && creating -> ModuleCreateScreen(
            moduleId = moduleId,
            onBack = { creating = false },
            onSaved = { creating = false; recordId = null },
        )

        moduleId != null -> ModuleListScreen(
            moduleId = moduleId,
            onBack = {
                if (overrideModuleId != null) {
                    overrideModuleId = null
                } else {
                    tabKey = null
                }
            },
            onOpenRecord = { recordId = it },
            onCreate = { creating = true },
            onOpenScreen = {},
        )

        group != null && tab != null -> SetupTabFallback(
            tab = tab,
            onBack = { tabKey = null },
            onChooseSubjectList = { overrideModuleId = it },
        )

        group != null -> SetupGroupScreen(
            group = group,
            onBack = { groupKey = null },
            onOpenTab = { tabKey = it },
        )

        else -> SetupHomeScreen(
            onBack = onBack,
            onOpenGroup = { groupKey = it },
        )
    }
}

@Composable
private fun SetupHomeScreen(
    onBack: (() -> Unit)?,
    onOpenGroup: (String) -> Unit,
) {
    AppScaffold(title = "Setup", subtitle = "School configuration", onBack = onBack) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            items(SetupCatalog.groups, key = { it.key }) { group ->
                RecordCard(
                    title = group.label,
                    subtitle = group.desc,
                    badge = "${group.tabs.size} tabs",
                    leading = group.icon,
                    onClick = { onOpenGroup(group.key) },
                )
            }
        }
    }
}

@Composable
private fun SetupGroupScreen(
    group: SetupGroup,
    onBack: () -> Unit,
    onOpenTab: (String) -> Unit,
) {
    AppScaffold(title = group.label, subtitle = group.desc, onBack = onBack) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            items(group.tabs, key = { it.key }) { tab ->
                RecordCard(
                    title = tab.label,
                    subtitle = tab.subtitle.ifBlank { "Open ${tab.label}" },
                    leading = tab.icon,
                    onClick = { onOpenTab(tab.key) },
                )
            }
        }
    }
}

/**
 * Tabs without a single backing module: Subject Selection is a read-only
 * split of the subject list, and the certificate designers are web-only.
 */
@Composable
private fun SetupTabFallback(
    tab: SetupTab,
    onBack: () -> Unit,
    onChooseSubjectList: (String) -> Unit,
) {
    AppScaffold(title = tab.label, subtitle = tab.subtitle, onBack = onBack) { padding ->
        when (tab.key) {
            "subject-selection" -> LazyColumn(
                modifier = Modifier.fillMaxSize().padding(padding),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(SUBJECT_SELECTION_LISTS) { (moduleId, label, hint) ->
                    RecordCard(
                        title = label,
                        subtitle = hint,
                        leading = "📚",
                        onClick = { onChooseSubjectList(moduleId) },
                    )
                }
            }

            else -> EmptyState(
                title = "Not available on mobile",
                message = "This setup tab is a web-only designer. Everything else in ${tab.label} is available from this screen.",
                modifier = Modifier.padding(padding),
            )
        }
    }
}

private val SUBJECT_SELECTION_LISTS = listOf(
    Triple("subject-selection-mandatory", "Mandatory Subjects", "Subjects every class must study"),
    Triple("subject-selection-optional", "Optional / Elective Subjects", "Subjects students can choose"),
)

private fun setupModuleId(groupKey: String, tabKey: String): String? = when (groupKey) {
    "academic" -> when (tabKey) {
        "session" -> "academic-years"
        "class" -> "classrooms"
        "section" -> "sections"
        "subject" -> "subjects"
        "class-subject" -> "class-subject-mappings"
        else -> null
    }

    "examination" -> when (tabKey) {
        "subject" -> "subjects"
        "exam-type" -> "exam-types"
        "grade" -> "grades"
        "division" -> "divisions"
        "remarks" -> "remarks"
        "mark-derivation" -> "mark-derivations"
        "evaluation" -> "evaluation-components"
        "result-publish" -> "result-publish-settings"
        "cas-title" -> "cas-titles"
        else -> null
    }

    "finance" -> when (tabKey) {
        "fee-head" -> "fee-heads"
        "discount" -> "discounts"
        "fine" -> "fines"
        "receipt" -> "receipt-settings"
        else -> null
    }

    "staff" -> when (tabKey) {
        "departments" -> "departments"
        "designations" -> "designations"
        "staff-types" -> "staff-types"
        "employment-types" -> "employment-types"
        "shifts" -> "shifts"
        "document-types" -> "staff-document-types"
        "training-types" -> "training-types"
        "performance-criteria" -> "performance-criteria"
        "contract-types" -> "contract-types"
        "exit-types" -> "exit-types"
        "hr-settings" -> "hr-settings"
        else -> null
    }

    "certificate" -> when (tabKey) {
        "certificates" -> "certificates"
        else -> null
    }

    "communication" -> when (tabKey) {
        "sms" -> "sms-settings"
        "email" -> "email-settings"
        "notifications" -> "notification-settings"
        else -> null
    }

    "ai" -> when (tabKey) {
        "provider", "features" -> "ai-settings"
        "permissions" -> "ai-agents"
        else -> null
    }

    else -> null
}
