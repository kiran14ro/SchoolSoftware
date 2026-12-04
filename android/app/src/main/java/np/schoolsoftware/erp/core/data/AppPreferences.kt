package np.schoolsoftware.erp.core.data

import android.content.Context
import android.content.SharedPreferences
import android.util.Log
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import np.schoolsoftware.erp.BuildConfig

class AppPreferences(context: Context) {

    private val prefs: SharedPreferences = createPreferences(context)

    private fun createPreferences(context: Context): SharedPreferences {
        return try {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                context,
                "schoolsoftware_secure",
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
            )
        } catch (t: Throwable) {
            Log.w("AppPreferences", "Encrypted preferences unavailable, using private prefs", t)
            context.getSharedPreferences("schoolsoftware_fallback", Context.MODE_PRIVATE)
        }
    }

    var serverUrl: String
        get() = prefs.getString(KEY_SERVER_URL, null) ?: normalizeServerUrl(BuildConfig.DEFAULT_SERVER_URL)
        set(value) {
            prefs.edit().putString(KEY_SERVER_URL, normalizeServerUrl(value)).apply()
        }

    var accessToken: String?
        get() = prefs.getString(KEY_ACCESS, null)
        set(value) {
            prefs.edit().putString(KEY_ACCESS, value).apply()
        }

    var refreshToken: String?
        get() = prefs.getString(KEY_REFRESH, null)
        set(value) {
            prefs.edit().putString(KEY_REFRESH, value).apply()
        }

    var userJson: String?
        get() = prefs.getString(KEY_USER, null)
        set(value) {
            prefs.edit().putString(KEY_USER, value).apply()
        }

    var appliedDefaultUrl: String?
        get() = prefs.getString(KEY_APPLIED_DEFAULT_URL, null)
        set(value) {
            prefs.edit().putString(KEY_APPLIED_DEFAULT_URL, value).apply()
        }

    var themeName: String
        get() = prefs.getString(KEY_THEME, "Professional Green") ?: "Professional Green"
        set(value) {
            prefs.edit().putString(KEY_THEME, value).apply()
        }

    /** Apply a newly baked server URL after an app update (keeps the session). */
    fun syncDefaultUrl() {
        val default = normalizeServerUrl(BuildConfig.DEFAULT_SERVER_URL)
        if (appliedDefaultUrl != default) {
            serverUrl = default
            appliedDefaultUrl = default
        }
    }

    fun clearSession() {
        prefs.edit()
            .remove(KEY_ACCESS)
            .remove(KEY_REFRESH)
            .remove(KEY_USER)
            .apply()
    }

    fun mediaBaseUrl(): String = serverUrl.replace(Regex("/api/?$"), "").trimEnd('/')

    companion object {
        private const val KEY_SERVER_URL = "server_url"
        private const val KEY_ACCESS = "access_token"
        private const val KEY_REFRESH = "refresh_token"
        private const val KEY_USER = "user_json"
        private const val KEY_APPLIED_DEFAULT_URL = "applied_default_url"
        private const val KEY_THEME = "theme_name"

        fun normalizeServerUrl(raw: String): String {
            var value = raw.trim()
            if (value.isBlank()) value = BuildConfig.DEFAULT_SERVER_URL
            if (!value.startsWith("http://", true) && !value.startsWith("https://", true)) {
                value = "http://$value"
            }
            value = value.trimEnd('/')
            if (!value.endsWith("/api", ignoreCase = true)) {
                value = "$value/api"
            }
            return "$value/"
        }
    }
}
