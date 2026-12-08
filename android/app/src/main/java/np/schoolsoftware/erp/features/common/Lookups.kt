package np.schoolsoftware.erp.features.common

import kotlinx.serialization.json.JsonObject
import np.schoolsoftware.erp.core.model.bool
import np.schoolsoftware.erp.core.model.extractId
import np.schoolsoftware.erp.core.model.extractLabel
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.network.ApiClient

/** A lightweight id/label pair used by the pickers on the specialised screens. */
data class LookupOption(
    val id: String,
    val label: String,
    val isCurrent: Boolean = false,
) {
    val pair: Pair<String, String> get() = id to label
}

/**
 * Loads every page of a small reference endpoint. Reference tables (classes,
 * sections, subjects, exam types) are always far below 500 rows, but loading
 * a single generous page keeps the pickers instant and avoids a second round
 * trip while the user is choosing.
 */
suspend fun ApiClient.lookupOptions(
    path: String,
    query: Map<String, String> = emptyMap(),
): List<LookupOption> = getPage(path, pageSize = 500, query = query).items.mapNotNull { item ->
    val id = extractId(item)
    if (id.isBlank()) null else LookupOption(
        id = id,
        label = extractLabel(item),
        isCurrent = item.bool("is_current"),
    )
}

suspend fun ApiClient.academicYearOptions(): List<LookupOption> =
    lookupOptions("students/academic-years/")

suspend fun ApiClient.classRoomOptions(): List<LookupOption> =
    lookupOptions("students/classrooms/")

suspend fun ApiClient.sectionOptions(classRoomId: String): List<LookupOption> =
    if (classRoomId.isBlank()) emptyList()
    else lookupOptions("students/sections/", mapOf("class_rooms" to classRoomId))

suspend fun ApiClient.studentOptions(
    academicYearId: String,
    classRoomId: String,
    sectionId: String = "",
    search: String = "",
): List<LookupOption> {
    if (classRoomId.isBlank()) return emptyList()
    val query = linkedMapOf(
        "current_class" to classRoomId,
        "is_active" to "true",
        "page_size" to "300",
    )
    if (academicYearId.isNotBlank()) query["academic_year"] = academicYearId
    if (sectionId.isNotBlank()) query["section"] = sectionId
    if (search.isNotBlank()) query["search"] = search.trim()
    return getPage("students/", pageSize = 300, query = query).items.mapNotNull { item ->
        val id = extractId(item)
        if (id.isBlank()) null else LookupOption(id, extractLabel(item))
    }
}

suspend fun ApiClient.examTypeOptions(academicYearId: String): List<LookupOption> =
    lookupOptions(
        "examination/exam-types/",
        if (academicYearId.isBlank()) emptyMap() else mapOf("academic_year" to academicYearId),
    )

/**
 * Exams of one session, labelled with their type so two terminals in the same
 * year read apart. Exams are school-wide here (no `class_room` of their own),
 * so the class is chosen separately and passed to the report endpoint.
 */
suspend fun ApiClient.examOptions(academicYearId: String): List<LookupOption> {
    val query = linkedMapOf<String, String>()
    if (academicYearId.isNotBlank()) query["academic_year"] = academicYearId
    return getPage("examination/exams/", pageSize = 500, query = query).items.mapNotNull { item ->
        val id = extractId(item)
        if (id.isBlank()) null else LookupOption(
            id = id,
            label = listOf(item.str("name"), item.str("exam_type_name"))
                .filter { it.isNotBlank() }
                .joinToString(" · "),
        )
    }
}

suspend fun ApiClient.subjectOptions(
    academicYearId: String,
    classRoomId: String,
): List<LookupOption> {
    val query = linkedMapOf<String, String>()
    if (academicYearId.isNotBlank()) query["academic_year"] = academicYearId
    if (classRoomId.isNotBlank()) query["class_room"] = classRoomId
    return lookupOptions("examination/subjects/", query)
}

suspend fun ApiClient.invoiceOptions(
    studentId: String,
    academicYearId: String,
): List<LookupOption> {
    if (studentId.isBlank()) return emptyList()
    val query = linkedMapOf("student" to studentId, "page_size" to "100")
    if (academicYearId.isNotBlank()) query["academic_year"] = academicYearId
    return getPage("fees/invoices/", pageSize = 100, query = query).items.mapNotNull { item ->
        val id = extractId(item)
        if (id.isBlank()) null else LookupOption(id, extractLabel(item))
    }
}

/** Student rows for the attendance grid, including the fields the grid shows. */
suspend fun ApiClient.attendanceStudents(
    academicYearId: String,
    classRoomId: String,
    sectionId: String = "",
): List<JsonObject> {
    val query = linkedMapOf(
        "current_class" to classRoomId,
        "is_active" to "true",
        "page_size" to "300",
    )
    if (academicYearId.isNotBlank()) query["academic_year"] = academicYearId
    if (sectionId.isNotBlank()) query["section"] = sectionId
    return getPage("students/", pageSize = 300, query = query).items
}

/** Existing attendance for a class on one date, keyed by student id. */
suspend fun ApiClient.attendanceForDate(date: String, classRoomId: String): Map<String, JsonObject> {
    if (date.isBlank()) return emptyMap()
    val query = linkedMapOf("date" to date, "page_size" to "300")
    if (classRoomId.isNotBlank()) query["class_room"] = classRoomId
    return getPage("attendance/attendances/", pageSize = 300, query = query).items
        .mapNotNull { item ->
            val studentId = item.str("student")
            if (studentId.isBlank()) null else studentId to item
        }
        .toMap()
}
