package np.schoolsoftware.erp.features.modules

import androidx.compose.foundation.background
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Assignment
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.ChevronRight
import androidx.compose.material.icons.outlined.Grading
import androidx.compose.material.icons.outlined.MenuBook
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.TrendingUp
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppColors
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.AppSearchField
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.SectionTitle
import np.schoolsoftware.erp.features.navigation.AppScreen
import np.schoolsoftware.erp.features.navigation.RoleAccess

private data class QuickTool(
    val title: String,
    val subtitle: String,
    val icon: ImageVector,
    val tint: Color,
    val screen: AppScreen,
)

@Composable
fun ModulesHomeScreen(
    onOpenModule: (ModuleSpec) -> Unit,
    onOpenScreen: (AppScreen) -> Unit,
) {
    val app = LocalApp.current
    val role = app.session.role
    var search by remember { mutableStateOf("") }

    val allVisible = remember(role) { ModuleCatalog.visibleFor(role) }
    val groups = remember(role, search) {
        if (search.isBlank()) {
            ModuleCatalog.groupedFor(role)
        } else {
            emptyMap()
        }
    }
    val searchResults = remember(role, search) {
        if (search.isBlank()) emptyList() else ModuleCatalog.search(search, role)
    }

    val quickTools = remember(role) {
        buildList {
            if (RoleAccess.canMarkAttendance(role)) {
                add(QuickTool("Attendance", "Mark a class", Icons.Outlined.CalendarMonth, AppColors.Success, AppScreen.AttendanceMarker))
            }
            if (RoleAccess.canEnterMarks(role)) {
                add(QuickTool("Marks entry", "Exam grid", Icons.Outlined.Assignment, AppColors.Purple, AppScreen.MarksEntry))
            }
            if (RoleAccess.canViewMarksheet(role)) {
                add(QuickTool("Marksheet", "Report card", Icons.Outlined.Grading, AppColors.Info, AppScreen.Marksheet))
            } else if (RoleAccess.canViewOwnMarksheet(role)) {
                add(QuickTool("My marksheet", "My report card", Icons.Outlined.Grading, AppColors.Info, AppScreen.Marksheet))
            }
            if (RoleAccess.canManageHomework(role)) {
                add(QuickTool("Homework", "Set & collect", Icons.Outlined.MenuBook, AppColors.Warning, AppScreen.Homework))
            } else if (RoleAccess.canSubmitHomework(role)) {
                add(QuickTool("My homework", "New tasks", Icons.Outlined.MenuBook, AppColors.Warning, AppScreen.Homework))
            } else if (role == "PARENT") {
                add(QuickTool("Homework", "Child's tasks", Icons.Outlined.MenuBook, AppColors.Warning, AppScreen.Homework))
            }
            if (RoleAccess.canCollectFee(role)) {
                add(QuickTool("Collect fee", "Receipt", Icons.Outlined.Payments, AppColors.Warning, AppScreen.FeeCollection))
            }
            if (RoleAccess.canViewReports(role)) {
                add(QuickTool("Reports", "Insights", Icons.Outlined.TrendingUp, AppColors.Info, AppScreen.Reports))
            }
            add(QuickTool("AI assistant", "Ask anything", Icons.Outlined.AutoAwesome, AppColors.Primary, AppScreen.AiChat))
            if (RoleAccess.canUsePortal(role)) {
                add(QuickTool("My portal", "Personal data", Icons.Outlined.Person, AppColors.Success, AppScreen.Portal))
            }
        }
    }

    AppScaffold(
        title = "Module explorer",
        subtitle = "${allVisible.size} tools available for ${app.session.roleLabel}",
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(
                start = 16.dp,
                end = 16.dp,
                top = padding.calculateTopPadding() + 12.dp,
                bottom = 24.dp,
            ),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                AppSearchField(
                    value = search,
                    onValueChange = { search = it },
                    placeholder = "Search students, fees, library, HR…",
                )
            }

            if (search.isBlank()) {
                item {
                    SectionTitle("Quick tools")
                    Spacer(Modifier.height(10.dp))
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(quickTools) { tool ->
                            QuickToolCard(tool) { onOpenScreen(tool.screen) }
                        }
                    }
                }
            }

            if (search.isNotBlank()) {
                item {
                    Text(
                        text = "${searchResults.size} result(s)",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (searchResults.isEmpty()) {
                    item {
                        EmptyState(
                            title = "No module found",
                            message = "Try another keyword, or ask the AI assistant.",
                        )
                    }
                }
                items(searchResults, key = { "search-${it.id}" }) { module ->
                    ModuleRow(module) { onOpenModule(module) }
                }
            } else {
                groups.forEach { (group, modules) ->
                    item(key = "header-${group.name}") {
                        GroupHeader(group, modules.size)
                    }
                    items(modules, key = { it.id }) { module ->
                        ModuleRow(module) { onOpenModule(module) }
                    }
                    item(key = "space-${group.name}") { Spacer(Modifier.height(4.dp)) }
                }
            }
        }
    }
}

@Composable
private fun QuickToolCard(tool: QuickTool, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        modifier = Modifier.width(140.dp),
        shape = RoundedCornerShape(18.dp),
        color = tool.tint.copy(alpha = 0.1f),
        contentColor = MaterialTheme.colorScheme.onSurface,
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(9.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .background(tool.tint.copy(alpha = 0.16f), RoundedCornerShape(11.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(tool.icon, contentDescription = null, tint = tool.tint, modifier = Modifier.size(20.dp))
            }
            Text(tool.title, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
            Text(
                tool.subtitle,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun GroupHeader(group: ModuleGroup, count: Int) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(
            modifier = Modifier
                .size(32.dp)
                .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.1f), RoundedCornerShape(10.dp)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(group.icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
        }
        Text(
            group.label,
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.weight(1f),
        )
        Text(
            "$count",
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
fun ModuleRow(module: ModuleSpec, onClick: () -> Unit) {
    AppCard(onClick = onClick, contentPadding = PaddingValues(13.dp)) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.09f), RoundedCornerShape(12.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    module.icon,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(20.dp),
                )
            }
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    module.title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    module.description.ifBlank { module.group.label },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            if (module.readOnly) {
                Surface(
                    shape = RoundedCornerShape(50),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                ) {
                    Text(
                        "View",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                    )
                }
            }
            Icon(
                Icons.Outlined.ChevronRight,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(19.dp),
            )
        }
    }
}
