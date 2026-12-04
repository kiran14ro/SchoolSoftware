package np.schoolsoftware.erp.core

import androidx.compose.runtime.staticCompositionLocalOf
import np.schoolsoftware.erp.AppContainer

val LocalApp = staticCompositionLocalOf<AppContainer> {
    error("AppContainer is not available in this composition.")
}
