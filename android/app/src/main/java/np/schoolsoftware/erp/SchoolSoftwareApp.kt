package np.schoolsoftware.erp

import android.app.Application

class SchoolSoftwareApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
    }
}
