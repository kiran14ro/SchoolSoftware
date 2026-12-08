package np.schoolsoftware.erp.features.navigation

/** Single source of truth for role access to specialised write screens. */
object RoleAccess {
    fun canMarkAttendance(role: String) = role in setOf("ADMIN", "TEACHER")
    fun canEnterMarks(role: String) = role in setOf("ADMIN", "TEACHER")
    /** Staff read any class's report card. */
    fun canViewMarksheet(role: String) = role in setOf("ADMIN", "TEACHER", "ACCOUNTANT")
    /** A signed-in pupil or parent reads only their own card, resolved by the server. */
    fun canViewOwnMarksheet(role: String) = role in setOf("STUDENT", "PARENT")
    /** Either kind of user may open the marksheet screen; the screen branches on this. */
    fun canUseMarksheet(role: String) = canViewMarksheet(role) || canViewOwnMarksheet(role)
    fun canCollectFee(role: String) = role in setOf("ADMIN", "ACCOUNTANT", "RECEPTIONIST")
    /** Setting homework and reading hand-ins is teaching work. */
    fun canManageHomework(role: String) = role in setOf("ADMIN", "TEACHER")
    /** A signed-in pupil hands their own work in. */
    fun canSubmitHomework(role: String) = role in setOf("STUDENT")
    /** Parents look on; pupils and staff act. */
    fun canViewHomework(role: String) =
        role in setOf("ADMIN", "TEACHER", "STUDENT", "PARENT")
    fun canViewReports(role: String) = role in setOf("ADMIN", "ACCOUNTANT")
    fun canUsePortal(role: String) = role in setOf("STUDENT", "PARENT", "STAFF", "RECEPTIONIST", "TEACHER")
}
