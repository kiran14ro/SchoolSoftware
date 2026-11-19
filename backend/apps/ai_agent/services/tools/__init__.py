from .student_tools import GetStudentsTool, GetStudentDetailTool, GetChildInfoTool
from .attendance_tools import GetAttendanceTool, GetAttendanceSummaryTool, GetLowAttendanceStudentsTool
from .fee_tools import GetFeeSummaryTool, GetOutstandingFeesTool, GetCollectionTodayTool, GetMonthlyCollectionTool
from .exam_tools import GetExamResultsTool, GetClassPerformanceTool
from .school_tools import GetSchoolSummaryTool, GetTeacherDashboardTool, GenerateReportTool
from .ai_content_tools import (
    GenerateHomeworkTool, EvaluateHomeworkTool, GenerateQuestionPaperTool,
    GenerateAnswerKeyTool, GenerateLessonPlanTool, AnalyzeExamResultsTool,
    GenerateMessageTool, EarlyWarningTool, SchoolDailySummaryTool,
)

ALL_TOOLS = [
    GetStudentsTool,
    GetStudentDetailTool,
    GetChildInfoTool,
    GetAttendanceTool,
    GetAttendanceSummaryTool,
    GetLowAttendanceStudentsTool,
    GetFeeSummaryTool,
    GetOutstandingFeesTool,
    GetCollectionTodayTool,
    GetMonthlyCollectionTool,
    GetExamResultsTool,
    GetClassPerformanceTool,
    GenerateHomeworkTool,
    GetSchoolSummaryTool,
    GetTeacherDashboardTool,
    GenerateReportTool,
    EvaluateHomeworkTool,
    GenerateQuestionPaperTool,
    GenerateAnswerKeyTool,
    GenerateLessonPlanTool,
    AnalyzeExamResultsTool,
    GenerateMessageTool,
    EarlyWarningTool,
    SchoolDailySummaryTool,
]

TOOL_MAP = {tool_cls.name: tool_cls for tool_cls in ALL_TOOLS}


def get_tools_for_user(user):
    tools = []
    for tool_cls in ALL_TOOLS:
        tool = tool_cls(user=user)
        if tool.has_permission():
            tools.append(tool)
    return tools


def get_openai_tools(user):
    return [t.to_openai_tool() for t in get_tools_for_user(user)]


def get_groq_tools(user):
    return [t.to_groq_tool() for t in get_tools_for_user(user)]


def get_anthropic_tools(user):
    return [t.to_anthropic_tool() for t in get_tools_for_user(user)]


def execute_tool(tool_name, user, **kwargs):
    tool_cls = TOOL_MAP.get(tool_name)
    if not tool_cls:
        return {'success': False, 'data': None, 'message': f'Unknown tool: {tool_name}'}
    tool = tool_cls(user=user)
    if not tool.has_permission():
        return {'success': False, 'data': None, 'message': 'Permission denied'}
    return tool.execute(**kwargs)
