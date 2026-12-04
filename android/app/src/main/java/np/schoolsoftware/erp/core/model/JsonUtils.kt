package np.schoolsoftware.erp.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.text.DecimalFormat
import java.util.Locale

val appJson: Json = Json {
    ignoreUnknownKeys = true
    isLenient = true
    explicitNulls = false
    encodeDefaults = true
    coerceInputValues = true
}

fun JsonElement?.asObjectOrNull(): JsonObject? = when (this) {
    is JsonObject -> this
    is JsonArray -> firstOrNull()?.asObjectOrNull()
    else -> null
}

fun JsonElement?.asList(): List<JsonElement> = when (this) {
    is JsonArray -> this.toList()
    is JsonObject -> this["results"]?.asList().orEmpty()
    is JsonNull, null -> emptyList()
    else -> listOf(this)
}

fun JsonObject.obj(key: String): JsonObject? = this[key].asObjectOrNull()
fun JsonObject.arr(key: String): List<JsonElement> = this[key].asList()
fun JsonObject.str(key: String): String {
    val value = this[key] ?: return ""
    return when (value) {
        is JsonPrimitive -> value.contentOrNull.orEmpty()
        is JsonNull -> ""
        else -> value.toString()
    }
}

fun JsonObject.number(key: String): Double =
    this[key]?.let { element ->
        when (element) {
            is JsonPrimitive -> element.doubleOrNull ?: element.contentOrNull?.toDoubleOrNull()
            else -> null
        }
    } ?: 0.0

fun JsonObject.int(key: String): Int =
    this[key]?.jsonPrimitive?.intOrNull ?: number(key).toInt()

fun JsonObject.long(key: String): Long =
    this[key]?.jsonPrimitive?.contentOrNull?.toLongOrNull() ?: number(key).toLong()

fun JsonObject.bool(key: String): Boolean =
    this[key]?.jsonPrimitive?.booleanOrNull
        ?: (this[key]?.jsonPrimitive?.contentOrNull?.equals("true", true) == true)

fun JsonObject.hasValue(key: String): Boolean {
    val value = this[key] ?: return false
    if (value is JsonNull) return false
    return when (value) {
        is JsonPrimitive -> value.contentOrNull?.isNotBlank() == true
        is JsonArray -> value.isNotEmpty()
        is JsonObject -> value.isNotEmpty()
    }
}

fun JsonObject.firstNonBlank(vararg keys: String): String {
    for (key in keys) {
        val value = str(key).trim()
        if (value.isNotBlank()) return value
    }
    return ""
}

fun JsonObject.displayValue(key: String): String {
    val element = this[key] ?: return ""
    if (isDateLikeKey(key)) {
        val raw = if (element is JsonPrimitive) element.contentOrNull.orEmpty() else ""
        return NepaliDates.display(raw)
    }
    return when (element) {
        is JsonNull -> ""
        is JsonPrimitive -> element.contentOrNull.orEmpty()
        is JsonArray -> element.joinToString(", ") { item ->
            if (item is JsonObject) item.firstNonBlank("name", "label", "title", "full_name", "id") else item.toString().trim('"')
        }
        is JsonObject -> element.firstNonBlank("name", "label", "title", "full_name", "display_name", "id")
    }
}

fun JsonObject.recordTitle(): String = firstNonBlank(
    "full_name", "name", "title", "student_name", "employee_name", "book_title",
    "payment_no", "invoice_no", "voucher_no", "receipt_no", "admission_no",
    "employee_code", "application_no", "payslip_no", "code", "username",
).ifBlank { "Record #${str("id")}" }

private val DATE_KEY_HINTS = listOf("date", "_at", "expiry", "joining", "birth")

fun isDateLikeKey(key: String): Boolean {
    if (key.endsWith("_bs", ignoreCase = true)) return false
    if (key == "date_bs" || key == "date") return key == "date"
    return DATE_KEY_HINTS.any { key.contains(it, ignoreCase = true) }
}

fun JsonObject.recordSubtitle(): String = listOf(
    "class_room_name", "class_name", "section_name", "student_name", "category_name",
    "designation_name", "department_name", "academic_year_name", "status_display",
    "status", "date", "date_bs", "amount", "balance", "description",
)
    .firstNotNullOfOrNull { key -> displayValue(key).takeIf { it.isNotBlank() } }
    .orEmpty()

fun JsonObject.recordBadge(): String = firstNonBlank(
    "status_display", "status", "payment_mode", "role", "type", "category_name",
)

fun JsonElement.prettyJson(): String = appJson.encodeToString(JsonElement.serializer(), this)

fun formatMoney(value: Any?): String {
    val number = when (value) {
        is Number -> value.toDouble()
        is String -> value.toDoubleOrNull() ?: 0.0
        is JsonPrimitive -> value.contentOrNull?.toDoubleOrNull() ?: 0.0
        else -> 0.0
    }
    val formatter = DecimalFormat("#,##0.##")
    return "NPR ${formatter.format(number)}"
}

fun JsonObject.money(key: String): String = formatMoney(this[key])

fun formatDate(value: String?): String = NepaliDates.display(value)

fun humanizeKey(key: String): String = key
    .replace(Regex("([a-z0-9])([A-Z])"), "$1 $2")
    .replace('_', ' ')
    .replace('-', ' ')
    .split(' ')
    .filter { it.isNotBlank() }
    .joinToString(" ") { word ->
        word.replaceFirstChar { if (it.isLowerCase()) it.titlecase(Locale.US) else it.toString() }
    }

fun JsonObject.fieldEntries(): List<Pair<String, JsonElement>> {
    val hidden = setOf(
        "id", "url", "created_at", "updated_at", "created_by", "updated_by",
        "password", "profile_pic", "photo",
    )
    return entries
        .filter { (key, value) ->
            key !in hidden &&
                !key.endsWith("_display") &&
                value !is JsonNull &&
                !(value is JsonPrimitive && value.contentOrNull.isNullOrBlank()) &&
                !(value is JsonArray && value.isEmpty()) &&
                !(value is JsonObject && value.isEmpty())
        }
        .map { it.key to it.value }
        .sortedBy { humanizeKey(it.first) }
}

data class PageResult(
    val items: List<JsonObject>,
    val count: Int,
    val next: String?,
    val page: Int,
)

fun JsonElement.toPage(page: Int): PageResult {
    val array = when (this) {
        is JsonObject -> this["results"]?.asList()
            // A detail/singleton endpoint returns the object itself.
            ?: listOf(this)
        is JsonArray -> toList()
        else -> emptyList()
    }
    val objects = array.mapNotNull { it.asObjectOrNull() }
    val count = if (this is JsonObject) int("count").takeIf { containsKey("count") } ?: objects.size else objects.size
    val next = if (this is JsonObject) str("next").ifBlank { null } else null
    return PageResult(objects, count, next, page)
}

fun extractId(item: JsonObject): String = item.firstNonBlank("id", "uuid", "pk")

fun extractLabel(item: JsonObject): String = item.firstNonBlank(
    "name", "full_name", "title", "label", "book_title", "employee_code",
    "admission_no", "invoice_no", "payment_no", "username",
).ifBlank { "Record #${extractId(item)}" }
