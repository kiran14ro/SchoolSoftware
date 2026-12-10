package np.schoolsoftware.erp.features.modules

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put
import np.schoolsoftware.erp.core.model.appJson
import np.schoolsoftware.erp.core.model.arr
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.bool
import np.schoolsoftware.erp.core.model.NepaliDates
import np.schoolsoftware.erp.core.model.obj
import np.schoolsoftware.erp.core.model.str

data class FieldOption(
    val value: String,
    val label: String,
)

data class ModuleField(
    val name: String,
    val label: String,
    val type: String,
    val required: Boolean,
    val readOnly: Boolean,
    val choices: List<FieldOption>,
    val helpText: String,
    val maxLength: Int?,
    val referenceEndpoint: String?,
) {
    val isChoice: Boolean get() = choices.isNotEmpty() || type == "choice"
    val isBoolean: Boolean get() = type == "boolean"
    val isNumber: Boolean get() =
        type in setOf("integer", "decimal", "float", "number", "double")
    val isJson: Boolean get() = type in setOf("list", "nested object", "object", "dict")
    val isFile: Boolean get() = type.startsWith("file") || type.startsWith("image") || type == "upload"
    val isMultiline: Boolean get() = isJson || type == "string" && (maxLength ?: 0) > 180 ||
        name in setOf("address", "remarks", "description", "narration", "reason", "notes")
}

fun parseModuleFields(response: JsonElement): List<ModuleField> {
    val root = response.asObjectOrNull() ?: return emptyList()
    val actions = root.obj("actions")
    val action = actions?.obj("POST")
        ?: actions?.obj("PUT")
        ?: actions?.obj("PATCH")
        ?: root
    val fieldsElement = action["fields"] ?: action
    val rawFields: List<Pair<String?, JsonObject>> = when (fieldsElement) {
        is JsonArray -> fieldsElement.mapNotNull { it.asObjectOrNull() }.map { null to it }
        is JsonObject -> fieldsElement.entries.mapNotNull { (name, value) ->
            value.asObjectOrNull()?.let { name to it }
        }
        else -> emptyList()
    }
    val fields = rawFields.mapNotNull { (keyName, field) ->
        val name = field.str("name").ifBlank { keyName.orEmpty() }
        if (name.isBlank()) return@mapNotNull null
        val type = field.str("type").ifBlank { "string" }
        val choices = parseChoices(field["choices"])
        ModuleField(
            name = name,
            label = field.str("label").ifBlank { humanize(name) },
            type = type,
            required = field.bool("required"),
            readOnly = field.bool("read_only"),
            choices = choices,
            helpText = field.str("help_text"),
            maxLength = field["max_length"]?.let {
                (it as? JsonPrimitive)?.contentOrNull?.toIntOrNull()
            },
            referenceEndpoint = referenceEndpoint(name),
        )
    }
    // Every date that has a Bikram Sambat mirror (`start_date_bs`, `date_bs`,
    // ...) was showing up twice: once as the real date picker and once as the
    // raw BS character field. The mirror is filled by the server from the AD
    // date, so only the date picker belongs on screen. Two dates, not four.
    val dateFieldNames = fields
        .filter { it.type == "date" || it.type == "datetime" }
        .mapTo(mutableSetOf()) { it.name }
    return fields
        .filterNot { field ->
            field.name.endsWith("_bs") && field.name.removeSuffix("_bs") in dateFieldNames
        }
        .sortedWith(compareBy<ModuleField> { it.readOnly }.thenBy { fieldOrder(it.name) })
}

fun parseModuleFieldsFromRecord(record: JsonObject): List<ModuleField> =
    record.entries
        .filterNot { (name, _) -> name in setOf("id", "uuid", "pk") }
        .map { (name, element) ->
            val primitive = element as? JsonPrimitive
            val content = primitive?.contentOrNull.orEmpty()
            val type = when {
                element is JsonObject -> "object"
                element is JsonArray -> "list"
                primitive?.isString == false && (content == "true" || content == "false") -> "boolean"
                primitive?.isString == false && content.toLongOrNull() != null -> "integer"
                primitive?.isString == false && content.toDoubleOrNull() != null -> "decimal"
                else -> "string"
            }
            ModuleField(
                name = name,
                label = humanize(name),
                type = type,
                required = false,
                readOnly = false,
                choices = emptyList(),
                helpText = "",
                maxLength = null,
                referenceEndpoint = referenceEndpoint(name),
            )
        }
        .sortedWith(compareBy<ModuleField> { it.readOnly }.thenBy { fieldOrder(it.name) })

private fun parseChoices(element: JsonElement?): List<FieldOption> {
    val array = element as? JsonArray ?: return emptyList()
    return array.mapNotNull { choice ->
        when (choice) {
            is JsonObject -> {
                val value = choice.str("value")
                if (value.isBlank()) null else FieldOption(
                    value = value,
                    label = choice.firstNonBlank("display_name", "label", "name", "value"),
                )
            }
            is JsonPrimitive -> {
                val value = choice.contentOrNull.orEmpty()
                if (value.isBlank()) null else FieldOption(value, humanize(value))
            }
            else -> null
        }
    }
}

private fun JsonObject.firstNonBlank(vararg keys: String): String {
    for (key in keys) {
        val value = str(key)
        if (value.isNotBlank()) return value
    }
    return ""
}

private fun humanize(value: String): String = value
    .replace('_', ' ')
    .split(' ')
    .filter { it.isNotBlank() }
    .joinToString(" ") { word -> word.replaceFirstChar { it.uppercase() } }

private fun fieldOrder(name: String): Int = when (name) {
    "name", "title", "full_name", "first_name" -> 0
    "student", "employee" -> 1
    "current_class", "class_room", "section" -> 2
    "academic_year", "date" -> 3
    "amount", "status" -> 4
    else -> 10
}

fun referenceEndpoint(name: String, moduleId: String = ""): String? = when (name) {
    "student" -> "students/"
    "guardian" -> "students/guardians/"
    "current_class", "class_room", "classroom", "applying_for_class" -> "students/classrooms/"
    "section" -> "students/sections/"
    "academic_year" -> "students/academic-years/"
    "faculty" -> "students/faculties/"
    "level" -> "students/levels/"
    "program" -> "students/programs/"
    "student_type" -> "students/types/"
    "batch" -> "students/batches/"
    "group" -> "students/groups/"
    "guardian_relation" -> "students/guardian-relations/"
    "fee_head" -> "fees/heads/"
    "fee_category" -> "fees/categories/"
    "invoice" -> "fees/invoices/"
    "exam" -> "examination/exams/"
    "exam_type" -> "examination/exam-types/"
    "subject" -> "examination/subjects/"
    "grade" -> "examination/grades/"
    "employee" -> "hr/employees/"
    "department" -> "hr/departments/"
    "designation" -> "hr/designations/"
    "staff_type" -> "hr/staff-types/"
    "employment_type" -> "hr/employment-types/"
    "shift" -> "hr/shifts/"
    "leave_type" -> "hr/leave-types/"
    "book" -> "library/books/"
    "book_copy" -> "library/copies/"
    "member" -> "library/members/"
    "publisher" -> "library/publishers/"
    "author" -> "library/authors/"
    "category" -> if (moduleId.startsWith("library")) {
        "library/categories/"
    } else if (moduleId.startsWith("inventory")) {
        "inventory/categories/"
    } else if (moduleId.startsWith("income")) {
        "income/categories/"
    } else {
        "fees/categories/"
    }
    "supplier" -> if (moduleId.startsWith("library")) "library/suppliers/" else "inventory/suppliers/"
    "route" -> "transport/routes/"
    "stop" -> "transport/stops/"
    "vehicle" -> "transport/vehicles/"
    "driver" -> "transport/drivers/"
    "building" -> "hostel/buildings/"
    "room" -> "hostel/rooms/"
    "bed" -> "hostel/beds/"
    "hostel" -> "hostel/buildings/"
    "chart_of_account", "account" -> "accounting/chart-of-accounts/"
    "bank_account" -> "accounting/bank-accounts/"
    "voucher" -> "accounting/vouchers/"
    "agent" -> "ai/agents/"
    "role" -> "auth/roles/"
    "user" -> "auth/users/"
    "created_by", "updated_by", "marked_by", "received_by", "entered_by", "approved_by" -> null
    else -> null
}

fun initialFormValues(fields: List<ModuleField>, record: JsonObject?): Map<String, String> {
    val values = LinkedHashMap<String, String>()
    fields.forEach { field ->
        val element = record?.get(field.name)
        values[field.name] = when {
            record == null -> if (field.isBoolean) "false" else ""
            element == null || element is JsonNull -> if (field.isBoolean) "false" else ""
            element is JsonPrimitive -> {
                val raw = element.contentOrNull.orEmpty()
                if ((field.type == "date" || field.type == "datetime") && raw.isNotBlank()) {
                    NepaliDates.display(raw)
                } else raw
            }
            else -> appJson.encodeToString(JsonElement.serializer(), element)
        }
    }
    return values
}

/**
 * Build the JSON body for a create/update.
 *
 * When [baseline] is given (edit screen), only fields whose value differs from
 * the loaded record are sent. A PATCH is supposed to carry the changes, not the
 * whole form: posting every field made the server re-validate untouched data,
 * which is why editing one phone number could fail with "student already
 * exists" when another student shared the same name. Sending just the edited
 * fields also stops an unrelated edit from re-running transport/hostel sync.
 */
fun buildRecordPayload(
    fields: List<ModuleField>,
    values: Map<String, String>,
    baseline: Map<String, String>? = null,
): JsonObject {
    return buildJsonObject {
        fields.forEach { field ->
            if (field.readOnly) return@forEach
            if (baseline != null &&
                values[field.name].orEmpty() == baseline[field.name].orEmpty()
            ) {
                return@forEach
            }
            val raw = values[field.name]?.trim().orEmpty()
            // Existing media is shown as a URL; never send that URL back as a
            // new upload. Binary uploads are handled outside the generic form.
            if (field.isFile && (raw.isBlank() || raw.startsWith("http") || raw.startsWith("/"))) {
                return@forEach
            }
            when {
                field.isBoolean -> put(field.name, raw.equals("true", true) || raw == "1" || raw.equals("yes", true))
                raw.isBlank() -> {
                    if (field.required) throw IllegalArgumentException("${field.label} is required.")
                }
                field.isJson -> {
                    val parsed = try {
                        appJson.parseToJsonElement(raw)
                    } catch (_: Exception) {
                        throw IllegalArgumentException("${field.label} must be valid JSON.")
                    }
                    put(field.name, parsed)
                }
                field.type == "integer" || field.type == "field" -> {
                    val numeric = raw.toLongOrNull()
                    if (numeric != null) put(field.name, numeric) else put(field.name, raw)
                }
                field.isNumber -> {
                    val numeric = raw.replace(",", "").toDoubleOrNull()
                        ?: throw IllegalArgumentException("${field.label} must be a number.")
                    put(field.name, numeric)
                }
                field.type == "date" || field.type == "datetime" -> put(field.name, NepaliDates.toApiDate(raw))
                else -> put(field.name, raw)
            }
        }
    }
}
