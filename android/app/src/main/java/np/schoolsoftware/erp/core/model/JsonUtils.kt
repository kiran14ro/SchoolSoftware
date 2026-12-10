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

/**
 * Fields that name a record, tried in order before the generic scan below.
 *
 * This list is what every module screen falls back to, so it has to cover the
 * names each app area happens to use - a library row is a `member_name`, a
 * transport row a `vehicle_no`, an audit row an `object_repr`, and none of
 * those are "name".
 */
private val TITLE_KEYS = listOf(
    "full_name", "name", "title", "student_name", "employee_name", "book_title",
    "payment_no", "invoice_no", "voucher_no", "receipt_no", "admission_no",
    "employee_code", "application_no", "payslip_no", "code", "username",
    "member_name", "teacher_name", "subject_name", "fee_head_name", "account_name",
    "route_name", "vehicle_no", "room_no", "day_name", "batch_no", "indicator_name",
    "library_name", "model_name", "user_name", "object_repr", "document_number",
    "label", "model",
)

/**
 * Field-name endings that read as a label rather than a value.
 *
 * Most modules keep their record's name under a key the shared list has never
 * heard of, and without this scan every one of those lists rendered as
 * "Record #12" - a fallback that is useless to anyone reading it.
 */
private val TITLE_KEY_SUFFIXES = listOf(
    "_name", "_no", "_title", "_label", "_code", "_repr", "_mode", "_type",
)

/**
 * Names that describe *where* a record sits rather than *what* it is, so they
 * must not win the scan: `class_room_name` would otherwise title every fee
 * structure "Class 5" instead of the fee head it actually is.
 */
private val CONTEXT_TITLE_KEYS = setOf(
    "class_room_name", "class_name", "section_name", "academic_year_name",
    "category_name", "department_name", "designation_name", "status_display",
)

/** The record's own name, or "" when it does not expose one. */
fun JsonObject.titleCandidate(): String {
    for (key in TITLE_KEYS) {
        displayValue(key).takeIf { it.isNotBlank() }?.let { return it }
    }
    for ((key, value) in entries) {
        if (key == "id" || key == "uuid" || key == "pk") continue
        if (key.endsWith("_bs") || key in CONTEXT_TITLE_KEYS) continue
        if (TITLE_KEY_SUFFIXES.none { key.endsWith(it) }) continue
        // `document_type` sits beside `document_type_name`; the raw FK id is
        // not a name, and neither is a bare number standing in for one.
        if (this["${key}_name"] != null) continue
        val text = displayValue(key)
        if (text.isBlank()) continue
        if (text.toIntOrNull() != null && !(key.endsWith("_no") || key.endsWith("_code"))) continue
        return text
    }
    return ""
}

fun JsonObject.recordTitle(): String =
    titleCandidate().ifBlank { "Record #${firstNonBlank("id", "uuid", "pk")}" }

private val DATE_KEY_HINTS = listOf("date", "_at", "expiry", "joining", "birth")

fun isDateLikeKey(key: String): Boolean {
    if (key.endsWith("_bs", ignoreCase = true)) return false
    if (key == "date_bs" || key == "date") return key == "date"
    return DATE_KEY_HINTS.any { key.contains(it, ignoreCase = true) }
}

// Status / is_active values are not shown on the mobile pages - they are
// still returned by the API (filters, defaults, data) and just are not
// displayed as a badge or subtitle.
private val STATUS_DISPLAY_KEYS = setOf("status", "status_display", "is_active")

fun JsonObject.recordSubtitle(): String = listOf(
    "class_room_name", "class_name", "section_name", "father_name", "admission_no",
    "student_name", "category_name",
    "designation_name", "department_name", "academic_year_name",
    "date", "date_bs", "amount", "balance", "description",
)
    .firstNotNullOfOrNull { key -> displayValue(key).takeIf { it.isNotBlank() && key !in STATUS_DISPLAY_KEYS } }
    .orEmpty()

fun JsonObject.recordBadge(): String = firstNonBlank(
    "payment_mode", "role", "type", "category_name",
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
                // Skip raw FK field when a *_name display field exists in the same record
                // (e.g. skip "academic_year" when "academic_year_name" is present)
                !(
                    !key.endsWith("_name") &&
                    this["${key}_name"] != null
                ) &&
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

fun extractLabel(item: JsonObject): String =
    item.titleCandidate().ifBlank { "Record #${extractId(item)}" }
