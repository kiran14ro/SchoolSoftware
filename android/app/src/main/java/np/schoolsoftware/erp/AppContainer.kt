package np.schoolsoftware.erp

import android.content.Context
import np.schoolsoftware.erp.core.data.AppPreferences
import np.schoolsoftware.erp.core.data.SessionManager
import np.schoolsoftware.erp.core.network.ApiClient
import androidx.compose.runtime.mutableStateOf

class AppContainer(context: Context) {
    val preferences = AppPreferences(context.applicationContext).apply { syncDefaultUrl() }
    val api = ApiClient(preferences)
    val themeNameState = mutableStateOf(preferences.themeName)
    val session = SessionManager(preferences, api)

    init {
        api.onSessionExpired = { session.forceLogout() }
    }
}
