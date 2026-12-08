package np.schoolsoftware.erp.core.network

import kotlinx.serialization.json.JsonElement
import okhttp3.MultipartBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.HTTP
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Part
import retrofit2.http.QueryMap
import retrofit2.http.Url

interface ApiService {

    @GET
    suspend fun get(
        @Url url: String,
        @QueryMap query: Map<String, String> = emptyMap(),
    ): Response<JsonElement>

    @POST
    suspend fun post(
        @Url url: String,
        @Body body: JsonElement,
    ): Response<JsonElement>

    /** Multipart POST - how a photo reaches the server (never set the
     * Content-Type by hand: OkHttp must add the boundary itself). */
    @Multipart
    @POST
    suspend fun upload(
        @Url url: String,
        @Part parts: List<MultipartBody.Part>,
    ): Response<JsonElement>

    @PATCH
    suspend fun patch(
        @Url url: String,
        @Body body: JsonElement,
    ): Response<JsonElement>

    @PUT
    suspend fun put(
        @Url url: String,
        @Body body: JsonElement,
    ): Response<JsonElement>

    @DELETE
    suspend fun delete(@Url url: String): Response<JsonElement>

    @HTTP(method = "OPTIONS", path = "", hasBody = false)
    suspend fun options(
        @Url url: String,
        @QueryMap query: Map<String, String> = emptyMap(),
    ): Response<JsonElement>
}
