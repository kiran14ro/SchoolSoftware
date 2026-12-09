package np.schoolsoftware.erp.core.network

import android.os.Build
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import np.schoolsoftware.erp.BuildConfig
import np.schoolsoftware.erp.core.data.AppPreferences
import np.schoolsoftware.erp.core.model.PageResult
import np.schoolsoftware.erp.core.model.appJson
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.model.toPage
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Response
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.io.IOException
import java.util.concurrent.TimeUnit

class ApiException(
    override val message: String,
    val statusCode: Int = 0,
    val body: JsonElement? = null,
) : Exception(message)

class ApiClient(private val prefs: AppPreferences) {

    private val refreshMutex = Mutex()

    @Volatile
    var onSessionExpired: (() -> Unit)? = null

    private val okHttp: OkHttpClient = OkHttpClient.Builder()
        .addInterceptor { chain ->
            val builder = chain.request().newBuilder()
                .header("Accept", "application/json")
                .header("X-Client-Platform", "android")
                .header("X-Client-Version", BuildConfig.VERSION_NAME)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
                builder.header("User-Agent", "SchoolSoftware-Android/${BuildConfig.VERSION_NAME}")
            }
            prefs.accessToken?.takeIf { it.isNotBlank() }?.let {
                builder.header("Authorization", "Bearer $it")
            }
            chain.proceed(builder.build())
        }
        .addInterceptor(
            HttpLoggingInterceptor().apply {
                level = if (BuildConfig.DEBUG) {
                    HttpLoggingInterceptor.Level.BASIC
                } else {
                    HttpLoggingInterceptor.Level.NONE
                }
            },
        )
        // Free cloud hosting spins the server down after idle periods; the first
        // request can take ~50s while it boots. Keep the client patient instead
        // of failing with a generic network error.
        .connectTimeout(60, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(120, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()

    private val service: ApiService = Retrofit.Builder()
        .baseUrl("http://localhost/")
        .client(okHttp)
        .addConverterFactory(appJson.asConverterFactory("application/json".toMediaType()))
        .build()
        .create(ApiService::class.java)

    fun absoluteUrl(path: String): String {
        if (path.startsWith("http://") || path.startsWith("https://")) return path
        return prefs.serverUrl + path.trimStart('/')
    }

    fun mediaUrl(path: String?): String? {
        if (path.isNullOrBlank()) return null
        if (path.startsWith("http://") || path.startsWith("https://")) return path
        return prefs.mediaBaseUrl() + "/" + path.trimStart('/')
    }

    suspend fun login(
        serverUrl: String,
        username: String,
        password: String,
    ): JsonObject {
        val base = AppPreferences.normalizeServerUrl(serverUrl)
        val response = execute(base) {
            it.post(
                base + "auth/login/",
                buildJsonObject {
                    put("username", username.trim())
                    put("password", password)
                },
            )
        }
        val body = unwrap(response)
        return body.asObjectOrNull() ?: throw ApiException("Unexpected login response.")
    }

    suspend fun testServer(serverUrl: String): String {
        val base = AppPreferences.normalizeServerUrl(serverUrl)
        // /api/ itself is not a route (Django answers 404), so the old test
        // reported "Server returned HTTP 404" even when the server was healthy.
        // The health endpoint is the one thing every deployment exposes.
        val root = base.replace(Regex("/api/?$"), "").trimEnd('/')
        val response = execute(root) { it.get("$root/health/") }
        if (!response.isSuccessful) {
            throw ApiException("Server returned HTTP ${response.code()}.", response.code(), parseError(response))
        }
        val body = response.body()?.asObjectOrNull()
        return if (body?.str("status") == "ok") "Connection successful" else "Server reachable"
    }

    suspend fun get(path: String, query: Map<String, String> = emptyMap()): JsonElement =
        request { it.get(absoluteUrl(path), cleanQuery(query)) }

    suspend fun getPage(
        path: String,
        page: Int = 1,
        pageSize: Int = 50,
        search: String = "",
        query: Map<String, String> = emptyMap(),
    ): PageResult {
        val params = LinkedHashMap<String, String>()
        params.putAll(query)
        params["page"] = page.toString()
        params["page_size"] = pageSize.toString()
        if (search.isNotBlank()) params["search"] = search.trim()
        return get(path, params).toPage(page)
    }

    suspend fun post(path: String, body: JsonElement): JsonElement =
        request { it.post(absoluteUrl(path), body) }

    /**
     * Multipart POST: text fields plus one optional file. Used where the
     * server reads `request.FILES` - a homework photo, a hand-in picture.
     * The content type is left to OkHttp so the boundary is never broken.
     */
    suspend fun upload(
        path: String,
        fields: Map<String, String> = emptyMap(),
        fileField: String? = null,
        fileName: String? = null,
        bytes: ByteArray? = null,
        mimeType: String = "image/jpeg",
    ): JsonElement {
        val parts = mutableListOf<MultipartBody.Part>()
        fields.forEach { (key, value) ->
            if (value.isNotBlank()) parts += MultipartBody.Part.createFormData(key, value)
        }
        if (fileField != null && bytes != null) {
            parts += MultipartBody.Part.createFormData(
                fileField,
                fileName?.ifBlank { "photo.jpg" } ?: "photo.jpg",
                bytes.toRequestBody(mimeType.toMediaType()),
            )
        }
        require(parts.isNotEmpty()) { "Nothing to upload." }
        return request { it.upload(absoluteUrl(path), parts) }
    }

    suspend fun patch(path: String, body: JsonElement): JsonElement =
        request { it.patch(absoluteUrl(path), body) }

    suspend fun put(path: String, body: JsonElement): JsonElement =
        request { it.put(absoluteUrl(path), body) }

    suspend fun delete(path: String): JsonElement =
        request { it.delete(absoluteUrl(path)) }

    suspend fun options(path: String, query: Map<String, String> = emptyMap()): JsonElement =
        request { it.options(absoluteUrl(path), cleanQuery(query)) }

    suspend fun refreshTokens(): Boolean = refreshMutex.withLock {
        val refresh = prefs.refreshToken?.takeIf { it.isNotBlank() } ?: return@withLock false
        val response = try {
            service.post(
                absoluteUrl("auth/refresh/"),
                buildJsonObject { put("refresh", refresh) },
            )
        } catch (_: Exception) {
            return@withLock false
        }
        if (!response.isSuccessful) {
            return@withLock false
        }
        val body = response.body()?.asObjectOrNull() ?: return@withLock false
        val access = body.str("access")
        if (access.isBlank()) return@withLock false
        prefs.accessToken = access
        val rotated = body.str("refresh")
        if (rotated.isNotBlank()) prefs.refreshToken = rotated
        true
    }

    private suspend fun request(block: suspend (ApiService) -> Response<JsonElement>): JsonElement {
        var response = execute(block = block)
        if (response.code() == 401 && prefs.refreshToken != null) {
            if (refreshTokens()) {
                response = execute(block = block)
            } else {
                prefs.clearSession()
                onSessionExpired?.invoke()
            }
        }
        return unwrap(response)
    }

    /**
     * Run one HTTP call and turn a connection failure into a message a person
     * can act on. OkHttp's own text ("Failed to connect to /10.0.2.2:8000",
     * "Unable to resolve host") does not say *which* server or what to do - and
     * on mobile that is almost always a stale tunnel URL saved in Settings.
     */
    private suspend fun execute(
        displayUrl: String = prefs.serverUrl,
        block: suspend (ApiService) -> Response<JsonElement>,
    ): Response<JsonElement> {
        return try {
            block(service)
        } catch (t: IOException) {
            throw ApiException(
                "Cannot reach $displayUrl — check the Server URL in Settings " +
                    "and your internet connection.",
                0,
                null,
            )
        } catch (t: IllegalArgumentException) {
            throw ApiException("Invalid Server URL: $displayUrl", 0, null)
        }
    }

    private fun unwrap(response: Response<JsonElement>): JsonElement {
        if (!response.isSuccessful) {
            val parsed = parseError(response)
            val message = parsed.errorMessage().ifBlank { "Request failed (HTTP ${response.code()})." }
            throw ApiException(message, response.code(), parsed)
        }
        return response.body() ?: JsonNull
    }

    private fun parseError(response: Response<JsonElement>): JsonElement? {
        return try {
            val raw = response.errorBody()?.string()
            if (raw.isNullOrBlank()) null else appJson.parseToJsonElement(raw)
        } catch (_: Exception) {
            null
        }
    }

    private fun JsonElement?.errorMessage(): String = when (this) {
        null, JsonNull -> ""
        is JsonPrimitive -> content
        is JsonArray -> joinToString("; ") { it.errorMessage() }.trim(';', ' ')
        is JsonObject -> {
            val preferred = listOf("detail", "error", "message", "non_field_errors")
                .firstNotNullOfOrNull { key ->
                    this[key]?.errorMessage()?.takeIf { it.isNotBlank() }
                }
            preferred ?: entries.joinToString("; ") { (key, value) ->
                val text = value.errorMessage()
                if (text.isBlank()) "" else "${key.replace('_', ' ')}: $text"
            }.trim(';', ' ')
        }
        else -> toString()
    }

    private fun cleanQuery(query: Map<String, String>): Map<String, String> =
        query.filterValues { it.isNotBlank() }

    companion object {
        fun primitive(value: String): JsonPrimitive = JsonPrimitive(value)
    }
}
