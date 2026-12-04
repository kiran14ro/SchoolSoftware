package np.schoolsoftware.erp

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import com.google.android.play.core.appupdate.AppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.InstallState
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.ui.SchoolTheme
import np.schoolsoftware.erp.features.auth.AppRoot

class MainActivity : ComponentActivity() {

    private val appUpdateManager by lazy { AppUpdateManagerFactory.create(applicationContext) }

    private val installStateListener = InstallStateUpdatedListener { state ->
        if (state.installStatus() == InstallStatus.DOWNLOADED) {
            // An update was downloaded and is ready; prompt the user to restart.
            appUpdateManager.completeUpdate()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as SchoolSoftwareApp).container
        setContent {
            val themeName = container.themeNameState.value
            val darkTheme = themeName == "Dark" || (themeName == "System" && androidx.compose.foundation.isSystemInDarkTheme())
            CompositionLocalProvider(LocalApp provides container) {
                SchoolTheme(darkTheme = darkTheme, accentName = container.themeNameState.value) {
                    Surface(modifier = Modifier.fillMaxSize()) {
                        Box(modifier = Modifier.fillMaxSize()) {
                            AppRoot()
                        }
                    }
                }
            }
        }
        checkForAppUpdate()
    }

    override fun onStart() {
        super.onStart()
        appUpdateManager.registerListener(installStateListener)
    }

    override fun onStop() {
        super.onStop()
        appUpdateManager.unregisterListener(installStateListener)
    }

    private fun checkForAppUpdate() {
        appUpdateManager.appUpdateInfo.addOnSuccessListener { appUpdateInfo: AppUpdateInfo ->
            if (appUpdateInfo.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE) {
                appUpdateManager.startUpdateFlowForResult(
                    appUpdateInfo,
                    AppUpdateType.FLEXIBLE,
                    this,
                    12345,
                )
            }
        }
    }
}
