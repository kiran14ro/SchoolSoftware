package np.schoolsoftware.erp.core.data

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.serialization.json.JsonObject
import np.schoolsoftware.erp.core.model.appJson
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.network.ApiClient
import np.schoolsoftware.erp.core.network.ApiException

class SessionManager(
    private val prefs: AppPreferences,
    private val api: ApiClient,
) {
    var user by mutableStateOf<JsonObject?>(readUser())
        private set
    var serverUrl by mutableStateOf(prefs.serverUrl)
        private set
    var isAuthenticated by mutableStateOf(prefs.accessToken != null)
        private set

    val role: String get() = user?.str("role").orEmpty()
    val displayName: String
        get() = user?.str("full_name").orEmpty().ifBlank {
            user?.str("username").orEmpty().ifBlank { "School User" }
        }
    val username: String get() = user?.str("username").orEmpty()
    val email: String get() = user?.str("email").orEmpty()
    val phone: String get() = user?.str("phone").orEmpty()
    val roleLabel: String get() = role.lowercase().replaceFirstChar { it.titlecase() }

    suspend fun login(
        rawServerUrl: String,
        username: String,
        password: String,
    ): Result<Unit> {
        return try {
            val normalized = AppPreferences.normalizeServerUrl(rawServerUrl)
            val body = api.login(normalized, username, password)
            val access = body.str("access")
            val refresh = body.str("refresh")
            val userObject = body["user"].asObjectOrNull()
            if (access.isBlank() || refresh.isBlank()) {
                return Result.failure(ApiException("Login response did not include tokens."))
            }
            prefs.serverUrl = normalized
            prefs.accessToken = access
            prefs.refreshToken = refresh
            val safeUser = userObject ?: JsonObject(emptyMap())
            prefs.userJson = appJson.encodeToString(JsonObject.serializer(), safeUser)
            serverUrl = normalized
            user = safeUser
            isAuthenticated = true
            Result.success(Unit)
        } catch (t: Throwable) {
            val message = t.message?.takeIf { it.isNotBlank() } ?: "Could not reach the server."
            Result.failure(ApiException(message))
        }
    }

    suspend fun restoreSession() {
        if (prefs.accessToken == null) {
            isAuthenticated = false
            return
        }
        try {
            val profile = api.get("auth/profile/").asObjectOrNull()
            if (profile != null) {
                user = profile
                prefs.userJson = appJson.encodeToString(JsonObject.serializer(), profile)
            }
        } catch (t: ApiException) {
            if (t.statusCode == 401 || t.statusCode == 403) {
                logout()
            }
            // Network failures keep the cached session so the app can work again
            // when connectivity returns.
        } catch (_: Exception) {
            // Keep the cached user for offline startup.
        }
        isAuthenticated = prefs.accessToken != null
    }

    fun forceLogout() {
        prefs.clearSession()
        user = null
        isAuthenticated = false
    }

    fun logout() = forceLogout()

    fun updateServerUrl(raw: String) {
        val normalized = AppPreferences.normalizeServerUrl(raw)
        prefs.serverUrl = normalized
        serverUrl = normalized
    }

    fun updateProfile(profile: JsonObject) {
        user = profile
        prefs.userJson = appJson.encodeToString(JsonObject.serializer(), profile)
    }

    private fun readUser(): JsonObject? {
        val raw = prefs.userJson ?: return null
        return try {
            appJson.parseToJsonElement(raw).asObjectOrNull()
        } catch (_: Exception) {
            null
        }
    }
}
