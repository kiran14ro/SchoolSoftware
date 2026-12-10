package np.schoolsoftware.erp.features.auth

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.features.ai.AiChatScreen
import np.schoolsoftware.erp.features.attendance.AttendanceMarkerScreen
import np.schoolsoftware.erp.features.dashboard.DashboardScreen
import np.schoolsoftware.erp.features.exams.MarksEntryScreen
import np.schoolsoftware.erp.features.exams.MarksheetScreen
import np.schoolsoftware.erp.features.homework.HomeworkScreen
import np.schoolsoftware.erp.features.fees.FeeCollectionScreen
import np.schoolsoftware.erp.features.modules.ModuleCreateScreen
import np.schoolsoftware.erp.features.modules.ModuleDetailScreen
import np.schoolsoftware.erp.features.modules.ModuleEditScreen
import np.schoolsoftware.erp.features.modules.ModuleListScreen
import np.schoolsoftware.erp.features.modules.ModuleCatalog
import np.schoolsoftware.erp.features.modules.ModulesHomeScreen
import np.schoolsoftware.erp.features.navigation.AppScreen
import np.schoolsoftware.erp.features.navigation.RoleAccess
import np.schoolsoftware.erp.features.navigation.tabsForRole
import np.schoolsoftware.erp.features.portal.PortalScreen
import np.schoolsoftware.erp.features.reports.ReportsScreen
import np.schoolsoftware.erp.features.settings.SettingsScreen
import np.schoolsoftware.erp.features.setup.SetupScreen

@Composable
fun AppShell() {
    val app = LocalApp.current
    val role = app.session.role
    val tabs = remember(role) { tabsForRole(role) }
    var activeTab by remember(role) { mutableIntStateOf(0) }
    var stack by remember(role) { mutableStateOf(listOf(tabs.first().screen)) }
    // Keeps every screen's rememberSaveable state while it sits below the
    // top of the stack: opening a record and pressing back returns to the
    // list exactly as it was (search, page, scroll), not reset to the top.
    val screenState = rememberSaveableStateHolder()

    val current = stack.last()

    fun push(screen: AppScreen) {
        stack = stack + screen
    }

    fun pop() {
        if (stack.size > 1) stack = stack.dropLast(1)
    }

    fun switchTab(index: Int) {
        activeTab = index
        stack = listOf(tabs[index].screen)
    }

    fun replaceCurrent(screen: AppScreen) {
        stack = stack.dropLast(1) + screen
    }

    BackHandler(enabled = stack.size > 1) { pop() }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        bottomBar = {
            NavigationBar(
                containerColor = MaterialTheme.colorScheme.surface,
                tonalElevation = 2.dp,
            ) {
                tabs.forEachIndexed { index, tab ->
                    NavigationBarItem(
                        selected = activeTab == index,
                        onClick = { switchTab(index) },
                        icon = {
                            Icon(
                                imageVector = tab.icon,
                                contentDescription = tab.label,
                            )
                        },
                        label = {
                            Text(tab.label, style = MaterialTheme.typography.labelSmall)
                        },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = MaterialTheme.colorScheme.primary,
                            selectedTextColor = MaterialTheme.colorScheme.primary,
                            indicatorColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
                        ),
                    )
                }
            }
        },
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            screenState.SaveableStateProvider(key = "${stack.lastIndex}|$current") {
                when (current) {
                    AppScreen.Dashboard -> DashboardScreen(
                        onOpenScreen = { push(it) },
                        onOpenModule = { push(AppScreen.ModuleList(it)) },
                    )

                    AppScreen.Modules -> ModulesHomeScreen(
                        onOpenModule = { push(AppScreen.ModuleList(it.id)) },
                        onOpenScreen = { push(it) },
                    )

                    AppScreen.Reports -> if (RoleAccess.canViewReports(role)) {
                        ReportsScreen(onBack = null)
                    } else {
                        EmptyState("Reports are not available for your role.")
                    }

                    AppScreen.AiChat -> AiChatScreen(onBack = null)

                    AppScreen.Portal -> if (RoleAccess.canUsePortal(role)) {
                        PortalScreen(onBack = null)
                    } else {
                        EmptyState("Portal is not available for your role.")
                    }

                    AppScreen.Settings -> SettingsScreen(onBack = null)

                    AppScreen.Setup -> if (role == "ADMIN" || role == "ACCOUNTANT") {
                        SetupScreen(onBack = null)
                    } else {
                        EmptyState("Setup is only available for administrators and accountants.")
                    }

                    AppScreen.AttendanceMarker -> if (RoleAccess.canMarkAttendance(role)) {
                        AttendanceMarkerScreen(onBack = { pop() })
                    } else {
                        EmptyState("Only admins and teachers can mark attendance.")
                    }

                    AppScreen.MarksEntry -> if (RoleAccess.canEnterMarks(role)) {
                        MarksEntryScreen(onBack = { pop() })
                    } else {
                        EmptyState("Only admins and teachers can enter marks.")
                    }

                    AppScreen.Marksheet -> if (RoleAccess.canUseMarksheet(role)) {
                        MarksheetScreen(onBack = { pop() })
                    } else {
                        EmptyState("Only admins, teachers, accountants and students can view marksheets.")
                    }

                    AppScreen.FeeCollection -> if (RoleAccess.canCollectFee(role)) {
                        FeeCollectionScreen(onBack = { pop() })
                    } else {
                        EmptyState("Only the finance desk can collect fees.")
                    }

                    AppScreen.Homework -> if (RoleAccess.canViewHomework(role)) {
                        HomeworkScreen(onBack = { pop() })
                    } else {
                        EmptyState("Only teachers, students and parents can use homework.")
                    }

                    is AppScreen.ModuleList -> if (!ModuleCatalog.canView(current.moduleId, role)) {
                        EmptyState("This module is not available for your role.")
                    } else {
                        ModuleListScreen(
                            moduleId = current.moduleId,
                            onBack = { pop() },
                            onOpenRecord = { push(AppScreen.ModuleDetail(current.moduleId, it)) },
                            onCreate = {
                                if (ModuleCatalog.canWrite(current.moduleId, role)) {
                                    push(AppScreen.ModuleCreate(current.moduleId))
                                }
                            },
                            onOpenScreen = { push(it) },
                        )
                    }

                    is AppScreen.ModuleCreate -> if (!ModuleCatalog.canWrite(current.moduleId, role)) {
                        EmptyState("Your role cannot create records in this module.")
                    } else {
                        ModuleCreateScreen(
                            moduleId = current.moduleId,
                            onBack = { pop() },
                            onSaved = { id ->
                                replaceCurrent(AppScreen.ModuleDetail(current.moduleId, id))
                            },
                        )
                    }

                    is AppScreen.ModuleDetail -> if (!ModuleCatalog.canView(current.moduleId, role)) {
                        EmptyState("This module is not available for your role.")
                    } else {
                        ModuleDetailScreen(
                            moduleId = current.moduleId,
                            recordId = current.recordId,
                            onBack = { pop() },
                            onEdit = {
                                if (ModuleCatalog.canWrite(current.moduleId, role)) {
                                    push(AppScreen.ModuleEdit(current.moduleId, current.recordId))
                                }
                            },
                            onDeleted = { pop() },
                            onOpenRelated = { id, recordId ->
                                if (ModuleCatalog.canView(id, role)) {
                                    push(AppScreen.ModuleDetail(id, recordId))
                                }
                            },
                        )
                    }

                    is AppScreen.ModuleEdit -> if (!ModuleCatalog.canWrite(current.moduleId, role)) {
                        EmptyState("Your role cannot edit records in this module.")
                    } else {
                        ModuleEditScreen(
                            moduleId = current.moduleId,
                            recordId = current.recordId,
                            onBack = { pop() },
                            onSaved = { pop() },
                        )
                    }
                }
            }
        }
    }
}
