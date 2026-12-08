package np.schoolsoftware.erp.features.navigation

/** Single source of truth for role access to specialised write screens. */
object RoleAccess {
    fun canMarkAttendance(role: String) = role in setOf("ADMIN", "TEACHER")
    fun canEnterMarks(role: String) = role in setOf("ADMIN", "TEACHER")
    /** Reading a report card needs the same access as entering the marks behind it. */
    fun canViewMarksheet(role: String) = role in setOf("ADMIN", "TEACHER")
    fun canCollectFee(role: String) = role in setOf("ADMIN", "ACCOUNTANT", "RECEPTIONIST")
    fun canViewReports(role: String) = role in setOf("ADMIN", "ACCOUNTANT")
    fun canUsePortal(role: String) = role in setOf("STUDENT", "PARENT", "STAFF", "RECEPTIONIST", "TEACHER")
}
