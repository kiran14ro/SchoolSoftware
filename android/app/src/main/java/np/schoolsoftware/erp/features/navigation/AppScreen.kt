package np.schoolsoftware.erp.features.navigation

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material.icons.outlined.GridView
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.TrendingUp
import androidx.compose.ui.graphics.vector.ImageVector

sealed interface AppScreen {
    data object Dashboard : AppScreen
    data object Modules : AppScreen
    data object Reports : AppScreen
    data object AiChat : AppScreen
    data object Portal : AppScreen
    data object Settings : AppScreen
    data object Setup : AppScreen
    data object AttendanceMarker : AppScreen
    data object MarksEntry : AppScreen
    data object Marksheet : AppScreen
    data object FeeCollection : AppScreen
    data object Homework : AppScreen

    data class ModuleList(val moduleId: String) : AppScreen
    data class ModuleCreate(val moduleId: String) : AppScreen
    data class ModuleDetail(val moduleId: String, val recordId: String) : AppScreen
    data class ModuleEdit(val moduleId: String, val recordId: String) : AppScreen
}

data class BottomTab(
    val screen: AppScreen,
    val label: String,
    val icon: ImageVector,
)

fun tabsForRole(role: String): List<BottomTab> {
    val dashboard = BottomTab(AppScreen.Dashboard, "Home", Icons.Outlined.Dashboard)
    val modules = BottomTab(AppScreen.Modules, "Modules", Icons.Outlined.GridView)
    val reports = BottomTab(AppScreen.Reports, "Reports", Icons.Outlined.TrendingUp)
    val ai = BottomTab(AppScreen.AiChat, "AI", Icons.Outlined.AutoAwesome)
    val portal = BottomTab(AppScreen.Portal, "Portal", Icons.Outlined.Person)
    val settings = BottomTab(AppScreen.Settings, "Settings", Icons.Outlined.Settings)
    val setup = BottomTab(AppScreen.Setup, "Setup", Icons.Outlined.Tune)

    return when (role) {
        "ADMIN", "ACCOUNTANT" -> listOf(dashboard, modules, setup, reports, ai, settings)
        "TEACHER" -> listOf(dashboard, modules, portal, ai, settings)
        "STUDENT", "PARENT" -> listOf(dashboard, modules, portal, ai, settings)
        else -> listOf(dashboard, modules, portal, ai, settings)
    }
}
