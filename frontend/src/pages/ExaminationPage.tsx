import {
  useEffect,
  useState,
  useMemo,
  useCallback,
  useRef,
  Component,
  type ReactNode,
} from "react";
import {
  examApi,
  classrooms,
  sections,
  academicYears,
  attendanceApi,
  schoolSetup,
  invoices,
  rbacApi,
} from "../api";
import { students } from "../api";
import { useActiveAcademicYear } from "../context/AcademicYearContext";
import type {
  ExamType,
  Exam,
  Subject,
  MarksEntry,
  Grade,
  ProgressCard,
  ClassRoom,
  Section as SectionType,
  AcademicYear,
  Student,
  PaginatedResponse,
  Remark,
  ExtraSubjectMark,
  ExamPlacement,
  ClassRoutine,
  CASActivity,
  CASMark,
  LearningEvaluation,
  SchoolProfile,
  AcademicReportResponse,
  AcademicReportStudent,
  AcademicReportRow,
} from "../types";
import toast from "react-hot-toast";
import SearchableSelect from "../components/SearchableSelect";
import DeleteConfirmModal from "../components/DeleteConfirmModal";
import ExcelMarksTab from "../components/ExcelMarksTab";
import { ACTION_EDIT, ACTION_DELETE } from '../components/CuteUI';
import {
  adToBs,
  bsToAd,
  getLocalDateString,
  formatBsDisplay,
  getBsDaysInMonth,
} from "../utils/nepaliDate";
import { buildSignatureHtml } from "../utils/signatures";
import { mediaUrl } from "../utils/constants";
import NepaliDateField from "../components/NepaliDateField";
import {
  inputCls,
  themeInputCls,
  THEMES,
  PageHeader,
  NoticeBar,
  SearchInput,
  Chips,
  Panel,
  SectionTitle,
  Th,
  Tr,
  LoadingState,
  EmptyState,
  StatusPill,
  Badge,
  AddButton,
  RowActions,
  Field,
  ToggleRow,
  GroupLabel,
  Modal,
  ModalFooter,
  type TabMeta,
} from "../components/CuteUI";
import {
  CalendarRange,
  Printer,
  FileDown,
  Sparkles,
  Plus,
  Wand2,
  Copy,
  Trash2,
  Save,
  Users,
  Clock,
  ShieldCheck,
  LayoutList,
  Shuffle,
  RefreshCw,
} from "lucide-react";

type Tab =
  | "student-list"
  | "exam-placement"
  | "marks-entry"
  | "excel-import"
  | "marks-details"
  | "remarks"
  | "extra-subject"
  | "attendance"
  | "bulk-routine"
  | "class-routine"
  | "academic-report"
  | "analysis"
  | "learning-achievement";

const TABS: {
  key: Tab;
  label: string;
  icon: string;
  gradient: string;
  glow: string;
}[] = [
  {
    key: "student-list",
    label: "Student List",
    icon: "🧑‍🎓",
    gradient: "from-fuchsia-500 via-pink-500 to-rose-500",
    glow: "shadow-pink-500/30",
  },
  {
    key: "exam-placement",
    label: "Students & Seating",
    icon: "🪑",
    gradient: "from-teal-500 via-emerald-500 to-green-600",
    glow: "shadow-emerald-500/30",
  },
  {
    key: "marks-entry",
    label: "Marks Entry",
    icon: "✏️",
    gradient: "from-violet-600 via-purple-600 to-indigo-600",
    glow: "shadow-violet-500/30",
  },
  {
    key: "excel-import",
    label: "Excel Marks Entry",
    icon: "📥",
    gradient: "from-sky-500 via-cyan-500 to-teal-500",
    glow: "shadow-sky-500/30",
  },
  {
    key: "marks-details",
    label: "Marks Details",
    icon: "📝",
    gradient: "from-[#075985] via-indigo-600 to-violet-600",
    glow: "shadow-blue-500/30",
  },
  {
    key: "remarks",
    label: "Remarks",
    icon: "📋",
    gradient: "from-sky-500 via-rose-500 to-red-500",
    glow: "shadow-sky-500/30",
  },
  {
    key: "extra-subject",
    label: "Extra Subject",
    icon: "📚",
    gradient: "from-emerald-500 via-teal-500 to-cyan-500",
    glow: "shadow-emerald-500/30",
  },
  {
    key: "attendance",
    label: "Attendance",
    icon: "✅",
    gradient: "from-amber-500 via-sky-500 to-red-500",
    glow: "shadow-amber-500/30",
  },
  {
    key: "bulk-routine",
    label: "Exam Routine",
    icon: "🗓️",
    gradient: "from-cyan-600 via-sky-600 to-indigo-600",
    glow: "shadow-cyan-500/30",
  },
  {
    key: "class-routine",
    label: "Class Routine",
    icon: "🕐",
    gradient: "from-sky-500 via-blue-500 to-[#075985]",
    glow: "shadow-sky-500/30",
  },
  {
    key: "academic-report",
    label: "Academic Report",
    icon: "📊",
    gradient: "from-teal-500 via-emerald-500 to-green-500",
    glow: "shadow-teal-500/30",
  },
  {
    key: "analysis",
    label: "Analysis",
    icon: "📈",
    gradient: "from-red-500 via-rose-500 to-sky-500",
    glow: "shadow-red-500/30",
  },
  {
    key: "learning-achievement",
    label: "Learning Achievement",
    icon: "🎯",
    gradient: "from-purple-600 via-violet-600 to-indigo-600",
    glow: "shadow-purple-500/30",
  },
];

const TAB_DESCS: Record<Tab, string> = {
  "student-list": "Class-wise student roster",
  "exam-placement": "Hall, seat & exam details per student",
  "marks-entry": "Score sheets by subject",
  "excel-import": "Import marks from an Excel sheet",
  "marks-details": "Full marks ledger",
  remarks: "Teacher remarks per student",
  "extra-subject": "Optional subject grades",
  attendance: "Exam-day attendance",
  "bulk-routine": "Exam date & time slots",
  "class-routine": "Weekly class timetable",
  "academic-report": "Report card generator",
  analysis: "Score insights & charts",
  "learning-achievement": "Skill evaluation",
};

const TAB_META: TabMeta[] = TABS.map((t) => ({
  key: t.key,
  label: t.label,
  desc: TAB_DESCS[t.key],
  emoji: t.icon,
}));

const GRADE_COLORS: Record<string, string> = {
  "A+": "bg-gradient-to-r from-emerald-400 to-green-500 text-white shadow-lg shadow-emerald-500/30",
  A: "bg-gradient-to-r from-green-400 to-emerald-500 text-white shadow-lg shadow-green-500/30",
  "B+": "bg-gradient-to-r from-[#0284C7] to-cyan-500 text-white shadow-lg shadow-blue-500/30",
  B: "bg-gradient-to-r from-sky-400 to-[#0284C7] text-white shadow-lg shadow-sky-500/30",
  "C+": "bg-gradient-to-r from-amber-400 to-yellow-500 text-white shadow-lg shadow-amber-500/30",
  C: "bg-gradient-to-r from-sky-400 to-sky-400 text-white shadow-lg shadow-sky-500/30",
  D: "bg-gradient-to-r from-rose-400 to-sky-500 text-white shadow-lg shadow-rose-500/30",
  F: "bg-gradient-to-r from-red-500 to-rose-600 text-white shadow-lg shadow-red-500/30",
  NG: "bg-gradient-to-r from-red-600 via-red-700 to-rose-800 text-white shadow-lg shadow-red-600/40",
};

const getGradeBadge = (g: string) =>
  GRADE_COLORS[g] || "bg-gray-200 text-gray-700 shadow-md";

const GRADE_TINT: Record<string, string> = {
  "A+": "bg-emerald-100 border-emerald-500",
  A: "bg-green-100 border-green-500",
  "B+": "bg-sky-100 border-sky-500",
  B: "bg-blue-100 border-blue-500",
  "C+": "bg-amber-100 border-amber-500",
  C: "bg-yellow-100 border-yellow-500",
  D: "bg-orange-100 border-orange-500",
  F: "bg-red-100 border-red-500",
  NG: "bg-red-200 border-red-600",
};

const GRADE_EMOJI: Record<string, string> = {
  "A+": "🏆", A: "🌟", "B+": "💫", B: "✨", "C+": "🌈", C: "😊",
  D: "🌀", E: "🍀", F: "💤", NG: "⚠️", INCOMPLETE: "⏳",
};

const EXTRA_GRADE_GP: Record<string, number> = {
  "A+": 4.0,
  A: 3.6,
  "B+": 3.2,
  B: 2.8,
  "C+": 2.4,
  C: 2.0,
  D: 1.6,
  F: 0,
};
const EXTRA_GRADES = Object.keys(EXTRA_GRADE_GP);

/* Shared print stylesheet for Grade Sheet (Print + Marksheet buttons) */
const GRADE_SHEET_CSS = `
  @page { size: A4; margin: 9mm 10mm; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: "Trebuchet MS", "Segoe UI", Verdana, sans-serif; font-size: 11px; color: #3d3a5c; background: #f6f5ff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { page-break-after: always; }
  .page:last-child { page-break-after: auto; }

  .container { width: 190mm; margin: 0 auto; background: #fff; border: 2px solid #e4e0fb; border-radius: 20px; position: relative; overflow: hidden; box-shadow: 0 6px 20px rgba(120,110,200,0.12); }

  .watermark { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-22deg); pointer-events: none; z-index: 0; }
  .watermark img { width: 300px; height: 300px; object-fit: contain; opacity: 0.05; }
  .watermark-text { font-size: 64px; font-weight: 900; color: rgba(124,108,240,0.05); letter-spacing: 12px; text-transform: uppercase; }

  /* pastel top ribbon */
  .top-band { height: 9px; background: linear-gradient(90deg, #8b7bf7, #c084fc, #f7789f, #ffc6a5, #8b7bf7); }
  .top-stripe { height: 3px; background: linear-gradient(90deg, #e9e5ff, #ffe3ee, #e9e5ff); }

  /* header */
  .header { display: block; text-align: center; padding: 12px 22px 11px; background: linear-gradient(180deg, #faf9ff 0%, #ffffff 100%); border-bottom: 1.5px dashed #e4e0fb; position: relative; z-index: 1; overflow: hidden; }
  .header-mark { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 152px; height: 152px; opacity: 0.95; pointer-events: none; z-index: 0; }
  .header-mark img { width: 100%; height: 100%; object-fit: contain; }
  .header-center { position: relative; z-index: 1; }
  .school-name, .school-sub, .school-motto, .school-contact span.chip { text-shadow: 0 0 3px #fff, 0 0 7px #fff, 0 0 12px #fff; }
  .logo { width: 68px; height: 68px; margin: 0 auto 5px; border: 3px solid #e9e5ff; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: #fff; overflow: hidden; box-shadow: 0 3px 10px rgba(124,108,240,0.18); }
  .logo-text { font-size: 7px; font-weight: 700; color: #a5a0c8; text-align: center; line-height: 1.4; letter-spacing: 0.5px; }
  .header-center { text-align: center; }
  .school-name { font-size: 24px; font-weight: 800; color: #4b3fc4; letter-spacing: 0.5px; line-height: 1.1; }
  .school-sub { font-size: 10px; color: #8b88a8; margin-top: 2px; letter-spacing: 0.4px; }
  .school-contact { margin-top: 4px; }
  .school-contact span.chip { display: inline-block; font-size: 8.5px; color: #6f6b95; background: #f5f3ff; border: 1px solid #ebe7ff; border-radius: 999px; padding: 2px 9px; margin: 2px 2px 0; }
  .school-motto { display: inline-block; font-size: 9.5px; color: #e0699c; background: #fff2f7; border: 1px solid #ffe0ec; border-radius: 999px; padding: 2px 14px; margin-top: 4px; font-style: italic; font-weight: 700; }

  /* title */
  .title-banner { text-align: center; margin: 10px 22px 7px; position: relative; z-index: 1; }
  .title-box { display: inline-block; padding: 7px 42px; font-size: 15px; font-weight: 800; color: #fff; letter-spacing: 4px; text-transform: uppercase; background: linear-gradient(90deg, #7c6cf0, #b06cf0, #f7789f); border-radius: 999px; box-shadow: 0 4px 12px rgba(124,108,240,0.32); }

  /* cards */
  .card { background: #fff; border: 1.5px solid #ece9fb; border-radius: 14px; box-shadow: 0 2px 7px rgba(120,110,200,0.06); }

  /* student info */
  .student-info { margin: 0 22px 10px; position: relative; z-index: 1; border: 1.5px solid #ece9fb; border-radius: 14px; overflow: hidden; box-shadow: 0 2px 7px rgba(120,110,200,0.06); }
  .student-info table { width: 100%; border-collapse: collapse; }
  .student-info td { padding: 3.5px 9px; font-size: 10.5px; }
  .student-info tr:last-child td { border-bottom: none; }
  .student-info .slabel { font-weight: 700; color: #6f6b95; background: #f7f5ff; width: 96px; font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.4px; border-right: 1px solid #eeebfc; border-bottom: 1px solid #f1effb; }
  .student-info .svalue { font-weight: 600; color: #3d3a5c; border-bottom: 1px solid #f4f2fc; }
  .student-info tr:last-child .svalue { border-bottom: none; }
  .student-info .student-name { font-size: 13px; font-weight: 800; color: #5b4bd6; letter-spacing: 0.3px; }

  /* marks table */
  .marks-table { width: calc(100% - 44px); margin: 0 22px 7px; border-collapse: separate; border-spacing: 0; border: 1.5px solid #ece9fb; border-radius: 14px; overflow: hidden; position: relative; z-index: 1; }
  .marks-table th { background: linear-gradient(180deg, #8b7bf7, #7c6cf0); color: #fff; font-size: 8.5px; font-weight: 700; text-transform: uppercase; padding: 7px 4px; text-align: center; letter-spacing: 0.4px; white-space: nowrap; }
  .marks-table th:first-child { border-top-left-radius: 12px; }
  .marks-table th:last-child { border-top-right-radius: 12px; }
  .marks-table td { padding: 4.5px 4px; font-size: 10.5px; text-align: center; color: #3d3a5c; border-right: 1px solid #f2f0fc; border-bottom: 1px solid #f2f0fc; }
  .marks-table td:last-child { border-right: none; }
  .marks-table tbody tr:nth-child(even) { background: #fbfaff; }
  .marks-table tbody tr:last-child td { border-bottom: none; }
  .marks-table tbody tr:last-child td:first-child { border-bottom-left-radius: 12px; }
  .marks-table tbody tr:last-child td:last-child { border-bottom-right-radius: 12px; }
  .marks-table .total-cell { font-weight: 800; color: #5b4bd6; background: #f4f2ff; }

  /* gpa */
  .gpa-row { text-align: right; margin: 7px 22px 7px; position: relative; z-index: 1; }
  .gpa-row span { display: inline-block; font-size: 12.5px; font-weight: 800; color: #fff; padding: 6px 22px; background: linear-gradient(90deg, #7c6cf0, #c06cf0); border-radius: 999px; letter-spacing: 0.5px; box-shadow: 0 3px 9px rgba(124,108,240,0.3); }

  /* remarks */
  .remarks-section { margin: 0 22px 8px; padding: 7px 13px; background: #fffdfb; border: 1.5px solid #f7e7ef; border-left: 5px solid #f7789f; border-radius: 12px; position: relative; z-index: 1; }
  .remarks-section .rlabel { font-weight: 800; font-size: 10px; color: #e0699c; text-transform: uppercase; letter-spacing: 0.4px; }
  .remarks-section .rvalue { font-size: 10.5px; color: #5a5678; margin-top: 2px; line-height: 1.45; }

  /* bottom grid */
  .bottom-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 0 22px 8px; position: relative; z-index: 1; }
  .att-box, .grade-box { background: #fff; border: 1.5px solid #ece9fb; border-radius: 14px; padding: 8px 10px; box-shadow: 0 2px 7px rgba(120,110,200,0.06); }
  .box-title { font-size: 8.5px; font-weight: 800; color: #5b4bd6; text-transform: uppercase; letter-spacing: 0.6px; background: linear-gradient(90deg, #f4f2ff, #fff6fa); border-radius: 8px; padding: 4px 9px; margin-bottom: 6px; }
  .att-row { display: flex; justify-content: space-between; font-size: 10px; padding: 3px 0; border-bottom: 1px dashed #f0edfb; }
  .att-row:last-child { border-bottom: none; }
  .att-row .alabel { color: #8b88a8; }
  .att-row .aval { font-weight: 800; color: #4b3fc4; }
  .grade-box table { width: 100%; border-collapse: collapse; font-size: 9px; }
  .grade-box th { background: #f7f5ff; color: #6f6b95; padding: 3px 6px; text-align: left; font-weight: 800; border: 1px solid #efedfc; font-size: 8px; text-transform: uppercase; letter-spacing: 0.3px; }
  .grade-box td { padding: 3px 6px; border: 1px solid #f2f0fc; color: #4d4a6b; }
  .grade-box tr:nth-child(even) { background: #fbfaff; }

  /* extra credit */
  .extra-box { background: #fff; border: 1.5px solid #ece9fb; border-radius: 14px; padding: 8px 10px; margin: 0 22px 8px; position: relative; z-index: 1; box-shadow: 0 2px 7px rgba(120,110,200,0.06); }

  /* signatures */
  .signatures { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 26px; text-align: center; margin: 12px 22px 6px; position: relative; z-index: 1; }
  .sig-block { padding-top: 26px; }
  .sig-line { border-top: 1.5px dashed #c9c4e8; }
  .sig-name { font-size: 8.5px; font-weight: 800; color: #6f6b95; margin-top: 6px; text-transform: uppercase; letter-spacing: 0.8px; }

  /* footer */
  .date-line { font-size: 9px; color: #a5a0c8; text-align: right; margin: 4px 22px 2px; font-style: italic; position: relative; z-index: 1; }
  .footer-note { font-size: 8px; color: #8b88a8; text-align: center; margin: 3px 22px 8px; padding: 6px 12px; border: 1px solid #f0edfc; border-radius: 12px; background: #fbfaff; line-height: 1.55; position: relative; z-index: 1; }
  .footer-note b { color: #6f6b95; }
  .footer-bar { height: 7px; margin: 0 22px 16px; border-radius: 999px; background: linear-gradient(90deg, #8b7bf7, #c084fc, #f7789f, #ffc6a5, #8b7bf7); }

  @media print {
    body { background: #fff; }
    .container { border: 2px solid #e4e0fb; box-shadow: none; border-radius: 16px; }
  }
`;

/* Cute Grade Sheet — same reference layout, soft pastel styling and the
   school's green accent. Used by both the Print and Marksheet buttons. */
const CLASSIC_MARKSHEET_CSS = `
  @page { size: A4; margin: 0; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: "Trebuchet MS", "Segoe UI", Verdana, sans-serif; font-size:12px; color:#1f2a24; background:#e9eef0; padding:10px 0; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  @media print { body { background:#fff; padding:0; } }
  .page { page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  /* Exact A4 sheet: 210mm x 297mm with the margin built into the padding. */
  .sheet { width:210mm; min-height:295mm; max-width:calc(100% - 20px); margin:0 auto; border:2px solid #14532d; padding:7mm 8mm; background:#fff; position:relative; box-shadow:0 6px 24px rgba(20,83,45,0.18); display:flex; flex-direction:column; }
  .wm { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; pointer-events:none; z-index:0; }
  .wm img { width:150mm; height:150mm; object-fit:contain; opacity:0.08; }
  .sheet > *:not(.wm) { position:relative; z-index:1; }

  .motto { text-align:center; color:#b7791f; font-family:Georgia, "Palatino Linotype", serif; font-style:italic; font-weight:bold; font-size:12.5px; letter-spacing:0.6px; margin:12mm 0 2px; }

  /* School name / address / contact sit in the exact centre; logo and EMIS
     are pinned to the sides so they never shift the middle. */
  .hdr { position:relative; text-align:center; padding:4px 0 5px; margin:0; border-bottom:1px solid #14532d; }
  .hdr-logo { position:absolute; left:0; top:50%; transform:translateY(-50%); }
  .hdr-logo img { width:68px; height:68px; object-fit:contain; display:block; }
  .hdr-school { text-align:center; }
  .school-name { font-family:Georgia, "Palatino Linotype", "Book Antiqua", serif; font-size:26px; font-weight:700; color:#14532d; letter-spacing:1.8px; line-height:1.1; }
  .school-address { font-family:Georgia, "Times New Roman", serif; font-size:14px; color:#166534; font-weight:600; letter-spacing:0.8px; }
  .school-contact { font-family:"Trebuchet MS", "Segoe UI", sans-serif; font-size:11px; color:#3f6212; letter-spacing:0.3px; }
  .emis-top { position:absolute; right:0; top:50%; transform:translateY(-50%); text-align:right; font-size:11.5px; font-weight:bold; white-space:nowrap; color:#14532d; }

  .grade-title { text-align:center; margin:12mm 0 4px; }
  .grade-title span { display:inline-block; border:1px solid #14532d; padding:3px 18px; font-family:Georgia, "Times New Roman", serif; font-weight:700; font-size:15px; letter-spacing:3.5px; color:#14532d; background:#eaf5ee; }

  .id-lines { border-top:1px solid #14532d; border-bottom:1px solid #14532d; padding:3px 2px; text-align:center; background:#f4faf6; }
  .id-line { display:flex; align-items:baseline; justify-content:center; gap:6px; padding:1px 0; font-size:11.5px; }
  .id-line .k { font-family:Georgia, "Times New Roman", serif; font-weight:700; letter-spacing:0.4px; white-space:nowrap; color:#14532d; }
  .id-line .v { flex:1; border-bottom:1px solid #7fae8e; min-width:40px; font-weight:bold; padding:0 3px; color:#1f2a24; }
  .id-line .v.big { flex:2.2; }

  .ms-table { width:100%; border-collapse:collapse; margin-top:4px; }
  .ms-table th, .ms-table td { border:1px solid #9dbfa8; padding:2px 3px; text-align:center; font-size:11.5px; line-height:1.2; }
  .ms-table th { font-family:Georgia, "Times New Roman", serif; font-weight:700; letter-spacing:0.7px; background:#14532d; color:#fff; }
  .ms-table tbody tr:nth-child(even) { background:#f4faf6; }
  .ms-table td.sn { width:30px; }
  .ms-table td.subj { text-align:left; }
  .ms-table td.rem { text-align:left; font-size:10.5px; }
  .ms-table td.fg { font-weight:bold; color:#14532d; }
  .ms-table .gpa-label { text-align:right; font-weight:bold; padding-right:10px; background:#eaf5ee; color:#14532d; }
  .remarks-box { border:1px solid #14532d; margin-top:4px; padding:4px 8px; font-size:11.5px; background:#f4faf6; }
  .remarks-box b { font-weight:bold; }

  .lower { display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:5px; }
  .lower .left { display:flex; flex-direction:column; gap:5px; }
  .box { border:1px solid #14532d; }
  .box h4 { font-family:Georgia, "Times New Roman", serif; font-size:12px; text-align:center; font-weight:700; letter-spacing:0.8px; border-bottom:1px solid #14532d; padding:2px; margin:0; color:#14532d; background:#eaf5ee; }
  .kv-table, .scale-table { width:100%; border-collapse:collapse; font-size:10.5px; }
  .kv-table td, .scale-table td { border:1px solid #9dbfa8; padding:1px 4px; }
  .kv-table td:first-child { text-align:left; font-weight:bold; }
  .kv-table td:last-child { text-align:center; font-weight:bold; color:#14532d; }
  .scale-table tr:nth-child(even) { background:#f4faf6; }
  .extra-empty { height:26px; }
  .bottom-block { margin-top:auto; }
  .sign-row { display:grid; grid-template-columns:1.1fr 1fr 1.2fr 1fr; gap:8px; margin-top:10px; text-align:center; font-size:10px; align-items:end; }
  .sign-row .date { text-align:left; align-self:center; font-weight:bold; font-size:10px; }
  .sig-line { border-top:1px solid #14532d; height:18px; }
  .sig-name { margin-top:1px; font-family:Georgia, "Times New Roman", serif; font-weight:700; font-size:9.5px; letter-spacing:0.8px; color:#14532d; }
  .sig-img { display:block; margin:0 auto; }
  .footer-note { border:1px solid #14532d; margin-top:6px; padding:3px 6px; margin-bottom:0; font-size:9px; line-height:1.35; background:#f4faf6; }
  .footer-note b { font-weight:bold; }
`;
const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const BS_MONTHS = [
  "Baisakh",
  "Jestha",
  "Ashadh",
  "Shrawan",
  "Bhadra",
  "Ashwin",
  "Kartik",
  "Mangsir",
  "Poush",
  "Magh",
  "Falgun",
  "Chaitra",
];

const CAS_TYPES = [
  { value: "homework", label: "Homework" },
  { value: "project", label: "Project Work" },
  { value: "participation", label: "Class Participation" },
  { value: "presentation", label: "Presentation" },
  { value: "lab", label: "Lab Work" },
  { value: "practical", label: "Practical" },
  { value: "assignment", label: "Assignment" },
  { value: "behaviour", label: "Behaviour" },
  { value: "discipline", label: "Discipline" },
  { value: "leadership", label: "Leadership" },
  { value: "creativity", label: "Creativity" },
  { value: "sports", label: "Sports" },
  { value: "arts", label: "Arts" },
  { value: "attendance", label: "Attendance" },
];

class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: string | null }
> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message || "Unknown error" };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
          <p className="text-red-600 font-bold text-sm mb-2">
            Something went wrong
          </p>
          <p className="text-red-400 text-xs">{this.state.error}</p>
          <button
            onClick={() => this.setState({ error: null })}
            className="mt-3 px-4 py-1.5 bg-red-500 text-white rounded-lg text-xs font-bold hover:bg-red-600"
          >
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/* DRF returns validation problems as a {field: [messages]} object and plain
   errors as {detail: string}, so surface the real reason instead of a generic
   "failed" toast. */
function describeApiError(data: any): string {
  if (!data || typeof data !== "object") return "";
  if (typeof data.detail === "string" && data.detail.trim()) return data.detail;

  /* A many=True serializer returns one error object per row, so keep the first
     row that actually complained instead of printing empty objects. */
  const sources = Array.isArray(data) ? data : [data];
  for (const entry of sources) {
    if (!entry || typeof entry !== "object") continue;
    const parts: string[] = [];
    for (const [field, msg] of Object.entries(entry)) {
      if (msg === null || msg === undefined) continue;
      const text = Array.isArray(msg) ? msg.join(" ") : String(msg);
      if (!text) continue;
      parts.push(field === "non_field_errors" ? text : `${field}: ${text}`);
    }
    if (parts.length) return parts.join(" | ");
  }
  return "";
}

function readApiError(results: PromiseSettledResult<unknown>[]): string {
  const rejected = results.filter(
    (r): r is PromiseRejectedResult => r.status === "rejected",
  );
  for (const r of rejected) {
    const text = describeApiError(r.reason?.response?.data);
    if (text) return text;
  }
  return "Failed to create routine";
}

export default function ExaminationPage() {
  const { currentYear } = useActiveAcademicYear();
  const [tab, setTab] = useState<Tab>("bulk-routine");
  const [loading, setLoading] = useState(true);

  const [examTypes, setExamTypes] = useState<ExamType[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classRooms, setClassRooms] = useState<ClassRoom[]>([]);
  const [sectionList, setSectionList] = useState<SectionType[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [academicYearList, setAcademicYearList] = useState<AcademicYear[]>([]);
  const [studentList, setStudentList] = useState<Student[]>([]);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: number;
    name: string;
  } | null>(null);
  const [deleteType, setDeleteType] = useState<string>("");
  const [deletingAll, setDeletingAll] = useState(false);

  const [filters, setFilters] = useState({
    academic_year: 0,
    class_room: 0,
    section: 0,
    exam: 0,
    subject: 0,
    exam_type: 0,
  });

  const handleDeleteAllSessionData = async () => {
    const yearId = filters.academic_year || currentYear?.id;
    if (!yearId) {
      toast.error("Session select garna pahila.");
      return;
    }
    const yearName =
      academicYearList.find((y) => y.id === yearId)?.name ||
      currentYear?.name ||
      "this session";
    if (
      !window.confirm(
        `Delete ALL examination data for ${yearName}?\n\n` +
          `Marks, results, routines, remarks, CAS, seating and exams will be removed.\n` +
          `Exam types, subjects and grades will stay.\n\nThis cannot be undone.`,
      )
    )
      return;
    setDeletingAll(true);
    try {
      const res = await examApi.deleteSessionData(yearId);
      const deleted = res.data?.deleted || {};
      const total = Object.values(deleted).reduce(
        (sum: number, n: any) => sum + Number(n || 0),
        0,
      );
      toast.success(`Deleted ${total} examination record(s) for ${yearName}.`);
      window.location.reload();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Could not delete examination data");
    } finally {
      setDeletingAll(false);
    }
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const ayId = currentYear?.id;
        const ayParams = ayId ? { academic_year: ayId } : {};
        const [etRes, exRes, subRes, crRes, grRes, ayRes] = await Promise.all([
          examApi.examTypes.list(ayParams),
          examApi.exams.list(ayParams),
          examApi.subjects.list(ayParams),
          classrooms.list(),
          examApi.grades.list(ayParams),
          academicYears.list(),
        ]);
        setExamTypes(etRes.data.results || []);
        setExams(exRes.data.results || []);
        setSubjects(subRes.data.results || []);
        setClassRooms(crRes.data.results || []);
        setGrades(grRes.data.results || []);
        setAcademicYearList(ayRes.data.results || []);
        if (currentYear)
          setFilters((p) => ({ ...p, academic_year: currentYear.id }));
      } catch (err: any) {
        toast.error(err?.response?.data?.detail || "Failed to load data");
      }
      setLoading(false);
    };
    load();
  }, [currentYear?.id]);

  const loadSections = useCallback((classRoomId: number) => {
    if (!classRoomId) {
      setSectionList([]);
      return;
    }
    sections
      .list({ class_rooms: classRoomId })
      .then((r) => setSectionList(r.data.results || []))
      .catch(() => {});
  }, []);

  const loadStudents = useCallback(() => {
    if (!filters.class_room || !filters.academic_year) {
      setStudentList([]);
      return;
    }
    const params: Record<string, any> = {
      academic_year: filters.academic_year,
      current_class: filters.class_room,
      page_size: 500,
      is_active: true,
    };
    if (filters.section) params.section = filters.section;
    students
      .list(params)
      .then((r) => setStudentList(r.data.results || []))
      .catch(() => {});
  }, [filters.class_room, filters.academic_year, filters.section]);

  useEffect(() => {
    loadSections(filters.class_room);
  }, [filters.class_room]);
  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  /* Class/Section/Exam Type/Exam pickers were removed from the header, so
     default them automatically to keep every tab's data loading. */
  useEffect(() => {
    if (!classRooms.length) return;
    setFilters((p) =>
      p.class_room ? p : { ...p, class_room: classRooms[0].id },
    );
  }, [classRooms]);

  const filteredExams = useMemo(() => {
    let r = exams;
    if (filters.academic_year)
      r = r.filter((e) => e.academic_year === filters.academic_year);
    if (filters.class_room)
      r = r.filter((e) => !e.class_room || e.class_room === filters.class_room);
    if (filters.exam_type)
      r = r.filter((e) => !e.exam_type || e.exam_type === filters.exam_type);
    return r;
  }, [exams, filters.academic_year, filters.class_room, filters.exam_type]);

  useEffect(() => {
    if (!filteredExams.length) return;
    setFilters((p) => (p.exam ? p : { ...p, exam: filteredExams[0].id }));
  }, [filteredExams]);

  const filteredSubjects = useMemo(() => {
    if (!filters.class_room) return subjects;
    return subjects.filter(
      (s) =>
        !s.class_rooms?.length || s.class_rooms.includes(filters.class_room),
    );
  }, [subjects, filters.class_room]);

  const fSet = (k: string, v: number) => setFilters((p) => ({ ...p, [k]: v }));

  const confirmDelete = (id: number, name: string, type: string) => {
    setDeleteTarget({ id, name });
    setDeleteType(type);
    setShowDeleteConfirm(true);
  };

  const activeYear = academicYearList.find(
    (y) => y.id === filters.academic_year,
  );
  const gradedExams = exams.filter((e) => e.is_published);
  const upcomingExams = exams.filter((e) => {
    if (!e.start_date_bs) return false;
    return e.start_date_bs >= getLocalDateString();
  });

  if (loading)
    return (
      <div className="animate-fadeIn">
        <LoadingState theme={THEMES.sky} label="Loading examination data…" />
      </div>
    );

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader
        dense
        theme={THEMES.sky}
        emoji="🎓"
        title="Examination Management"
        subtitle="Marks entry, results & analytics — all in one happy place 💙"
        decor={["📝", "✨", "💫"]}
      />

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={handleDeleteAllSessionData}
          disabled={deletingAll}
          title="Delete all examination data for the selected session"
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-600 transition hover:border-rose-300 hover:bg-rose-100 disabled:opacity-50"
        >
          <Trash2 size={13} />
          {deletingAll ? "Deleting…" : "Delete all session records"}
        </button>
      </div>

      {/* Compact one-line stats strip (replaces the old 6-card grid) */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        {[
          { emoji: "📝", label: "Exams", value: exams.length },
          { emoji: "📚", label: "Subjects", value: subjects.length },
          { emoji: "🏆", label: "Grades", value: grades.length },
          { emoji: "🏫", label: "Classes", value: classRooms.length },
          { emoji: "✅", label: "Published", value: gradedExams.length },
          { emoji: "🗓️", label: "Upcoming", value: upcomingExams.length },
        ].map((s) => (
          <span
            key={s.label}
            className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white/80 px-2 py-0.5 font-medium text-slate-600"
          >
            <span>{s.emoji}</span>
            <span className="font-bold text-slate-800">{s.value}</span>
            <span className="text-slate-400">{s.label}</span>
          </span>
        ))}
      </div>

      {/* Compact tab bar — wraps so every tab stays visible (old card grid was 291px tall) */}
      <div className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/70 p-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {TAB_META.map((t) => {
            const on = t.key === tab;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key as Tab)}
                title={t.desc}
                className={`relative shrink-0 flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-all duration-200 ${
                  on
                    ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-md shadow-sky-500/30"
                    : "text-slate-500 hover:bg-white hover:text-slate-700 hover:shadow-sm"
                }`}
              >
                <span className="text-sm leading-none">{t.emoji}</span>
                <span className="whitespace-nowrap">{t.label}</span>
                {t.count !== undefined && (
                  <span
                    className={`text-[10px] px-1 py-0.5 rounded-md leading-none ${
                      on ? "bg-white/25 text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Bar */}
      <Panel className="px-4 py-2.5">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm">
              🎯
            </span>
            <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
              Session
            </label>
          </div>
          <select
            value={filters.academic_year || ""}
            onChange={(e) =>
              setFilters((p) => ({
                ...p,
                academic_year: Number(e.target.value),
              }))
            }
            className={`${themeInputCls(THEMES.sky)} !py-1.5 !px-3 !text-xs font-semibold cursor-pointer max-w-[220px]`}
          >
            {academicYearList.length === 0 && (
              <option value="">Loading…</option>
            )}
            {academicYearList.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
                {y.is_current ? " (Active)" : ""}
              </option>
            ))}
          </select>
          {/* Class/student counts moved to the stats strip & Student List tab,
              so this row stays one line tall. */}
        </div>
      </Panel>

      {/* Tab Content */}
      {tab === "student-list" && (
        <StudentRosterTab
          filters={filters}
          classRooms={classRooms}
          sessionName={activeYear?.name}
        />
      )}
      {tab === "exam-placement" && (
        <ExamPlacementTab
          filters={filters}
          classRooms={classRooms}
          sessionName={activeYear?.name}
        />
      )}
      {tab === "marks-entry" && <MarksEntryTab filters={filters} />}
      {tab === "excel-import" && (
        <ExcelMarksTab filters={filters} onOpenTab={(k) => setTab(k as Tab)} />
      )}
      {tab === "marks-details" && (
        <ErrorBoundary>
          <MarksDetailsTab filters={filters} setFilters={setFilters} />
        </ErrorBoundary>
      )}
      {tab === "remarks" && (
        <RemarksTab
          filters={filters}
          setFilters={setFilters}
          students={studentList}
          exams={filteredExams}
          classRooms={classRooms}
          examTypes={examTypes}
        />
      )}
      {tab === "extra-subject" && (
        <ExtraSubjectTab
          filters={filters}
          students={studentList}
          exams={exams}
          subjects={filteredSubjects}
          classRooms={classRooms}
          examTypes={examTypes}
        />
      )}
      {tab === "attendance" && (
        <ExamAttendanceTab
          filters={filters}
          setFilters={setFilters}
          students={studentList}
          exams={filteredExams}
          subjects={filteredSubjects}
          classRooms={classRooms}
          sectionList={sectionList}
          examTypes={examTypes}
          allExams={exams}
        />
      )}
      {tab === "bulk-routine" && (
        <BulkRoutineTab
          filters={filters}
          exams={exams}
          subjects={subjects}
          classRooms={classRooms}
          examTypes={examTypes}
        />
      )}
      {tab === "class-routine" && (
        <ClassRoutineTab
          filters={filters}
          classRooms={classRooms}
          subjects={filteredSubjects}
        />
      )}
      {tab === "academic-report" && (
        <AcademicReportTab
          filters={filters}
          students={studentList}
          exams={exams}
          grades={grades}
          subjects={filteredSubjects}
          sectionList={sectionList}
          classRooms={classRooms}
        />
      )}
      {tab === "analysis" && (
        <AnalysisTab
          filters={filters}
          exams={filteredExams}
          subjects={filteredSubjects}
          grades={grades}
        />
      )}
      {tab === "learning-achievement" && (
        <LearningAchievementTab
          filters={filters}
          students={studentList}
          exams={filteredExams}
          subjects={filteredSubjects}
        />
      )}

      <DeleteConfirmModal
        open={showDeleteConfirm}
        name={deleteTarget?.name || ""}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            if (deleteType === "exam-type")
              await examApi.examTypes.delete(deleteTarget.id);
            else if (deleteType === "exam")
              await examApi.exams.delete(deleteTarget.id);
            else if (deleteType === "subject")
              await examApi.subjects.delete(deleteTarget.id);
            else if (deleteType === "grade")
              await examApi.grades.delete(deleteTarget.id);
            toast.success("Deleted successfully");
            window.location.reload();
          } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Delete failed");
          }
          setShowDeleteConfirm(false);
        }}
      />
    </div>
  );
}

/* -----------------------------------------------
   MARKS ENTRY � Self-contained with own filters
   ----------------------------------------------- */
function MarksEntryTab({
  filters,
}: {
  filters: {
    academic_year: number;
    class_room: number;
    section: number;
    exam: number;
    subject: number;
  };
}) {
  const { currentYear } = useActiveAcademicYear();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [allClassRooms, setAllClassRooms] = useState<ClassRoom[]>([]);
  const [sectionList, setSectionList] = useState<SectionType[]>([]);
  const [examTypes, setExamTypes] = useState<ExamType[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);

  const [selClass, setSelClass] = useState(0);
  const [selSection, setSelSection] = useState(0);
  const [selExamType, setSelExamType] = useState(0);
  const [selSubject, setSelSubject] = useState(0);

  const [foundExam, setFoundExam] = useState<Exam | null>(null);
  const [studentList, setStudentList] = useState<any[]>([]);
  const [marksList, setMarksList] = useState<MarksEntry[]>([]);
  const [marksForm, setMarksForm] = useState<
    Record<
      string,
      {
        theory_marks: number | null;
        practical_marks: number | null;
        remarks: string;
      }
    >
  >({});
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const ayParams = filters.academic_year
          ? { academic_year: filters.academic_year }
          : {};
        const [etRes, crRes, grRes] = await Promise.all([
          examApi.examTypes.list(ayParams),
          classrooms.list(),
          examApi.grades.list(ayParams),
        ]);
        setExamTypes(etRes.data.results || []);
        setAllClassRooms(crRes.data.results || []);
        setGrades(grRes.data.results || []);
      } catch (err: any) {
        toast.error(err?.response?.data?.detail || "Failed to load data");
      }
    };
    load();
  }, [filters.academic_year]);

  useEffect(() => {
    if (!selClass) {
      setSectionList([]);
      return;
    }
    sections
      .list({ class_rooms: selClass })
      .then((r) => setSectionList(r.data.results || []))
      .catch(() => {});
  }, [selClass]);

  useEffect(() => {
    if (!selClass) {
      setSubjects([]);
      return;
    }
    const ayParams = filters.academic_year
      ? { academic_year: filters.academic_year }
      : {};
    examApi.subjects
      .list({ ...ayParams, class_room: selClass })
      .then((r) => setSubjects(r.data.results || []))
      .catch(() => {});
  }, [selClass, filters.academic_year]);

  const handleClassChange = (v: number) => {
    setSelClass(v);
    setSelSection(0);
    setSelExamType(0);
    setSelSubject(0);
    setFoundExam(null);
    setStudentList([]);
    setMarksList([]);
    setMarksForm({});
    setError(null);
  };

  const handleSectionChange = (v: number) => {
    setSelSection(v);
    setFoundExam(null);
    setStudentList([]);
    setMarksList([]);
    setMarksForm({});
    setError(null);
  };

  const handleExamTypeChange = (v: number) => {
    setSelExamType(v);
    setSelSubject(0);
    setFoundExam(null);
    setStudentList([]);
    setMarksList([]);
    setMarksForm({});
    setError(null);
  };

  const handleSubjectChange = (v: number) => {
    setSelSubject(v);
    setMarksList([]);
    setMarksForm({});
    setError(null);
  };

  const sectionReady =
    selClass > 0 && (selSection > 0 || sectionList.length === 0);
  const canLoadData = !!(
    currentYear &&
    sectionReady &&
    selExamType &&
    selSubject
  );

  useEffect(() => {
    if (!canLoadData) {
      setFoundExam(null);
      setStudentList([]);
      setMarksList([]);
      setMarksForm({});
      return;
    }
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const params: {
          academic_year: number;
          class_room: number;
          section?: number;
          exam_type: number;
          subject: number;
        } = {
          academic_year: currentYear!.id,
          class_room: selClass,
          exam_type: selExamType,
          subject: selSubject,
        };
        if (selSection) params.section = selSection;
        const res = await examApi.marksEntryData(params);
        if (cancelled) return;
        const data = res.data;
        setFoundExam(data.exam);
        setStudentList(data.students || []);
        setMarksList(data.marks || []);

        const form: Record<string, any> = {};
        (data.students || []).forEach((s: any) => {
          const existingMark = (data.marks || []).find(
            (m: MarksEntry) => m.student === s.id,
          );
          form[`${s.id}-${selSubject}`] = {
            theory_marks: existingMark?.theory_marks ?? null,
            practical_marks: existingMark?.practical_marks ?? null,
            remarks: existingMark?.remarks ?? "",
          };
        });
        setMarksForm(form);
      } catch (e: any) {
        if (!cancelled) {
          const msg =
            e?.response?.data?.detail ||
            e?.message ||
            "Failed to load marks entry data";
          setError(typeof msg === "string" ? msg : JSON.stringify(msg));
          setFoundExam(null);
          setStudentList([]);
          setMarksList([]);
          setMarksForm({});
        }
      }
      if (!cancelled) setLoading(false);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [
    canLoadData,
    currentYear?.id,
    selClass,
    selSection,
    selExamType,
    selSubject,
  ]);

  const subjectOptions = useMemo(
    () => [
      { value: 0, label: "Select Subject" },
      ...subjects.map((s) => ({
        value: s.id,
        label: s.has_practical
          ? `${s.name} (T:${s.full_marks}+P:${s.practical_marks})`
          : `${s.name} (${s.full_marks})`,
      })),
    ],
    [subjects],
  );

  const sub = subjects.find((s: Subject) => s.id === selSubject);

  const searchFiltered = useMemo(() => {
    if (!searchQuery) return studentList;
    const q = searchQuery.toLowerCase();
    return studentList.filter(
      (s: any) =>
        (s.full_name || "").toLowerCase().includes(q) ||
        (s.admission_no || "").toLowerCase().includes(q),
    );
  }, [studentList, searchQuery]);

  const handleTheoryChange = (studentId: number, val: string) => {
    const key = `${studentId}-${selSubject}`;
    const num = val === "" ? null : Number(val);
    if (num !== null && sub && num > sub.full_marks) {
      toast.error(`Max ${sub.full_marks}`);
      return;
    }
    setMarksForm((p) => ({ ...p, [key]: { ...p[key], theory_marks: num } }));
  };

  const handlePracticalChange = (studentId: number, val: string) => {
    const key = `${studentId}-${selSubject}`;
    const num = val === "" ? null : Number(val);
    if (num !== null && sub && num > sub.practical_marks) {
      toast.error(`Max ${sub.practical_marks}`);
      return;
    }
    setMarksForm((p) => ({ ...p, [key]: { ...p[key], practical_marks: num } }));
  };

  const handleRemarksChange = (studentId: number, val: string) => {
    const key = `${studentId}-${selSubject}`;
    setMarksForm((p) => ({ ...p, [key]: { ...p[key], remarks: val } }));
  };

  const handleDeleteRow = async (studentId: number) => {
    const key = `${studentId}-${selSubject}`;
    const existingMark = marksList.find(
      (m: MarksEntry) => m.student === studentId && m.subject === selSubject,
    );
    if (existingMark) {
      try {
        await examApi.marks.delete(existingMark.id);
        toast.success("Deleted");
        setMarksForm((p) => {
          const next = { ...p };
          delete next[key];
          return next;
        });
        setMarksList((prev) => prev.filter((m) => m.id !== existingMark.id));
      } catch (err: any) {
        toast.error(err?.response?.data?.detail || "Delete failed");
      }
    } else {
      setMarksForm((p) => {
        const next = { ...p };
        delete next[key];
        return next;
      });
    }
  };

  const handleSave = async () => {
    if (!foundExam || !selSubject) {
      toast.error("No exam found for the selected filters");
      return;
    }
    const subObj = subjects.find((s: Subject) => s.id === selSubject);
    if (!subObj) {
      toast.error("Subject not found");
      return;
    }
    const hasInvalid = studentList.some((s: any) => {
      const key = `${s.id}-${selSubject}`;
      const f = marksForm[key] || {};
      const t = Number(f.theory_marks) || 0;
      const p = Number(f.practical_marks) || 0;
      if (t > (Number(subObj.full_marks) || 0)) {
        toast.error(
          `${s.full_name}: Theory marks (${t}) exceed max (${subObj.full_marks})`,
        );
        return true;
      }
      if (p > (Number(subObj.practical_marks) || 0)) {
        toast.error(
          `${s.full_name}: Practical marks (${p}) exceed max (${subObj.practical_marks})`,
        );
        return true;
      }
      return false;
    });
    if (hasInvalid) return;
    setSaving(true);
    try {
      const payload = studentList.map((s: any) => {
        const key = `${s.id}-${selSubject}`;
        const f = marksForm[key] || {};
        return {
          exam: foundExam.id,
          subject: selSubject,
          student: s.id,
          theory_marks: f.theory_marks ?? 0,
          practical_marks: f.practical_marks ?? 0,
          remarks: f.remarks ?? "",
        };
      });
      await examApi.bulkMarks(payload);
      toast.success("Marks saved successfully");
      // Reload marks entry data to rebuild marksForm with updated grades
      const res = await examApi.marksEntryData({
        academic_year: currentYear!.id,
        class_room: selClass,
        exam_type: selExamType,
        subject: selSubject,
        ...(selSection ? { section: selSection } : {}),
      });
      const data = res.data;
      setFoundExam(data.exam);
      setStudentList(data.students || []);
      setMarksList(data.marks || []);
      // Rebuild marksForm from updated marks
      const form: Record<string, any> = {};
      (data.students || []).forEach((s: any) => {
        const existingMark = (data.marks || []).find(
          (m: MarksEntry) => m.student === s.id,
        );
        form[`${s.id}-${selSubject}`] = {
          theory_marks: existingMark?.theory_marks ?? null,
          practical_marks: existingMark?.practical_marks ?? null,
          remarks: existingMark?.remarks ?? "",
        };
      });
      setMarksForm(form);
    } catch (e: any) {
      toast.error(
        "Save failed: " +
          (e?.response?.data?.detail ||
            JSON.stringify(e?.response?.data) ||
            e?.message ||
            "Unknown error"),
      );
    }
    setSaving(false);
  };

  const sessionYear = currentYear?.name || "Loading...";
  const sessionDates =
    currentYear && (currentYear.start_date_bs || currentYear.end_date_bs)
      ? `${currentYear.start_date_bs || ""} → ${currentYear.end_date_bs || ""}`
      : "";
  const className = allClassRooms.find((c) => c.id === selClass)?.name || "";
  const sectionName =
    sectionList.find((s) => s.id === selSection)?.name || "All";
  const examTypeName = examTypes.find((t) => t.id === selExamType)?.name || "";

  return (
    <div className="animate-fadeIn space-y-3.5 expense-cute-page">
      <NoticeBar tone="sky" emoji="📅">
        <span className="font-extrabold">Current Academic Session</span> ·{" "}
        {sessionYear}
        {sessionDates && (
          <span className="ml-1.5 font-semibold opacity-80">
            ({sessionDates})
          </span>
        )}
      </NoticeBar>

      {/* Filter Row */}
      <Panel className="px-3 py-2.5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <Field label="Class *" required>
            <SearchableSelect
              value={selClass}
              onChange={(v) => handleClassChange(Number(v))}
              options={[
                { value: 0, label: "Select Class" },
                ...allClassRooms
                  .sort((a, b) => (a.order || 0) - (b.order || 0))
                  .map((c) => ({ value: c.id, label: c.name })),
              ]}
              className={themeInputCls(THEMES.sky)}
              placeholder="Class..."
            />
          </Field>
          <Field label="Section *" required>
            <SearchableSelect
              value={selSection}
              onChange={(v) => handleSectionChange(Number(v))}
              options={[
                { value: 0, label: "All" },
                ...sectionList.map((s) => ({ value: s.id, label: s.name })),
              ]}
              className={themeInputCls(THEMES.sky)}
              placeholder="Section..."
              disabled={!selClass}
            />
          </Field>
          <Field label="Exam Type *" required>
            <SearchableSelect
              value={selExamType}
              onChange={(v) => handleExamTypeChange(Number(v))}
              options={[
                { value: 0, label: "Select Exam Type" },
                ...examTypes.map((e) => ({ value: e.id, label: e.name })),
              ]}
              className={themeInputCls(THEMES.sky)}
              placeholder="Exam Type..."
              disabled={!sectionReady}
            />
          </Field>
          <Field label="Subject *" required>
            <SearchableSelect
              value={selSubject}
              onChange={(v) => handleSubjectChange(Number(v))}
              options={subjectOptions}
              className={themeInputCls(THEMES.sky)}
              placeholder="Subject..."
              disabled={!selExamType}
            />
          </Field>
        </div>
      </Panel>

      {/* Context Summary */}
      {selClass > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <Badge tone="sky">🗓️ Session: {currentYear?.name}</Badge>
          {className && <Badge tone="indigo">🏫 Class: {className}</Badge>}
          {selSection > 0 && (
            <Badge tone="emerald">👥 Section: {sectionName}</Badge>
          )}
          {examTypeName && <Badge tone="amber">📝 Exam: {examTypeName}</Badge>}
          {sub && <Badge tone="violet">📚 Subject: {sub.name}</Badge>}
        </div>
      )}

      {/* Content */}
      {!selClass ? (
        <Panel>
          <EmptyState
            theme={THEMES.sky}
            emoji="👥"
            title="Select a Class to begin"
            hint="Pick the class you want to enter marks for — the score sheet opens right after."
          />
        </Panel>
      ) : !sectionReady ? (
        <Panel>
          <EmptyState
            theme={THEMES.sky}
            emoji="📂"
            title={
              selClass && sectionList.length === 0
                ? "No sections found for this class"
                : "Select a Section to continue"
            }
            hint="Sections keep each class batch separate, so marks always land with the right students."
          />
        </Panel>
      ) : !selExamType || !selSubject ? (
        <Panel>
          <EmptyState
            theme={THEMES.sky}
            emoji="📝"
            title={`Select Exam Type${!selSubject ? " and Subject" : ""} to enter marks`}
            hint="Choose the exam type and the subject — then the full-marks grid appears."
          />
        </Panel>
      ) : loading ? (
        <Panel>
          <LoadingState theme={THEMES.sky} label="Loading marks data…" />
        </Panel>
      ) : error ? (
        <Panel>
          <EmptyState
            theme={THEMES.sky}
            emoji="😵"
            title="Error loading data"
            hint={error}
            actionLabel="Retry"
            onAction={() => {
              setError(null);
              setSelSubject(selSubject);
            }}
          />
        </Panel>
      ) : !foundExam ? (
        <Panel>
          <EmptyState
            theme={THEMES.sky}
            emoji="🗂️"
            title="No Exam Found"
            hint={`No exam is configured for ${currentYear?.name} / ${className} / ${examTypeName}. Please create an exam setup first.`}
          />
        </Panel>
      ) : studentList.length === 0 ? (
        <Panel>
          <EmptyState
            theme={THEMES.sky}
            emoji="👤"
            title="No students found for the selected criteria"
            hint={`Session: ${currentYear?.name} · Class: ${className} · Section: ${sectionName}`}
          />
        </Panel>
      ) : (
        <>
          {/* Info bar */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <SectionTitle
                emoji="✏️"
                title="Marks Sheet"
                sub={`${studentList.length} students · ${foundExam.name}`}
              />
              {sub && (
                <Badge tone="sky">
                  ✏️ T: {sub.full_marks}/{sub.pass_marks}
                </Badge>
              )}
              {sub?.has_practical && (sub?.practical_marks || 0) > 0 && (
                <Badge tone="indigo">
                  🧪 P: {sub.practical_marks}/{sub.practical_pass_marks}
                </Badge>
              )}
            </div>
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search students…"
            />
          </div>

          {/* Table */}
          <Panel>
            <div className="overflow-x-auto pb-1">
              <table className="cute-table w-full min-w-[900px] text-sm"><caption className="cute-caption">📋 Examination Management</caption>
                <thead className="border-0 bg-transparent">
                  <tr>
                    <Th className="w-8">#</Th>
                    <Th>Student</Th>
                    <Th className="hidden lg:table-cell">Adm No</Th>
                    <Th className="hidden xl:table-cell">Roll</Th>
                    <Th align="right">
                      Theory{" "}
                      <span className="text-slate-300 normal-case tracking-normal font-semibold">
                        {sub?.full_marks || 0}/{sub?.pass_marks || 0}
                      </span>
                    </Th>
                    <Th align="right">
                      Practical{" "}
                      <span className="text-slate-300 normal-case tracking-normal font-semibold">
                        {sub?.practical_marks || 0}/
                        {sub?.practical_pass_marks || 0}
                      </span>
                    </Th>
                    <Th align="right">Total</Th>
                    <Th align="right">Grade</Th>
                    <Th align="right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {searchFiltered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-6 text-center text-slate-400"
                      >
                        No students found
                      </td>
                    </tr>
                  ) : (
                    searchFiltered.map((s: any, idx: number) => {
                      const key = `${s.id}-${selSubject}`;
                      const f = marksForm[key] || {};
                      const theory = f.theory_marks ?? 0;
                      const practical = f.practical_marks ?? 0;
                      const total =
                        (Number(theory) || 0) + (Number(practical) || 0);
                      const pct =
                        sub && sub.full_marks > 0
                          ? (total /
                              (sub.full_marks + (sub.practical_marks || 0))) *
                            100
                          : 0;
                      const hasMarks =
                        (f.theory_marks !== null &&
                          f.theory_marks !== undefined) ||
                        (f.practical_marks !== null &&
                          f.practical_marks !== undefined);
                      const theoryPass =
                        !sub ||
                        sub.full_marks === 0 ||
                        Number(theory) >= Number(sub.pass_marks || 0);
                      const practicalPass =
                        !sub ||
                        sub.practical_marks === 0 ||
                        Number(practical) >=
                          Number(sub.practical_pass_marks || 0);
                      const grade =
                        !theoryPass || !practicalPass
                          ? { name: "NG" }
                          : grades.find(
                              (g: Grade) =>
                                pct >= g.min_percentage &&
                                pct <= g.max_percentage,
                            );
                      return (
                        <Tr key={s.id} theme={THEMES.sky}>
                          <td className="px-3 py-2.5 text-slate-400 font-mono text-[11px]">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-slate-600 text-[11px] font-bold shrink-0">
                                {(s.full_name || "?").charAt(0)}
                              </span>
                              <div className="min-w-0">
                                <span className="font-bold text-slate-700 text-xs block truncate">
                                  {s.full_name}
                                </span>
                                <span className="text-[10px] text-slate-400 hidden lg:block">
                                  {s.admission_no}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-500 font-mono text-[11px] hidden lg:table-cell">
                            {s.admission_no}
                          </td>
                          <td className="px-3 py-2.5 text-slate-500 font-mono text-[11px] hidden xl:table-cell">
                            {s.roll_no || "\u2014"}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <input
                              type="number"
                              value={f.theory_marks ?? ""}
                              onChange={(e) =>
                                handleTheoryChange(s.id, e.target.value)
                              }
                              className="w-16 px-2 py-1 border border-slate-200 rounded-xl text-xs text-center bg-slate-50/60 focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 outline-none transition-all"
                              placeholder="0"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <input
                              type="number"
                              value={f.practical_marks ?? ""}
                              onChange={(e) =>
                                handlePracticalChange(s.id, e.target.value)
                              }
                              className="w-16 px-2 py-1 border border-slate-200 rounded-xl text-xs text-center bg-slate-50/60 focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 outline-none transition-all"
                              placeholder="0"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {hasMarks ? (
                              <span className="font-extrabold text-slate-800 text-xs">
                                {total}
                              </span>
                            ) : (
                              <span className="text-slate-300">{"\u2014"}</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {hasMarks && grade ? (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${getGradeBadge(grade.name)}`}
                              >
                                {grade.name}
                              </span>
                            ) : hasMarks ? (
                              <span className="text-slate-400 text-[11px]">
                                {"\u2014"}
                              </span>
                            ) : (
                              <span className="text-slate-300">{"\u2014"}</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <RowActions
                              onDelete={() => handleDeleteRow(s.id)}
                            />
                          </td>
                        </Tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {/* Save All Button at Bottom */}
            <div className="px-3 py-2.5 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap bg-slate-50/60">
              <span className="text-[11px] text-slate-400 font-semibold">
                {searchFiltered.length} students in this sheet
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const headers = [
                      "#",
                      "Student",
                      "Admission No",
                      "Roll",
                      "Theory",
                      "Practical",
                      "Total",
                      "Grade",
                    ];
                    const rows = searchFiltered.map((s: any, i: number) => {
                      const key = `${s.id}-${selSubject}`;
                      const f = marksForm[key] || {};
                      const t = Number(f.theory_marks) || 0;
                      const p = Number(f.practical_marks) || 0;
                      const total = t + p;
                      const theoryPass =
                        !sub ||
                        sub.full_marks === 0 ||
                        t >= Number(sub.pass_marks || 0);
                      const practicalPass =
                        !sub ||
                        sub.practical_marks === 0 ||
                        p >= Number(sub.practical_pass_marks || 0);
                      const pct =
                        sub && sub.full_marks > 0
                          ? (total /
                              (sub.full_marks + (sub.practical_marks || 0))) *
                            100
                          : 0;
                      const grade =
                        !theoryPass || !practicalPass
                          ? { name: "NG" }
                          : grades.find(
                              (g: Grade) =>
                                pct >= g.min_percentage &&
                                pct <= g.max_percentage,
                            );
                      return [
                        i + 1,
                        s.full_name,
                        s.admission_no,
                        s.roll_no || "",
                        t,
                        p,
                        total,
                        grade?.name || "",
                      ];
                    });
                    const csv = [headers, ...rows]
                      .map((r) => r.map((c) => `"${c}"`).join(","))
                      .join("\n");
                    const blob = new Blob([csv], { type: "text/csv" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `marks_${sub?.name || "subject"}_${currentYear?.name || ""}_${new Date().toISOString().slice(0, 10)}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast.success("CSV exported");
                  }}
                  disabled={searchFiltered.length === 0}
                  className="px-3 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-200/50 hover:shadow-lg hover:scale-105 transition-all disabled:opacity-50 flex items-center gap-1.5"
                >
                  <FileDown className="w-3.5 h-3.5" /> Export
                </button>
                <button
                  onClick={() => {
                    const win = window.open("", "_blank");
                    if (!win) return;
                    const subjectName = sub?.name || "";
                    const today = new Date().toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    });
                    let html = `<html><head><title>Marks Entry - ${subjectName}</title>
                    <style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}
body{font-family:'Inter','Segoe UI',Arial,sans-serif;padding:20px;font-size:10px;color:#1e293b;max-width:900px;margin:0 auto}
                    .header{text-align:center;border-bottom:3px double #1e3a5f;padding-bottom:10px;margin-bottom:12px}
                    .school-name{font-size:20px;font-weight:800;color:#075985}
                    .school-address{font-size:9px;color:#64748b}
                    .exam-title{font-size:12px;font-weight:700;color:#1e40af;margin-top:8px;padding:3px 14px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:4px;display:inline-block;text-transform:uppercase;letter-spacing:1px}
                    .info-bar{display:grid;grid-template-columns:repeat(5,1fr);gap:0;margin-bottom:12px;border:1px solid #e2e8f0;border-radius:6px;overflow:hidden}
                    .info-item{padding:6px 10px;border-right:1px solid #e2e8f0}
                    .info-item:last-child{border-right:none}
                    .info-label{font-size:8px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px}
                    .info-value{font-size:11px;font-weight:600;color:#1e293b}
                    table{width:100%;border-collapse:collapse}
                    thead th{background:linear-gradient(135deg,#1e3a5f 0%,#1e40af 100%);color:white;font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;padding:6px 4px;text-align:center;border:1px solid #1e3a5f}
                    tbody td{padding:5px 4px;font-size:10px;border:1px solid #e2e8f0;text-align:center}
                    tbody tr:nth-child(even){background:#f8fafc}
                    .name{text-align:left;font-weight:600}
                    .adm-no{font-family:'Courier New',monospace;font-size:9px;color:#64748b}
                    .grade-badge{display:inline-block;padding:1px 6px;border-radius:8px;font-size:8px;font-weight:700;color:white;min-width:24px}
                    .grade-A\\+{background:linear-gradient(135deg,#059669,#10b981)}
                    .grade-A{background:linear-gradient(135deg,#0d9488,#14b8a6)}
                    .grade-B\\+{background:linear-gradient(135deg,#2563eb,#3b82f6)}
                    .grade-B{background:linear-gradient(135deg,#0284c7,#0ea5e9)}
                    .grade-C\\+{background:linear-gradient(135deg,#14b8a6,#14b8a6)}
                    .grade-C{background:linear-gradient(135deg,#0284c7,#0ea5e9)}
                    .grade-D{background:linear-gradient(135deg,#e11d48,#f43f5e)}
                    .grade-F{background:linear-gradient(135deg,#dc2626,#ef4444)}
                    .grade-NG{background:linear-gradient(135deg,#991b1b,#dc2626)}
                    .footer{margin-top:16px;border-top:1px solid #e2e8f0;padding-top:12px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;font-size:9px;color:#64748b;text-align:center}
                    .sig-line{border-top:1px solid #94a3b8;margin-top:30px;padding-top:4px}
                    .date-line{font-size:9px;color:#94a3b8;text-align:right;margin-bottom:8px}
                    .note{font-size:8px;color:#94a3b8;text-align:center;margin-top:8px;padding:6px;background:#f8fafc;border-radius:4px}
                    @media print{body{padding:10mm;max-width:none}}</style></head><body>
                    <div class="header">
                      <div class="school-name">${currentYear?.name ? "School Name" : "School Name"}</div>
                      <div class="exam-title">${subjectName} - Marks Entry</div>
                    </div>
                    <div class="info-bar">
                      <div class="info-item"><div class="info-label">Session</div><div class="info-value">${currentYear?.name || ""}</div></div>
                      <div class="info-item"><div class="info-label">Class</div><div class="info-value">${className}</div></div>
                      <div class="info-item"><div class="info-label">Section</div><div class="info-value">${sectionName}</div></div>
                      <div class="info-item"><div class="info-label">Exam Type</div><div class="info-value">${examTypeName}</div></div>
                      <div class="info-item"><div class="info-label">Students</div><div class="info-value">${searchFiltered.length}</div></div>
                    </div>
                    <table class="cute-table"><thead><tr>
                      <th style="width:28px">SN</th><th style="text-align:left">Student</th><th style="width:65px">Adm No</th><th style="width:35px">Roll</th>
                      <th style="width:50px">Theory</th><th style="width:50px">Practical</th>                      <th style="width:40px">Total</th><th style="width:36px">Grade</th>
                    </tr></thead><tbody>`;
                    searchFiltered.forEach((s: any, i: number) => {
                      const key = `${s.id}-${selSubject}`;
                      const f = marksForm[key] || {};
                      const t = Number(f.theory_marks) || 0;
                      const p = Number(f.practical_marks) || 0;
                      const total = t + p;
                      const theoryPass =
                        !sub ||
                        sub.full_marks === 0 ||
                        t >= Number(sub.pass_marks || 0);
                      const practicalPass =
                        !sub ||
                        sub.practical_marks === 0 ||
                        p >= Number(sub.practical_pass_marks || 0);
                      const pct =
                        sub && sub.full_marks > 0
                          ? (total /
                              (sub.full_marks + (sub.practical_marks || 0))) *
                            100
                          : 0;
                      const grade =
                        !theoryPass || !practicalPass
                          ? { name: "NG" }
                          : grades.find(
                              (g: Grade) =>
                                pct >= g.min_percentage &&
                                pct <= g.max_percentage,
                            );
                      const gradeClass = grade ? `grade-${grade.name}` : "";
                      html += `<tr>
                       <td style="color:#94a3b8;font-weight:600;font-size:9px">${i + 1}</td>
                       <td class="name">${s.full_name}</td>
                       <td class="adm-no">${s.admission_no}</td>
                       <td>${s.roll_no || "-"}</td>
                       <td>${t}</td><td>${p}</td>
                       <td style="font-weight:700">${total}</td>
                       <td>${grade ? `<span class="grade-badge ${gradeClass}">${grade.name}</span>` : "-"}</td>
                     </tr>`;
                    });
                    html += `</tbody></table>
                    <div class="date-line">${today}</div>
                    <div class="footer">
                      <div><div class="sig-line"></div><div>Class Teacher</div></div>
                      <div><div class="sig-line"></div><div>Subject Teacher</div></div>
                      <div><div class="sig-line"></div><div>Examination Controller</div></div>
                    </div>
                    <div class="note">This is a computer-generated document.</div>
                    </body></html>`;
                    win.document.write(html);
                    win.document.close();
                    win.print();
                  }}
                  disabled={searchFiltered.length === 0}
                  className="px-3 py-2 bg-white text-sky-600 border border-sky-200 rounded-xl text-xs font-bold hover:bg-sky-50 transition-all disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving || searchFiltered.length === 0}
                  className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? "Saving…" : "Save All"}
                </button>
              </div>
            </div>
          </Panel>
        </>
        )}
    </div>
  );
}

/* -----------------------------------------------
   TAB 1: MARKS DETAILS � All subjects, Class/Section filter, Print
   ----------------------------------------------- */
/* Click-to-sort header shared by the Marks Details table. A column cycles
   ascending → descending → original order, so any column can be arranged
   either way and then reset. */
type SortKey =
  | "roll" | "name" | "total" | "pct" | "gpa"
  | "grade" | "result" | "failed" | "days" | "present" | "absent";
type SortState = { key: SortKey; dir: "asc" | "desc" } | null;

function SortTh({ label, sortKey, sort, onSort, align, className }: {
  label: string;
  sortKey: SortKey;
  sort: SortState;
  onSort: (key: SortKey) => void;
  align?: "left" | "right";
  className?: string;
}) {
  const active = sort?.key === sortKey;
  return (
    <Th align={align} className={className}>
      <button type="button" onClick={() => onSort(sortKey)}
        title={`Sort by ${label} — click again to reverse, once more to clear`}
        className={`inline-flex items-center gap-1 rounded-full px-2 py-1 transition-all hover:bg-sky-50 hover:text-sky-600 ${
          active ? "bg-gradient-to-r from-sky-100 to-indigo-100 text-sky-700 shadow-sm" : ""
        }`}>
        {label}
        <span className="text-[9px] leading-none opacity-70">
          {active ? (sort!.dir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </Th>
  );
}

function MarksDetailsTab({
  filters,
  setFilters,
}: {
  filters: {
    academic_year: number;
    class_room: number;
    section: number;
    exam: number;
    subject: number;
    exam_type: number;
  };
  setFilters: (fn: any) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [allClassRooms, setAllClassRooms] = useState<ClassRoom[]>([]);
  const [sectionList, setSectionList] = useState<SectionType[]>([]);
  const [examTypes, setExamTypes] = useState<ExamType[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [studentList, setStudentList] = useState<Student[]>([]);
  const [allMarks, setAllMarks] = useState<MarksEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<number>>(
    new Set(),
  );
  const [schoolInfo, setSchoolInfo] = useState<SchoolProfile | null>(null);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [remarksMap, setRemarksMap] = useState<Record<number, any>>({});
  const [attendanceMap, setAttendanceMap] = useState<
    Record<
      number,
      { total_days: number; present_days: number; absent_days: number }
    >
  >({});
  /* Authoritative per-student report (GPA / grade / subject rows) straight
     from the backend's compute_student_report(). The marksheet and the marks
     ledger must show this exact GPA — never a second, locally derived one. */
  const [reportMap, setReportMap] = useState<Record<number, any>>({});

  const selClass = filters.class_room;
  const selSection = filters.section;
  const selExamType = filters.exam_type;

  // Show a loading state until the student list for the chosen class/session
  // actually arrives — never an empty "0 students" flash while fetching.
  useEffect(() => {
    setStudentsLoading(true);
  }, [selClass, selSection, filters.academic_year]);
  useEffect(() => {
    setStudentsLoading(false);
  }, [studentList]);

  useEffect(() => {
    schoolSetup
      .getProfile()
      .then((r) => setSchoolInfo(r.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setSelectedStudentIds(new Set());
  }, [
    filters.academic_year,
    filters.class_room,
    filters.section,
    filters.exam_type,
  ]);

  const toggleStudentSelection = useCallback((studentId: number) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  }, []);

  const searchFiltered = useMemo(() => {
    if (!searchQuery) return studentList;
    const q = searchQuery.toLowerCase();
    return studentList.filter(
      (s) =>
        (s.full_name || "").toLowerCase().includes(q) ||
        (s.admission_no || "").toLowerCase().includes(q),
    );
  }, [studentList, searchQuery]);

  const [sort, setSort] = useState<SortState>(null);
  const toggleSort = useCallback((key: SortKey) => {
    setSort(prev =>
      !prev || prev.key !== key
        ? { key, dir: "asc" }
        : prev.dir === "asc"
          ? { key, dir: "desc" }
          : null,
    );
  }, []);

  const selectAllVisible = useCallback(() => {
    setSelectedStudentIds(new Set(searchFiltered.map((s) => s.id)));
  }, [searchFiltered]);

  const clearSelection = useCallback(() => {
    setSelectedStudentIds(new Set());
  }, []);

  const isAllSelected =
    searchFiltered.length > 0 &&
    searchFiltered.every((s) => selectedStudentIds.has(s.id));
  const isIndeterminate =
    !isAllSelected && searchFiltered.some((s) => selectedStudentIds.has(s.id));
  const selectedStudents = searchFiltered.filter((s) =>
    selectedStudentIds.has(s.id),
  );

  useEffect(() => {
    const load = async () => {
      try {
        const ayParams = filters.academic_year
          ? { academic_year: filters.academic_year }
          : {};
        const [etRes, exRes, subRes, crRes, grRes] = await Promise.all([
          examApi.examTypes.list(ayParams),
          examApi.exams.list(ayParams),
          examApi.subjects.list(ayParams),
          classrooms.list(),
          examApi.grades.list(ayParams),
        ]);
        setExamTypes(etRes.data.results || []);
        setExams(exRes.data.results || []);
        setSubjects(subRes.data.results || []);
        setAllClassRooms(crRes.data.results || []);
        setGrades(grRes.data.results || []);
      } catch (err: any) {
        toast.error(err?.response?.data?.detail || "Failed to load data");
      }
    };
    load();
  }, [filters.academic_year]);

  useEffect(() => {
    if (!selClass) {
      setSectionList([]);
      return;
    }
    sections
      .list({ class_rooms: selClass })
      .then((r) => setSectionList(r.data.results || []))
      .catch(() => {});
  }, [selClass]);

  const [resolvedExam, setResolvedExam] = useState<Exam | null>(null);

  useEffect(() => {
    if (!filters.academic_year || !selClass || !selExamType) {
      setResolvedExam(null);
      return;
    }
    let r = exams;
    r = r.filter((e) => e.academic_year === filters.academic_year);
    r = r.filter((e) => !e.class_room || e.class_room === selClass);
    r = r.filter((e) => !e.exam_type || e.exam_type === selExamType);
    if (r.length > 0) {
      setResolvedExam(r[0]);
      return;
    }
    let cancelled = false;
    examApi
      .ensureExam({
        academic_year: filters.academic_year,
        class_room: selClass,
        exam_type: selExamType,
      })
      .then((res) => {
        if (!cancelled) {
          setResolvedExam(res.data);
          setExams((prev) => {
            if (prev.some((e) => e.id === res.data.id)) return prev;
            return [...prev, res.data];
          });
        }
      })
      .catch(() => {
        if (!cancelled) setResolvedExam(null);
      });
    return () => {
      cancelled = true;
    };
  }, [exams, filters.academic_year, selClass, selExamType]);

  const autoExam = resolvedExam;

  const filteredSubjects = useMemo(() => {
    if (!selClass) return subjects;
    return subjects.filter(
      (s) => !s.class_rooms?.length || s.class_rooms.includes(selClass),
    );
  }, [subjects, selClass]);

  const examId = autoExam?.id || 0;
  // Load data when Class + Exam Type selected (Section "All" = 0 is valid)
  const canLoadStudents = !!(filters.academic_year && selClass && selExamType);
  const canLoadMarks = canLoadStudents && !!examId;

  // Load students when canLoadStudents changes (depends on year + class + examType)
  useEffect(() => {
    if (!canLoadStudents) {
      setStudentList([]);
      return;
    }
    const params: Record<string, any> = {
      academic_year: filters.academic_year,
      current_class: selClass,
      is_active: true,
      page_size: 1000,
    };
    if (selSection) params.section = selSection;
    students
      .list(params)
      .then((r) => {
        setStudentList((r.data?.results || []).filter((s: any) => s.is_active));
      })
      .catch(() => {});
  }, [canLoadStudents, filters.academic_year, selClass, selSection]);

  // Load marks when exam is also available
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!canLoadMarks || !examId) {
        setAllMarks([]);
        return;
      }
      setLoading(true);
      try {
        const mParams: Record<string, any> = { exam: examId, page_size: 5000 };
        if (selSection) mParams.student__section = selSection;
        else mParams.student__current_class = selClass;
        const mRes = await examApi.marks.list(mParams);
        if (cancelled) return;
        setAllMarks(mRes.data?.results || []);
      } catch (e: any) {
        if (!cancelled) {
          setAllMarks([]);
          toast.error(
            "Failed to load marks: " +
              (e?.response?.data?.detail || e?.message || "Unknown"),
          );
        }
      }
      if (!cancelled) setLoading(false);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [canLoadMarks, examId, selClass, selSection]);

  const studentMarksMap = useMemo(() => {
    const map: Record<number, Record<number, MarksEntry>> = {};
    studentList.forEach((s) => {
      map[s.id] = {};
    });
    allMarks.forEach((m) => {
      if (map[m.student]) map[m.student][m.subject] = m;
    });
    return map;
  }, [studentList, allMarks]);

  /* Load the backend-computed reports once per exam so every GPA shown in
     this page (marksheet, ledger, CSV) comes from the same source. */
  useEffect(() => {
    if (!examId) {
      setReportMap({});
      return;
    }
    let cancelled = false;
    examApi
      .academicReport({ exam_id: examId })
      .then((r) => {
        if (cancelled) return;
        const map: Record<number, any> = {};
        (r.data?.students || []).forEach((item: any) => {
          if (item?.profile?.id) map[item.profile.id] = item.report;
        });
        setReportMap(map);
      })
      .catch(() => {
        if (!cancelled) setReportMap({});
      });
    return () => {
      cancelled = true;
    };
  }, [examId, allMarks]);

  useEffect(() => {
    if (!examId) {
      setRemarksMap({});
      return;
    }
    examApi.remarks
      .list({ exam: examId })
      .then((r) => {
        const map: Record<number, any> = {};
        (r.data.results || []).forEach((rem: any) => {
          map[rem.student] = rem;
        });
        setRemarksMap(map);
      })
      .catch(() => setRemarksMap({}));
  }, [examId]);

  /* The marksheet uses the exam-specific attendance summary saved from the
     Attendance tab (exam = this exam). Fall back to the class-wide summary
     when it has not been saved yet. This is a read-only view, so never call
     `calculate()` here — it would overwrite saved summaries. */
  useEffect(() => {
    if (!selClass || studentList.length === 0) {
      setAttendanceMap({});
      return;
    }
    let cancelled = false;
    const allowed = new Set(studentList.map((s) => s.id));
    const toEntry = (r: any) => ({
      total_days: Number(r.total_days) || 0,
      present_days: Number(r.present_days) || 0,
      absent_days: Math.max(
        0,
        (Number(r.total_days) || 0) - (Number(r.present_days) || 0),
      ),
    });
    const fetchAttendance = async () => {
      try {
        const [examRes, classRes] = await Promise.allSettled([
          examId
            ? attendanceApi.summaries.list({ exam: examId, page_size: 1000 })
            : Promise.resolve(null),
          attendanceApi.summaries.list({
            class_room: selClass,
            page_size: 1000,
          }),
        ]);
        if (cancelled) return;
        const map: Record<
          number,
          { total_days: number; present_days: number; absent_days: number }
        > = {};
        const prio: Record<number, number> = {};
        const put = (r: any, priority: number) => {
          if (!allowed.has(r.student)) return;
          if (prio[r.student] === undefined || priority >= prio[r.student]) {
            prio[r.student] = priority;
            map[r.student] = toEntry(r);
          }
        };
        // 1) every summary for this class (general + any saved exam summary)
        if (classRes.status === "fulfilled" && classRes.value) {
          (classRes.value.data?.results || []).forEach((r: any) => {
            put(r, r.exam != null ? 1 : 0);
          });
        }
        // 2) this exact exam's summary wins (source of truth for the marksheet)
        if (examRes.status === "fulfilled" && examRes.value) {
          (examRes.value.data?.results || []).forEach((r: any) => {
            put(r, 2);
          });
        }
        setAttendanceMap(map);
      } catch {
        if (!cancelled) setAttendanceMap({});
      }
    };
    fetchAttendance();
    return () => {
      cancelled = true;
    };
  }, [selClass, filters.academic_year, studentList, examId]);

  /* Remark shown on the grade sheet: use whatever was saved from the Remarks
     tab, and when nothing was saved fall back to a remark derived from the
     grade the student actually obtained. */
  const GRADE_REMARK: Record<string, string> = {
    "A+": "Outstanding",
    A: "Excellent",
    "B+": "Very Good",
    B: "Good",
    "C+": "Satisfactory",
    C: "Acceptable",
    D: "Basic",
    F: "Non Graded",
    NG: "Non Graded",
  };

  const resolveRemark = (sid: number, gradeName: string) => {
    const r = remarksMap[sid];
    if (r) {
      const text = [
        r.academic_performance,
        r.discipline,
        r.behaviour,
        r.leadership,
        r.creativity,
        r.communication,
        r.homework,
        r.participation,
        r.attendance_comment,
        r.final_remark,
      ]
        .filter(Boolean)
        .join(" ");
      if (text) return text;
    }
    /* No saved remark - build one from the obtained grade. */
    const g = (gradeName || "").trim();
    if (!g || g === "-") return "No remarks added.";
    const band = grades.find((x: Grade) => x.name === g)?.description || GRADE_REMARK[g];
    return band ? `Obtained grade ${g} (${band}).` : `Obtained grade ${g}.`;
  };

  const calcStudentTotal = useCallback(
    (studentId: number) => {
      let totalTheory = 0,
        totalPractical = 0,
        totalFull = 0;
      let allPass = true;
      let hasMarks = false;
      let gradedObtained = 0;
      let gradedFull = 0;
      const failedSubjects: string[] = [];
      /* Required subjects the teacher has not entered marks for yet. A student
         is only PASS when every required subject is graded - a partially marked
         sheet is INCOMPLETE, never a pass. */
      const pendingSubjects: string[] = [];
      filteredSubjects.forEach((sub) => {
        if (sub.is_optional) return;
        const m = studentMarksMap[studentId]?.[sub.id];
        const t = Number(m?.theory_marks) || 0;
        const p = Number(m?.practical_marks) || 0;
        const entered =
          !!m && (m.theory_marks != null || m.practical_marks != null);
        if (entered) hasMarks = true;
        else pendingSubjects.push(sub.name);
        totalTheory += t;
        totalPractical += p;
        totalFull +=
          (Number(sub.full_marks) || 0) + (Number(sub.practical_marks) || 0);
        if (!entered) return;
        gradedObtained += t + p;
        gradedFull +=
          (Number(sub.full_marks) || 0) + (Number(sub.practical_marks) || 0);
        /* The backend already resolves pass/fail into MarksEntry.grade
           ('NG' = fail) using the subject's own pass marks. Trust that instead
           of re-deriving it here, so a subject is never silently passed. */
        if (m.grade === "NG") {
          allPass = false;
          failedSubjects.push(sub.name);
        }
      });
      /* A result is only complete once every required subject has marks. */
      const isComplete = pendingSubjects.length === 0;
      const grandTotal = totalTheory + totalPractical;
      const pct = totalFull > 0 ? (grandTotal / totalFull) * 100 : 0;
      let grade = "-";
      let gpa = 0;
      if (!allPass) {
        /* At least one required subject is graded NG. */
        grade = "NG";
        gpa = 0;
      } else if (!isComplete) {
        /* Marks are still missing for some required subjects, so neither a pass
           nor a fail can be declared and no GPA is published yet. */
        grade = "INCOMPLETE";
        gpa = 0;
      } else {
        // Calculate GPA using credit hours weighted average
        let totalGradePoints = 0;
        let totalCreditHours = 0;
        let pointSum = 0;
        let pointCount = 0;
        filteredSubjects.forEach((sub) => {
          if (sub.is_optional) return;
          const m = studentMarksMap[studentId]?.[sub.id];
          if (!m) return;
          const entered = m.theory_marks != null || m.practical_marks != null;
          if (!entered) return;
          /* A failed subject contributes 0 to the GPA. */
          if (m.grade === "NG") {
            const ch = Number(sub.credit_hours || 0);
            if (ch > 0) totalCreditHours += ch;
            return;
          }
          /* Prefer the stored grade point, otherwise derive it from the
             grade scale using this subject's percentage. */
          let gp =
            m.grade_point === null || m.grade_point === undefined
              ? null
              : Number(m.grade_point);
          if (gp === null || Number.isNaN(gp)) {
            const t = Number(m.theory_marks) || 0;
            const p = Number(m.practical_marks) || 0;
            const subFull =
              (Number(sub.full_marks) || 0) +
              (Number(sub.practical_marks) || 0);
            const subPct = subFull > 0 ? ((t + p) / subFull) * 100 : 0;
            const g = grades.find(
              (x: Grade) =>
                subPct >= x.min_percentage && subPct <= x.max_percentage,
            );
            gp = g ? Number(g.grade_point) : 0;
          }
          pointSum += gp;
          pointCount += 1;
          const ch = Number(sub.credit_hours || 0);
          if (ch > 0) {
            totalGradePoints += gp * ch;
            totalCreditHours += ch;
          }
        });
        gpa =
          totalCreditHours > 0
            ? Number((totalGradePoints / totalCreditHours).toFixed(2))
            : pointCount > 0
              ? Number((pointSum / pointCount).toFixed(2))
              : 0;
        // Every required subject is graded at this point, so the overall grade
        // is taken across the complete required set.
        const gradeObj = grades.find(
          (g: Grade) => pct >= g.min_percentage && pct <= g.max_percentage,
        );
        grade = gradeObj?.name || "-";
      }
      /* Backend's report is the single source of truth for the published
         result. Use its GPA/grade verbatim once all required marks are in. */
      const report = reportMap[studentId];
      if (report && isComplete) {
        if (report.grade) grade = report.grade;
        if (typeof report.gpa === "number") gpa = report.gpa;
      }
      return {
        grandTotal,
        totalFull,
        pct,
        grade,
        gpa,
        allPass,
        hasMarks,
        isComplete,
        failedSubjects,
        pendingSubjects,
      };
    },
    [filteredSubjects, studentMarksMap, grades, reportMap],
  );

  /* The chosen column order is used by the on-screen table and by every
     export (CSV, marksheet, grade sheet, ledger) so the user gets the same
     arrangement everywhere. */
  const sortedStudents = useMemo(() => {
    if (!sort) return searchFiltered;
    const value = (s: Student): number | string => {
      const c = calcStudentTotal(s.id);
      const att = attendanceMap[s.id];
      switch (sort.key) {
        case "roll": return Number(s.roll_no) || 0;
        case "name": return (s.full_name || "").toLowerCase();
        case "total": return c.hasMarks ? c.grandTotal : Number.NEGATIVE_INFINITY;
        case "pct": return c.hasMarks ? c.pct : Number.NEGATIVE_INFINITY;
        case "gpa": return c.isComplete ? c.gpa : Number.NEGATIVE_INFINITY;
        case "grade": {
          if (!c.hasMarks) return Number.NEGATIVE_INFINITY;
          const gp = grades.find(g => g.name === c.grade)?.grade_point;
          return gp != null
            ? Number(gp)
            : c.grade === "NG" || c.grade === "INCOMPLETE"
              ? -1
              : Number.NEGATIVE_INFINITY;
        }
        case "result":
          return !c.hasMarks ? -1 : !c.allPass ? 0 : !c.isComplete ? 1 : 2;
        case "failed": return c.failedSubjects.length;
        case "days": return Number(att?.total_days) || 0;
        case "present": return Number(att?.present_days) || 0;
        case "absent": return Number(att?.absent_days) || 0;
      }
    };
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...searchFiltered].sort((a, b) => {
      const va = value(a), vb = value(b);
      const cmp = typeof va === "number" && typeof vb === "number"
        ? va - vb
        : String(va).localeCompare(String(vb), undefined, { numeric: true });
      return cmp * dir;
    });
  }, [searchFiltered, sort, calcStudentTotal, attendanceMap, grades]);

  const sortedSelectedStudents = useMemo(
    () => sortedStudents.filter(s => selectedStudentIds.has(s.id)),
    [sortedStudents, selectedStudentIds],
  );

  /* One classic Grade Sheet builder shared by Print (all students) and
     Marksheet (selected students). */
  const buildClassicMarksheet = useCallback(
    (students: Student[]): string => {
      const cls = allClassRooms.find((c) => c.id === selClass)?.name || "";
      const sec = sectionList.find((s) => s.id === selSection)?.name || "All";
      const examName =
        autoExam?.name || examTypes.find((t) => t.id === selExamType)?.name || "Marksheet";
      const today =
        formatBsDisplay(adToBs(getLocalDateString(new Date()))) ||
        new Date().toLocaleDateString("en-CA");
      /* mediaUrl() points at the backend (VITE_API_URL), not the Vite dev
         server — otherwise /media/school/logo.png 404s and the logo vanishes. */
      const logoUrl = mediaUrl(schoolInfo?.logo);
      /* Signature images live on the backend. Resolve them to absolute URLs
         so they load inside the popup marksheet window too. Name/image both
         come straight from the school profile. */
      const sigSchool = {
        ...(schoolInfo || {}),
        principal_signature: mediaUrl((schoolInfo as any)?.principal_signature),
        vice_principal_signature: mediaUrl((schoolInfo as any)?.vice_principal_signature),
        accountant_signature: mediaUrl((schoolInfo as any)?.accountant_signature),
      };
      const emis = (schoolInfo as any)?.emis_code || students[0]?.emis_code || "";
      const motto = schoolInfo?.motto || "Inspiring Minds, Shaping Futures.";

      const gradeFor = (pct: number, pass: boolean) =>
        !pass
          ? "NG"
          : grades.find((g) => pct >= g.min_percentage && pct <= g.max_percentage)?.name || "-";
      const remarkFor = (g: string) =>
        g === "NG" ? "Non Graded"
          : g === "A+" ? "Outstanding"
          : g === "A" ? "Excellent"
          : g === "B+" ? "Very Good"
          : g === "B" ? "Good"
          : g === "C+" ? "Satisfactory"
          : g === "C" ? "Acceptable"
          : g === "D" ? "Basic" : "";

      let html = `<!DOCTYPE html><html><head><title>Grade Sheet</title><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}
${CLASSIC_MARKSHEET_CSS}</style></head><body>`;

      students.forEach((s) => {
        const calc = calcStudentTotal(s.id);
        const report = reportMap[s.id];
        const entries = filteredSubjects
          .map((sub) => ({ sub, m: studentMarksMap[s.id]?.[sub.id] }))
          .filter((x) => x.m && !x.sub.is_optional);

        html += `<div class="page"><div class="sheet">`;
        html += logoUrl ? `<div class="wm"><img src="${logoUrl}" alt="" /></div>` : "";
        html += `<div class="motto">*${motto}*</div>`;
        html += `<div class="hdr">
          <div class="hdr-logo">${logoUrl ? `<img src="${logoUrl}" alt="" />` : ""}</div>
          <div class="hdr-school">
            <div class="school-name">${schoolInfo?.name || "Little Angel School"}</div>
            <div class="school-address">${schoolInfo?.address || "Ghorahi-18, Dang"}</div>
            <div class="school-contact">Phone: ${schoolInfo?.phone || "082-522448"}, Email: ${schoolInfo?.email || "littleangelschool@gmail.com"}</div>
          </div>
          <div class="emis-top">EMIS Code: ${emis || "-"}</div>
        </div>`;
        html += `<div class="grade-title"><span>GRADE - SHEET</span></div>`;
        html += `<div class="id-lines">
          <div class="id-line"><span class="k">THE GRADE(S) SECURED BY</span><span class="v big">${s.full_name || "-"}</span><span class="k">DATE OF BIRTH</span><span class="v">${s.date_of_birth_bs ? `${s.date_of_birth_bs}BS ` : ""}${s.date_of_birth ? `(${s.date_of_birth}AD)` : ""}</span></div>
          <div class="id-line"><span class="k">CLASS</span><span class="v">${cls}</span><span class="k">SECTION</span><span class="v">${sec}</span><span class="k">REGISTRATION NO.:</span><span class="v">${s.registration_no || "-"}</span></div>
          <div class="id-line"><span class="k">EMIS NO.:</span><span class="v">${s.emis_code || "-"}</span><span class="k">IN THE</span><span class="v big">${examName}</span><span class="k">ARE GIVEN BELOW</span></div>
        </div>`;

        html += `<table class="cute-table ms-table"><thead><tr>
          <th>S.N.</th><th>SUBJECTS</th><th>CREDIT HOUR (CH)</th><th>GRADE</th><th>GRADE POINT (GP)</th><th>FINAL GRADE (FG)</th><th>REMARKS</th>
        </tr></thead><tbody>`;
        entries.forEach((x, i) => {
          const sub = x.sub;
          const m = x.m!;
          const t = Number(m.theory_marks) || 0;
          const p = Number(m.practical_marks) || 0;
          const tf = Number(sub.full_marks) || 0;
          const pf = Number(sub.practical_marks) || 0;
          const full = tf + pf;
          const pct = full > 0 ? ((t + p) / full) * 100 : 0;
          const tPct = tf > 0 ? (t / tf) * 100 : 0;
          const pPct = pf > 0 ? (p / pf) * 100 : 0;
          const tPass = tf === 0 || t >= Number(sub.pass_marks || 0);
          const pPass = pf === 0 || p >= Number(sub.practical_pass_marks || 0);
          const finalG = m.grade && m.grade !== "-" ? m.grade : gradeFor(pct, tPass && pPass);
          /* One GP per subject — taken from the backend report when present,
             so the GP column and the GPA at the bottom always agree. */
          const reportRow = report?.subject_rows?.find(
            (r: any) => r.subject_id === sub.id,
          );
          const derivedG = grades.find(
            (g) => pct >= g.min_percentage && pct <= g.max_percentage,
          );
          const gpValue =
            reportRow?.grade_point != null
              ? Number(reportRow.grade_point)
              : m.grade_point != null
                ? Number(m.grade_point)
                : Number(derivedG?.grade_point || 0);
          const finalGp = gpValue.toFixed(2);
          const span = pf > 0 ? 2 : 1;
          html += `<tr>
            <td class="sn">${i + 1}</td>
            <td class="subj">${sub.name} TH</td>
            <td>${tf > 0 ? sub.credit_hours || "-" : "-"}</td>
            <td>${tf > 0 ? gradeFor(tPct, tPass) : "-"}</td>
            <td class="gp" rowspan="${span}">${finalGp}</td>
            <td class="fg" rowspan="${span}">${finalG}</td>
            <td class="rem" rowspan="${span}">${remarkFor(finalG)}</td>
          </tr>`;
          if (pf > 0) {
            html += `<tr>
              <td></td><td class="subj">${sub.name} IN</td>
              <td>${sub.credit_hours || "-"}</td>
              <td>${gradeFor(pPct, pPass)}</td>
            </tr>`;
          }
        });
        const gpaText = !calc.hasMarks ? "-" : calc.isComplete ? calc.gpa.toFixed(2) : "-";
        html += `<tr><td colspan="5" class="gpa-label">Grade Point Average(GPA): ${gpaText}</td><td colspan="2"></td></tr>`;
        html += `</tbody></table>`;

        html += `<div class="remarks-box"><b>Remarks:</b> ${resolveRemark(s.id, calc.grade)}</div>`;

        const att = attendanceMap[s.id];
        const scale = [
          ["80%-100%", "A+", "4.0", "Outstanding"],
          ["70%-Below 80%", "A", "3.6", "Excellent"],
          ["60%-Below 70%", "B+", "3.2", "Very Good"],
          ["50%-Below 60%", "B", "2.8", "Good"],
          ["40%-Below 50%", "C+", "2.4", "Satisfactory"],
          ["35%-Below 40%", "C", "2.0", "Acceptable"],
          ["30%-Below 35%", "D", "1.6", "Basic"],
          ["Below 35%", "NG", "-", "Non Graded"],
        ];
        html += `<div class="lower"><div class="left">
          <div class="box"><h4>EXTRA CREDIT SUBJECT</h4><div class="extra-empty"></div></div>
          <div class="box"><h4>ATTENDANCE</h4><table class="cute-table kv-table"><tbody>
            <tr><td>School Days</td><td>${att ? att.total_days : "-"}</td></tr>
            <tr><td>Present Days</td><td>${att ? att.present_days : "-"}</td></tr>
            <tr><td>Absent Days</td><td>${att ? att.absent_days : "-"}</td></tr>
          </tbody></table></div>
        </div><div class="box"><h4>Details Of Grade Sheet</h4><table class="cute-table scale-table"><tbody>
          ${scale.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}
        </tbody></table></div></div>`;

        html += `<div class="bottom-block"><div class="sign-row">
          <div class="date">Date: ${today}</div>
          <div>${buildSignatureHtml(sigSchool, "accountant", "CLASS TEACHER", { lineHeight: 0, imgHeight: 28 })}</div>
          <div>${buildSignatureHtml(sigSchool, "vice_principal", "Coordinator/Vice principal", { lineHeight: 0, imgHeight: 28 })}</div>
          <div>${buildSignatureHtml(sigSchool, "principal", "PRINCIPAL", { lineHeight: 0, imgHeight: 28 })}</div>
        </div>
        <div class="footer-note"><b>NOTE:-</b> ONE CREDIT HOUR EQUALS TO 32 WORKING HOURS. INTERNAL (N) : THIS COVERS THE PARTICIPATION, PRACTICAL/PROJECT WORKS, COMMUNITY WORKS, INTERNSHIP/PRESENTATIONS TERMINAL EXAMINATIONS.<br/>TH. (6) : THIS COVERS FINAL WRITTEN EXAMINATION (50%).<br/><b>* NG - NON GRADED</b></div></div>`;
        html += `</div></div>`;
      });
      return html + `</body></html>`;
    },
    [
      allClassRooms, sectionList, examTypes, selClass, selSection, selExamType,
      autoExam, schoolInfo, filteredSubjects, studentMarksMap, grades,
      calcStudentTotal, resolveRemark, attendanceMap, reportMap,
    ],
  );

  const resultCounts = useMemo(() => {
    const out = { pass: 0, fail: 0, incomplete: 0, noMarks: 0 };
    sortedStudents.forEach(s => {
      const c = calcStudentTotal(s.id);
      if (!c.hasMarks) out.noMarks++;
      else if (!c.allPass) out.fail++;
      else if (!c.isComplete) out.incomplete++;
      else out.pass++;
    });
    return out;
  }, [sortedStudents, calcStudentTotal]);

  const handlePrint = useCallback(() => {
    if (sortedStudents.length === 0) {
      toast.error("No students to print.");
      return;
    }
    const w = window.open("", "_blank");
    if (w) {
      w.document.write(buildClassicMarksheet(sortedStudents));
      w.document.close();
      w.print();
    }
  }, [sortedStudents, buildClassicMarksheet]);

  const handleCSVExport = useCallback(() => {
    const className = allClassRooms.find((c) => c.id === selClass)?.name || "";
    const sectionName =
      sectionList.find((s) => s.id === selSection)?.name || "All";
    const examTypeName =
      examTypes.find((t) => t.id === selExamType)?.name || "";
    const academicYearName = autoExam?.academic_year_name || "";
    let csv =
      "SN,Student Name,Admission No,Roll No,Class,Section,Academic Session,Exam Type,Total,Percentage(%),GPA,Grade,Result,Failed Subjects,Present Days,Absent Days,Remarks\n";

    sortedStudents.forEach((s: Student, idx: number) => {
      const calc = calcStudentTotal(s.id);
      const remark = remarksMap[s.id];
      const remarkText = remark
        ? [
            remark.academic_performance,
            remark.discipline,
            remark.behaviour,
            remark.leadership,
            remark.creativity,
            remark.communication,
            remark.homework,
            remark.participation,
            remark.attendance_comment,
            remark.final_remark,
          ]
            .filter(Boolean)
            .join("; ") || ""
        : "";
      const att = attendanceMap[s.id];
      csv += `${idx + 1},"${s.full_name || ""}","${s.admission_no || ""}","${s.roll_no || ""}","${className}","${sectionName}","${academicYearName}","${examTypeName}",${calc.hasMarks ? calc.grandTotal : "-"},${calc.hasMarks ? calc.pct.toFixed(1) + "%" : "-"},${calc.isComplete ? calc.gpa.toFixed(2) : "-"},${calc.hasMarks ? calc.grade : "-"},${calc.hasMarks ? (!calc.allPass ? "FAIL" : calc.isComplete ? "PASS" : "INCOMPLETE") : "-"},"${calc.hasMarks && calc.failedSubjects.length > 0 ? calc.failedSubjects.join("; ") : ""}${calc.hasMarks && !calc.isComplete ? " | PENDING: " + calc.pendingSubjects.join("; ") : ""}",${att ? att.present_days : "-"},${att ? att.absent_days : "-"},"${remarkText}"\n`;
    });

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `marks_${autoExam?.name || "export"}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV downloaded");
  }, [sortedStudents, autoExam, calcStudentTotal, remarksMap, attendanceMap]);

  const handleMarksheet = useCallback(async () => {
    if (selectedStudents.length === 0) {
      toast.error("Please select at least one student.");
      return;
    }
    const w = window.open("", "_blank");
    if (w) {
      w.document.write(buildClassicMarksheet(sortedSelectedStudents));
      w.document.close();
      w.print();
    }
  }, [selectedStudents, sortedSelectedStudents, buildClassicMarksheet]);

  const handleLedger = useCallback(() => {
    const studentsToExport =
      sortedSelectedStudents.length > 0 ? sortedSelectedStudents : sortedStudents;
    if (studentsToExport.length === 0) {
      toast.error("No students to export.");
      return;
    }
    if (!autoExam) {
      toast.error("No exam found for the current context.");
      return;
    }

    import("xlsx")
      .then((XLSX) => {
        const className =
          allClassRooms.find((c) => c.id === selClass)?.name || "";
        const sectionName =
          sectionList.find((s) => s.id === selSection)?.name || "All";
        const examName = autoExam?.name || "";
        const examTypeName =
          examTypes.find((t) => t.id === selExamType)?.name || "";
        const today =
          formatBsDisplay(adToBs(getLocalDateString(new Date()))) ||
          new Date().toLocaleDateString("en-CA");
        const compulsorySubjects = filteredSubjects.filter(
          (s: any) => !s.is_optional,
        );

        const wb = XLSX.utils.book_new();
        const rows: any[][] = [];

        rows.push([schoolInfo?.name || "School Name"]);
        rows.push([schoolInfo?.address || ""]);
        rows.push([
          `Class: ${className} | Section: ${sectionName} | Exam: ${examName} (${examTypeName}) | Date: ${today} | Students: ${studentsToExport.length}`,
        ]);
        rows.push([]);

        const header1 = ["SN", "Roll", "Student Name"];
        compulsorySubjects.forEach((sub: any) => {
          header1.push(sub.name, "", "");
        });
        header1.push("GPA", "Grade", "Result", "Failed", "Pending");
        rows.push(header1);
        const header2 = ["", "", ""];
        compulsorySubjects.forEach(() => {
          header2.push("TH", "PR", "Tot");
        });
        header2.push("", "", "", "", "");
        rows.push(header2);

        studentsToExport.forEach((s: any, idx: number) => {
          const calc = calcStudentTotal(s.id);
          const row: any[] = [idx + 1, s.roll_no || "-", s.full_name || "-"];

          compulsorySubjects.forEach((sub: any) => {
            const m = studentMarksMap[s.id]?.[sub.id];
            if (!m) {
              row.push("", "", "");
              return;
            }
            const t = Number(m.theory_marks) || 0;
            const p = Number(m.practical_marks) || 0;
            const obtained = t + p;
            const totalFull =
              (Number(sub.full_marks) || 0) +
              (Number(sub.practical_marks) || 0);
            const isNg = m.grade === "NG";
            const theoryPass = !isNg;
            const practicalPass = !isNg;
            const gradeByPct = (pct: number) =>
              grades.find(
                (g: Grade) =>
                  pct >= g.min_percentage && pct <= g.max_percentage,
              )?.name || "";
            const tPct =
              Number(sub.full_marks) > 0
                ? (t / Number(sub.full_marks)) * 100
                : 0;
            const pPct =
              Number(sub.practical_marks) > 0
                ? (p / Number(sub.practical_marks)) * 100
                : 0;
            const totPct = totalFull > 0 ? (obtained / totalFull) * 100 : 0;
            // Ledger carries BOTH the number and the grade for every component.
            const theoryGrade = theoryPass ? gradeByPct(tPct) : "NG";
            const practicalGrade = practicalPass ? gradeByPct(pPct) : "NG";
            const totalGrade =
              !theoryPass || !practicalPass ? "NG" : gradeByPct(totPct);
            row.push(
              `${t} (${theoryGrade})`,
              `${p} (${practicalGrade})`,
              `${obtained} (${totalGrade})`,
            );
          });

          row.push(calc.isComplete ? calc.gpa.toFixed(2) : "-");
          row.push(calc.hasMarks ? calc.grade : "-");
          row.push(
            calc.hasMarks
              ? !calc.allPass
                ? "FAIL"
                : calc.isComplete
                  ? "PASS"
                  : "INCOMPLETE"
              : "-",
          );
          row.push(calc.failedSubjects?.join(", ") || "-");
          if (calc.hasMarks && !calc.isComplete)
            row.push(`PENDING: ${calc.pendingSubjects.join(", ")}`);
          rows.push(row);
        });

        rows.push([]);
        const totalStudents = studentsToExport.length;
        const passedStudents = studentsToExport.filter(
          (s: any) => calcStudentTotal(s.id).allPass,
        ).length;
        rows.push(["SUMMARY"]);
        rows.push(["Total Students", totalStudents]);
        rows.push(["Passed", passedStudents]);
        rows.push(["Failed", totalStudents - passedStudents]);
        rows.push([
          "Pass Rate",
          totalStudents > 0
            ? ((passedStudents / totalStudents) * 100).toFixed(1) + "%"
            : "0%",
        ]);
        const avgGpa =
          totalStudents > 0
            ? studentsToExport.reduce(
                (sum: number, s: any) => sum + calcStudentTotal(s.id).gpa,
                0,
              ) / totalStudents
            : 0;
        rows.push(["Average GPA", avgGpa.toFixed(2)]);

        const ws = XLSX.utils.aoa_to_sheet(rows);

        const summaryCol = 3 + compulsorySubjects.length * 3;
        ws["!merges"] = [
          { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
          { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } },
          { s: { r: 0, c: 2 }, e: { r: 1, c: 2 } },
          ...compulsorySubjects.map((_, j) => ({
            s: { r: 0, c: 3 + j * 3 },
            e: { r: 0, c: 5 + j * 3 },
          })),
          { s: { r: 0, c: summaryCol }, e: { r: 1, c: summaryCol } },
          { s: { r: 0, c: summaryCol + 1 }, e: { r: 1, c: summaryCol + 1 } },
          { s: { r: 0, c: summaryCol + 2 }, e: { r: 1, c: summaryCol + 2 } },
          { s: { r: 0, c: summaryCol + 3 }, e: { r: 1, c: summaryCol + 3 } },
        ];

        ws["!cols"] = [
          { wch: 4 },
          { wch: 6 },
          { wch: 18 },
          ...compulsorySubjects.flatMap(() => [
            { wch: 10 },
            { wch: 10 },
            { wch: 11 },
          ]),
          { wch: 6 },
          { wch: 7 },
          { wch: 7 },
          { wch: 18 },
        ];

        ws["!pageSetup"] = {
          orientation: "landscape",
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
          paperSize: 8,
        };

        XLSX.utils.book_append_sheet(wb, ws, "Grade Ledger");
        XLSX.writeFile(
          wb,
          `grade_ledger_${className}_${examName.replace(/\s+/g, "_")}_${today}.xlsx`,
        );
        toast.success("Ledger downloaded!");
      })
      .catch(() => toast.error("Failed to generate Excel"));
  }, [
    sortedSelectedStudents,
    sortedStudents,
    filteredSubjects,
    studentMarksMap,
    autoExam,
    selClass,
    selSection,
    allClassRooms,
    sectionList,
    examTypes,
    selExamType,
    calcStudentTotal,
    schoolInfo,
    grades,
  ]);

  const selectedClass = allClassRooms.find((c) => c.id === selClass);

  return (
    <div className="animate-fadeIn space-y-3 expense-cute-page">
      <SectionTitle
        emoji="📝"
        title="Marks Details"
        sub={
          autoExam && selectedClass
            ? `${selectedClass.name} · ${autoExam.name}`
            : "Full marks ledger for every student"
        }
      />

      <Panel className="px-3 py-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <Field label="Class">
            <SearchableSelect
              value={selClass}
              onChange={(v) =>
                setFilters((p: any) => ({
                  ...p,
                  class_room: Number(v),
                  section: 0,
                }))
              }
              options={[
                { value: 0, label: "Select" },
                ...allClassRooms
                  .sort((a, b) => (a.order || 0) - (b.order || 0))
                  .map((c) => ({ value: c.id, label: c.name })),
              ]}
              className={themeInputCls(THEMES.sky)}
              placeholder="Class..."
            />
          </Field>
          <Field label="Section">
            <SearchableSelect
              value={selSection}
              onChange={(v) =>
                setFilters((p: any) => ({ ...p, section: Number(v) }))
              }
              options={[
                { value: 0, label: "All" },
                ...sectionList.map((s) => ({ value: s.id, label: s.name })),
              ]}
              className={themeInputCls(THEMES.sky)}
              placeholder="Section..."
            />
          </Field>
          <Field label="Exam Type">
            <SearchableSelect
              value={selExamType}
              onChange={(v) =>
                setFilters((p: any) => ({ ...p, exam_type: Number(v) }))
              }
              options={[
                { value: 0, label: "All" },
                ...examTypes.map((t) => ({ value: t.id, label: t.name })),
              ]}
              className={themeInputCls(THEMES.sky)}
              placeholder="Type..."
            />
          </Field>
        </div>
      </Panel>

      {/* Stats Bar */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge tone="sky">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse inline-block" />
            {searchFiltered.length} students
          </Badge>
          {autoExam && (
            <>
              <Badge tone="emerald">✅ {resultCounts.pass} Pass</Badge>
              <Badge tone="rose">❌ {resultCounts.fail} Fail</Badge>
              {resultCounts.incomplete > 0 && (
                <Badge tone="amber">⏳ {resultCounts.incomplete} Incomplete</Badge>
              )}
              {resultCounts.noMarks > 0 && (
                <Badge tone="slate">— {resultCounts.noMarks} no marks</Badge>
              )}
            </>
          )}
          {selectedStudentIds.size > 0 && (
            <Badge tone="indigo">
              ✅ {selectedStudentIds.size} selected
            </Badge>
          )}
          {autoExam && selectedClass && (
            <Badge tone="emerald">
              🏫 {selectedClass.name} · {autoExam.name}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search student…"
          />
          <button
            onClick={handleCSVExport}
            disabled={!autoExam}
            title="Export CSV"
            className="px-3 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-200/50 hover:shadow-lg transition-all disabled:opacity-40 flex items-center gap-1.5"
          >
            <FileDown className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            onClick={handlePrint}
            disabled={!autoExam}
            className="px-3 py-2 bg-white text-sky-600 border border-sky-200 rounded-xl text-xs font-bold hover:bg-sky-50 transition-all disabled:opacity-40 flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
          <button
            onClick={handleMarksheet}
            disabled={selectedStudentIds.size === 0}
            className="px-3 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all disabled:opacity-40 flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" /> Marksheet
          </button>
          <button
            onClick={handleLedger}
            disabled={searchFiltered.length === 0}
            className="px-3 py-2 bg-gradient-to-r from-amber-400 to-orange-400 text-white rounded-xl text-xs font-bold shadow-lg shadow-amber-200/50 hover:shadow-xl transition-all disabled:opacity-40 flex items-center gap-1.5"
          >
            <LayoutList className="w-3.5 h-3.5" /> Ledger
          </button>
        </div>
      </div>

      {loading || studentsLoading ? (
        <Panel>
          <LoadingState theme={THEMES.sky} label="Loading students & marks ledger…" />
        </Panel>
      ) : !autoExam ? (
        <Panel>
          <EmptyState
            theme={THEMES.sky}
            emoji="📊"
            title="Select Class & Exam Type to view marks"
            hint="The ledger fills up as soon as you pick the class batch and the exam."
          />
        </Panel>
      ) : (
        <Panel className="p-2.5 sm:p-3.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-[11px] font-bold text-slate-400">
              🎀 <span className="text-slate-600">Marks Ledger</span>
              <span className="font-medium"> · tap a column to sort it your way ↕</span>
            </p>
            <span className="rounded-full bg-gradient-to-r from-sky-100 to-indigo-100 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-700 ring-1 ring-white">
              {sortedStudents.length} cute rows ✨
            </span>
          </div>
          <div className="overflow-x-auto pb-1">
            <table className="cute-table table-fixed w-full min-w-[1000px] text-sm"><caption className="cute-caption">📋 Examination Management</caption>
              <thead className="border-0 bg-transparent">
                <tr>
                  <Th className="w-[5%]">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isIndeterminate;
                      }}
                      onChange={(e) =>
                        e.target.checked ? selectAllVisible() : clearSelection()
                      }
                      className="w-3.5 h-3.5 accent-sky-500 cursor-pointer"
                    />
                  </Th>
                  <SortTh label="Roll" sortKey="roll" sort={sort} onSort={toggleSort} className="w-[10%]" />
                  <SortTh label="Student" sortKey="name" sort={sort} onSort={toggleSort} className="w-[25%]" />
                  <SortTh label="Total" sortKey="total" sort={sort} onSort={toggleSort} align="right" className="w-[15%]" />
                  <SortTh label="%" sortKey="pct" sort={sort} onSort={toggleSort} align="right" className="w-[18%]" />
                  <SortTh label="GPA" sortKey="gpa" sort={sort} onSort={toggleSort} align="right" className="hidden xl:table-cell w-[9%]" />
                  <SortTh label="Grade" sortKey="grade" sort={sort} onSort={toggleSort} align="right" className="w-[13%]" />
                  <SortTh label="Result" sortKey="result" sort={sort} onSort={toggleSort} align="right" className="w-[14%]" />
                  <SortTh label="Failed" sortKey="failed" sort={sort} onSort={toggleSort} align="right" className="hidden lg:table-cell w-[10%]" />
                  <SortTh label="📅 Days" sortKey="days" sort={sort} onSort={toggleSort} align="right" className="hidden 2xl:table-cell w-[8%]" />
                  <SortTh label="✅ Present" sortKey="present" sort={sort} onSort={toggleSort} align="right" className="hidden 2xl:table-cell w-[9%]" />
                  <SortTh label="❌ Absent" sortKey="absent" sort={sort} onSort={toggleSort} align="right" className="hidden 2xl:table-cell w-[9%]" />
                </tr>
              </thead>
              <tbody>
                {searchFiltered.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-12 text-center">
                      <EmptyState
                        theme={THEMES.sky}
                        emoji="🔍"
                        title="No students found"
                        hint="Try a different search term or switch the section filter."
                      />
                    </td>
                  </tr>
                ) : (
                  sortedStudents.map((s: Student) => {
                    const calc = calcStudentTotal(s.id);
                    const isSelected = selectedStudentIds.has(s.id);
                    const att = attendanceMap[s.id];
                    return (
                      <Tr
                        key={s.id}
                        theme={THEMES.sky}
                        className={`!border-0 ${isSelected ? "cute-row-selected" : ""}`}
                        onClick={() => toggleStudentSelection(s.id)}
                      >
                        <td className="text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => toggleStudentSelection(s.id)}
                            className="w-4 h-4 accent-sky-500 cursor-pointer"
                          />
                        </td>
                        <td className="text-center">
                          <span className="inline-flex min-w-[28px] items-center justify-center rounded-lg bg-gradient-to-br from-slate-100 to-sky-50 px-2 py-1 font-mono text-[11px] font-extrabold text-slate-600 ring-1 ring-white">
                            {s.roll_no || "-"}
                          </span>
                        </td>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`grid h-9 w-9 shrink-0 place-items-center rounded-2xl text-[11px] font-extrabold shadow-sm ring-2 ring-white ${
                                isSelected
                                  ? "bg-gradient-to-br from-sky-400 to-indigo-400 text-white"
                                  : "bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 text-slate-600"
                              }`}
                            >
                              {(s.full_name || "?").charAt(0)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-extrabold text-slate-700">
                                {s.full_name || "-"}
                              </p>
                              <p className="truncate text-[10px] font-medium text-slate-400">
                                {s.admission_no || "🎒 Student"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="text-right">
                          {calc.hasMarks ? (
                            <span className="inline-flex min-w-[64px] justify-center rounded-xl bg-gradient-to-r from-sky-50 to-indigo-50 px-2.5 py-1 text-sm font-extrabold text-sky-700 ring-1 ring-sky-100">
                              {calc.grandTotal}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="text-right">
                          {calc.hasMarks ? (
                            <div className="flex flex-col items-end gap-1">
                              <span className="text-[11px] font-extrabold text-slate-700">
                                {calc.pct.toFixed(1)}%
                              </span>
                              <span className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                                <span
                                  className="block h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400"
                                  style={{ width: `${Math.max(0, Math.min(100, calc.pct))}%` }}
                                />
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="hidden text-right xl:table-cell">
                          {calc.isComplete ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-700 ring-1 ring-amber-100">
                              ⭐ {calc.gpa.toFixed(1)}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="text-right">
                          {calc.hasMarks && calc.grade !== "-" ? (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${GRADE_TINT[calc.grade] || "border-slate-200 bg-slate-100 text-slate-600"}`}
                            >
                              <span>{GRADE_EMOJI[calc.grade] || "✨"}</span>
                              {calc.grade}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="text-right">
                          {calc.hasMarks ? (
                            !calc.allPass ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-600 ring-1 ring-rose-100">
                                ❌ FAIL
                              </span>
                            ) : !calc.isComplete ? (
                              /* Keep the Result column in step with the Grade
                                 column: a partly marked sheet is not a pass. */
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-700 ring-1 ring-amber-100">
                                ⏳ INCOMPLETE
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 ring-1 ring-emerald-100">
                                ✅ PASS
                              </span>
                            )
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="hidden text-right lg:table-cell">
                          {calc.hasMarks && calc.failedSubjects.length > 0 ? (
                            <span
                              className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-600 ring-1 ring-rose-100"
                              title={calc.failedSubjects.join(", ")}
                            >
                              ❌ {calc.failedSubjects.length} sub
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="hidden text-right 2xl:table-cell">
                          <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-700">📅 {att ? att.total_days : "—"}</span>
                        </td>
                        <td className="hidden text-right 2xl:table-cell">
                          <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">✅ {att ? att.present_days : "—"}</span>
                        </td>
                        <td className="hidden text-right 2xl:table-cell">
                          <span className="rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-600">❌ {att ? att.absent_days : "—"}</span>
                        </td>
                      </Tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}

/* -----------------------------------------------
   TAB 2: REMARKS
   ----------------------------------------------- */
function RemarksTab({
  filters,
  setFilters,
  students: studs,
  exams,
}: any) {
  const [remarksList, setRemarksList] = useState<Remark[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<number>(0);
  const [form, setForm] = useState<Partial<Remark>>({});
  const [editing, setEditing] = useState<number | null>(null);
  const [cards, setCards] = useState<Record<number, any>>({});
  const [attMap, setAttMap] = useState<Record<number, any>>({});
  const [scale, setScale] = useState<any[]>([]);
  const [studentQuery, setStudentQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [viewFilter, setViewFilter] = useState<"all" | "pending" | "done">(
    "all",
  );
  const [bulkGpa, setBulkGpa] = useState<number>(0);
  const [bulkRemark, setBulkRemark] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);

  const currentExam = (exams || []).find((e: any) => e.id === filters.exam);

  const emptyForm = (studentId: number) => ({
    student: studentId,
    exam: filters.exam,
    gpa: null,
    percentage: null,
    grade: "",
    academic_performance: "",
    discipline: "",
    behaviour: "",
    leadership: "",
    creativity: "",
    communication: "",
    homework: "",
    participation: "",
    attendance_comment: "",
    improvement_areas: "",
    strengths: "",
    final_remark: "",
  });

  const fetchRemarks = useCallback(async () => {
    const r = await examApi.remarks.list({
      exam: filters.exam,
      page_size: 1000,
    });
    setRemarksList(r.data.results || []);
  }, [filters.exam]);

  const loadRemarks = useCallback(() => {
    if (!filters.exam) {
      setRemarksList([]);
      return;
    }
    setLoading(true);
    fetchRemarks()
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [filters.exam, fetchRemarks]);

  useEffect(() => {
    loadRemarks();
  }, [loadRemarks]);

  useEffect(() => {
    if (!filters.exam) {
      setCards({});
      setAttMap({});
      return;
    }
    examApi
      .progressCards({ exam: filters.exam, page_size: 1000 })
      .then((r: any) => {
        const m: Record<number, any> = {};
        (r.data.results || []).forEach((c: any) => {
          m[c.student] = c;
        });
        setCards(m);
      })
      .catch(() => setCards({}));
    attendanceApi.summaries
      .list({ exam: filters.exam, page_size: 1000 })
      .then((r) => {
        const m: Record<number, any> = {};
        const rows = r.data.results || [];
        rows.forEach((a: any) => {
          m[a.student] = a;
        });
        setAttMap(m);
      })
      .catch(() => setAttMap({}));
  }, [filters.exam]);

  /* GPA scale comes from Setup > Examination > Grade (name / min% / max% / grade point) */
  useEffect(() => {
    examApi.grades
      .list({ page_size: 200 })
      .then((r: any) =>
        setScale(
          (r.data.results || [])
            .map((g: any) => ({
              name: g.name,
              min: Number(g.min_percentage),
              max: Number(g.max_percentage),
              point: Number(g.grade_point) || 0,
              desc: g.description || "",
            }))
            .filter((g: any) => g.point > 0),
        ),
      )
      .catch(() => setScale([]));
  }, [filters.academic_year]);

  const attOf = (sid: number) => {
    const a = attMap[sid];
    if (!a) return null;
    const total = Number(a.total_days) || 0,
      present = Number(a.present_days) || 0;
    if (total <= 0) return null;
    return {
      pct: Math.round((present / total) * 100),
      present,
      absent: Math.max(0, total - present),
      total,
    };
  };

  const maxPoint = useMemo(
    () => scale.reduce((m, g) => Math.max(m, g.point), 0),
    [scale],
  );

  const gpaOf = (sid: number) => {
    const card = cards[sid] || {};
    const pct =
      card.percentage === null || card.percentage === undefined
        ? null
        : Number(card.percentage);
    let point =
      card.gpa === null || card.gpa === undefined || card.gpa === ""
        ? null
        : Number(card.gpa);
    let name = card.grade || "";
    if (pct !== null) {
      const exact = scale.find((g) => pct >= g.min && pct <= g.max);
      const below = scale
        .filter((g) => pct >= g.min)
        .sort((a, b) => b.min - a.min)[0];
      const hit = exact || below;
      if (hit) {
        if (point === null || point === 0) point = hit.point;
        if (!name) name = hit.name;
      }
    }
    if (point === 0) point = null;
    return { point, pct, gradeName: name, max: maxPoint };
  };

  const gpaBand = (point: number | null, pct: number | null) => {
    const ratio =
      point !== null && maxPoint > 0
        ? point / maxPoint
        : pct !== null
          ? pct / 100
          : null;
    if (ratio === null)
      return {
        label: "No Data",
        tone: "slate",
        words: "no academic data recorded",
      };
    if (ratio >= 0.925)
      return {
        label: "Distinction",
        tone: "emerald",
        words: "an outstanding academic record",
      };
    if (ratio >= 0.8)
      return {
        label: "Excellent",
        tone: "sky",
        words: "an excellent academic record",
      };
    if (ratio >= 0.7)
      return {
        label: "Very Good",
        tone: "indigo",
        words: "a very good academic record",
      };
    if (ratio >= 0.6)
      return { label: "Good", tone: "amber", words: "a good academic record" };
    if (ratio >= 0.5)
      return {
        label: "Satisfactory",
        tone: "orange",
        words: "a satisfactory academic record",
      };
    if (ratio >= 0.35)
      return {
        label: "Average",
        tone: "rose",
        words: "an average academic record",
      };
    return {
      label: "Needs Improvement",
      tone: "red",
      words: "an academic record that needs improvement",
    };
  };

  const TONES: Record<string, string> = {
    emerald: "bg-emerald-100 text-emerald-800 border-emerald-300",
    sky: "bg-sky-100 text-sky-800 border-sky-300",
    indigo: "bg-indigo-100 text-indigo-800 border-indigo-300",
    amber: "bg-amber-100 text-amber-800 border-amber-300",
    orange: "bg-orange-100 text-orange-800 border-orange-300",
    rose: "bg-rose-100 text-rose-800 border-rose-300",
    red: "bg-red-100 text-red-800 border-red-300",
    slate: "bg-slate-100 text-slate-600 border-slate-300",
  };

  const buildRemark = (sid: number, name: string) => {
    const card = cards[sid] || {};
    const failed = String(card.failed_subjects || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const { point: gpa, pct, gradeName } = gpaOf(sid);
    const att = attOf(sid);
    const band = gpaBand(gpa, pct);
    const gpaText =
      gpa !== null
        ? `a GPA of ${gpa.toFixed(2)}${gradeName ? ` (Grade ${gradeName})` : ""}`
        : null;

    let academic = "Marks have not been entered yet, so no GPA is available.";
    if (gpaText) {
      academic = `Secured ${gpaText} with ${pct!.toFixed(1)}% marks — ${band.words}.`;
    } else if (pct !== null) {
      academic = `Scored ${pct.toFixed(1)}% — ${band.words}.`;
    }

    let attendance = "Attendance record is not available.";
    if (att) {
      if (att.pct >= 95)
        attendance = `Excellent attendance: present in ${att.present} out of ${att.total} days.`;
      else if (att.pct >= 90)
        attendance = `Very good attendance: present in ${att.present} out of ${att.total} days.`;
      else if (att.pct >= 80)
        attendance = `Satisfactory attendance: present in ${att.present} out of ${att.total} days.`;
      else if (att.pct >= 75)
        attendance = `Average attendance (${att.pct}%): present in ${att.present} out of ${att.total} days.`;
      else
        attendance = `Poor attendance (${att.pct}%) with ${att.absent} absent days; regular attendance is essential.`;
    }

    const strengths: string[] = [];
    if (gpa !== null && gpa / (maxPoint || 4) >= 0.8)
      strengths.push(`a GPA of ${gpa.toFixed(2)}`);
    if (att && att.pct >= 90) strengths.push("regular attendance");
    if (card.rank && Number(card.rank) <= 3)
      strengths.push(`rank ${card.rank} in the class`);
    const strengthText = strengths.length
      ? `Recognised for ${strengths.join(", ")}.`
      : "";

    const improve: string[] = [];
    if (failed.length)
      improve.push(`clear the backlogs in ${failed.join(", ")}`);
    if (gpa === null ? pct !== null && pct < 60 : gpa / (maxPoint || 4) < 0.6)
      improve.push(
        "improve the GPA by revising lessons and completing assignments",
      );
    if (att && att.pct < 85)
      improve.push("maintain regular attendance in class");
    const improveText = improve.length
      ? `Areas to improve: ${improve.join("; ")}.`
      : "";

    const parts: string[] = [];
    parts.push(
      gpaText
        ? `${name} achieved ${gpaText} with ${pct!.toFixed(1)}% marks, showing ${band.words}.`
        : `${name} has taken this examination; academic data is being updated.`,
    );
    if (att) parts.push(`Attendance stands at ${att.pct}%.`);
    if (strengthText) parts.push(strengthText);
    if (improveText) parts.push(improveText);
    parts.push(`Overall performance: ${band.label}.`);

    return {
      gpa,
      percentage: pct,
      grade: gradeName,
      academic_performance: academic,
      attendance_comment: attendance,
      strengths: strengthText,
      improvement_areas: improveText,
      final_remark: parts.join(" "),
    };
  };

  const RATINGS = [
    {
      key: "4",
      label: "Excellent",
      chip: "bg-emerald-100 text-emerald-800 border-emerald-400",
    },
    { key: "3", label: "Good", chip: "bg-sky-100 text-sky-800 border-sky-400" },
    {
      key: "2",
      label: "Satisfactory",
      chip: "bg-amber-100 text-amber-800 border-amber-400",
    },
    {
      key: "1",
      label: "Needs Work",
      chip: "bg-rose-100 text-rose-800 border-rose-400",
    },
  ];
  const PHRASES: Record<string, Record<string, string>> = {
    discipline: {
      "4": "Maintains excellent self-discipline and follows all class rules.",
      "3": "Follows class rules regularly with good self-discipline.",
      "2": "Usually follows rules; needs occasional reminders.",
      "1": "Needs to work on self-discipline and following class rules.",
    },
    behaviour: {
      "4": "Behaviour is excellent and polite with teachers and friends.",
      "3": "Behaviour is generally good and cooperative.",
      "2": "Behaviour is satisfactory; sometimes needs guidance.",
      "1": "Behaviour needs improvement; requires regular guidance.",
    },
    homework: {
      "4": "Completes all homework neatly and submits it on time.",
      "3": "Completes homework regularly.",
      "2": "Homework is often incomplete or submitted late.",
      "1": "Homework is mostly not completed; needs regular follow-up.",
    },
    participation: {
      "4": "Actively participates in class activities and discussions.",
      "3": "Participates well in class activities.",
      "2": "Participation is average; needs more involvement.",
      "1": "Rarely participates; should be encouraged to engage.",
    },
    communication: {
      "4": "Expresses ideas clearly and confidently.",
      "3": "Communicates well with teachers and peers.",
      "2": "Communication skills need further improvement.",
      "1": "Struggles to express ideas; needs support in speaking.",
    },
    leadership: {
      "4": "Shows excellent leadership and helps classmates.",
      "3": "Shows leadership qualities in group tasks.",
      "2": "Can take more initiative in class activities.",
      "1": "Needs opportunities to develop leadership.",
    },
    creativity: {
      "4": "Highly creative in projects and assignments.",
      "3": "Shows good creativity in class work.",
      "2": "Creativity is average; can be improved.",
      "1": "Needs encouragement to express ideas creatively.",
    },
  };
  const RATING_FIELDS = [
    { key: "discipline", label: "Discipline" },
    { key: "behaviour", label: "Behaviour" },
    { key: "homework", label: "Homework" },
    { key: "participation", label: "Participation" },
    { key: "communication", label: "Communication" },
    { key: "leadership", label: "Leadership" },
    { key: "creativity", label: "Creativity" },
  ];

  const openForm = (studentId: number) => {
    const existing = remarksList.find((r) => r.student === studentId);
    if (existing) {
      setEditing(existing.id);
      setForm({ ...emptyForm(studentId), ...existing });
    } else {
      setEditing(null);
      setForm(emptyForm(studentId));
    }
    setSelectedStudent(studentId);
  };

  const applyAuto = (sid: number) => {
    const st = studs.find((s: Student) => s.id === sid);
    setForm((p) => ({
      ...p,
      ...buildRemark(sid, st?.full_name || "The student"),
    }));
    toast.success("Auto-filled from marks & attendance");
  };

  const nextPending = (after: number) => {
    const idx = studs.findIndex((s: Student) => s.id === after);
    for (let i = 1; i <= studs.length; i++) {
      const cand = studs[(idx + i) % studs.length];
      if (!remarksList.some((r) => r.student === cand.id)) return cand.id;
    }
    return 0;
  };

  const handleSave = async (advance: boolean) => {
    if (!selectedStudent) return;
    setSaving(true);
    try {
      const g = gpaOf(selectedStudent);
      const payload: any = {
        ...form,
        student: selectedStudent,
        exam: filters.exam,
        gpa: form.gpa !== null && form.gpa !== undefined ? form.gpa : g.point,
        percentage: g.pct,
        grade: g.gradeName,
      };
      if (editing) await examApi.remarks.update(editing, payload);
      else await examApi.remarks.create(payload);
      toast.success(editing ? "Remark updated" : "Remark saved");
      await fetchRemarks();
      if (advance) {
        const nid = nextPending(selectedStudent);
        if (nid) openForm(nid);
        else {
          setSelectedStudent(0);
          setEditing(null);
          setForm({});
        }
      } else {
        setSelectedStudent(0);
        setEditing(null);
        setForm({});
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed to save remark");
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAll = async () => {
    const missing = studs.filter(
      (s: Student) => !remarksList.some((r) => r.student === s.id),
    );
    if (missing.length === 0) {
      toast("Every student already has a remark");
      return;
    }
    setBulkRunning(true);
    try {
      for (const s of missing) {
        await examApi.remarks.create({
          ...emptyForm(s.id),
          ...buildRemark(s.id, s.full_name || "The student"),
        });
      }
      toast.success(`Generated remarks for ${missing.length} student(s)`);
      await fetchRemarks();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Bulk generation failed");
    } finally {
      setBulkRunning(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    if (!confirm("Delete this remark?")) return;
    try {
      await examApi.remarks.delete(editing);
      toast.success("Remark deleted");
      setSelectedStudent(0);
      setEditing(null);
      setForm({});
      await fetchRemarks();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed to delete remark");
    }
  };

  /* Remark text auto-filled from the picked GPA band. */
  const BULK_TEMPLATES: Record<string, string> = {
    Distinction:
      "Outstanding academic performance. Consistently secures the highest marks and demonstrates excellent mastery of every subject, with sustained effort throughout the year.",
    Excellent:
      "Excellent academic record with consistently high marks. Shows strong subject knowledge, regular study habits and steady improvement across all subjects.",
    "Very Good":
      "Very good academic performance. Demonstrates a solid understanding of the syllabus and works diligently, with consistent progress in every subject.",
    Good: "Good academic performance. Shows a satisfactory understanding of the core concepts and takes part actively in classroom activities.",
    Satisfactory:
      "Satisfactory academic performance. Meets the basic requirements of the course and shows potential to improve further with steadier effort and revision.",
    Average:
      "Average academic performance. Has a basic grasp of the subject and would benefit from more consistent study, practice and completion of assignments.",
    "Needs Improvement":
      "Needs improvement. Should focus on regular revision, completing assignments on time and seeking regular help from teachers to build a stronger academic record.",
  };

  const remarkForGpa = (point: number) => {
    const band = gpaBand(point, null);
    return BULK_TEMPLATES[band.label] || "";
  };

  const handleGpaPick = (v: number) => {
    setBulkGpa(v);
    setBulkRemark(v ? remarkForGpa(v) : "");
  };

  const handleBulkSave = async () => {
    if (!filters.exam) {
      toast.error("No exam selected");
      return;
    }
    if (!bulkGpa) {
      toast.error("Select a GPA first");
      return;
    }
    const text = bulkRemark.trim();
    if (!text) {
      toast.error("Enter a remark");
      return;
    }
    if (!studs.length) {
      toast.error("No students to update");
      return;
    }
    setBulkSaving(true);
    try {
      const gradeName = scale.find((g) => g.point === bulkGpa)?.name || "";
      for (const s of studs) {
        const existing = remarksList.find((r) => r.student === s.id);
        const c = cards[s.id] || {};
        const payload: any = {
          student: s.id,
          exam: filters.exam,
          gpa: bulkGpa,
          percentage:
            c.percentage === null || c.percentage === undefined
              ? null
              : Number(c.percentage),
          grade: gradeName,
          final_remark: text,
        };
        if (existing) await examApi.remarks.update(existing.id, payload);
        else await examApi.remarks.create({ ...emptyForm(s.id), ...payload });
      }
      toast.success(`Applied to ${studs.length} student(s)`);
      await fetchRemarks();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed to apply remarks");
    } finally {
      setBulkSaving(false);
    }
  };

  const doneCount = remarksList.length;
  const pctDone = studs.length
    ? Math.round((doneCount / studs.length) * 100)
    : 0;
  const visibleStuds = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return studs.filter((s: Student) => {
      if (q && !`${s.full_name} ${s.admission_no}`.toLowerCase().includes(q))
        return false;
      const has = remarksList.some((r) => r.student === s.id);
      if (viewFilter === "pending") return !has;
      if (viewFilter === "done") return has;
      return true;
    });
  }, [studs, studentQuery, viewFilter, remarksList]);

  const activeStudent = studs.find((s: Student) => s.id === selectedStudent);
  const card = cards[selectedStudent] || {};
  const att = attOf(selectedStudent);
  const sel = gpaOf(selectedStudent);
  const selBand = gpaBand(sel.point, sel.pct);
  const examName =
    (exams || []).find((e: any) => e.id === filters.exam)?.name || "Exam";
  const remarkByStudent = (sid: number) =>
    remarksList.find((r) => r.student === sid);

  const handlePrintRemarks = () => {
    const rows = studs.filter(
      (s: Student) => viewFilter !== "pending" || !remarkByStudent(s.id),
    );
    if (rows.length === 0) {
      toast.error("No students to print");
      return;
    }
    const today = formatBsDisplay(adToBs(getLocalDateString(new Date())));
    const esc = (v: any) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const body = rows
      .map((s: Student, i: number) => {
        const r: any = remarkByStudent(s.id);
        const c = cards[s.id] || {};
        const g = gpaOf(s.id);
        const a = attOf(s.id);
        return `<tr>
        <td class="c">${i + 1}</td>
        <td>${esc(s.admission_no)}</td>
        <td class="n">${esc(s.full_name)}</td>
        <td class="c b">${g.point !== null ? g.point.toFixed(2) : "-"}</td>
        <td class="c">${g.gradeName ? esc(g.gradeName) : "-"}</td>
        <td class="c">${g.pct !== null ? g.pct.toFixed(1) + "%" : "-"}</td>
        <td class="c">${a ? a.pct + "%" : "-"}</td>
        <td>${esc(r?.academic_performance || "-")}</td>
        <td>${esc(r?.attendance_comment || "-")}</td>
        <td>${esc(r?.strengths || "-")}</td>
        <td>${esc(r?.improvement_areas || "-")}</td>
        <td class="f">${esc(r?.final_remark || "-")}</td>
      </tr>`;
      })
      .join("");

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Remarks - ${esc(examName)}</title><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

      *{box-sizing:border-box}
      body{font-family:Georgia,serif;margin:18px;color:#000}
      h1{font-size:16px;margin:0 0 2px;text-align:center}
      .sub{text-align:center;font-size:10px;color:#333;margin-bottom:10px}
      table{width:100%;border-collapse:collapse;font-size:9px}
      th,td{border:1px solid #999;padding:3px 4px;vertical-align:top}
      th{background:#EEE;font-size:8.5px;text-transform:uppercase}
      td.c{text-align:center;width:30px}td.c.b{font-weight:700;background:#F4F0FF}td.n{min-width:110px;font-weight:700}td.f{min-width:170px}
      .ft{margin-top:22px;font-size:10px;display:flex;justify-content:space-between}
      .sg{border-top:1px solid #000;width:150px;padding-top:3px;text-align:center}
    </style></head><body>
      <h1>STUDENT REMARK SHEET</h1>
      <div class="sub">${esc(examName)} &nbsp;|&nbsp; Date: ${esc(today)} &nbsp;|&nbsp; Total: ${rows.length}</div>
      <table class="cute-table"><thead><tr>
        <th>SN</th><th>Adm No</th><th>Name</th><th>GPA</th><th>Grade</th><th>%</th><th>Att</th>
        <th>Academic</th><th>Attendance</th><th>Strengths</th><th>Improve</th><th>Final Remark</th>
      </tr></thead><tbody>${body}</tbody></table>
      <div class="ft"><div class="sg">Class Teacher</div><div class="sg">Exam Controller</div><div class="sg">Principal</div></div>
    </body></html>`;
    const w = window.open("", "_blank");
    if (w) {
      w.document.write(html);
      w.document.close();
      w.print();
    }
  };

  const handleExportRemarks = () => {
    if (remarksList.length === 0) {
      toast.error("No remarks to export");
      return;
    }
    import("xlsx").then((XLSX) => {
      const wb = XLSX.utils.book_new();
      const head = [
        "SN",
        "Adm No",
        "Name",
        "Total",
        "Percentage",
        "Grade",
        "GPA",
        "Attendance %",
        "Academic",
        "Discipline",
        "Behaviour",
        "Leadership",
        "Creativity",
        "Communication",
        "Homework",
        "Participation",
        "Attendance Comment",
        "Strengths",
        "Improvement Areas",
        "Final Remark",
      ];
      const rows: any[][] = studs.map((s: Student, i: number) => {
        const r: any = remarkByStudent(s.id) || {};
        const c = cards[s.id] || {};
        const g = gpaOf(s.id);
        const a = attOf(s.id);
        return [
          i + 1,
          s.admission_no,
          s.full_name,
          c.total_marks_obtained ?? "",
          g.pct ?? "",
          g.gradeName,
          g.point ?? r.gpa ?? "",
          a ? a.pct : "",
          r.academic_performance,
          r.discipline,
          r.behaviour,
          r.leadership,
          r.creativity,
          r.communication,
          r.homework,
          r.participation,
          r.attendance_comment,
          r.strengths,
          r.improvement_areas,
          r.final_remark,
        ];
      });
      const ws = XLSX.utils.aoa_to_sheet([head, ...rows]);
      ws["!cols"] = head.map((_, i) => ({ wch: i < 3 ? 16 : 26 }));
      XLSX.utils.book_append_sheet(wb, ws, "Remarks");
      XLSX.writeFile(
        wb,
        `remarks-${examName}`.replace(/[\\/:*?"<>|]/g, "") + ".xlsx",
      );
      toast.success("Exported");
    });
  };

  return (
    <div className="animate-fadeIn space-y-3">
      {!filters.exam ? (
        <Panel>
          <EmptyState
            theme={THEMES.sky}
            emoji="📋"
            title="Please select an exam from the main filters above"
            hint="After selecting an exam, choose a student to write remarks."
          />
        </Panel>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="min-w-[180px]">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                <span>
                  💬 Remarks {doneCount}/{studs.length}
                </span>
                <span className="text-slate-400">{pctDone}%</span>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 to-teal-400 rounded-full transition-all"
                  style={{ width: `${pctDone}%` }}
                />
              </div>
            </div>
            {!filters.exam && (
              <NoticeBar tone="amber" emoji="⚠️">
                Please select an exam in the main filters above to use remarks.
              </NoticeBar>
            )}
            {filters.exam && (
              <div className="flex items-center gap-2 flex-wrap">
                <Chips
                  theme={THEMES.sky}
                  value={viewFilter}
                  onChange={(k) => setViewFilter(k as "all" | "pending" | "done")}
                  items={[
                    { key: "all", label: "🌈 All", count: studs.length },
                    {
                      key: "pending",
                      label: "⏳ Pending",
                      count: Math.max(0, studs.length - doneCount),
                    },
                    { key: "done", label: "✅ Done", count: doneCount },
                  ]}
                />
                <button
                  onClick={handlePrintRemarks}
                  className="px-3 py-2 bg-white text-slate-600 border border-slate-200 rounded-xl text-xs font-bold hover:bg-slate-50 transition-colors"
                >
                  🖨 Print
                </button>
                <button
                  onClick={handleExportRemarks}
                  className="px-3 py-2 bg-white text-slate-600 border border-slate-200 rounded-xl text-xs font-bold hover:bg-slate-50 transition-colors"
                >
                  ⬇ Excel
                </button>
                <button
                  onClick={handleGenerateAll}
                  disabled={bulkRunning}
                  className="px-3 py-2 bg-gradient-to-r from-amber-400 to-orange-400 text-white rounded-xl text-xs font-bold shadow-lg shadow-amber-200/50 hover:shadow-xl hover:scale-105 transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  {bulkRunning ? "Generating…" : "Generate all"}
                </button>
              </div>
            )}
          </div>

          {!filters.exam && (
            <Panel>
              <EmptyState
                theme={THEMES.sky}
                emoji="📋"
                title="Please select an exam from the main filters above"
                hint="After selecting an exam, choose a student to write remarks"
              />
            </Panel>
          )}

          {/* GPA-wise remark panel - applies one remark to every student */}
          {filters.exam && (
            <Panel className="p-3">
              <SectionTitle
                emoji="🎚️"
                title="Remarks by GPA"
                sub="Applies to all students at once · pick a GPA and the remark fills in automatically"
              />

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 mt-3">
                <Field
                  label="GPA"
                  hint={
                    bulkGpa
                      ? `Band: ${gpaBand(bulkGpa, null).label}`
                      : "Grade scale comes from Setup → Examination → Grade"
                  }
                >
                  <select
                    value={bulkGpa}
                    onChange={(e) => handleGpaPick(Number(e.target.value))}
                    className={`${themeInputCls(THEMES.sky)} font-semibold`}
                  >
                    <option value={0}>Select GPA</option>
                    {scale.map((g) => (
                      <option key={g.name} value={g.point}>
                        {g.name} ({g.point.toFixed(1)})
                      </option>
                    ))}
                  </select>
                </Field>

                <div className="lg:col-span-2">
                  <Field label="Remarks">
                    <textarea
                      value={bulkRemark}
                      onChange={(e) => setBulkRemark(e.target.value)}
                      rows={3}
                      placeholder="Auto-fills from the selected GPA. You can edit it before saving."
                      className={`${themeInputCls(THEMES.sky)} resize-y leading-relaxed`}
                    />
                  </Field>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 mt-1 border-t border-slate-100">
                <span className="text-[11px] text-slate-400 mr-auto">
                  {bulkGpa
                    ? `Will update ${studs.length} student(s) to GPA ${bulkGpa.toFixed(1)}`
                    : `${studs.length} student(s) in this class`}
                </span>
                <button
                  onClick={() => handleGpaPick(0)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Clear
                </button>
                <button
                  onClick={handleBulkSave}
                  disabled={bulkSaving}
                  className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all disabled:opacity-50"
                >
                  {bulkSaving ? "Saving…" : "💾 Save to all students"}
                </button>
              </div>
            </Panel>
          )}

          {filters.exam && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              <Panel className="flex flex-col">
                <div className="px-3 py-2 border-b border-slate-100 bg-gradient-to-r from-sky-50 to-indigo-50">
                  <SearchInput
                    value={studentQuery}
                    onChange={setStudentQuery}
                    placeholder="Search student…"
                  />
                </div>
                <div className="overflow-auto max-h-[62vh] divide-y divide-slate-50">
                  {loading && <LoadingState theme={THEMES.sky} label="Loading students…" />}
                  {!loading && visibleStuds.length === 0 && (
                    <div className="py-8 text-center text-[11px] text-slate-400">
                      🔍 No students found
                    </div>
                  )}
                  {visibleStuds.map((s: Student) => {
                    const hasRemark = remarksList.some((r) => r.student === s.id);
                    const g = gpaOf(s.id);
                    const b = gpaBand(g.point, g.pct);
                    const dot =
                      g.point === null && g.pct === null
                        ? "bg-slate-300"
                        : b.tone === "emerald"
                          ? "bg-emerald-500"
                          : b.tone === "sky" || b.tone === "indigo"
                            ? "bg-sky-500"
                            : b.tone === "amber" || b.tone === "orange"
                              ? "bg-amber-500"
                              : "bg-red-500";
                    const saved: any = remarkByStudent(s.id);
                    return (
                      <button
                        key={s.id}
                        onClick={() => openForm(s.id)}
                        className={`w-full text-left px-3 py-2.5 transition-colors ${
                          selectedStudent === s.id
                            ? "bg-sky-50 border-l-2 border-l-sky-500"
                            : "hover:bg-sky-50/50"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-bold shrink-0 ${
                              selectedStudent === s.id
                                ? "bg-gradient-to-br from-sky-400 to-indigo-400 text-white"
                                : "bg-gradient-to-br from-sky-100 to-indigo-100 text-slate-600"
                            }`}
                          >
                            {s.full_name?.charAt(0) || "?"}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-700 truncate">
                              {s.full_name}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {s.admission_no}
                              {g.point !== null
                                ? ` · GPA ${g.point.toFixed(2)}`
                                : g.pct !== null
                                  ? ` · ${g.pct.toFixed(0)}%`
                                  : ""}
                            </p>
                          </div>
                          {hasRemark ? (
                            <span
                              className={`text-[10px] font-bold rounded-full px-2 py-0.5 border shrink-0 ${TONES[b.tone]}`}
                            >
                              {saved?.gpa
                                ? `GPA ${Number(saved.gpa).toFixed(2)}`
                                : "Done"}
                            </span>
                          ) : (
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${dot}`}
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Panel>

              <Panel className="lg:col-span-2 p-3">
                {selectedStudent ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <SectionTitle
                        emoji="📝"
                        title={activeStudent?.full_name || "Student"}
                        sub={
                          editing ? "Editing saved remark" : "New remark"
                        }
                      />
                      <div className="flex items-center gap-1.5">
                        {!editing && remarkByStudent(selectedStudent) && (
                          <button
                            onClick={() => openForm(selectedStudent)}
                            className="px-2.5 py-1.5 bg-white text-slate-700 border border-slate-200 rounded-xl text-[11px] font-bold hover:bg-slate-50"
                          >
                            ✏️ Edit
                          </button>
                        )}
                        {editing && (
                          <button
                            onClick={handleDelete}
                            className="px-2.5 py-1.5 bg-white text-rose-600 border border-rose-200 rounded-xl text-[11px] font-bold hover:bg-rose-50"
                          >
                            🗑 Delete
                          </button>
                        )}
                        <button
                          onClick={() => applyAuto(selectedStudent)}
                          className="px-3 py-1.5 bg-gradient-to-r from-amber-400 to-orange-400 text-white rounded-xl text-[11px] font-bold shadow-md shadow-amber-200/50 hover:shadow-lg transition-all"
                        >
                          <Sparkles className="w-3.5 h-3.5 inline -mt-0.5" />{" "}
                          Auto-fill from marks
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        {
                          l: "Total",
                          v:
                            card.total_marks_obtained !== null &&
                            card.total_marks_obtained !== undefined
                              ? `${card.total_marks_obtained} / ${card.total_full_marks}`
                              : "—",
                        },
                        {
                          l: "Percentage",
                          v: sel.pct !== null ? `${sel.pct.toFixed(1)}%` : "—",
                        },
                        {
                          l: "GPA",
                          v: sel.point !== null ? sel.point.toFixed(2) : "—",
                          hi: true,
                        },
                        {
                          l: "Attendance",
                          v: att ? `${att.pct}% (${att.absent} absent)` : "—",
                        },
                      ].map((k) => (
                        <div
                          key={k.l}
                          className={`px-2.5 py-2 rounded-2xl border ${
                            k.hi
                              ? "bg-gradient-to-br from-violet-50 to-indigo-50 border-violet-200"
                              : "bg-slate-50/70 border-slate-100"
                          }`}
                        >
                          <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                            {k.l}
                          </p>
                          <p
                            className={`text-sm font-bold ${k.hi ? "text-violet-700" : "text-slate-800"}`}
                          >
                            {k.v}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap px-3 py-2 rounded-2xl bg-slate-50 border border-slate-100">
                      <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                        GPA
                      </span>
                      <select
                        value={form.gpa || ""}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            gpa: e.target.value
                              ? parseFloat(e.target.value)
                              : null,
                          }))
                        }
                        className={`${themeInputCls(THEMES.sky)} !py-1.5 !text-xs min-w-[180px]`}
                      >
                        <option value="">Select GPA</option>
                        {scale.map((g) => (
                          <option key={g.name} value={g.point}>
                            {g.name} ({g.point.toFixed(1)})
                          </option>
                        ))}
                      </select>
                      {sel.gradeName && (
                        <Badge tone="violet">🏅 Grade {sel.gradeName}</Badge>
                      )}
                      <span className="text-[10px] text-slate-400 ml-auto">
                        {scale.length > 0
                          ? `GPA scale: ${scale.map((g) => `${g.name} ${g.min}-${g.max}% = ${g.point.toFixed(1)}`).join(" · ")} (Setup → Examination → Grade)`
                          : "⚠ No grade point configured in Setup → Examination → Grade"}
                      </span>
                    </div>

                    <Field label="Remarks">
                      <textarea
                        value={form.final_remark || ""}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            final_remark: e.target.value,
                          }))
                        }
                        rows={14}
                        className={`${themeInputCls(THEMES.sky)} resize-y leading-relaxed`}
                        placeholder="Enter remarks for this student..."
                      />
                    </Field>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        onClick={() => {
                          setSelectedStudent(0);
                          setEditing(null);
                          setForm({});
                        }}
                        className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handleSave(false)}
                        disabled={saving}
                        className="px-4 py-2 bg-white text-sky-600 border border-sky-200 text-sm font-bold rounded-xl hover:bg-sky-50 transition-all disabled:opacity-50"
                      >
                        💾 Save Remark
                      </button>
                      <button
                        onClick={() => handleSave(true)}
                        disabled={saving}
                        className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all disabled:opacity-50"
                      >
                        ➡️ Save & Next
                      </button>
                    </div>
                  </div>
                ) : (
                  <EmptyState
                    theme={THEMES.sky}
                    emoji="📝"
                    title="Select a student from the left panel"
                    hint={
                      !filters.exam
                        ? "⚠ First select an exam in the main filters above"
                        : "Then fill GPA and remarks in the form"
                    }
                  />
                )}
              </Panel>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* -----------------------------------------------
   TAB 3: EXTRA SUBJECT
   ----------------------------------------------- */
function ExtraSubjectTab({
  filters,
  students: studs,
  exams: allExams,
  subjects: allSubjects,
  classRooms,
  examTypes,
}: any) {
  const [extraMarks, setExtraMarks] = useState<ExtraSubjectMark[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState<Partial<ExtraSubjectMark>>({});
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [localClass, setLocalClass] = useState(0);
  const [localSection, setLocalSection] = useState(0);
  const [localExamType, setLocalExamType] = useState(0);
  const [localExam, setLocalExam] = useState(0);
  const [studentList, setStudentList] = useState<Student[]>([]);
  const [localSections, setLocalSections] = useState<any[]>([]);

  // Fetch sections when class changes
  useEffect(() => {
    if (!localClass) {
      setLocalSections([]);
      setLocalSection(0);
      return;
    }
    sections
      .list({ class_rooms: localClass })
      .then((r) => setLocalSections(r.data.results || []))
      .catch(() => {});
  }, [localClass]);

  const matchedExam = useMemo(() => {
    if (!localExamType || !localClass) return null;
    return (
      allExams.find(
        (e: any) =>
          e.exam_type === localExamType &&
          (!e.class_room || e.class_room === localClass) &&
          (!filters.academic_year || e.academic_year === filters.academic_year),
      ) || null
    );
  }, [allExams, localExamType, localClass, filters.academic_year]);

  useEffect(() => {
    if (matchedExam) setLocalExam(matchedExam.id);
    else setLocalExam(0);
  }, [matchedExam]);

  useEffect(() => {
    if (!localClass || !filters.academic_year) {
      setStudentList([]);
      return;
    }
    const params: Record<string, any> = {
      academic_year: filters.academic_year,
      current_class: localClass,
      is_active: true,
      page_size: 1000,
    };
    if (localSection) params.section = localSection;
    students
      .list(params)
      .then((r) =>
        setStudentList((r.data?.results || []).filter((s: any) => s.is_active)),
      )
      .catch(() => {});
  }, [localClass, localSection, filters.academic_year]);

  const load = useCallback(() => {
    if (!localExam) {
      setExtraMarks([]);
      return;
    }
    setLoading(true);
    examApi.extraSubjectMarks
      .list({ exam: localExam })
      .then((r) => setExtraMarks(r.data.results || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [localExam]);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      exam: localExam,
      subject_name: "",
      grade: "",
      grade_point: 0,
      include_in_gpa: true,
      status: "active",
    });
    setShowModal(true);
  };

  const openEdit = (e: ExtraSubjectMark) => {
    setEditing(e.id);
    setForm({ ...e });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.student) {
      toast.error("Select a student");
      return;
    }
    if (!form.subject_name?.trim()) {
      toast.error("Subject name required");
      return;
    }
    if (!form.grade) {
      toast.error("Select a grade");
      return;
    }
    const gradePoint = EXTRA_GRADE_GP[form.grade] ?? 0;
    const payload = {
      ...form,
      exam: localExam,
      full_marks: 100,
      obtained_marks: 0,
      grade: form.grade,
      grade_point: gradePoint,
    };
    try {
      if (editing) await examApi.extraSubjectMarks.update(editing, payload);
      else await examApi.extraSubjectMarks.create(payload);
      toast.success(editing ? "Updated!" : "Created!");
      setShowModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this extra subject mark?")) return;
    try {
      await examApi.extraSubjectMarks.delete(id);
      toast.success("Deleted");
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  return (
    <div className="animate-fadeIn space-y-3">
      {/* Filters */}
      <Panel className="px-3 py-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <Field label="Class">
            <select
              value={localClass || ""}
              onChange={(e) => {
                setLocalClass(Number(e.target.value));
                setLocalSection(0);
              }}
              className={themeInputCls(THEMES.sky)}
            >
              <option value="">Select Class</option>
              {classRooms.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Section">
            <select
              value={localSection || ""}
              onChange={(e) => setLocalSection(Number(e.target.value))}
              className={themeInputCls(THEMES.sky)}
            >
              <option value="">All</option>
              {localSections.map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Exam Type">
            <select
              value={localExamType || ""}
              onChange={(e) => setLocalExamType(Number(e.target.value))}
              className={themeInputCls(THEMES.sky)}
            >
              <option value="">Select Type</option>
              {examTypes.map((t: any) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {matchedExam && (
          <div className="mt-2.5">
            <Badge tone="emerald">📝 Exam: {matchedExam.name}</Badge>
          </div>
        )}
      </Panel>

      {/* Header */}
      <SectionTitle
        emoji="📚"
        title="Extra / Optional Subject Marks"
        sub={`${extraMarks.length} entries recorded`}
        right={
          <AddButton
            theme={THEMES.sky}
            onClick={openAdd}
            label="Add Extra Subject"
          />
        }
      />

      {!localExam ? (
        <Panel>
          <EmptyState
            theme={THEMES.sky}
            emoji="📚"
            title="Select Class & Exam Type to manage extra subject marks"
            hint="Optional subjects like Computer Science or Music appear here with their own grade scale."
          />
        </Panel>
      ) : loading ? (
        <Panel>
          <LoadingState theme={THEMES.sky} label="Loading extra subjects…" />
        </Panel>
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Examination Management</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-8">#</Th>
                  <Th className="w-16">Roll</Th>
                  <Th>Student</Th>
                  <Th>Subject</Th>
                  <Th align="right" className="w-16">
                    Grade
                  </Th>
                  <Th align="right" className="hidden xl:table-cell w-16">
                    GP
                  </Th>
                  <Th align="right" className="hidden lg:table-cell w-20">
                    In GPA
                  </Th>
                  <Th align="right" className="w-20">
                    Action
                  </Th>
                </tr>
              </thead>
              <tbody>
                {extraMarks.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <EmptyState
                        theme={THEMES.sky}
                        emoji="🌱"
                        title="No extra subject marks found"
                        hint='Click "Add Extra Subject" to record the first optional-subject grade.'
                      />
                    </td>
                  </tr>
                ) : (
                  extraMarks.map((e, idx) => (
                    <Tr key={e.id} theme={THEMES.sky}>
                      <td className="px-3 py-2.5 text-slate-400 text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5 text-slate-500 text-xs">
                        {e.roll_no || "—"}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center text-[11px] font-bold text-slate-600 shrink-0">
                            {(e.student_name || "?").charAt(0)}
                          </span>
                          <span className="font-bold text-slate-700 text-xs truncate">
                            {e.student_name}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">
                          📘 {e.subject_name}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {e.grade ? (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${getGradeBadge(e.grade)}`}
                          >
                            {e.grade}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right text-xs font-bold text-slate-600 hidden xl:table-cell">
                        {e.grade_point ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right hidden lg:table-cell">
                        <Badge tone={e.include_in_gpa ? "emerald" : "slate"}>
                          {e.include_in_gpa ? "✅ Yes" : "⭕ No"}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <RowActions
                          onEdit={() => openEdit(e)}
                          onDelete={() => handleDelete(e.id)}
                        />
                      </td>
                    </Tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Modal */}
      {showModal && (
        <Modal
          theme={THEMES.sky}
          emoji={editing ? "✏️" : "✨"}
          title={`${editing ? "Edit" : "Add"} Extra Subject`}
          subtitle="Optional subject grade for a student"
          onClose={() => setShowModal(false)}
          footer={
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all"
              >
                {editing ? "Update" : "Save"}
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <Field label="Student" required>
              <SearchableSelect
                value={form.student || 0}
                onChange={(v) =>
                  setForm((p) => ({ ...p, student: Number(v) }))
                }
                options={[
                  { value: 0, label: "Select Student" },
                  ...studentList.map((s: Student) => ({
                    value: s.id,
                    label: `${s.roll_no ? s.roll_no + " - " : ""}${s.full_name}`,
                  })),
                ]}
                className={themeInputCls(THEMES.sky)}
                placeholder="Student..."
              />
            </Field>
            <Field label="Subject Name" required>
              <input
                type="text"
                value={form.subject_name || ""}
                onChange={(e) =>
                  setForm((p) => ({ ...p, subject_name: e.target.value }))
                }
                className={themeInputCls(THEMES.sky)}
                placeholder="e.g. Computer Science, Music, Drawing"
              />
            </Field>
            <Field label="Grade" required>
              <select
                value={form.grade || ""}
                onChange={(e) =>
                  setForm((p) => ({ ...p, grade: e.target.value }))
                }
                className={themeInputCls(THEMES.sky)}
              >
                <option value="">Select Grade</option>
                {EXTRA_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g} {g === "F" ? "(Non Graded)" : ""}
                  </option>
                ))}
              </select>
            </Field>
            <ToggleRow
              checked={form.include_in_gpa || false}
              onChange={(v) => setForm((p) => ({ ...p, include_in_gpa: v }))}
              title="Include in Final GPA"
              sub="Adds the grade point to the student's overall GPA"
            />
          </div>
        </Modal>
      )}
    </div>
  );
}

/* -----------------------------------------------
   TAB 4: EXAM ATTENDANCE � Full API integration
   ----------------------------------------------- */
function ExamAttendanceTab({
  filters,
  setFilters,
  students: studs,
  exams,
  subjects,
  classRooms,
  sectionList,
  examTypes,
  allExams,
}: any) {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [totalDays, setTotalDays] = useState(0);
  const [pullAttendance, setPullAttendance] = useState(false);
  const [presentMap, setPresentMap] = useState<Record<number, number>>({});

  const matchedExam = useMemo(() => {
    if (!filters.exam_type || !filters.class_room) return null;
    return (
      allExams.find(
        (e: any) =>
          e.exam_type === filters.exam_type &&
          (!e.class_room || e.class_room === filters.class_room) &&
          (!filters.academic_year || e.academic_year === filters.academic_year),
      ) || null
    );
  }, [allExams, filters.exam_type, filters.class_room, filters.academic_year]);

  const loadAttendance = useCallback(async () => {
    if (
      !filters.class_room ||
      !filters.section ||
      !filters.exam_type ||
      studs.length === 0
    ) {
      setRecords([]);
      return;
    }
    setLoading(true);
    try {
      const params: Record<string, any> = {
        class_room: filters.class_room,
        is_student: true,
      };
      if (filters.section) params.student__section = filters.section;
      const allRecs: any[] = [];
      let page = 1;
      while (true) {
        const res = await attendanceApi.list({
          ...params,
          page,
          page_size: 200,
        });
        allRecs.push(...(res.data.results || []));
        if (!res.data.next || allRecs.length >= 5000) break;
        page++;
      }
      setRecords(allRecs);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed to load attendance");
    }
    setLoading(false);
  }, [filters.class_room, filters.section, filters.exam_type, studs]);

  const loadSummary = useCallback(async () => {
    if (
      !filters.class_room ||
      !filters.section ||
      !filters.exam_type ||
      studs.length === 0
    )
      return;
    try {
      const params: Record<string, any> = { class_room: filters.class_room };
      if (filters.academic_year) params.academic_year = filters.academic_year;
      if (matchedExam) params.exam = matchedExam.id;
      const res = await attendanceApi.summaries.list(params);
      const results = res.data.results || [];
      if (results.length > 0) {
        const map: Record<number, number> = {};
        let td = 0;
        results.forEach((r: any) => {
          map[r.student] = r.present_days;
          td = r.total_days;
        });
        setPresentMap(map);
        if (td > 0) setTotalDays(td);
      } else {
        setPresentMap({});
        setTotalDays(0);
      }
    } catch {}
  }, [
    filters.class_room,
    filters.academic_year,
    filters.exam_type,
    matchedExam,
    studs,
  ]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);
  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    const map: Record<number, number> = {};
    studs.forEach((s: Student) => {
      map[s.id] = 0;
    });
    records.forEach((r: any) => {
      if (
        map[r.student] !== undefined &&
        (r.status === "Present" || r.status === "Late")
      ) {
        map[r.student]++;
      }
    });
    setPresentMap((prev) => {
      const merged = { ...map };
      Object.keys(prev).forEach((k) => {
        if (prev[Number(k)] > 0) merged[Number(k)] = prev[Number(k)];
      });
      return merged;
    });
  }, [records, studs]);

  const updatePresent = (studentId: number, val: string) => {
    const num =
      val === "" ? 0 : Math.max(0, Math.min(totalDays || 999, Number(val)));
    setPresentMap((p) => ({ ...p, [studentId]: num }));
  };

  const handleCalculateSummary = async () => {
    if (!filters.class_room) {
      toast.error("Select a class first");
      return;
    }
    setSaving(true);
    try {
      await attendanceApi.summaries.calculate({
        class_room: filters.class_room,
        academic_year: filters.academic_year || undefined,
      });
      toast.success("Attendance summary calculated!");
      loadSummary();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed to calculate");
    }
    setSaving(false);
  };

  const handleUpdate = async () => {
    if (!filters.class_room || studs.length === 0) {
      toast.error("No data");
      return;
    }
    setSaving(true);
    try {
      const payload = studs.map((s: Student) => ({
        student: s.id,
        class_room: filters.class_room,
        exam: matchedExam?.id || null,
        academic_year: filters.academic_year || null,
        total_days: totalDays,
        present_days: presentMap[s.id] || 0,
      }));
      await attendanceApi.summaries.bulkSave(payload);
      toast.success("Attendance saved!");
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed to save");
    }
    setSaving(false);
  };

  return (
    <div className="animate-fadeIn space-y-3">
      <Panel className="px-3 py-2.5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <Field label="Class">
            <select
              value={filters.class_room || ""}
              onChange={(e) =>
                setFilters((p: any) => ({
                  ...p,
                  class_room: Number(e.target.value),
                  section: 0,
                }))
              }
              className={themeInputCls(THEMES.sky)}
            >
              <option value="">Select Class</option>
              {classRooms.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Section">
            <select
              value={filters.section || ""}
              onChange={(e) =>
                setFilters((p: any) => ({
                  ...p,
                  section: Number(e.target.value),
                }))
              }
              className={themeInputCls(THEMES.sky)}
            >
              <option value="">All</option>
              {sectionList.map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Exam Type">
            <select
              value={filters.exam_type || ""}
              onChange={(e) =>
                setFilters((p: any) => ({
                  ...p,
                  exam_type: Number(e.target.value),
                }))
              }
              className={themeInputCls(THEMES.sky)}
            >
              <option value="">Select Exam Type</option>
              {examTypes.map((t: any) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Total Days" hint="e.g. 53">
            <input
              type="number"
              value={totalDays || ""}
              onChange={(e) => setTotalDays(Number(e.target.value))}
              className={themeInputCls(THEMES.sky)}
              placeholder="e.g. 53"
            />
          </Field>
        </div>
        <div className="flex items-center gap-3 flex-wrap mt-3 pt-3 border-t border-slate-100">
          <label className="flex items-center gap-2 cursor-pointer px-3 py-2 rounded-2xl bg-amber-50 hover:bg-amber-100 transition-colors">
            <input
              type="checkbox"
              id="pullAtt"
              checked={pullAttendance}
              onChange={(e) => setPullAttendance(e.target.checked)}
              className="w-4 h-4 accent-amber-500"
            />
            <span className="text-xs font-bold text-amber-700">
              🔄 Pull Attendance
            </span>
          </label>
          {matchedExam && <Badge tone="emerald">📝 Exam: {matchedExam.name}</Badge>}
          <div className="flex-1" />
          <button
            onClick={loadAttendance}
            disabled={loading}
            className="px-3 py-2 bg-white text-sky-600 border border-sky-200 rounded-xl text-xs font-bold hover:bg-sky-50 transition-all disabled:opacity-50 flex items-center gap-1.5"
          >
            {loading ? (
              <span className="w-3.5 h-3.5 border-2 border-sky-200 border-t-sky-500 rounded-full animate-spin" />
            ) : (
              <span>🔄</span>
            )}
            {loading ? "Loading…" : "Reload"}
          </button>
          <button
            onClick={handleCalculateSummary}
            disabled={
              saving ||
              loading ||
              !filters.class_room ||
              !filters.section ||
              !filters.exam_type
            }
            className="px-3 py-2 bg-gradient-to-r from-violet-400 to-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-violet-200/50 hover:shadow-xl transition-all disabled:opacity-50 flex items-center gap-1.5"
          >
            <span>📊</span> Calc Summary
          </button>
          <button
            onClick={handleUpdate}
            disabled={
              saving ||
              loading ||
              studs.length === 0 ||
              !filters.section ||
              !filters.exam_type
            }
            className="px-3 py-2 bg-gradient-to-r from-emerald-400 to-teal-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-200/50 hover:shadow-xl transition-all disabled:opacity-50 flex items-center gap-1.5"
          >
            {saving ? (
              <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            ) : (
              <span>✅</span>
            )}
            {saving ? "Saving…" : "Update Attendance"}
          </button>
        </div>
      </Panel>

      {!filters.class_room || !filters.section || !filters.exam_type ? (
        <Panel>
          <EmptyState
            theme={THEMES.sky}
            emoji="📅"
            title="Select Class, Section & Exam Type to view attendance"
            hint="Exam-day attendance feeds straight into the report card, so keep it tidy."
          />
        </Panel>
      ) : loading ? (
        <Panel>
          <LoadingState theme={THEMES.sky} label="Loading attendance…" />
        </Panel>
      ) : (
        <Panel>
          <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Examination Management</caption>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <Th className="w-12">S.N</Th>
                <Th className="w-20">Roll</Th>
                <Th>Student</Th>
                <Th align="right" className="w-28">
                  Total Days
                </Th>
                <Th align="right" className="w-32">
                  Present Days
                </Th>
              </tr>
            </thead>
            <tbody>
              {studs.map((s: Student, idx: number) => (
                <Tr key={s.id} theme={THEMES.sky}>
                  <td className="px-3 py-2.5 text-slate-400 text-[11px]">
                    {idx + 1}
                  </td>
                  <td className="px-3 py-2.5 text-slate-500 text-xs">
                    {s.roll_no || "—"}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center text-[11px] font-bold text-slate-600 shrink-0">
                        {(s.full_name || "?").charAt(0)}
                      </span>
                      <span className="font-bold text-slate-700 text-xs truncate">
                        {s.full_name}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right text-xs font-bold text-slate-600">
                    {totalDays || "—"}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      value={presentMap[s.id] || ""}
                      onChange={(e) => updatePresent(s.id, e.target.value)}
                      className="w-16 px-2 py-1 border border-slate-200 rounded-xl text-xs text-center font-bold text-slate-800 bg-slate-50/60 focus:ring-2 focus:ring-amber-400/40 focus:border-amber-300 outline-none transition-all"
                      min={0}
                      max={totalDays || 999}
                    />
                  </td>
                </Tr>
              ))}
              {studs.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <EmptyState
                      theme={THEMES.sky}
                      emoji="👤"
                      title="No students found"
                      hint="This class & section has no active students yet."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}

/* -----------------------------------------------
   TAB 5: BULK EXAM ROUTINE
   ----------------------------------------------- */
type BulkRowStatus = "ok" | "duplicate" | "invalid" | "saved";

type BulkRow = {
  _key: string;
  exam_date: string;
  class_room: number;
  section: number | null;
  subject: number;
  start_time: string;
  end_time: string;
  hall: string;
  room_no: string;
  invigilator: number | null;
  status: BulkRowStatus;
  note: string;
};

const BULK_DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/* The users endpoint is paginated, so a single request only returns the first
   page of teachers. Walk every page so the invigilator/teacher dropdowns list
   the whole staff instead of an arbitrary slice. */
async function loadAllTeachers(): Promise<any[]> {
  const found: any[] = [];
  let page = 1;
  while (page <= 50) {
    let res: any;
    try {
      res = await rbacApi.users.list({ page, page_size: 200 });
    } catch {
      break;
    }
    const results = res?.data?.results || [];
    found.push(...results);
    const next = res?.data?.next;
    if (!next || !results.length) break;
    page += 1;
  }
  return found.filter(
    (u: any) =>
      u.is_active !== false &&
      (u.role === "TEACHER" || u.role === "STAFF" || u.role === "ADMIN"),
  );
}

/* Names and labels are typed into free-text fields, so escape them before
   they go into the print sheet. */
function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  if (Number.isNaN(h)) return time;
  const total = h * 60 + (m || 0) + minutes;
  const hh = Math.floor(total / 60) % 24;
  const mm = total % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function durationMinutes(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  return eh * 60 + em - (sh * 60 + sm);
}

function BulkRoutineTab({
  filters,
  exams,
  subjects,
  classRooms,
  examTypes,
}: {
  filters: any;
  exams: Exam[];
  subjects: Subject[];
  classRooms: ClassRoom[];
  examTypes: ExamType[];
}) {
  void filters;
  const { currentYear } = useActiveAcademicYear();
  const academicYearId = currentYear?.id;

  const [sectionList, setSectionList] = useState<SectionType[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [examMap, setExamMap] = useState<Record<number, number>>({});
  const [booting, setBooting] = useState(true);
  const [profile, setProfile] = useState<SchoolProfile | null>(null);
  const [printHtml, setPrintHtml] = useState("");
  const printFrameRef = useRef<HTMLIFrameElement | null>(null);

  const [rows, setRows] = useState<BulkRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  /* "class" = one card per class with its papers date-wise (the requested
     view); "flat" = the original single date-sorted table. */
  const [groupView, setGroupView] = useState<"class" | "flat">("class");

  const [selClasses, setSelClasses] = useState<number[]>([]);
  const [selExamType, setSelExamType] = useState<number>(0);
  const [routineName, setRoutineName] = useState("");
  const [startDateBs, setStartDateBs] = useState("");
  const [endDateBs, setEndDateBs] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [defaultStart, setDefaultStart] = useState("10:00");
  const [defaultEnd, setDefaultEnd] = useState("12:00");
  const [gapDays, setGapDays] = useState(0);
  const [workingDays, setWorkingDays] = useState<number[]>([0, 1, 2, 3, 4, 5]);
  const [includeOptional, setIncludeOptional] = useState(false);
  const [perSection, setPerSection] = useState(false);
  const [autoHall, setAutoHall] = useState(true);

  const classLabel = useCallback(
    (id: number) => classRooms.find((c) => c.id === id)?.name || "-",
    [classRooms],
  );
  const subjectName = useCallback(
    (id: number) => subjects.find((s) => s.id === id)?.name || "-",
    [subjects],
  );
  const sectionsOf = useCallback(
    (classRoomId: number) =>
      sectionList.filter((s) => (s.class_rooms || []).includes(classRoomId)),
    [sectionList],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      setBooting(true);
      const [teacherList, schoolRes] = await Promise.all([
        loadAllTeachers(),
        schoolSetup.getProfile().catch(() => null),
      ]);
      if (!alive) return;
      setTeachers(teacherList);
      setProfile(schoolRes?.data || null);
      setBooting(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!academicYearId) return;
    sections
      .list({ academic_year: academicYearId, page_size: 500 })
      .then((r) => setSectionList(r.data.results || []))
      .catch(() => {});
  }, [academicYearId]);

  useEffect(() => {
    setSelClasses([]);
    setRows([]);
  }, [academicYearId, selExamType]);

  useEffect(() => {
    const map: Record<number, number> = {};
    exams
      .filter(
        (e) =>
          e.academic_year === academicYearId &&
          (!selExamType || e.exam_type === selExamType),
      )
      .forEach((e) => {
        if (e.class_room) map[e.class_room] = e.id;
      });
    setExamMap(map);
  }, [academicYearId, selExamType, exams]);

  useEffect(() => {
    const today = getLocalDateString(new Date());
    const bs = adToBs(today);
    /* Default the period to the end of the current BS month. */
    const [y, m] = bs.split("-").map(Number);
    const lastDay = m === 12 ? getBsDaysInMonth(y + 1, 0) : getBsDaysInMonth(y, m);
    const endBs = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    setStartDateBs(bs);
    setStartDate(today);
    setEndDateBs(endBs);
    setEndDate(bsToAd(endBs) || today);
  }, []);

  const availableDates = useMemo(() => {
    if (!startDate || !endDate) return [];
    const out: string[] = [];
    const cursor = new Date(startDate + "T00:00:00");
    const last = new Date(endDate + "T00:00:00");
    let guard = 0;
    while (cursor <= last && guard < 400) {
      guard += 1;
      if (workingDays.includes(cursor.getDay()))
        out.push(getLocalDateString(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    return out;
  }, [startDate, endDate, workingDays]);

  const missingExamClasses = useMemo(
    () => selClasses.filter((c) => !examMap[c]),
    [selClasses, examMap],
  );

  const dupeKeys = useMemo(() => {
    const seen = new Set<string>();
    const dupes = new Set<string>();
    const key = (r: BulkRow) =>
      `${r.exam_date}|${r.class_room}|${r.section ?? 0}|${r.subject}`;
    rows.forEach((r) => {
      const k = key(r);
      if (seen.has(k)) dupes.add(k);
      else seen.add(k);
    });
    return dupes;
  }, [rows]);

  const statusOf = useCallback(
    (r: BulkRow): { status: BulkRowStatus; note: string } => {
      if (r.status === "saved") return { status: "saved", note: "Saved" };
      if (!r.exam_date) return { status: "invalid", note: "Date missing" };
      if (!r.class_room) return { status: "invalid", note: "Class missing" };
      if (!r.subject) return { status: "invalid", note: "Subject missing" };
      if (!r.start_time || !r.end_time)
        return { status: "invalid", note: "Time missing" };
      if (durationMinutes(r.start_time, r.end_time) <= 0)
        return { status: "invalid", note: "End time must be after start" };
      if (
        dupeKeys.has(
          `${r.exam_date}|${r.class_room}|${r.section ?? 0}|${r.subject}`,
        )
      )
        return { status: "duplicate", note: "Duplicate row" };
      return { status: "ok", note: "Ready" };
    },
    [dupeKeys],
  );

  const validRows = useMemo(
    () => rows.filter((r) => statusOf(r).status === "ok"),
    [rows, statusOf],
  );
  const badRows = useMemo(
    () => rows.filter((r) => statusOf(r).status !== "ok"),
    [rows, statusOf],
  );

  /* Class-wise arrangement: every class in syllabus order, and inside a class
     the papers in date order — so one page shows each class's full routine. */
  const grouped = useMemo(() => {
    const byClass = new Map<number, BulkRow[]>();
    rows.forEach((r) => {
      const arr = byClass.get(r.class_room);
      if (arr) arr.push(r);
      else byClass.set(r.class_room, [r]);
    });
    const byDate = (a: BulkRow, b: BulkRow) =>
      a.exam_date === b.exam_date
        ? a.start_time.localeCompare(b.start_time) ||
          (a.section ?? 0) - (b.section ?? 0)
        : a.exam_date < b.exam_date
          ? -1
          : 1;
    byClass.forEach((arr) => arr.sort(byDate));
    const ids = [...byClass.keys()];
    const known = [...classRooms]
      .sort((a, b) => a.order - b.order || a.id - b.id)
      .filter((c) => ids.includes(c.id))
      .map((c) => c.id);
    const stray = ids
      .filter((id) => !classRooms.some((c) => c.id === id))
      .sort((a, b) => a - b);
    return [...known, ...stray].map((id) => ({
      id,
      rows: byClass.get(id) || [],
    }));
  }, [rows, classRooms]);

  /* The editable cells of one routine row. Shared by the class-wise cards
     (`withClass` off — the card header already names the class) and by the
     flat date-wise table. */
  const rowCells = (
    r: BulkRow,
    st: { status: BulkRowStatus; note: string },
    tint: string,
    withClass: boolean,
  ) => {
    const bs = adToBs(r.exam_date);
    return (
      <>
        <td className={`px-1 py-1 w-[124px] ${tint}`}>
          <NepaliDateField
            compact
            value={bs}
            placeholder="Date"
            showTodayButton={false}
            onChange={(v) => {
              const ad = bsToAd(v);
              if (ad) updateRow(r._key, { exam_date: ad });
            }}
            onAdChange={(ad) => updateRow(r._key, { exam_date: ad })}
          />
          <p className="text-[9px] text-slate-400 mt-0.5 px-0.5">
            {r.exam_date}
          </p>
        </td>
        <td className={`px-2 py-1 text-slate-500 font-semibold ${tint}`}>
          {r.exam_date
            ? BULK_DAY_LABELS[
                new Date(r.exam_date + "T00:00:00").getDay()
              ]
            : "—"}
        </td>
        {withClass && (
          <td className={`px-1 py-1 ${tint}`}>
            <select
              value={r.class_room || ""}
              onChange={(e) =>
                updateRow(r._key, {
                  class_room: Number(e.target.value),
                  section: null,
                })
              }
              className="border border-slate-200 rounded-xl px-2 py-1 text-[11px] w-[95px] bg-white focus:outline-none focus:ring-2 focus:ring-sky-400/40"
            >
              {classRooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </td>
        )}
        <td className={`px-1 py-1 ${tint}`}>
          <select
            value={r.section ?? ""}
            onChange={(e) =>
              updateRow(r._key, {
                section: e.target.value ? Number(e.target.value) : null,
              })
            }
            className="border border-slate-200 rounded-xl px-2 py-1 text-[11px] w-[72px] bg-white focus:outline-none focus:ring-2 focus:ring-sky-400/40"
          >
            <option value="">All</option>
            {sectionsOf(r.class_room).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </td>
        <td className={`px-1 py-1 ${tint}`}>
          <select
            value={r.subject || ""}
            onChange={(e) =>
              updateRow(r._key, { subject: Number(e.target.value) })
            }
            className="border border-slate-200 rounded-xl px-2 py-1 text-[11px] w-[150px] bg-white focus:outline-none focus:ring-2 focus:ring-sky-400/40"
          >
            <option value="">Select</option>
            {subjects
              .filter((s) => (s.class_rooms || []).includes(r.class_room))
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </td>
        <td className={`px-1 py-1 ${tint}`}>
          <input
            type="time"
            value={r.start_time}
            onChange={(e) => updateRow(r._key, { start_time: e.target.value })}
            className="border border-slate-200 rounded-xl px-2 py-1 text-[11px] w-[82px] bg-white focus:outline-none focus:ring-2 focus:ring-sky-400/40"
          />
        </td>
        <td className={`px-1 py-1 ${tint}`}>
          <input
            type="time"
            value={r.end_time}
            onChange={(e) => updateRow(r._key, { end_time: e.target.value })}
            className="border border-slate-200 rounded-xl px-2 py-1 text-[11px] w-[82px] bg-white focus:outline-none focus:ring-2 focus:ring-sky-400/40"
          />
        </td>
        <td className={`px-1 py-1 ${tint}`}>
          <input
            value={r.hall}
            onChange={(e) => updateRow(r._key, { hall: e.target.value })}
            placeholder="Hall"
            className="border border-slate-200 rounded-xl px-2 py-1 text-[11px] w-[84px] bg-white focus:outline-none focus:ring-2 focus:ring-sky-400/40"
          />
        </td>
        <td className={`px-1 py-1 ${tint}`}>
          <select
            value={r.invigilator ?? ""}
            onChange={(e) =>
              updateRow(r._key, {
                invigilator: e.target.value
                  ? Number(e.target.value)
                  : null,
              })
            }
            className="border border-slate-200 rounded-xl px-2 py-1 text-[11px] w-[130px] bg-white focus:outline-none focus:ring-2 focus:ring-sky-400/40"
          >
            <option value="">-</option>
            {teachers.map((t: any) => (
              <option key={t.id} value={t.id}>
                {t.full_name || t.username}
              </option>
            ))}
          </select>
        </td>
        <td className={`px-2 py-1 whitespace-nowrap ${tint}`}>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
              st.status === "ok"
                ? "bg-slate-100 text-slate-500"
                : st.status === "saved"
                  ? "bg-emerald-50 text-emerald-700"
                  : st.status === "duplicate"
                    ? "bg-amber-50 text-amber-700"
                    : "bg-rose-50 text-rose-600"
            }`}
          >
            {st.status}
          </span>
          {st.note !== "Ready" && (
            <p className="text-[9px] text-slate-400 mt-0.5">{st.note}</p>
          )}
        </td>
        <td className={`px-1 py-1 ${tint}`}>
          <button
            onClick={() => removeRow(r._key)}
            className="ACTION_DELETE"
            title="Remove row"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </td>
      </>
    );
  };

  const tintOf = (r: BulkRow) => {
    const s = statusOf(r).status;
    return s === "ok" ? "" : s === "saved" ? "bg-emerald-50/50" : "bg-rose-50/60";
  };

  const handleGenerate = async () => {
    if (!academicYearId) {
      toast.error("Select an academic session first");
      return;
    }
    if (!selExamType) {
      toast.error("Select an exam type");
      return;
    }
    if (selClasses.length === 0) {
      toast.error("Select at least one class");
      return;
    }
    if (availableDates.length === 0) {
      toast.error("Selected period has no working days");
      return;
    }
    setGenerating(true);

    const map: Record<number, number> = { ...examMap };
    const missing = selClasses.filter((c) => !map[c]);
    const resolved = await Promise.all(
      missing.map(async (crId) => {
        try {
          const res = await examApi.ensureExam({
            academic_year: academicYearId,
            class_room: crId,
            exam_type: selExamType,
          });
          return { crId, id: res.data.id };
        } catch {
          return { crId, id: 0 };
        }
      }),
    );
    resolved.forEach((r) => {
      if (r.id) map[r.crId] = r.id;
    });
    setExamMap(map);

    const stillMissing = selClasses.filter((c) => !map[c]);
    if (stillMissing.length) {
      toast.error(
        `Could not prepare exam for ${stillMissing.map(classLabel).join(", ")}`,
      );
      setGenerating(false);
      return;
    }

    const perClass = selClasses.map((crId) => {
      const subs = subjects
        .filter(
          (s) =>
            (s.class_rooms || []).includes(crId) &&
            (includeOptional || !s.is_optional) &&
            s.publish !== false,
        )
        .sort((a, b) => (a.order || 0) - (b.order || 0));
      const secs = perSection ? sectionsOf(crId) : [];
      return { crId, subs, secs };
    });

    const emptyClasses = perClass.filter((c) => c.subs.length === 0);
    if (emptyClasses.length) {
      toast.error(
        `No subjects mapped for ${emptyClasses.map((c) => classLabel(c.crId)).join(", ")}`,
      );
      setGenerating(false);
      return;
    }

    const dateCount = availableDates.length;
    const span = durationMinutes(defaultStart, defaultEnd) || 120;
    const nextRows: BulkRow[] = [];

    /* First pass takes one paper per date, honouring the gap, then any
       remaining papers fall into extra time slots on the earliest days. */
    const slotsFor = (count: number) => {
      const seq: Array<{ date: string; slot: number }> = [];
      let idx = 0;
      while (seq.length < count && idx < dateCount) {
        seq.push({ date: availableDates[idx], slot: 0 });
        idx += 1 + gapDays;
      }
      let extra = 0;
      while (seq.length < count) {
        seq.push({
          date: availableDates[extra % dateCount],
          slot: 1 + Math.floor(extra / dateCount),
        });
        extra += 1;
      }
      return seq;
    };

    const hallCounter: Record<string, number> = {};

    perClass.forEach(({ crId, subs, secs }) => {
      const slots = slotsFor(subs.length);
      subs.forEach((sub, i) => {
        const { date, slot } = slots[i];
        const sStart = addMinutes(defaultStart, slot * (span + 30));
        const sEnd = addMinutes(sStart, span);
        const targetSections = secs.length
          ? secs.map((s) => s.id)
          : [null as number | null];
        targetSections.forEach((secId) => {
          /* Count the hall per paper, not per subject, so two sections
             writing the same paper never share a hall. */
          const hallKey = `${date}|${sStart}|${secId ?? 0}`;
          hallCounter[hallKey] = (hallCounter[hallKey] || 0) + 1;
          nextRows.push({
            _key: `r${nextRows.length}`,
            exam_date: date,
            class_room: crId,
            section: secId,
            subject: sub.id,
            start_time: sStart,
            end_time: sEnd,
            hall: autoHall ? `Hall ${hallCounter[hallKey]}` : "",
            room_no: "",
            invigilator: null,
            status: "ok",
            note: "Ready",
          });
        });
      });
    });

    const sorted = nextRows.sort((a, b) => {
      if (a.exam_date !== b.exam_date)
        return a.exam_date < b.exam_date ? -1 : 1;
      if (a.class_room !== b.class_room) return a.class_room - b.class_room;
      return a.start_time.localeCompare(b.start_time);
    });
    sorted.forEach((r, i) => (r._key = `r${i}`));

    const usedDates = new Set(sorted.map((r) => r.exam_date));
    const overflowClasses = perClass
      .filter((c) => c.subs.length > dateCount)
      .map((c) => classLabel(c.crId));
    setRows(sorted);
    setGenerating(false);
    toast.success(
      `${sorted.length} papers generated across ${usedDates.size} day(s)` +
        (overflowClasses.length
          ? ` - more subjects than days, extra time slots used for ${overflowClasses.join(", ")}`
          : ""),
    );
  };

  /* Editing a cell re-opens the row so it is re-validated and re-saved. */
  const updateRow = (key: string, patch: Partial<BulkRow>) =>
    setRows((p) =>
      p.map((r) =>
        r._key === key
          ? { ...r, ...patch, status: "ok", note: "Ready" }
          : r,
      ),
    );

  const addRow = () => {
    const firstClass = selClasses[0] || classRooms[0]?.id || 0;
    const firstSubject = subjects.find((s) =>
      (s.class_rooms || []).includes(firstClass),
    );
    setRows((p) => [
      ...p,
      {
        _key: `m${Date.now()}`,
        exam_date: availableDates[0] || startDate,
        class_room: firstClass,
        section: null,
        subject: firstSubject?.id || 0,
        start_time: defaultStart,
        end_time: defaultEnd,
        hall: "",
        room_no: "",
        invigilator: null,
        status: "ok",
        note: "Ready",
      },
    ]);
  };

  const removeRow = (key: string) =>
    setRows((p) => p.filter((r) => r._key !== key));

  const handleAutoArrange = () => {
    if (rows.length === 0 || availableDates.length === 0) return;
    const byClass: Record<number, BulkRow[]> = {};
    rows.forEach((r) => {
      (byClass[r.class_room] ||= []).push(r);
    });
    const hallCounter: Record<string, number> = {};
    const out: BulkRow[] = [];
    Object.values(byClass).forEach((list) => {
      const seq: string[] = [];
      let idx = 0;
      while (seq.length < list.length && idx < availableDates.length) {
        seq.push(availableDates[idx]);
        idx += 1 + gapDays;
      }
      let extra = 0;
      while (seq.length < list.length) {
        seq.push(availableDates[extra % availableDates.length]);
        extra += 1;
      }
      list.forEach((r, i) => {
        const target = seq[i];
        const span = durationMinutes(r.start_time, r.end_time) || 120;
        /* Derive the slot from the position inside the sequence so the gap
           is respected instead of only counting raw dates. */
        const slot = Math.floor(i / availableDates.length);
        const sStart = addMinutes(defaultStart, slot * (span + 30));
        const hallKey = `${target}|${sStart}|${r.section ?? 0}`;
        hallCounter[hallKey] = (hallCounter[hallKey] || 0) + 1;
        out.push({
          ...r,
          exam_date: target,
          start_time: sStart,
          end_time: addMinutes(sStart, span),
          hall: autoHall ? `Hall ${hallCounter[hallKey]}` : r.hall,
          status: "ok" as BulkRowStatus,
          note: "Ready",
        });
      });
    });
    out.sort((a, b) =>
      a.exam_date === b.exam_date
        ? a.class_room - b.class_room ||
          a.start_time.localeCompare(b.start_time)
        : a.exam_date < b.exam_date
          ? -1
          : 1,
    );
    out.forEach((r, i) => (r._key = `a${i}`));
    setRows(out);
    toast.success("Routine re-arranged");
  };

  const handleCopyDay = () => {
    if (rows.length === 0 || availableDates.length === 0) return;
    const firstDate = rows[0].exam_date;
    const source = rows.filter((r) => r.exam_date === firstDate);
    const used = new Set(rows.map((r) => r.exam_date));
    const target = availableDates.find((d) => !used.has(d));
    if (!target) {
      toast.error("No empty working day left in this period");
      return;
    }
    const copy = source.map((r, i) => ({
      ...r,
      _key: `c${Date.now()}-${i}`,
      exam_date: target,
      status: "ok" as BulkRowStatus,
      note: "Ready",
    }));
    setRows((p) => [...p, ...copy]);
    toast.success(
      `Copied ${source.length} row(s) to ${formatBsDisplay(adToBs(target))}`,
    );
  };

  const clearUnsaved = () => setRows((p) => p.filter((r) => r.status === "saved"));

  const handleSave = async () => {
    if (!academicYearId) return;
    if (validRows.length === 0) {
      toast.error("No valid rows to save");
      return;
    }
    setSaving(true);
    const sentKeys: string[] = [];
    const payload = validRows.map((r) => {
      sentKeys.push(r._key);
      return {
        exam: examMap[r.class_room],
        class_room: r.class_room,
        section: r.section,
        subject: r.subject,
        exam_date: r.exam_date,
        start_time: r.start_time,
        end_time: r.end_time,
        hall: r.hall,
        room_no: r.room_no,
        invigilator: r.invigilator,
      };
    });
    try {
      const res = await examApi.bulkExamRoutines({
        academic_year: academicYearId,
        rows: payload,
      });
      const { created = 0, skipped = [], duplicates = [] } = res.data || {};
      const failedKeys = new Set<string>();
      skipped.forEach((s: any) => {
        if (sentKeys[s.row]) failedKeys.add(sentKeys[s.row]);
      });
      duplicates.forEach((d: any) => {
        if (sentKeys[d.row]) failedKeys.add(sentKeys[d.row]);
      });
      setRows((p) =>
        p.map((r) => {
          if (r.status === "saved") return r;
          if (failedKeys.has(r._key))
            return {
              ...r,
              status: "duplicate",
              note: skipped.length ? "Already in routine" : "Duplicate row",
            };
          return { ...r, status: "saved", note: "Saved" };
        }),
      );
      const parts = [`${created} paper${created === 1 ? "" : "s"} saved`];
      if (skipped.length) parts.push(`${skipped.length} already existed`);
      if (duplicates.length) parts.push(`${duplicates.length} duplicate`);
      if (badRows.length) parts.push(`${badRows.length} row(s) need fixing`);
      toast.success(parts.join(" - "));
    } catch (err: any) {
      toast.error(
        describeApiError(err?.response?.data) || "Failed to save routine",
      );
    } finally {
      setSaving(false);
    }
  };

  const printableRows = useMemo(
    () => rows.filter((r) => r.status !== "invalid" && r.status !== "duplicate"),
    [rows],
  );

  /* Group the papers by date so the printed sheet reads day by day, which is
     how the school reads a routine. Each day becomes its own labelled block
     instead of repeating the same date on every single line. */
  const printGroups = useMemo(() => {
    const byDate = new Map<string, BulkRow[]>();
    printableRows.forEach((r) => {
      const list = byDate.get(r.exam_date) || [];
      list.push(r);
      byDate.set(r.exam_date, list);
    });
    return Array.from(byDate.entries())
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([date, list]) => ({
        date,
        bs: formatBsDisplay(adToBs(date)),
        day: BULK_DAY_LABELS[new Date(date + "T00:00:00").getDay()],
        rows: list,
      }));
  }, [printableRows]);

  /* Build the printable sheet once and reuse it for both the on-screen preview
     and the browser print dialog, so what is previewed is exactly what prints. */
  const buildPrintHtml = useCallback(() => {
    const typeName = examTypes.find((t) => t.id === selExamType)?.name || "";
    const session = currentYear?.name || "";
    const period = `${formatBsDisplay(adToBs(startDate))} - ${formatBsDisplay(
      adToBs(endDate),
    )}`;

    const blocks = printGroups
      .map(
        (g) => `<div class="day">
        <div class="dayhead">
          <span class="dnum">${g.bs}</span>
          <span class="dday">${g.day}</span>
          <span class="dcount">${g.rows.length} paper${g.rows.length === 1 ? "" : "s"}</span>
        </div>
        <table class="cute-table">
          <thead><tr>
            <th class="c1">Class</th><th class="c2">Sec</th><th class="c3">Subject</th>
            <th class="c4">Time</th><th class="c5">Room</th><th class="c6">Invigilator</th>
          </tr></thead>
          <tbody>${g.rows
            .map(
              (r) => `<tr>
            <td class="c1">${escapeHtml(classLabel(r.class_room))}</td>
            <td class="c2">${escapeHtml(r.section ? sectionsOf(r.class_room).find((s) => s.id === r.section)?.name || "-" : "All")}</td>
            <td class="c3">${escapeHtml(subjectName(r.subject))}</td>
            <td class="c4">${escapeHtml(r.start_time)}<br>${escapeHtml(r.end_time)}</td>
            <td class="c5">${escapeHtml(r.hall || "-")}</td>
            <td class="c6">${escapeHtml(teachers.find((t) => t.id === r.invigilator)?.full_name || "-")}</td>
          </tr>`,
            )
            .join("")}</tbody>
        </table>
      </div>`,
      )
      .join("");

    return `<!DOCTYPE html><html><head><meta charset="utf-8" />
      <title>Exam Routine</title>
      <style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

        @page { size: A4 landscape; margin: 7mm; }
        * { box-sizing: border-box; }
        body {
          font-family: "Trebuchet MS", Verdana, sans-serif;
          font-size: 8.5px; color: #1f2937; margin: 0;
        }
        .head { border-bottom: 2px solid #1e3a8a; padding-bottom: 4px; margin-bottom: 6px; }
        .school { font-size: 12px; font-weight: 800; color: #1e3a8a; text-align: center; }
        h1 { text-align: center; margin: 1px 0 2px; font-size: 14px; letter-spacing: .5px; }
        .sub { text-align: center; color: #475569; font-size: 8.5px; }
        .grid { column-count: 3; column-gap: 5mm; }
        .day { break-inside: avoid; page-break-inside: avoid; margin-bottom: 4px; }
        .dayhead {
          display: flex; align-items: baseline; gap: 4px;
          background: #1e3a8a; color: #fff; padding: 2px 4px; border-radius: 2px;
        }
        .dnum { font-weight: 800; font-size: 9px; }
        .dday { font-weight: 700; font-size: 8px; opacity: .95; }
        .dcount { margin-left: auto; font-size: 7px; opacity: .8; }
        table { width: 100%; border-collapse: collapse; margin-top: 1px; }
        th, td { border: 1px solid #94a3b8; padding: 1.5px 2.5px; text-align: left; }
        th { background: #e2e8f0; font-size: 7px; text-transform: uppercase; }
        td { font-size: 8px; }
        .c1 { width: 15%; } .c2 { width: 10%; } .c3 { width: 27%; }
        .c4 { width: 16%; text-align: center; } .c5 { width: 13%; } .c6 { width: 19%; }
        tr:nth-child(even) td { background: #f8fafc; }
        .foot {
          margin-top: 5px; padding-top: 4px; border-top: 1px solid #cbd5e1;
          display: flex; justify-content: space-between; font-size: 8px; color: #475569;
        }
        .sign { text-align: center; }
        .sign .line { margin-top: 16px; border-top: 1px solid #64748b; width: 52mm; padding-top: 1px; }
      </style></head><body>
      <div class="head">
        <div class="school">${escapeHtml(profile?.name || "")}</div>
        <h1>${escapeHtml(routineName.trim() || "EXAM ROUTINE")}</h1>
        <div class="sub">${escapeHtml(typeName)}${session ? ` &middot; Session ${escapeHtml(session)}` : ""} &middot; ${escapeHtml(period)} &middot; ${printableRows.length} papers</div>
      </div>
      <div class="grid">${blocks}</div>
      <div class="foot">
        <div class="sign">Prepared by<div class="line"></div></div>
        <div class="sign">Exam Coordinator<div class="line"></div></div>
        <div class="sign">Approved by<div class="line"></div></div>
      </div>
      </body></html>`;
  }, [
    printGroups,
    printableRows.length,
    examTypes,
    selExamType,
    currentYear?.name,
    startDate,
    endDate,
    classLabel,
    sectionsOf,
    subjectName,
    teachers,
    profile,
    routineName,
  ]);

  const handlePrint = () => {
    if (printableRows.length === 0) {
      toast.error("Nothing to print");
      return;
    }
    setPrintHtml(buildPrintHtml());
  };

  const doPrint = () => {
    const frame = printFrameRef.current;
    if (!frame) return;
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
  };

  const handleExcel = () => {
    if (printableRows.length === 0) {
      toast.error("Nothing to export");
      return;
    }
    const data = printableRows.map((r, i) => ({
      SN: i + 1,
      Date: formatBsDisplay(adToBs(r.exam_date)),
      Day: BULK_DAY_LABELS[new Date(r.exam_date + "T00:00:00").getDay()],
      Class: classLabel(r.class_room),
      Section: r.section
        ? sectionsOf(r.class_room).find((s) => s.id === r.section)?.name || ""
        : "All",
      Subject: subjectName(r.subject),
      Start: r.start_time,
      End: r.end_time,
      Room: r.hall,
      Invigilator: teachers.find((t) => t.id === r.invigilator)?.full_name || "",
      Status: r.status === "saved" ? "Saved" : "Draft",
    }));
    import("xlsx").then((XLSX) => {
      const ws = XLSX.utils.json_to_sheet(data);
      ws["!cols"] = [
        { wch: 5 }, { wch: 16 }, { wch: 6 }, { wch: 12 }, { wch: 9 },
        { wch: 20 }, { wch: 7 }, { wch: 7 }, { wch: 12 }, { wch: 20 }, { wch: 9 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Exam Routine");
      const slug = (routineName.trim() || "exam_routine")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "");
      XLSX.writeFile(wb, `${slug}_${startDate}_${endDate}.xlsx`);
    });
  };

  const toggleClass = (id: number) =>
    setSelClasses((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const toggleAllClasses = () =>
    setSelClasses((p) =>
      p.length === classRooms.length ? [] : classRooms.map((c) => c.id),
    );
  const toggleDay = (d: number) =>
    setWorkingDays((p) =>
      p.includes(d) ? p.filter((x) => x !== d) : [...p, d].sort(),
    );

  const INPUT =
    "w-full px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 transition-all";
  const LABEL =
    "text-[11px] font-semibold text-slate-600 mb-1.5 block";

  return (
    <div className="animate-fadeIn flex gap-3.5 items-start">
      {/* ============ SIDEBAR: SETUP ============ */}
      <aside className="w-[300px] shrink-0 hidden lg:block">
        <Panel className="sticky top-4 max-h-[calc(100vh-5.5rem)] overflow-y-auto">
          <div className="px-4 py-3 bg-gradient-to-r from-sky-400 to-indigo-500 rounded-t-2xl">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 bg-white/20 border border-white/30 rounded-xl flex items-center justify-center">
                <CalendarRange className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold leading-tight text-white font-heading">
                  Exam Routine
                </h2>
                <p className="text-white/80 text-[10px] font-semibold">
                  Bulk Builder
                </p>
              </div>
            </div>
            {currentYear && (
              <p className="text-[10px] text-white/80 mt-2 font-semibold">
                🎓 {currentYear.name}
              </p>
            )}
          </div>

          <div className="p-3 space-y-3">
            <Field label="Routine Name">
              <input
                value={routineName}
                onChange={(e) => setRoutineName(e.target.value)}
                placeholder="e.g. First Term Exam Routine"
                className={INPUT}
              />
            </Field>

            <Field label="Exam Type">
              <select
                value={selExamType || ""}
                onChange={(e) => setSelExamType(Number(e.target.value))}
                className={INPUT}
              >
                <option value="">Select exam type</option>
                {examTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>

            <div className="grid grid-cols-2 gap-2">
              <Field label="From">
                <NepaliDateField
                  compact
                  value={startDateBs}
                  onChange={setStartDateBs}
                  onAdChange={setStartDate}
                  placeholder="Start"
                />
              </Field>
              <Field label="To">
                <NepaliDateField
                  compact
                  value={endDateBs}
                  onChange={setEndDateBs}
                  onAdChange={setEndDate}
                  placeholder="End"
                />
              </Field>
            </div>

            <Field label="🕐 Default Time">
              <div className="flex items-center gap-1.5">
                <input
                  type="time"
                  value={defaultStart}
                  onChange={(e) => setDefaultStart(e.target.value)}
                  className={INPUT}
                />
                <span className="text-slate-400 text-[10px]">to</span>
                <input
                  type="time"
                  value={defaultEnd}
                  onChange={(e) => setDefaultEnd(e.target.value)}
                  className={INPUT}
                />
              </div>
            </Field>

            <div>
              <label className={LABEL}>📆 Working Days</label>
              <div className="flex flex-wrap gap-1.5">
                {BULK_DAY_LABELS.map((lbl, idx) => {
                  const on = workingDays.includes(idx);
                  return (
                    <button
                      key={idx}
                      onClick={() => toggleDay(idx)}
                      className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold transition-all ${
                        on
                          ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-md shadow-sky-200/50"
                          : "bg-white text-slate-400 border border-slate-100 hover:bg-slate-50"
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-slate-400 mt-1.5">
                {availableDates.length} working day(s) in period
              </p>
            </div>

            <div>
              <label className={LABEL}>
                👥 Classes ({selClasses.length}/{classRooms.length})
              </label>
              <div className="flex items-center gap-2 mb-1.5">
                <button
                  onClick={toggleAllClasses}
                  className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-sky-50 text-sky-600 hover:bg-sky-100 transition-colors"
                >
                  {selClasses.length === classRooms.length
                    ? "Clear all"
                    : "Select all"}
                </button>
              </div>
              <div className="max-h-40 overflow-y-auto border border-slate-100 rounded-2xl p-1.5 grid grid-cols-2 gap-0.5 bg-slate-50/50">
                {classRooms.map((c) => (
                  <label
                    key={c.id}
                    className="flex items-center gap-1.5 text-[11px] text-slate-600 px-1.5 py-1 cursor-pointer hover:bg-white rounded-xl transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={selClasses.includes(c.id)}
                      onChange={() => toggleClass(c.id)}
                      className="w-3.5 h-3.5 accent-sky-500"
                    />
                    <span className="truncate">{c.name}</span>
                    {selClasses.includes(c.id) && !examMap[c.id] && (
                      <span
                        className="text-[10px] text-amber-500 font-bold"
                        title="Exam will be created on generate"
                      >
                        ＋
                      </span>
                    )}
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <ToggleRow
                checked={includeOptional}
                onChange={setIncludeOptional}
                title="Include optional subjects"
              />
              <ToggleRow
                checked={perSection}
                onChange={setPerSection}
                title="Separate paper per section"
              />
              <ToggleRow
                checked={autoHall}
                onChange={setAutoHall}
                title="Auto assign hall"
              />
              <div className="flex items-center gap-1.5 px-3 py-2.5 rounded-2xl bg-slate-50 text-[11px] text-slate-600">
                Gap between papers
                <input
                  type="number"
                  min={0}
                  max={7}
                  value={gapDays}
                  onChange={(e) =>
                    setGapDays(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-14 px-2 py-1 border border-slate-200 rounded-xl text-[11px] bg-white"
                />
                day(s)
              </div>
            </div>

            <button
              onClick={handleGenerate}
              disabled={generating}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {generating ? "Generating…" : "Generate Routine"}
            </button>

            {missingExamClasses.length > 0 && (
              <p className="text-[10px] text-amber-600 font-semibold">
                ⚠️ New exam record will be created for{" "}
                {missingExamClasses.map(classLabel).join(", ")}
              </p>
            )}
          </div>
        </Panel>
      </aside>

      {/* ============ MAIN: GENERATED GRID ============ */}
      <div className="flex-1 min-w-0 space-y-3">
        <SectionTitle
          emoji="🗓️"
          title="Generated Routine"
          sub={`${rows.length} row${rows.length === 1 ? "" : "s"}${
            rows.length > 0
              ? ` · ${validRows.length} ready${
                  badRows.length > 0 ? ` · ${badRows.length} need fixing` : ""
                }`
              : ""
          }`}
          right={
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-100">
                {(
                  [
                    ["class", "🏫 Class-wise"],
                    ["flat", "📅 Date-wise"],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    onClick={() => setGroupView(v)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      groupView === v
                        ? "bg-white text-sky-600 shadow-sm"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="w-px h-5 bg-slate-200 mx-0.5" />
              <button
                onClick={addRow}
                className="flex items-center gap-1 px-3 py-2 text-xs font-bold bg-sky-50 text-sky-600 border border-sky-200 rounded-xl hover:bg-sky-100 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
              <button
                onClick={handleCopyDay}
                className="flex items-center gap-1 px-3 py-2 text-xs font-bold bg-white text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Day
              </button>
              <button
                onClick={handleAutoArrange}
                className="flex items-center gap-1 px-3 py-2 text-xs font-bold bg-white text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
              >
                <Wand2 className="w-3.5 h-3.5" /> Auto Arrange
              </button>
              <button
                onClick={clearUnsaved}
                className="flex items-center gap-1 px-3 py-2 text-xs font-bold bg-white text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear Unsaved
              </button>
              <div className="w-px h-5 bg-slate-200 mx-0.5" />
              <button
                onClick={handlePrint}
                className="flex items-center gap-1 px-3 py-2 text-xs font-bold bg-white text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
              <button
                onClick={handleExcel}
                className="flex items-center gap-1 px-3 py-2 text-xs font-bold bg-white text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
              >
                <FileDown className="w-3.5 h-3.5" /> Excel
              </button>
              <button
                onClick={handleSave}
                disabled={saving || validRows.length === 0}
                className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-emerald-400 to-teal-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-200/50 hover:shadow-xl transition-all disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? "Saving…" : `Save ${validRows.length}`}
              </button>
            </div>
          }
        />

        {booting ? (
          <Panel>
            <LoadingState theme={THEMES.sky} label="Loading routine data…" />
          </Panel>
        ) : rows.length === 0 ? (
          <Panel>
            <EmptyState
              theme={THEMES.sky}
              emoji="🗓️"
              title="No routine rows yet"
              hint="Pick exam type, classes and the exam period in the setup panel, then press Generate Routine. Subjects load automatically from each class's subject setup."
            />
          </Panel>
        ) : (
          <Panel>
            {groupView === "class" ? (
              /* ---- class-wise: one card per class, papers date-wise ---- */
              <div className="max-h-[calc(100vh-15rem)] overflow-y-auto p-2.5 space-y-2.5">
                {grouped.map((g) => {
                  const dates = new Set(g.rows.map((r) => r.exam_date)).size;
                  const bad = g.rows.filter(
                    (r) => statusOf(r).status !== "ok",
                  ).length;
                  return (
                    <section
                      key={g.id}
                      className="rounded-2xl border border-sky-100 bg-white overflow-hidden"
                    >
                      <header className="flex items-center gap-2 px-3 py-2 bg-gradient-to-r from-sky-50 to-indigo-50 border-b border-sky-100">
                        <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-500 text-white text-[11px] font-extrabold flex items-center justify-center shadow-md shadow-sky-200">
                          🏫
                        </span>
                        <p className="text-xs font-extrabold text-slate-700">
                          {classLabel(g.id)}
                        </p>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {g.rows.length} paper
                          {g.rows.length === 1 ? "" : "s"} · {dates} day
                          {dates === 1 ? "" : "s"}
                        </span>
                        {bad > 0 && (
                          <span className="text-[10px] font-bold text-rose-500">
                            ⚠️ {bad} need fixing
                          </span>
                        )}
                      </header>
                      <div className="overflow-x-auto">
                        <table className="cute-table w-full text-[11px]"><caption className="cute-caption">📋 Examination Management</caption>
                          <thead className="border-b border-slate-100 bg-slate-50/70">
                            <tr>
                              {[
                                "SN",
                                "Date",
                                "Day",
                                "Section",
                                "Subject",
                                "Start",
                                "End",
                                "Hall",
                                "Invigilator",
                                "Status",
                                "",
                              ].map((h, i) => (
                                <Th key={i} className="!px-2 !py-1.5">
                                  {h}
                                </Th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {g.rows.map((r, idx) => (
                              <Tr key={r._key} theme={THEMES.sky}>
                                <td
                                  className={`px-2 py-1 text-slate-400 ${tintOf(r)}`}
                                >
                                  {idx + 1}
                                </td>
                                {rowCells(r, statusOf(r), tintOf(r), false)}
                              </Tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : (
              /* ---- original flat, date-sorted table ---- */
              <div className="overflow-x-auto max-h-[calc(100vh-15rem)] overflow-y-auto">
                <table className="cute-table w-full min-w-[1180px] text-[11px]"><caption className="cute-caption">📋 Examination Management</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/80 sticky top-0 z-10">
                    <tr>
                      {[
                        "SN",
                        "Date",
                        "Day",
                        "Class",
                        "Section",
                        "Subject",
                        "Start",
                        "End",
                        "Room",
                        "Invigilator",
                        "Status",
                        "",
                      ].map((h, i) => (
                        <Th key={i} className="!px-2 !py-2">
                          {h}
                        </Th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, idx) => (
                      <Tr key={r._key} theme={THEMES.sky}>
                        <td className={`px-2 py-1 text-slate-400 ${tintOf(r)}`}>
                          {idx + 1}
                        </td>
                        {rowCells(r, statusOf(r), tintOf(r), true)}
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-3 py-2 bg-slate-50/60 border-t border-slate-100 flex items-center gap-3 flex-wrap text-[11px]">
              <span className="flex items-center gap-1 text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                Duplicates blocked on Date + Class + Section + Subject
              </span>
            </div>
          </Panel>
        )}
      </div>

      {/* ============ PRINT PREVIEW ============ */}
      {printHtml && (
        <Modal
          theme={THEMES.sky}
          wide
          emoji="🖨️"
          title="Print Preview"
          subtitle={`${printableRows.length} papers · ${printGroups.length} day${
            printGroups.length === 1 ? "" : "s"
          }`}
          onClose={() => setPrintHtml("")}
          footer={
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPrintHtml("")}
                className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
              >
                Close
              </button>
              <button
                onClick={doPrint}
                className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl shadow-lg shadow-emerald-200/50 hover:shadow-xl transition-all flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Print
              </button>
            </div>
          }
        >
          <div className="bg-slate-100 rounded-2xl p-3">
            <iframe
              ref={printFrameRef}
              title="Print preview"
              srcDoc={printHtml}
              className="w-full bg-white border border-slate-200 rounded-xl shadow-lg"
              style={{ height: "190mm" }}
            />
          </div>
        </Modal>
      )}
    </div>
  );
}

/* -----------------------------------------------
   TAB 6: CLASS ROUTINE (weekly, bulk savable)
   ----------------------------------------------- */
type ClassRowStatus = "ok" | "duplicate" | "invalid" | "saved";

type ClassRow = {
  _key: string;
  day: string;
  period_number: number;
  class_room: number;
  section: number | null;
  subject: number;
  start_time: string;
  end_time: string;
  teacher: number | null;
  room_no: string;
  status: ClassRowStatus;
  note: string;
};

const CLASS_DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function ClassRoutineTab({ filters, classRooms, subjects }: any) {
  const [routines, setRoutines] = useState<ClassRoutine[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string>(
    DAYS[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1] || "Sunday",
  );
  const [form, setForm] = useState<Partial<ClassRoutine>>({});
  const [showModal, setShowModal] = useState(false);

  const { currentYear } = useActiveAcademicYear();
  const academicYearId = currentYear?.id;
  const [sectionList, setSectionList] = useState<SectionType[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [bulkRows, setBulkRows] = useState<ClassRow[]>([]);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkMode, setBulkMode] = useState(false);
  const [periodCount, setPeriodCount] = useState(7);
  const [bulkDays, setBulkDays] = useState<string[]>([
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
  ]);
  const [profile, setProfile] = useState<any>(null);
  const [classPrintHtml, setClassPrintHtml] = useState("");
  const classPrintFrameRef = useRef<HTMLIFrameElement | null>(null);
  const [routineName, setRoutineName] = useState("");

  const classLabel = useCallback(
    (id: number) =>
      classRooms.find((c: any) => c.id === id)?.name || "-",
    [classRooms],
  );
  const subjectName = useCallback(
    (id: number) => subjects.find((s: any) => s.id === id)?.name || "-",
    [subjects],
  );
  const sectionsOf = useCallback(
    (classRoomId: number) =>
      sectionList.filter((s: any) =>
        (s.class_rooms || []).includes(classRoomId),
      ),
    [sectionList],
  );

  useEffect(() => {
    if (!academicYearId) return;
    sections
      .list({ academic_year: academicYearId, page_size: 500 })
      .then((r) => setSectionList(r.data.results || []))
      .catch(() => {});
  }, [academicYearId]);

  useEffect(() => {
    let alive = true;
    loadAllTeachers()
      .then((list) => {
        if (alive) setTeachers(list);
      })
      .catch(() => {});
    schoolSetup.getProfile()
      .then((r) => {
        if (alive) setProfile(r.data || null);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const load = useCallback(() => {
    if (!filters.class_room) {
      setRoutines([]);
      return;
    }
    setLoading(true);
    const params: Record<string, any> = { class_room: filters.class_room };
    if (filters.academic_year) params.academic_year = filters.academic_year;
    examApi.classRoutines
      .list(params)
      .then((r) => setRoutines(r.data.results || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [filters.class_room, filters.academic_year]);

  useEffect(() => {
    load();
  }, [load]);

  /* ---------- weekly print sheet ---------- */

  const classPrintDays = useMemo(
    () => DAYS.filter((d) => bulkDays.includes(d)),
    [bulkDays],
  );

  const classPrintRows = useMemo(() => {
    const wanted = filters.section
      ? routines.filter(
          (r) => r.section === filters.section || r.section == null,
        )
      : routines;
    const maxPeriod = wanted.reduce(
      (m, r) => Math.max(m, r.period_number || 0),
      0,
    );
    const grid: { period: number; cells: (ClassRoutine | null)[] }[] = [];
    for (let p = 1; p <= maxPeriod; p += 1) {
      const cells = classPrintDays.map((d) => {
        const hit = wanted
          .filter((r) => r.day === d && r.period_number === p)
          .sort(
            (a, b) =>
              (a.section ?? 0) - (b.section ?? 0) || a.id - b.id,
          )[0];
        return hit || null;
      });
      grid.push({ period: p, cells });
    }
    return grid;
  }, [routines, classPrintDays, filters.section]);

  const classPrintCount = useMemo(
    () => classPrintRows.reduce((n, g) => n + g.cells.filter(Boolean).length, 0),
    [classPrintRows],
  );

  const buildClassPrintHtml = useCallback(() => {
    const crId = Number(filters.class_room);
    const secName = filters.section
      ? sectionsOf(crId).find((s) => s.id === filters.section)?.name || ""
      : "";
    const title = `${classLabel(crId)}${secName ? ` - Section ${secName}` : ""}`;
    const session = currentYear?.name || "";

    const head = classPrintDays
      .map((d) => `<th>${escapeHtml(d.slice(0, 3).toUpperCase())}</th>`)
      .join("");

    const body = classPrintRows
      .map(
        (g) => `<tr>
        <td class="p">P${g.period}</td>
        ${g.cells
          .map((c) => {
            if (!c)
              return `<td class="c empty"><span class="dash">-</span></td>`;
            const lines = [
              escapeHtml(subjectName(c.subject)),
              escapeHtml(
                teachers.find((t) => t.id === c.teacher)?.full_name || "",
              ),
              escapeHtml(
                `${c.start_time?.substring(0, 5)} - ${c.end_time?.substring(0, 5)}`,
              ),
              c.room_no ? `Room ${escapeHtml(c.room_no)}` : "",
            ].filter(Boolean);
            return `<td class="c">${lines
              .map((l, i) =>
                i === 0
                  ? `<span class="subj">${l}</span>`
                  : `<span class="meta">${l}</span>`,
              )
              .join("")}</td>`;
          })
          .join("")}
      </tr>`,
      )
      .join("");

    return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

  @page { size: A4 landscape; margin: 8mm; }
  * { box-sizing: border-box; }
  body { font-family: "Trebuchet MS", "Segoe UI", Verdana, sans-serif; color: #1f2937; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sheet { width: 100%; }
  header { text-align: center; border-bottom: 2px solid #0e7490; padding-bottom: 5px; margin-bottom: 8px; }
  header .school { font-size: 17px; font-weight: 700; letter-spacing: .3px; }
  header .addr { font-size: 9.5px; color: #4b5563; margin-top: 1px; }
  h1 { font-size: 13px; margin: 7px 0 2px; text-transform: uppercase; letter-spacing: .8px; }
  .meta-line { font-size: 10px; color: #4b5563; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th, td { border: 1px solid #94a3b8; padding: 3px 4px; }
  thead th { background: #0e7490; color: #fff; font-size: 9.5px; text-transform: uppercase; letter-spacing: .4px; }
  th.p, td.p { width: 34px; background: #f1f5f9; text-align: center; font-size: 9.5px; font-weight: 700; }
  td.c { vertical-align: top; }
  td.empty { background: #f8fafc; }
  .dash { color: #cbd5e1; }
  .subj { display: block; font-size: 10px; font-weight: 700; color: #0f172a; }
  .meta { display: block; font-size: 8.5px; color: #475569; line-height: 1.35; }
  footer { display: flex; justify-content: space-between; margin-top: 22px; font-size: 9.5px; color: #374151; }
  .sign { width: 150px; border-top: 1px solid #374151; padding-top: 3px; text-align: center; }
</style></head><body>
<div class="sheet">
  <header>
    <div class="school">${escapeHtml(profile?.name || "")}</div>
    <div class="addr">${escapeHtml(profile?.address || "")}</div>
    ${profile?.phone ? `<div class="addr">Ph: ${escapeHtml(profile.phone)}${profile?.email ? ` &middot; ${escapeHtml(profile.email)}` : ""}</div>` : ""}
  </header>
  <h1>${escapeHtml(routineName.trim() || "Weekly Class Routine")}</h1>
  <p class="meta-line">Class: ${escapeHtml(title)}${session ? ` &middot; Session ${escapeHtml(session)}` : ""} &middot; ${classPrintCount} periods</p>
  <table class="cute-table">
    <thead><tr><th class="p">P</th>${head}</tr></thead>
    <tbody>${body || `<tr><td class="c" colspan="${classPrintDays.length + 1}">No routine saved yet.</td></tr>`}</tbody>
  </table>
  <footer>
    <div class="sign">Class Teacher</div>
    <div class="sign">Exam Cell</div>
    <div class="sign">Principal</div>
  </footer>
</div>
</body></html>`;
  }, [
    classPrintRows,
    classPrintDays,
    classPrintCount,
    routineName,
    profile,
    currentYear,
    filters.class_room,
    filters.section,
    classLabel,
    sectionsOf,
    subjectName,
    teachers,
  ]);

  const handleClassPrint = () => {
    if (classPrintCount === 0) {
      toast.error("Nothing to print - save some periods first");
      return;
    }
    setClassPrintHtml(buildClassPrintHtml());
  };

  const doClassPrint = () => {
    const frame = classPrintFrameRef.current;
    if (frame?.contentWindow) {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    }
  };

  const exportClassExcel = () => {
    if (classPrintCount === 0) {
      toast.error("Nothing to export");
      return;
    }
    const flat = classPrintRows.flatMap((g) =>
      g.cells
        .filter((c): c is ClassRoutine => Boolean(c))
        .map((c) => ({
          Day: c.day,
          Period: c.period_number,
          Class: classLabel(c.class_room),
          Section:
            sectionsOf(c.class_room).find((s) => s.id === c.section)
              ?.name || "All",
          Subject: subjectName(c.subject),
          Start: c.start_time?.substring(0, 5),
          End: c.end_time?.substring(0, 5),
          Teacher:
            teachers.find((t) => t.id === c.teacher)?.full_name || "",
          Room: c.room_no || "",
        })),
    );
    const slug =
      routineName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "class-routine";
    import("xlsx").then((XLSX) => {
      const ws = XLSX.utils.json_to_sheet(flat);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Class Routine");
      XLSX.writeFile(
        wb,
        `${slug}-${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
    });
  };

  const searchFiltered = useMemo(
    () =>
      routines
        .filter((r) => r.day === selectedDay)
        .sort((a, b) => a.period_number - b.period_number),
    [routines, selectedDay],
  );

  const handleSave = async () => {
    if (!form.subject || !form.day || !form.period_number) {
      toast.error("Fill required fields");
      return;
    }
    try {
      await examApi.classRoutines.create({
        ...form,
        class_room: filters.class_room,
      });
      toast.success("Routine added");
      setShowModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  /* ---------- bulk grid helpers ---------- */

  const classDupeKeys = useMemo(() => {
    const seen = new Set<string>();
    const dupes = new Set<string>();
    const key = (r: ClassRow) =>
      `${r.day}|${r.period_number}|${r.class_room}|${r.section ?? 0}`;
    bulkRows.forEach((r) => {
      const k = key(r);
      if (seen.has(k)) dupes.add(k);
      else seen.add(k);
    });
    return dupes;
  }, [bulkRows]);

  const classStatusOf = useCallback(
    (r: ClassRow): { status: ClassRowStatus; note: string } => {
      if (r.status === "saved") return { status: "saved", note: "Saved" };
      if (!r.day) return { status: "invalid", note: "Day missing" };
      if (!r.period_number || r.period_number < 1)
        return { status: "invalid", note: "Period missing" };
      if (!r.class_room) return { status: "invalid", note: "Class missing" };
      if (!r.subject) return { status: "invalid", note: "Subject missing" };
      if (!r.start_time || !r.end_time)
        return { status: "invalid", note: "Time missing" };
      if (durationMinutes(r.start_time, r.end_time) <= 0)
        return { status: "invalid", note: "End must be after start" };
      if (
        classDupeKeys.has(
          `${r.day}|${r.period_number}|${r.class_room}|${r.section ?? 0}`,
        )
      )
        return { status: "duplicate", note: "Duplicate slot" };
      return { status: "ok", note: "Ready" };
    },
    [classDupeKeys],
  );

  const classValidRows = useMemo(
    () => bulkRows.filter((r) => classStatusOf(r).status === "ok"),
    [bulkRows, classStatusOf],
  );
  const classBadRows = useMemo(
    () => bulkRows.filter((r) => classStatusOf(r).status !== "ok"),
    [bulkRows, classStatusOf],
  );

  const updateClassRow = (key: string, patch: Partial<ClassRow>) =>
    setBulkRows((p) =>
      p.map((r) =>
        r._key === key ? { ...r, ...patch, status: "ok", note: "Ready" } : r,
      ),
    );

  /* Build one row per selected day x period x class, cycling the class's
     subjects in subject-setup order so every period gets a subject. */
  const generateClassBulk = () => {
    if (!filters.class_room) {
      toast.error("Select a class first");
      return;
    }
    if (!bulkDays.length) {
      toast.error("Pick at least one day");
      return;
    }
    if (periodCount < 1) {
      toast.error("Periods must be at least 1");
      return;
    }
    const crId = Number(filters.class_room);
    const subs = (subjects as Subject[])
      .filter((s) => (s.class_rooms || []).includes(crId))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    if (!subs.length) {
      toast.error(`No subjects mapped for ${classLabel(crId)}`);
      return;
    }

    const span = 45;
    const gap = 5;
    const startH = 8 * 60;
    const out: ClassRow[] = [];
    bulkDays.forEach((day) => {
      for (let period = 1; period <= periodCount; period += 1) {
        const sub = subs[(period - 1) % subs.length];
        const sStart = addMinutes(
          `${String(Math.floor(startH / 60)).padStart(2, "0")}:${String(
            startH % 60,
          ).padStart(2, "0")}`,
          (period - 1) * (span + gap),
        );
        out.push({
          _key: `c${day}-${period}`,
          day,
          period_number: period,
          class_room: crId,
          section: filters.section || null,
          subject: sub.id,
          start_time: sStart,
          end_time: addMinutes(sStart, span),
          teacher: null,
          room_no: "",
          status: "ok",
          note: "Ready",
        });
      }
    });
    out.forEach((r, i) => (r._key = `g${i}`));
    setBulkRows(out);
    toast.success(
      `${out.length} weekly slots generated - assign teachers and save`,
    );
  };

  const saveClassBulk = async () => {
    if (!academicYearId) {
      toast.error("Select an academic session first");
      return;
    }
    if (classValidRows.length === 0) {
      toast.error("No valid rows to save");
      return;
    }
    setBulkSaving(true);
    const sentKeys: string[] = [];
    const payload = classValidRows.map((r) => {
      sentKeys.push(r._key);
      return {
        class_room: r.class_room,
        section: r.section,
        day: r.day,
        period_number: r.period_number,
        start_time: r.start_time,
        end_time: r.end_time,
        subject: r.subject,
        teacher: r.teacher,
        room_no: r.room_no,
      };
    });
    try {
      const res = await examApi.bulkClassRoutines({
        academic_year: academicYearId,
        rows: payload,
      });
      const { created = 0, skipped = [], duplicates = [] } = res.data || {};
      const failed = new Set<string>();
      skipped.forEach((s: any) => {
        if (sentKeys[s.row]) failed.add(sentKeys[s.row]);
      });
      duplicates.forEach((d: any) => {
        if (sentKeys[d.row]) failed.add(sentKeys[d.row]);
      });
      setBulkRows((p) =>
        p.map((r) => {
          if (r.status === "saved") return r;
          if (failed.has(r._key))
            return {
              ...r,
              status: "duplicate",
              note: skipped.length ? "Already in routine" : "Duplicate slot",
            };
          return { ...r, status: "saved", note: "Saved" };
        }),
      );
      const parts = [`${created} slot${created === 1 ? "" : "s"} saved`];
      if (skipped.length) parts.push(`${skipped.length} already existed`);
      if (duplicates.length) parts.push(`${duplicates.length} duplicate`);
      if (classBadRows.length) parts.push(`${classBadRows.length} need fixing`);
      toast.success(parts.join(" - "));
      load();
    } catch (err: any) {
      toast.error(
        describeApiError(err?.response?.data) || "Failed to save routine",
      );
    } finally {
      setBulkSaving(false);
    }
  };

  const removeClassRow = (key: string) =>
    setBulkRows((p) => p.filter((r) => r._key !== key));

  const clearClassUnsaved = () =>
    setBulkRows((p) => p.filter((r) => r.status === "saved"));

  const toggleBulkDay = (d: string) =>
    setBulkDays((p) =>
      p.includes(d) ? p.filter((x) => x !== d) : [...p, d].sort(),
    );

  const toggleBulkMode = () => {
    setBulkMode((m) => {
      if (!m) generateClassBulk();
      return !m;
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="font-bold text-slate-800 text-[11px]">
          Weekly Class Routine
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            onClick={toggleBulkMode}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold shadow-md transition-all ${
              bulkMode
                ? "bg-gradient-to-r from-slate-500 to-slate-600 text-white"
                : "bg-gradient-to-r from-cyan-600 to-indigo-600 text-white hover:shadow-lg"
            }`}
          >
            {bulkMode ? "Single Entry" : "Bulk Builder"}
          </button>
          <div className="flex items-center gap-1.5">
            <input
              value={routineName}
              onChange={(e) => setRoutineName(e.target.value)}
              placeholder="Routine name (for print/Excel)"
              className="px-2 py-1.5 border border-slate-200 rounded-xl text-[11px] w-[150px] bg-white focus:border-cyan-400 focus:outline-none"
            />
            <button
              onClick={exportClassExcel}
              className="px-2.5 py-1.5 bg-white border border-slate-200 text-slate-600 rounded-xl text-[11px] font-bold hover:bg-slate-50"
            >
              Excel
            </button>
            <button
              onClick={handleClassPrint}
              className="px-3 py-1.5 bg-gradient-to-r from-cyan-700 to-blue-700 text-white rounded-xl text-[11px] font-bold shadow-md hover:shadow-lg"
            >
              <Printer className="w-3.5 h-3.5 inline" /> Print
            </button>
          </div>
          {!bulkMode && (
            <button
              onClick={() => {
                setForm({
                  day: selectedDay,
                  period_number: 1,
                  start_time: "08:00",
                  end_time: "08:45",
                  room_no: "",
                });
                setShowModal(true);
              }}
              className="px-3 py-1.5 bg-gradient-to-r from-[#0284C7] to-[#14B8A6] text-white rounded-xl text-[11px] font-bold shadow-md hover:shadow-lg"
            >
              + Add Period
            </button>
          )}
        </div>
      </div>

      {bulkMode ? (
        <div className="space-y-2">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm px-3 py-2.5 flex items-end gap-3 flex-wrap">
            <div>
              <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wide mb-0.5 block">
                Days
              </label>
              <div className="flex flex-wrap gap-1">
                {CLASS_DAY_LABELS.map((lbl, idx) => {
                  const on = bulkDays.includes(DAYS[idx]);
                  return (
                    <button
                      key={lbl}
                      onClick={() => toggleBulkDay(DAYS[idx])}
                      className={`px-1.5 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                        on
                          ? "bg-cyan-600 text-white border-cyan-600"
                          : "bg-white text-slate-400 border-slate-200"
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wide mb-0.5 block">
                Periods / Day
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={periodCount}
                onChange={(e) =>
                  setPeriodCount(Math.max(1, Number(e.target.value) || 1))
                }
                className="w-16 px-2 py-1 border border-slate-200 rounded-lg text-[11px]"
              />
            </div>
            <button
              onClick={generateClassBulk}
              className="px-3 py-1.5 bg-gradient-to-r from-cyan-600 to-indigo-600 text-white rounded-lg text-[11px] font-bold shadow-md hover:shadow-lg"
            >
              Generate
            </button>
            <div className="w-px h-6 bg-slate-200" />
            <button
              onClick={clearClassUnsaved}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Clear Unsaved
            </button>
            <button
              onClick={saveClassBulk}
              disabled={bulkSaving || classValidRows.length === 0}
              className="px-3 py-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-lg text-[11px] font-bold shadow-md disabled:opacity-50"
            >
              {bulkSaving
                ? "Saving..."
                : `Save ${classValidRows.length}`}
            </button>
            <span className="text-[10px] text-slate-400">
              {bulkRows.length} rows &middot; {classValidRows.length} ready
              {classBadRows.length > 0
                ? ` · ${classBadRows.length} need fixing`
                : ""}
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto max-h-[calc(100vh-15rem)] overflow-y-auto">
              <table className="cute-table w-full min-w-[860px] text-[10px]"><caption className="cute-caption">📋 Examination Management</caption>
                <thead className="bg-slate-50 text-slate-500 sticky top-0 z-10">
                  <tr>
                    {[
                      "Day",
                      "Period",
                      "Class",
                      "Section",
                      "Subject",
                      "Start",
                      "End",
                      "Teacher",
                      "Room",
                      "Status",
                      "",
                    ].map((h, i) => (
                      <th
                        key={i}
                        className="px-1.5 py-2 text-left font-bold uppercase text-[9px] whitespace-nowrap border-b border-slate-200"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bulkRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={11}
                        className="py-8 text-center text-slate-400 text-[11px]"
                      >
                        Pick days and periods, then press Generate. Subjects
                        load automatically from the class subject setup.
                      </td>
                    </tr>
                  ) : (
                    bulkRows.map((r, idx) => {
                      const st = classStatusOf(r);
                      const tint =
                        st.status === "ok"
                          ? "hover:bg-slate-50/70"
                          : st.status === "saved"
                            ? "bg-emerald-50/50"
                            : "bg-rose-50/60";
                      return (
                        <tr key={r._key} className={tint}>
                          <td className="px-1 py-1">
                            <select
                              value={r.day}
                              onChange={(e) =>
                                updateClassRow(r._key, { day: e.target.value })
                              }
                              className="border border-slate-200 rounded px-1 py-0.5 text-[10px] w-[84px]"
                            >
                              {DAYS.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="number"
                              min={1}
                              value={r.period_number}
                              onChange={(e) =>
                                updateClassRow(r._key, {
                                  period_number: Number(e.target.value) || 0,
                                })
                              }
                              className="border border-slate-200 rounded px-1 py-0.5 text-[10px] w-[46px]"
                            />
                          </td>
                          <td className="px-1 py-1 text-slate-600">
                            {classLabel(r.class_room)}
                          </td>
                          <td className="px-1 py-1 text-slate-500">
                            {r.section
                              ? sectionsOf(r.class_room).find(
                                  (s) => s.id === r.section,
                                )?.name || "-"
                              : "All"}
                          </td>
                          <td className="px-1 py-1">
                            <select
                              value={r.subject || ""}
                              onChange={(e) =>
                                updateClassRow(r._key, {
                                  subject: Number(e.target.value),
                                })
                              }
                              className="border border-slate-200 rounded px-1 py-0.5 text-[10px] w-[160px]"
                            >
                              <option value="">Select</option>
                              {subjects
                                .filter((s: Subject) =>
                                  (s.class_rooms || []).includes(r.class_room),
                                )
                                .map((s: Subject) => (
                                  <option key={s.id} value={s.id}>
                                    {s.name}
                                  </option>
                                ))}
                            </select>
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="time"
                              value={r.start_time}
                              onChange={(e) =>
                                updateClassRow(r._key, {
                                  start_time: e.target.value,
                                })
                              }
                              className="border border-slate-200 rounded px-1 py-0.5 text-[10px] w-[82px]"
                            />
                          </td>
                          <td className="px-1 py-1">
                            <input
                              type="time"
                              value={r.end_time}
                              onChange={(e) =>
                                updateClassRow(r._key, {
                                  end_time: e.target.value,
                                })
                              }
                              className="border border-slate-200 rounded px-1 py-0.5 text-[10px] w-[82px]"
                            />
                          </td>
                          <td className="px-1 py-1">
                            <select
                              value={r.teacher ?? ""}
                              onChange={(e) =>
                                updateClassRow(r._key, {
                                  teacher: e.target.value
                                    ? Number(e.target.value)
                                    : null,
                                })
                              }
                              className="border border-slate-200 rounded px-1 py-0.5 text-[10px] w-[150px]"
                            >
                              <option value="">-</option>
                              {teachers.map((t: any) => (
                                <option key={t.id} value={t.id}>
                                  {t.full_name || t.username}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-1 py-1">
                            <input
                              value={r.room_no}
                              onChange={(e) =>
                                updateClassRow(r._key, {
                                  room_no: e.target.value,
                                })
                              }
                              placeholder="Room"
                              className="border border-slate-200 rounded px-1 py-0.5 text-[10px] w-[70px]"
                            />
                          </td>
                          <td className="px-1.5 py-1 whitespace-nowrap">
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                                st.status === "ok"
                                  ? "bg-slate-100 text-slate-500"
                                  : st.status === "saved"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : st.status === "duplicate"
                                      ? "bg-amber-100 text-amber-700"
                                      : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {st.status}
                            </span>
                            {st.note !== "Ready" && (
                              <p className="text-[8px] text-slate-400 mt-0.5">
                                {st.note}
                              </p>
                            )}
                          </td>
                          <td className="px-1 py-1">
                            <button
                              onClick={() => removeClassRow(r._key)}
                              className="text-rose-400 hover:text-rose-600"
                              title="Remove row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-[10px] text-slate-400">
              Duplicates blocked on Day + Period + Class + Section &middot;{" "}
              {teachers.length} teacher(s) loaded
            </div>
          </div>
        </div>
      ) : (
        <>
      <div className="flex gap-0.5 overflow-x-auto bg-white border border-slate-200 rounded-2xl p-1 shadow-sm">
        {DAYS.map((d) => (
          <button
            key={d}
            onClick={() => setSelectedDay(d)}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all ${selectedDay === d ? "bg-gradient-to-r from-[#0284C7] to-[#14B8A6] text-white shadow-md" : "text-slate-500 hover:bg-slate-100"}`}
          >
            {d}
          </button>
        ))}
      </div>

      {!filters.class_room ? (
        <div className="relative flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-emerald-50/30 border border-dashed border-emerald-200/70">
          <div className="w-16 h-16 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-3xl flex items-center justify-center text-3xl mb-3 shadow-inner">
            🗓
          </div>
          <p className="font-semibold text-slate-500 text-[11px]">
            Select a class to view routine
          </p>
        </div>
      ) : (
        <div className="relative overflow-hidden bg-white/70 backdrop-blur-lg rounded-2xl border border-gray-100/50 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400" />
          <table className="cute-table w-full text-[11px]"><caption className="cute-caption">📋 Examination Management</caption>
            <thead>
              <tr className="bg-gradient-to-r from-[#075985] via-[#0284C7] to-[#14B8A6] text-white">
                <th className="px-2 py-1.5 text-center font-bold text-[9px] uppercase">
                  Period
                </th>
                <th className="px-2 py-1.5 text-center font-bold text-[9px] uppercase">
                  Time
                </th>
                <th className="px-2 py-1.5 text-left font-bold text-[9px] uppercase">
                  Subject
                </th>
                <th className="px-2 py-1.5 text-left font-bold text-[9px] uppercase">
                  Teacher
                </th>
                <th className="px-2 py-1.5 text-center font-bold text-[9px] uppercase">
                  Room
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {searchFiltered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-6 text-center text-slate-400 text-[11px]"
                  >
                    No periods for {selectedDay}
                  </td>
                </tr>
              ) : (
                searchFiltered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/50">
                    <td className="px-2 py-1 text-center">
                      <span className="bg-cyan-100 text-cyan-700 px-1.5 py-0.5 rounded text-[9px] font-bold">
                        P{r.period_number}
                      </span>
                    </td>
                    <td className="px-2 py-1 text-center text-slate-500 text-[11px]">
                      {r.start_time?.substring(0, 5)} -{" "}
                      {r.end_time?.substring(0, 5)}
                    </td>
                    <td className="px-2 py-1 font-semibold text-slate-800">
                      {r.subject_name}
                    </td>
                    <td className="px-2 py-1 text-slate-500">
                      {r.teacher_name || "-"}
                    </td>
                    <td className="px-2 py-1 text-center text-slate-500">
                      {r.room_no || "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
        </>
      )}

      {/* ============ CLASS ROUTINE PRINT PREVIEW ============ */}
      {classPrintHtml && (
        <div className="fixed inset-0 z-50 flex flex-col">
          <div
            className="absolute inset-0 bg-black/45 backdrop-blur-sm"
            onClick={() => setClassPrintHtml("")}
          />
          <div className="relative bg-slate-100 rounded-t-2xl shadow-2xl w-full max-w-6xl mx-auto mt-6 mb-0 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 bg-white border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4 text-cyan-600" />
                <span className="text-[12px] font-bold text-slate-700">
                  Weekly Class Routine &middot; Print Preview
                </span>
                <span className="text-[10px] text-slate-400">
                  {classPrintCount} periods &middot; {classPrintDays.length} days
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={doClassPrint}
                  className="px-3 py-1.5 bg-gradient-to-r from-cyan-700 to-blue-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button
                  onClick={() => setClassPrintHtml("")}
                  className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4">
              <iframe
                ref={classPrintFrameRef}
                title="Class routine print preview"
                className="w-full bg-white shadow-lg rounded"
                style={{ height: "190mm" }}
                srcDoc={classPrintHtml}
              />
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            onClick={() => setShowModal(false)}
          />
          <div className="relative bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="relative bg-gradient-to-r from-emerald-600 via-teal-500 to-cyan-500 px-4 py-3 overflow-hidden">
              <div className="absolute -top-8 -right-8 w-24 h-24 bg-white/10 rounded-full blur-xl" />
              <div className="relative z-10 flex items-center justify-between">
                <h3 className="font-heading font-bold text-white text-base">
                  Add Period
                </h3>
                <button
                  onClick={() => setShowModal(false)}
                  className="text-white/70 hover:text-white hover:bg-white/20 rounded-lg p-1.5 transition-colors"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                    Day
                  </label>
                  <select
                    value={form.day || ""}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, day: e.target.value }))
                    }
                    className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
                  >
                    {DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                    Period #
                  </label>
                  <input
                    type="number"
                    value={form.period_number || ""}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        period_number: Number(e.target.value),
                      }))
                    }
                    className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
                    min={1}
                    max={10}
                  />
                </div>
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                  Subject *
                </label>
                <SearchableSelect
                  value={form.subject || 0}
                  onChange={(v) =>
                    setForm((p) => ({ ...p, subject: Number(v) }))
                  }
                  options={[
                    { value: 0, label: "Select" },
                    ...subjects.map((s: Subject) => ({
                      value: s.id,
                      label: s.name,
                    })),
                  ]}
                  className="w-full"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={form.start_time || ""}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, start_time: e.target.value }))
                    }
                    className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={form.end_time || ""}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, end_time: e.target.value }))
                    }
                    className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
                  />
                </div>
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                  Room No
                </label>
                <input
                  type="text"
                  value={form.room_no || ""}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, room_no: e.target.value }))
                  }
                  className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
                />
              </div>
              <div className="flex justify-end gap-1.5 pt-1">
                <button
                  onClick={() => setShowModal(false)}
                  className="px-3 py-1.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  className="px-3 py-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-lg text-[11px] font-bold shadow-md"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* -----------------------------------------------
   TAB 7: CAS ENTRY
   ----------------------------------------------- */
function CASTab({ filters, students: studs, exams, subjects }: any) {
  const [activities, setActivities] = useState<CASActivity[]>([]);
  const [casMarks, setCASMarks] = useState<CASMark[]>([]);
  const [loading, setLoading] = useState(false);
  const [actForm, setActForm] = useState<Partial<CASActivity>>({});
  const [showActModal, setShowActModal] = useState(false);
  const [markForm, setMarkForm] = useState<Record<string, number>>({});

  const load = useCallback(() => {
    if (!filters.exam) {
      setActivities([]);
      setCASMarks([]);
      return;
    }
    setLoading(true);
    Promise.all([
      examApi.casActivities.list({ exam: filters.exam }),
      examApi.casMarks.list({ activity__exam: filters.exam }),
    ])
      .then(([aRes, mRes]) => {
        setActivities(aRes.data.results || []);
        setCASMarks(mRes.data.results || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [filters.exam]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveActivity = async () => {
    if (!actForm.title || !actForm.subject) {
      toast.error("Fill required fields");
      return;
    }
    try {
      await examApi.casActivities.create({ ...actForm, exam: filters.exam });
      toast.success("Activity created");
      setShowActModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  const saveMarks = async () => {
    const payload = Object.entries(markForm)
      .map(([key, val]) => {
        const [activityId, studentId] = key.split("-").map(Number);
        return {
          activity: activityId,
          student: studentId,
          obtained_marks: val,
        };
      })
      .filter((p) => p.obtained_marks > 0);
    if (payload.length === 0) {
      toast.error("No marks to save");
      return;
    }
    try {
      await examApi.bulkCASMarks(payload);
      toast.success("CAS marks saved");
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-slate-800 text-[11px]">
          Continuous Assessment System (CAS)
        </h3>
        <button
          onClick={() => {
            setActForm({
              title: "",
              activity_type: "homework",
              max_marks: 100,
              weight: 1,
            });
            setShowActModal(true);
          }}
          className="px-3 py-1.5 bg-gradient-to-r from-[#0284C7] to-[#14B8A6] text-white rounded-xl text-[11px] font-bold shadow-md hover:shadow-lg"
        >
          + Add Activity
        </button>
      </div>

      {!filters.exam ? (
        <div className="relative flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-emerald-50/30 border border-dashed border-emerald-200/70">
          <div className="w-16 h-16 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-3xl flex items-center justify-center text-3xl mb-3 shadow-inner">
            🎯
          </div>
          <p className="font-semibold text-slate-500 text-[11px]">
            Select an exam to manage CAS
          </p>
        </div>
      ) : activities.length === 0 ? (
        <div className="relative flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-emerald-50/30 border border-dashed border-emerald-200/70">
          <div className="w-16 h-16 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-3xl flex items-center justify-center text-3xl mb-3 shadow-inner">
            📚
          </div>
          <p className="font-semibold text-slate-500 mb-0.5 text-[11px]">
            No CAS activities
          </p>
          <p className="text-slate-400 text-[11px]">
            Add activities to start CAS assessment
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {/* Activity Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
            {activities.map((a) => (
              <div
                key={a.id}
                className="relative bg-white/70 backdrop-blur-lg border border-gray-100/50 rounded-xl p-2 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200"
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded text-[9px] font-bold border border-amber-200">
                    {a.activity_type}
                  </span>
                  <span className="text-[9px] text-slate-400">
                    Max: {a.max_marks}
                  </span>
                </div>
                <p className="font-bold text-slate-800 text-[11px]">
                  {a.title}
                </p>
                <p className="text-[9px] text-slate-400">{a.subject_name}</p>
              </div>
            ))}
          </div>

          {/* Marks Grid */}
          <div className="relative overflow-hidden bg-white/70 backdrop-blur-lg rounded-2xl border border-gray-100/50 shadow-sm">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400" />
            <div className="px-3 py-2 border-b border-slate-100 bg-gradient-to-r from-amber-50 to-yellow-50 flex items-center justify-between">
              <h4 className="font-bold text-slate-800 text-[11px]">
                CAS Marks Entry
              </h4>
              <button
                onClick={saveMarks}
                className="px-3 py-1.5 bg-gradient-to-r from-yellow-500 to-amber-600 text-white rounded-lg text-[11px] font-bold shadow-md"
              >
                Save Marks
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-[11px]"><caption className="cute-caption">📋 Examination Management</caption>
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="px-2 py-1.5 text-left font-bold text-[9px] uppercase">
                      Student
                    </th>
                    {activities.map((a) => (
                      <th
                        key={a.id}
                        className="px-2 py-1.5 text-center font-bold text-[9px] uppercase"
                      >
                        {a.title?.substring(0, 15)}
                        <br />
                        <span className="text-slate-400">/{a.max_marks}</span>
                      </th>
                    ))}
                    <th className="px-2 py-1.5 text-center font-bold text-[9px] uppercase">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studs.map((s: Student) => {
                    let total = 0;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/50">
                        <td className="px-2 py-1 font-semibold text-slate-800">
                          {s.full_name}
                        </td>
                        {activities.map((a) => {
                          const existing = casMarks.find(
                            (m) => m.activity === a.id && m.student === s.id,
                          );
                          const key = `${a.id}-${s.id}`;
                          const val =
                            markForm[key] ?? existing?.obtained_marks ?? 0;
                          total += Number(val) || 0;
                          return (
                            <td key={a.id} className="px-2 py-1 text-center">
                              <input
                                type="number"
                                value={val || ""}
                                min={0}
                                max={a.max_marks}
                                onChange={(e) =>
                                  setMarkForm((p) => ({
                                    ...p,
                                    [key]: Number(e.target.value),
                                  }))
                                }
                                className="w-14 px-1 py-0.5 border border-slate-200 rounded text-[11px] text-center focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400 bg-slate-50/50"
                                placeholder="0"
                              />
                            </td>
                          );
                        })}
                        <td className="px-2 py-1 text-center font-bold text-slate-800">
                          {total}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {showActModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            onClick={() => setShowActModal(false)}
          />
          <div className="relative bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="relative bg-gradient-to-r from-emerald-600 via-teal-500 to-cyan-500 px-4 py-3 overflow-hidden">
              <div className="absolute -top-8 -right-8 w-24 h-24 bg-white/10 rounded-full blur-xl" />
              <div className="relative z-10 flex items-center justify-between">
                <h3 className="font-heading font-bold text-white text-base">
                  Add CAS Activity
                </h3>
                <button
                  onClick={() => setShowActModal(false)}
                  className="text-white/70 hover:text-white hover:bg-white/20 rounded-lg p-1.5 transition-colors"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                  Title *
                </label>
                <input
                  type="text"
                  value={actForm.title || ""}
                  onChange={(e) =>
                    setActForm((p) => ({ ...p, title: e.target.value }))
                  }
                  className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
                  placeholder="e.g. Chapter 3 Homework"
                />
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                  Subject *
                </label>
                <SearchableSelect
                  value={actForm.subject || 0}
                  onChange={(v) =>
                    setActForm((p) => ({ ...p, subject: Number(v) }))
                  }
                  options={[
                    { value: 0, label: "Select" },
                    ...subjects.map((s: Subject) => ({
                      value: s.id,
                      label: s.name,
                    })),
                  ]}
                  className="w-full"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                    Type
                  </label>
                  <select
                    value={actForm.activity_type || "homework"}
                    onChange={(e) =>
                      setActForm((p) => ({
                        ...p,
                        activity_type: e.target.value,
                      }))
                    }
                    className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
                  >
                    {CAS_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                    Max Marks
                  </label>
                  <input
                    type="number"
                    value={actForm.max_marks || ""}
                    onChange={(e) =>
                      setActForm((p) => ({
                        ...p,
                        max_marks: Number(e.target.value),
                      }))
                    }
                    className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                    Weight
                  </label>
                  <input
                    type="number"
                    value={actForm.weight || ""}
                    onChange={(e) =>
                      setActForm((p) => ({
                        ...p,
                        weight: Number(e.target.value),
                      }))
                    }
                    className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
                    step="0.5"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-1.5 pt-1">
                <button
                  onClick={() => setShowActModal(false)}
                  className="px-3 py-1.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveActivity}
                  className="px-3 py-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-lg text-[11px] font-bold shadow-md"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* -----------------------------------------------
   TAB 8: ACADEMIC REPORT
   ----------------------------------------------- */
function AcademicReportTab({
  filters,
  students: studs,
  exams,
  grades,
  subjects,
  sectionList,
  classRooms,
}: any) {
  const [selClass, setSelClass] = useState<number>(filters.class_room || 0);
  const [selSection, setSelSection] = useState<number>(filters.section || 0);
  const [selExam, setSelExam] = useState<number>(0);
  const [localSections, setLocalSections] = useState<SectionType[]>(
    sectionList || [],
  );
  const [report, setReport] = useState<AcademicReportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!selClass) {
      setLocalSections([]);
      return;
    }
    sections
      .list({ class_rooms: selClass })
      .then((r) => setLocalSections(r.data.results || []))
      .catch(() => {});
  }, [selClass]);

  const load = useCallback(() => {
    if (!selExam) {
      setReport(null);
      return;
    }
    if (!selClass) {
      setReport(null);
      return;
    }
    if (!selSection) {
      setReport(null);
      return;
    }
    setLoading(true);
    examApi
      .academicReport({
        exam_id: selExam,
        class_room: selClass || undefined,
        section: selSection || undefined,
        academic_year: filters.academic_year || undefined,
      })
      .then((r) => {
        setReport(r.data);
        setSelectedIndex(null);
      })
      .catch((err: any) =>
        toast.error(err?.response?.data?.detail || "Failed to load report"),
      )
      .finally(() => setLoading(false));
  }, [selExam, selClass, selSection, filters.academic_year]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async () => {
    if (!selExam) {
      toast.error("Select an exam first");
      return;
    }
    setGenerating(true);
    try {
      const r = await examApi.generateProgress(selExam, {
        class_room: selClass || undefined,
        section: selSection || undefined,
        academic_year: filters.academic_year || undefined,
      });
      toast.success(r.data.message);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed to generate");
    }
    setGenerating(false);
  };

  const handleExport = () => {
    if (!report || report.students.length === 0) {
      toast.error("No data to export");
      return;
    }
    import("xlsx")
      .then((XLSX) => {
        const wb = XLSX.utils.book_new();
        const rows: any[][] = [];
        const school = report.school;
        const subs = report.subjects;
        rows.push([school?.name || "School Name"]);
        rows.push([school?.address || ""]);
        rows.push([
          `Class: ${report.exam.class_room_name || "-"} | Exam: ${report.exam.name} (${report.exam.exam_type_name}) | Academic Year: ${report.exam.academic_year_name} | Date: ${new Date().toLocaleDateString("en-CA")}`,
        ]);
        rows.push([]);
        const header1 = ["SN", "Roll", "Student Name"];
        subs.forEach((s) => header1.push(s.name, "", "", ""));
        header1.push(
          "TOTAL",
          "PERCENT",
          "GPA",
          "GRADE",
          "STATUS",
          "RANK",
          "ATTEND %",
          "REMARKS",
        );
        rows.push(header1);
        const header2 = ["", "", ""];
        subs.forEach(() => header2.push("TH", "PR", "INT", "TOT"));
        header2.push("", "", "", "", "", "", "", "");
        rows.push(header2);
        report.students.forEach((s, idx) => {
          const rep = s.report;
          const row: any[] = [
            idx + 1,
            s.profile.roll_no || "-",
            s.profile.full_name || "-",
          ];
          subs.forEach((sub) => {
            const rw = rep.subject_rows.find((r) => r.subject_id === sub.id);
            if (!rw) {
              row.push("", "", "", "");
              return;
            }
            row.push(
              rw.theory_obtained,
              rw.practical_obtained,
              rw.internal_obtained,
              rw.total_obtained,
            );
          });
          row.push(rep.has_marks ? rep.obtained : "-");
          row.push(rep.has_marks ? rep.pct + "%" : "-");
          row.push(rep.has_marks ? rep.gpa : "-");
          row.push(rep.has_marks ? rep.grade : "-");
          row.push(rep.has_marks ? rep.status : "NO MARKS");
          row.push(rep.rank ?? "-");
          row.push(s.attendance ? s.attendance.pct + "%" : "-");
          const remarkText = s.remark
            ? [
                s.remark.academic_performance,
                s.remark.discipline,
                s.remark.final_remark,
              ]
                .filter(Boolean)
                .join(". ")
            : "";
          row.push(remarkText);
          rows.push(row);
        });
        rows.push([]);
        const t = report.totals;
        rows.push(["SUMMARY"]);
        rows.push(["Total Students", t.total]);
        rows.push(["Passed", t.passed]);
        rows.push(["Failed", t.failed]);
        rows.push(["Pass Rate", t.pass_rate + "%"]);
        rows.push(["Average GPA", t.avg_gpa]);
        rows.push([
          "Topper",
          t.topper ? `${t.topper.student_name} (${t.topper.pct}%)` : "-",
        ]);
        const ws = XLSX.utils.aoa_to_sheet(rows);
        const firstSubCol = 3;
        const summaryCol = firstSubCol + subs.length * 4;
        ws["!merges"] = [
          { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
          { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } },
          { s: { r: 0, c: 2 }, e: { r: 1, c: 2 } },
          ...subs.map((_, j) => ({
            s: { r: 0, c: firstSubCol + j * 4 },
            e: { r: 0, c: firstSubCol + j * 4 + 3 },
          })),
          ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
            s: { r: 0, c: summaryCol + i },
            e: { r: 1, c: summaryCol + i },
          })),
        ];
        ws["!cols"] = [
          { wch: 4 },
          { wch: 6 },
          { wch: 20 },
          ...subs.flatMap(() => [
            { wch: 6 },
            { wch: 6 },
            { wch: 6 },
            { wch: 6 },
          ]),
          { wch: 8 },
          { wch: 9 },
          { wch: 6 },
          { wch: 6 },
          { wch: 9 },
          { wch: 6 },
          { wch: 9 },
          { wch: 40 },
        ];
        ws["!pageSetup"] = {
          orientation: "landscape",
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
          paperSize: 8,
        };
        XLSX.utils.book_append_sheet(wb, ws, "Academic Report");
        XLSX.writeFile(
          wb,
          `academic_report_${report.exam.class_room_name || "class"}_${report.exam.name.replace(/\s+/g, "_")}_${new Date().toLocaleDateString("en-CA")}.xlsx`,
        );
        toast.success("Excel downloaded!");
      })
      .catch(() => toast.error("Failed to generate Excel"));
  };

  const selectedStudent =
    selectedIndex != null ? report?.students[selectedIndex] || null : null;

  const reportCardCss = `
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family:'Segoe UI', Arial, sans-serif; background:#eee; }
    .page { width:210mm; min-height:297mm; margin:0 auto 12px; background:#fff; position:relative; overflow:hidden; }
    .watermark { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; z-index:0; pointer-events:none; }
    .watermark img { width:260px; height:260px; object-fit:contain; opacity:0.05; }
    .watermark-text { font-size:56px; font-weight:900; color:rgba(0,0,0,0.03); letter-spacing:8px; text-transform:uppercase; }
    .content { position:relative; z-index:1; padding:10mm 12mm 8mm; }
    .top-band { height:7px; background:linear-gradient(90deg, #b8860b, #daa520, #b8860b); }
    .top-stripe { height:2.5px; background:#0d1b3e; }
    .header { display:flex; align-items:center; gap:14px; margin-bottom:8px; }
    .logo { width:70px; height:70px; border:2.5px solid #b8860b; border-radius:50%; display:flex; align-items:center; justify-content:center; background:#fff; overflow:hidden; flex-shrink:0; }
    .logo img { width:62px; height:62px; object-fit:contain; }
    .logo-text { font-size:6.5px; font-weight:700; color:#0d1b3e; text-align:center; line-height:1.3; }
    .header-center { flex:1; text-align:center; }
    .school-name { font-size:24px; font-weight:900; color:#0d1b3e; letter-spacing:2px; text-transform:uppercase; }
    .school-sub { font-size:10px; color:#555; margin-top:2px; }
    .school-contact { font-size:8.5px; color:#888; margin-top:1px; }
    .school-motto { font-size:9px; color:#b8860b; font-style:italic; margin-top:2px; font-weight:600; }
    .title-banner { text-align:center; margin:6px 0 8px; }
    .title-box { display:inline-block; border:2.5px solid #0d1b3e; padding:4px 30px; font-size:14px; font-weight:900; color:#fff; letter-spacing:4px; text-transform:uppercase; background:#0d1b3e; box-shadow:0 2px 6px rgba(13,27,62,0.2); }
    .title-sub { text-align:center; font-size:9px; font-weight:700; color:#0d1b3e; letter-spacing:1px; text-transform:uppercase; margin-top:3px; }
    .student-info { border-collapse:collapse; width:100%; border:1.5px solid #ccc; margin-bottom:6px; }
    .student-info td { padding:3px 6px; font-size:10px; border:1px solid #ddd; }
    .student-info .slabel { font-weight:700; color:#555; background:#f0f2f5; width:62px; font-size:8px; text-transform:uppercase; }
    .student-info .svalue { font-weight:600; color:#1a1a1a; }
    .student-info .sname { font-size:11.5px; font-weight:900; color:#0d1b3e; text-transform:uppercase; letter-spacing:0.4px; }
    .marks-table { border-collapse:collapse; width:100%; margin:6px 0; }
    .marks-table th { background:#0d1b3e; color:#fff; font-size:8px; font-weight:700; text-transform:uppercase; padding:5px 3px; text-align:center; border:1px solid #0d1b3e; letter-spacing:0.4px; }
    .marks-table td { padding:4px 3px; font-size:9.5px; border:1px solid #d0d0d0; text-align:center; }
    .marks-table tr:nth-child(even) td { background:#f7f8fa; }
    .marks-table .l { text-align:left; padding-left:6px; font-weight:600; }
    .marks-table .ng { color:#c0392b; font-weight:800; }
    .marks-table .ok { color:#0d1b3e; font-weight:800; }
    .marks-table .t { font-weight:800; background:#f0f2f5; }
    .marks-table .rmk { font-size:8px; color:#666; }
    .opt { font-size:7px; color:#b8860b; font-weight:700; }
    .summary { display:flex; gap:6px; margin:6px 0; }
    .sbox { flex:1; border:1.5px solid #0d1b3e; border-radius:4px; text-align:center; padding:4px 2px; background:#f8f9fc; }
    .sbox .sv { font-size:12px; font-weight:900; color:#0d1b3e; }
    .sbox .sl { font-size:7px; font-weight:700; color:#888; text-transform:uppercase; letter-spacing:0.5px; }
    .grid2 { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:6px 0; }
    .box { border:1.5px solid #ccc; border-radius:4px; padding:6px 8px; }
    .box .box-title { font-size:8px; font-weight:800; color:#0d1b3e; text-transform:uppercase; border-bottom:2px solid #b8860b; padding-bottom:3px; margin-bottom:4px; letter-spacing:0.5px; }
    .att-row { display:flex; justify-content:space-between; font-size:9.5px; padding:2px 0; border-bottom:1px dotted #eee; }
    .att-row:last-child { border-bottom:none; }
    .att-row .alabel { color:#666; }
    .att-row .aval { font-weight:700; color:#1a1a1a; }
    .gtable { width:100%; border-collapse:collapse; font-size:8.5px; }
    .gtable th { background:#f0f2f5; padding:2.5px 4px; text-align:left; font-weight:700; color:#0d1b3e; border:1px solid #ddd; font-size:7.5px; text-transform:uppercase; }
    .gtable td { padding:2.5px 4px; border:1px solid #ddd; }
    .extra-box { border:1.5px solid #ccc; border-radius:4px; padding:6px 8px; margin:6px 0; }
    .remarks-box { border:1.5px solid #ccc; border-radius:4px; padding:6px 8px; margin:6px 0; }
    .remarks-box .rlabel { font-weight:800; font-size:8.5px; color:#0d1b3e; text-transform:uppercase; letter-spacing:0.3px; }
    .remarks-box .rvalue { font-size:9.5px; color:#444; margin-top:2px; line-height:1.5; }
    .signatures { display:grid; grid-template-columns:1fr 1fr 1fr; gap:20px; text-align:center; margin:22px 0 6px; }
    .sig-block { padding-top:30px; }
    .sig-line { border-top:1.5px solid #333; }
    .sig-name { font-size:8.5px; font-weight:800; color:#0d1b3e; margin-top:4px; text-transform:uppercase; letter-spacing:0.5px; }
    .date-line { font-size:8.5px; color:#999; text-align:right; margin:4px 0 2px; }
    .footer-note { font-size:7.5px; color:#888; text-align:center; margin:4px 0 6px; padding:5px 8px; border:1px solid #e0e0e0; border-radius:3px; background:#fafafa; line-height:1.5; }
    .footer-bar { height:4px; background:linear-gradient(90deg, #b8860b, #daa520, #b8860b); }
    .lrn-box { border:1.5px solid #ccc; border-radius:4px; padding:6px 8px; margin:6px 0; }
    .lrn-table { width:100%; border-collapse:collapse; font-size:8.5px; }
    .lrn-table th { background:#0d1b3e; color:#fff; padding:3px 4px; text-align:left; border:1px solid #0d1b3e; font-size:7.5px; text-transform:uppercase; }
    .lrn-table td { padding:3px 4px; border:1px solid #ddd; vertical-align:top; }
    .lvl { font-weight:800; }
    .lvl-beginning { color:#c0392b; } .lvl-developing { color:#e67e22; } .lvl-proficient { color:#2980b9; } .lvl-advanced { color:#27ae60; }
    .cas-row { display:flex; justify-content:space-between; font-size:8.5px; padding:2px 0; border-bottom:1px dotted #eee; }
    .cas-row:last-child { border-bottom:none; }
    @media print { body { background:#fff; } .page { margin:0; box-shadow:none; } }
  `;

  const buildReportCard = (student: AcademicReportStudent) => {
    const p = student.profile;
    const rep = student.report;
    const att = student.attendance;
    const remark = student.remark;
    const extras = rep.extras || [];
    const evals = student.learning_evaluations || [];
    const cas = student.cas;
    const school = report?.school || null;
    const examInfo = report?.exam || null;
    const gradeScale = report?.grades || grades;
    const className = examInfo?.class_room_name || p.class_room_name || "";
    const examName = examInfo?.name || "";
    const examTypeName = examInfo?.exam_type_name || "";
    const academicYearName = examInfo?.academic_year_name || "";
    const sectionName =
      sectionList?.find((s: any) => s.id === selSection)?.name ||
      p.section_name ||
      "";
    const logoUrl = school?.logo
      ? school.logo.startsWith("http")
        ? school.logo
        : `${window.location.origin}${school.logo.startsWith("/") ? "" : "/"}${school.logo}`
      : "";
    const todayBs = formatBsDisplay(adToBs(getLocalDateString(new Date())));

    const gradeByPct = (pct: number) =>
      gradeScale.find(
        (g: Grade) => pct >= g.min_percentage && pct <= g.max_percentage,
      )?.name || "-";
    const rmkByGrade = (g: string) =>
      g === "A+"
        ? "Outstanding"
        : g === "A"
          ? "Excellent"
          : g === "B+"
            ? "Very Good"
            : g === "B"
              ? "Good"
              : g === "C+"
                ? "Satisfactory"
                : g === "C"
                  ? "Acceptable"
                  : g === "D"
                    ? "Basic"
                    : "";

    let idx = 0;
    const rowsHtml = rep.subject_rows
      .map((rw) => {
        idx++;
        const ng = rw.status === "NG";
        const theoryPass =
          rw.theory_full === 0 || rw.theory_obtained >= rw.theory_pass_marks;
        const practicalPass =
          rw.practical_full === 0 ||
          rw.practical_obtained >= rw.practical_pass_marks;
        const tPct =
          rw.theory_full > 0 ? (rw.theory_obtained / rw.theory_full) * 100 : 0;
        const pPct =
          rw.practical_full > 0
            ? (rw.practical_obtained / rw.practical_full) * 100
            : 0;
        const tGrade = !theoryPass ? "NG" : gradeByPct(tPct);
        const pGrade =
          rw.practical_full > 0 && !practicalPass
            ? "NG"
            : rw.practical_full > 0
              ? gradeByPct(pPct)
              : "-";
        const thF =
          rw.theory_full > 0 ? `${rw.theory_obtained}/${rw.theory_full}` : "-";
        const prF =
          rw.practical_full > 0
            ? `${rw.practical_obtained}/${rw.practical_full}`
            : "-";
        return `<tr>
        <td>${idx}</td>
        <td class="l">${rw.subject_name}${rw.is_optional ? ' <span class="opt">(OPTIONAL)</span>' : ""}</td>
        <td>${rw.credit_hours ?? "-"}</td>
        <td>${thF}</td>
        <td class="${!theoryPass ? "ng" : "ok"}">${tGrade}</td>
        <td>${prF}</td>
        <td class="${rw.practical_full > 0 && !practicalPass ? "ng" : "ok"}">${pGrade}</td>
        <td>${rw.internal_obtained > 0 ? rw.internal_obtained : "-"}</td>
        <td class="t">${rw.total_obtained}</td>
        <td class="${ng ? "ng" : "ok"}">${rw.grade}</td>
        <td>${rw.grade_point ?? "-"}</td>
        <td class="rmk">${ng ? "Non Graded" : rmkByGrade(rw.grade)}</td>
      </tr>`;
      })
      .join("");

    const remarkText = remark
      ? [
          remark.academic_performance,
          remark.discipline,
          remark.behaviour,
          remark.leadership,
          remark.creativity,
          remark.communication,
          remark.homework,
          remark.participation,
          remark.attendance_comment,
          remark.final_remark,
        ]
          .filter(Boolean)
          .join(". ") || "No detailed remarks."
      : "No remarks.";

    const gradeRows = gradeScale
      .map(
        (g: Grade) =>
          `<tr><td>${g.min_percentage}% - ${g.max_percentage}%</td><td><b>${g.name}</b></td><td>${Number(g.grade_point).toFixed(1)}</td><td>${g.description || ""}</td></tr>`,
      )
      .join("");

    const extrasRows =
      extras.length > 0
        ? extras
            .map(
              (e) =>
                `<div class="att-row"><span class="alabel">${e.subject_name}${e.include_in_gpa ? "" : ' <span class="opt">(Not in GPA)</span>'}</span><span class="aval">${e.grade || "-"}${e.grade_point != null ? ` / GP ${Number(e.grade_point).toFixed(1)}` : ""}</span></div>`,
            )
            .join("")
        : '<div style="font-size:8.5px;color:#999;padding:2px 0">-</div>';

    const casMap = (cas.marks_by_student || {})[String(p.id)] || {};
    const casRows =
      cas.activities.length > 0
        ? cas.activities
            .map(
              (a) =>
                `<div class="cas-row"><span class="alabel">${a.subject_name} - ${a.title} <span class="opt">(${a.activity_type})</span></span><span class="aval">${casMap[String(a.subject)] ?? "-"} / ${a.max_marks}</span></div>`,
            )
            .join("")
        : '<div style="font-size:8.5px;color:#999;padding:2px 0">-</div>';

    const lvlLabel: Record<string, string> = {
      beginning: "Beginning",
      developing: "Developing",
      proficient: "Proficient",
      advanced: "Advanced",
    };
    const lrnRows =
      evals.length > 0
        ? evals
            .map(
              (ev) =>
                `<tr><td>${ev.subject_name}</td><td>${ev.competency}</td><td class="lvl lvl-${ev.achievement_level}">${lvlLabel[ev.achievement_level] || ev.achievement_level}</td><td>${ev.teacher_observation || ""}</td></tr>`,
            )
            .join("")
        : "";

    return `<div class="page">
      <div class="watermark">${logoUrl ? `<img src="${logoUrl}" />` : '<span class="watermark-text">REPORT CARD</span>'}</div>
      <div class="top-band"></div><div class="top-stripe"></div>
      <div class="content">
        <div class="header">
          <div class="logo">${logoUrl ? `<img src="${logoUrl}" />` : '<div class="logo-text">SCHOOL<br/>LOGO</div>'}</div>
          <div class="header-center">
            <div class="school-name">${school?.name || "Little Angel School"}</div>
            <div class="school-sub">${school?.address || ""}</div>
            <div class="school-contact">Phone: ${school?.phone || "-"} | Email: ${school?.email || "-"} | ${school?.website || ""}</div>
            <div class="school-motto">"${school?.motto || "Inspiring Minds, Shaping Futures."}"</div>
          </div>
        </div>

        <div class="title-banner">
          <div class="title-box">PROGRESS REPORT CARD</div>
          <div class="title-sub">${examName} ${examTypeName ? `(${examTypeName})` : ""} ${academicYearName ? `&nbsp;|&nbsp; Academic Year: ${academicYearName}` : ""}</div>
        </div>

        <table class="cute-table student-info">
          <tr>
            <td class="slabel">Student Name</td><td class="svalue sname" colspan="3">${p.full_name || "-"}</td>
            <td class="slabel">Roll No.</td><td class="svalue">${p.roll_no ?? "-"}</td>
          </tr>
          <tr>
            <td class="slabel">Nepali Name</td><td class="svalue">${p.nepali_name || "-"}</td>
            <td class="slabel">Class</td><td class="svalue">${className}</td>
            <td class="slabel">Section</td><td class="svalue">${sectionName || "All"}</td>
          </tr>
          <tr>
            <td class="slabel">Admission No.</td><td class="svalue">${p.admission_no || "-"}</td>
            <td class="slabel">Reg. No.</td><td class="svalue">${p.registration_no || "-"}</td>
            <td class="slabel">EMIS Code</td><td class="svalue">${p.emis_code || "-"}</td>
          </tr>
          <tr>
            <td class="slabel">D.O.B. (BS)</td><td class="svalue">${formatBsDisplay(p.date_of_birth_bs || "")}</td>
            <td class="slabel">D.O.B. (AD)</td><td class="svalue">${p.date_of_birth || "-"}</td>
            <td class="slabel">Gender</td><td class="svalue">${p.gender || "-"}</td>
          </tr>
          <tr>
            <td class="slabel">Father's Name</td><td class="svalue">${p.father_name || "-"}</td>
            <td class="slabel">Occupation</td><td class="svalue">${p.father_occupation || "-"}</td>
            <td class="slabel">Phone</td><td class="svalue">${p.father_phone || "-"}</td>
          </tr>
          <tr>
            <td class="slabel">Mother's Name</td><td class="svalue">${p.mother_name || "-"}</td>
            <td class="slabel">Occupation</td><td class="svalue">${p.mother_occupation || "-"}</td>
            <td class="slabel">Phone</td><td class="svalue">${p.mother_phone || "-"}</td>
          </tr>
          <tr>
            <td class="slabel">Guardian</td><td class="svalue">${p.guardian_name || "-"}</td>
            <td class="slabel">Relation</td><td class="svalue">${p.guardian_relation || "-"}</td>
            <td class="slabel">Phone</td><td class="svalue">${p.guardian_phone || "-"}</td>
          </tr>
          <tr>
            <td class="slabel">Address</td><td class="svalue" colspan="5">${[p.address, p.perm_district, p.perm_municipality, p.perm_ward_no ? `Ward-${p.perm_ward_no}` : ""].filter(Boolean).join(", ") || "-"}</td>
          </tr>
          <tr>
            <td class="slabel">Exam</td><td class="svalue">${examName}</td>
            <td class="slabel">Exam Type</td><td class="svalue">${examTypeName || "-"}</td>
            <td class="slabel">Batch/Group</td><td class="svalue">${[p.batch_name, p.group_name].filter(Boolean).join(" / ") || "-"}</td>
          </tr>
        </table>

        <table class="cute-table marks-table">
          <thead><tr>
            <th style="width:22px">S.N.</th>
            <th style="text-align:left;padding-left:6px">SUBJECTS</th>
            <th style="width:26px">CH</th>
            <th>TH. OBT<br/>TH. FULL</th>
            <th style="width:30px">TH.<br/>GL</th>
            <th>PR. OBT<br/>PR. FULL</th>
            <th style="width:30px">PR.<br/>GL</th>
            <th style="width:34px">INT.<br/>(CAS)</th>
            <th style="width:30px">TOTAL</th>
            <th style="width:30px">FINAL<br/>GL</th>
            <th style="width:24px">GP</th>
            <th style="width:60px">REMARKS</th>
          </tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div class="summary">
          <div class="sbox"><div class="sv">${rep.has_marks ? rep.obtained + " / " + rep.full : "-"}</div><div class="sl">Total Marks</div></div>
          <div class="sbox"><div class="sv">${rep.has_marks ? rep.pct.toFixed(1) + "%" : "-"}</div><div class="sl">Percentage</div></div>
          <div class="sbox"><div class="sv">${rep.has_marks ? rep.gpa.toFixed(2) : "-"}</div><div class="sl">GPA</div></div>
          <div class="sbox"><div class="sv">${rep.has_marks ? rep.grade : "-"}</div><div class="sl">Grade</div></div>
          <div class="sbox"><div class="sv">${rep.rank ? "#" + rep.rank : "-"}</div><div class="sl">Rank</div></div>
        </div>

        <div class="grid2">
          <div class="box">
            <div class="box-title">ATTENDANCE</div>
            <div class="att-row"><span class="alabel">School Days</span><span class="aval">${att ? att.total_days : "-"}</span></div>
            <div class="att-row"><span class="alabel">Days Present</span><span class="aval">${att ? att.present_days : "-"}</span></div>
            <div class="att-row"><span class="alabel">Days Absent</span><span class="aval">${att ? att.absent_days : "-"}</span></div>
            <div class="att-row"><span class="alabel">Attendance %</span><span class="aval">${att && att.total_days > 0 ? att.pct + "%" : "-"}</span></div>
          </div>
          <div class="box">
            <div class="box-title">GRADING SYSTEM</div>
            <table class="cute-table gtable">
              <thead><tr><th>Percentage</th><th>Grade</th><th>GP</th><th>Description</th></tr></thead>
              <tbody>${gradeRows}</tbody>
            </table>
          </div>
        </div>

        <div class="extra-box">
          <div class="box-title">EXTRA / OPTIONAL SUBJECTS</div>
          ${extrasRows}
        </div>

        <div class="lrn-box">
          <div class="box-title">LEARNING ACHIEVEMENT (COMPETENCY-BASED)</div>
          ${evals.length > 0 ? `<table class="cute-table lrn-table"><thead><tr><th style="width:70px">Subject</th><th>Competency</th><th style="width:76px">Level</th><th>Teacher Observation</th></tr></thead><tbody>${lrnRows}</tbody></table>` : '<div style="font-size:8.5px;color:#999;padding:2px 0">-</div>'}
        </div>

        <div class="extra-box">
          <div class="box-title">CAS / INTERNAL ASSESSMENT ACTIVITIES</div>
          ${casRows}
        </div>

        <div class="remarks-box">
          <span class="rlabel">Remarks: </span><span class="rvalue">${remarkText}</span>
        </div>

        <div class="date-line">Issue Date: ${todayBs}</div>
        <div class="signatures">
          <div class="sig-block"><div class="sig-line"></div><div class="sig-name">CLASS TEACHER</div></div>
          ${buildSignatureHtml(school, "vice_principal", "CLASS GUARDIAN", { lineHeight: 0, nameStyle: "margin-top:4px;", imgHeight: 30 })}
          ${buildSignatureHtml(school, "principal", "PRINCIPAL", { lineHeight: 0, nameStyle: "margin-top:4px;", imgHeight: 30 })}
        </div>
        <div class="footer-note"><b>NOTE:</b> One credit hour equals 32 working hours. Grading follows the school's letter grade system with grade points (GP). <b>NG</b> = Non Graded (failed in a subject). <b>INT (CAS)</b> shows internal/continuous assessment marks. GPA is the credit-weighted average of subject grade points.</div>
      </div>
      <div class="footer-bar"></div>
    </div>`;
  };

  const printCards = (list: AcademicReportStudent[]) => {
    if (list.length === 0) return;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>Academic Report${report?.exam.name ? " - " + report.exam.name : ""}</title><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}
${reportCardCss}</style></head><body>${list.map(buildReportCard).join('<div style="page-break-after: always;"></div>')}</body></html>`;
    const w = window.open("", "_blank");
    if (w) {
      w.document.write(html);
      w.document.close();
      setTimeout(() => {
        w.focus();
        w.print();
      }, 500);
    }
  };

  const handlePrintAll = () => {
    if (!report || report.students.length === 0) {
      toast.error("No report data to print");
      return;
    }
    printCards(report.students);
  };

  const statCard = (
    label: string,
    value: string,
    extra?: string,
    icon = "",
  ) => (
    <div className="bg-white border border-slate-200 rounded-xl p-2.5 shadow-sm flex items-center gap-2.5">
      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-500 to-emerald-600 text-white flex items-center justify-center text-[13px] shrink-0">
        {icon}
      </div>
      <div>
        <p className="text-[9px] text-slate-400 font-bold uppercase">{label}</p>
        <p className="font-bold text-slate-800 text-[12px] leading-tight">
          {value}
        </p>
        {extra && <p className="text-[8.5px] text-slate-400">{extra}</p>}
      </div>
    </div>
  );

  return (
    <div className="space-y-2">
      {/* Filter bar */}
      <div className="relative overflow-hidden bg-white/70 backdrop-blur-lg rounded-2xl border border-gray-100/50 shadow-sm px-3 py-2">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400" />
        <div className="grid grid-cols-3 gap-1.5">
          <div>
            <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
              Class *
            </label>
            <select
              value={selClass || ""}
              onChange={(e) => {
                setSelClass(Number(e.target.value));
                setSelSection(0);
              }}
              className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
            >
              <option value={0}>Select Class</option>
              {(classRooms || []).map((c: ClassRoom) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
              Section *
            </label>
            <select
              value={selSection || ""}
              onChange={(e) => setSelSection(Number(e.target.value))}
              className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
            >
              <option value={0}>Select Section</option>
              {localSections.map((s: SectionType) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
              Exam Type *
            </label>
            <select
              value={selExam || ""}
              onChange={(e) => setSelExam(Number(e.target.value))}
              className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
            >
              <option value={0}>Select Exam Type</option>
              {exams.map((e: Exam) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                  {e.class_room_name
                    ? ` (${e.class_room_name})`
                    : " (All classes)"}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-1.5">
        <h3 className="font-bold text-slate-800 text-[11px]">
          Academic Report
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleExport}
            disabled={!report || report.students.length === 0 || loading}
            className="px-3 py-1.5 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-bold shadow-sm hover:bg-slate-50 disabled:opacity-50"
          >
            ⬇ Excel Export
          </button>
          <button
            onClick={handlePrintAll}
            disabled={!report || report.students.length === 0}
            className="px-3 py-1.5 bg-gradient-to-r from-sky-500 to-[#075985] text-white rounded-lg text-[11px] font-bold shadow-md hover:shadow-lg disabled:opacity-50"
          >
            🖨 Print All ({report?.students.length || 0})
          </button>
          <button
            onClick={handleGenerate}
            disabled={generating || !selExam}
            className="px-3 py-1.5 bg-gradient-to-r from-teal-500 to-emerald-600 text-white rounded-lg text-[11px] font-bold shadow-md hover:shadow-lg disabled:opacity-50"
          >
            {generating ? "Generating..." : "⚡ Generate Progress"}
          </button>
        </div>
      </div>

      {report && !report.exam.is_published && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-center gap-2">
          <span className="text-base">⚠️</span>
          <p className="text-[11px] font-semibold text-amber-700">
            This exam is <b>not published</b> yet. Results shown are provisional
            and not finalized.
          </p>
        </div>
      )}

      {!selExam ? (
        <div className="relative flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-emerald-50/30 border border-dashed border-emerald-200/70">
          <div className="w-16 h-16 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-3xl flex items-center justify-center text-3xl mb-3 shadow-inner">
            📄
          </div>
          <p className="font-semibold text-slate-500 text-[11px]">
            Select an exam to view the academic report
          </p>
        </div>
      ) : !selClass ? (
        <div className="relative flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-emerald-50/30 border border-dashed border-emerald-200/70">
          <div className="w-16 h-16 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-3xl flex items-center justify-center text-3xl mb-3 shadow-inner">
            👥
          </div>
          <p className="font-semibold text-slate-500 text-[11px]">
            Please select a class from the dropdown above to view the academic
            report
          </p>
        </div>
      ) : !selSection ? (
        <div className="relative flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-emerald-50/30 border border-dashed border-emerald-200/70">
          <div className="w-16 h-16 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-3xl flex items-center justify-center text-3xl mb-3 shadow-inner">
            👥
          </div>
          <p className="font-semibold text-slate-500 text-[11px]">
            Please select a section from the dropdown above to view the academic
            report
          </p>
        </div>
      ) : loading ? (
        <div className="text-center py-6">
          <div className="w-8 h-8 border-3 border-teal-200 border-t-teal-600 rounded-full animate-spin mx-auto" />
        </div>
      ) : !report || report.students.length === 0 ? (
        <div className="relative flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-emerald-50/30 border border-dashed border-emerald-200/70">
          <div className="w-16 h-16 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-3xl flex items-center justify-center text-3xl mb-3 shadow-inner">
            📋
          </div>
          <p className="font-semibold text-slate-500 mb-0.5 text-[11px]">
            No students found for this selection
          </p>
          <p className="text-slate-400 text-[11px]">
            Make sure marks/attendance/CAS are entered, then click "Generate
            Progress"
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
            {statCard(
              "Total Students",
              String(report.totals.total),
              "in report",
              "👥",
            )}
            {statCard(
              "Passed",
              String(report.totals.passed),
              `${report.totals.pass_rate}% pass rate`,
              "✅",
            )}
            {statCard(
              "Failed",
              String(report.totals.failed),
              report.totals.failed === 0
                ? "No failures 🎉"
                : `${report.totals.failed} students`,
              "❌",
            )}
            {statCard(
              "Average GPA",
              report.totals.avg_gpa.toFixed(2),
              "class average",
              "🎓",
            )}
            {statCard(
              "Topper",
              report.totals.topper?.student_name || "-",
              report.totals.topper ? `${report.totals.topper.pct}%` : "",
              "🏆",
            )}
            {statCard(
              "Exam",
              report.exam.name || "-",
              report.exam.exam_type_name || "",
              "📝",
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
            {report.students.map((student, i) => {
              const p = student.profile;
              const rep = student.report;
              const initials = (p.full_name || "?")
                .split(" ")
                .map((x: string) => x[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();
              const pass = rep.status === "PASS";
              return (
                <div
                  key={p.id}
                  className="bg-white/70 backdrop-blur-lg border border-gray-100/50 rounded-xl shadow-sm overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 group"
                >
                  <div className="px-3 py-2 bg-gradient-to-r from-teal-500 via-emerald-500 to-green-500 flex items-center justify-between relative">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-full bg-white/20 backdrop-blur flex items-center justify-center text-white font-black text-[12px]">
                        {initials}
                      </div>
                      <div>
                        <p className="font-bold text-white text-[11px] leading-tight">
                          {p.full_name}
                        </p>
                        <p className="text-[8.5px] text-teal-50">
                          {p.roll_no ? `Roll: ${p.roll_no}` : ""} | Rank:{" "}
                          {rep.rank ? "#" + rep.rank : "-"}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold shadow ${pass ? "bg-white/20 text-white" : rep.status === "NG" ? "bg-red-500/80 text-white" : "bg-slate-400/80 text-white"}`}
                    >
                      {rep.has_marks ? rep.grade : "NR"}
                    </span>
                  </div>
                  <div className="p-2.5 space-y-1.5">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-slate-500">Total Marks</span>
                      <span className="font-bold text-slate-800">
                        {rep.has_marks ? `${rep.obtained} / ${rep.full}` : "-"}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-1.5">
                      <div
                        className={`h-1.5 rounded-full transition-all ${pass ? "bg-gradient-to-r from-teal-500 to-emerald-500" : "bg-gradient-to-r from-red-400 to-rose-500"}`}
                        style={{ width: `${Math.min(rep.pct || 0, 100)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px]">
                      <span className="text-slate-500">Percentage</span>
                      <span className="font-bold text-slate-800">
                        {rep.has_marks ? rep.pct + "%" : "-"}
                      </span>
                    </div>
                    <div className="flex justify-between text-[10px]">
                      <span className="text-slate-500">GPA</span>
                      <span className="font-bold text-slate-800">
                        {rep.has_marks ? rep.gpa : "-"}
                      </span>
                    </div>
                    {rep.failed_subjects.length > 0 ? (
                      <div className="text-[8.5px] text-red-500 bg-red-50 border border-red-100 rounded px-1.5 py-0.5">
                        NG: {rep.failed_subjects.join(", ")}
                      </div>
                    ) : rep.status === "NO_MARKS" ? (
                      <div className="text-[8.5px] text-slate-500 bg-slate-50 border border-slate-100 rounded px-1.5 py-0.5">
                        No marks entered
                      </div>
                    ) : (
                      <div className="text-[8.5px] text-emerald-600 bg-emerald-50 border border-emerald-100 rounded px-1.5 py-0.5">
                        ✓ All subjects passed
                      </div>
                    )}
                    <div className="flex gap-1.5 pt-0.5">
                      <button
                        onClick={() => setSelectedIndex(i)}
                        className="flex-1 px-2 py-1.5 bg-gradient-to-r from-sky-500 to-[#075985] text-white rounded-lg text-[10px] font-bold shadow-sm hover:shadow"
                      >
                        👁 View
                      </button>
                      <button
                        onClick={() => printCards([student])}
                        className="flex-1 px-2 py-1.5 bg-white border border-slate-200 text-slate-600 rounded-lg text-[10px] font-bold shadow-sm hover:bg-slate-50"
                      >
                        🖨 Print
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            onClick={() => setSelectedIndex(null)}
          />
          <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-slate-800 text-[12px]">
                Report Card Preview - {selectedStudent.profile.full_name}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => printCards([selectedStudent])}
                  className="px-3 py-1.5 bg-gradient-to-r from-sky-500 to-[#075985] text-white rounded-lg text-[11px] font-bold shadow-md"
                >
                  🖨 Print
                </button>
                <button
                  onClick={() => setSelectedIndex(null)}
                  className="px-3 py-1.5 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-bold shadow-sm hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
            <iframe
              title="academic-report-preview"
              className="w-full flex-1 border-0 bg-white"
              srcDoc={`<!DOCTYPE html><html><head><meta charset="utf-8" /><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}
${reportCardCss}</style></head><body>${buildReportCard(selectedStudent)}</body></html>`}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/* -----------------------------------------------
   TAB 9: ANALYSIS
   ----------------------------------------------- */
function AnalysisTab({ filters, exams, subjects, grades }: any) {
  const [progressCards, setProgressCards] = useState<ProgressCard[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!filters.exam) {
      setProgressCards([]);
      return;
    }
    setLoading(true);
    examApi
      .progressCards({ exam: filters.exam })
      .then((r) => setProgressCards(r.data.results || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [filters.exam]);

  const stats = useMemo(() => {
    if (progressCards.length === 0) return null;
    const total = progressCards.length;
    // Pass = no NG grade (all subjects passed)
    const pass = progressCards.filter(
      (pc) => pc.grade && pc.grade !== "NG",
    ).length;
    const fail = total - pass;
    const passRate = total > 0 ? ((pass / total) * 100).toFixed(1) : "0";
    const percentages = progressCards
      .map((pc) => pc.percentage || 0)
      .sort((a, b) => a - b);
    const avg = percentages.reduce((s, v) => s + v, 0) / total;
    const median = percentages[Math.floor(total / 2)];
    const highest = percentages[percentages.length - 1];
    const lowest = percentages[0];
    const gradeDistribution: Record<string, number> = {};
    progressCards.forEach((pc) => {
      if (pc.grade)
        gradeDistribution[pc.grade] = (gradeDistribution[pc.grade] || 0) + 1;
    });
    const top10 = progressCards
      .filter((pc) => pc.rank && pc.rank <= 10)
      .sort((a, b) => (a.rank || 0) - (b.rank || 0));
    const bottom10 = progressCards
      .filter((pc) => pc.rank && pc.rank > total - 10)
      .sort((a, b) => (a.rank || 0) - (b.rank || 0));
    return {
      total,
      pass,
      fail,
      passRate,
      avg: avg.toFixed(1),
      median,
      highest,
      lowest,
      gradeDistribution,
      top10,
      bottom10,
    };
  }, [progressCards]);

  if (!filters.exam)
    return (
      <div className="relative flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-emerald-50/30 border border-dashed border-emerald-200/70">
        <div className="w-16 h-16 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-3xl flex items-center justify-center text-3xl mb-3 shadow-inner">
          📊
        </div>
        <p className="font-semibold text-slate-500 text-[11px]">
          Select an exam to view analysis
        </p>
      </div>
    );

  if (loading)
    return (
      <div className="text-center py-6">
        <div className="w-8 h-8 border-3 border-red-200 border-t-red-600 rounded-full animate-spin mx-auto" />
      </div>
    );

  if (!stats)
    return (
      <div className="relative flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-emerald-50/30 border border-dashed border-emerald-200/70">
        <div className="w-16 h-16 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-3xl flex items-center justify-center text-3xl mb-3 shadow-inner">
          📊
        </div>
        <p className="font-semibold text-slate-500 text-[11px]">
          No data to analyze. Generate report cards first.
        </p>
      </div>
    );

  return (
    <div className="space-y-2">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        <div className="bg-white border border-slate-200 rounded-xl p-2 text-center">
          <p className="text-lg font-bold text-slate-800">{stats.total}</p>
          <p className="text-[9px] text-slate-400 font-bold uppercase">
            Total Students
          </p>
        </div>
        <div className="bg-white border border-emerald-200 rounded-xl p-2 text-center">
          <p className="text-lg font-bold text-emerald-600">
            {stats.passRate}%
          </p>
          <p className="text-[9px] text-emerald-400 font-bold uppercase">
            Pass Rate
          </p>
        </div>
        <div className="bg-white border border-amber-200 rounded-xl p-2 text-center">
          <p className="text-lg font-bold text-amber-600">{stats.avg}%</p>
          <p className="text-[9px] text-amber-400 font-bold uppercase">
            Average
          </p>
        </div>
        <div className="bg-white border border-sky-200 rounded-xl p-2 text-center">
          <p className="text-lg font-bold text-[#0284C7]">{stats.median}%</p>
          <p className="text-[9px] text-blue-400 font-bold uppercase">Median</p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        <div className="bg-white border border-slate-200 rounded-xl p-2 text-center">
          <p className="text-sm font-bold text-emerald-600">{stats.highest}%</p>
          <p className="text-[9px] text-slate-400 font-bold uppercase">
            Highest
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-2 text-center">
          <p className="text-sm font-bold text-red-600">{stats.lowest}%</p>
          <p className="text-[9px] text-slate-400 font-bold uppercase">
            Lowest
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-2 text-center">
          <p className="text-sm font-bold text-emerald-600">{stats.pass}</p>
          <p className="text-[9px] text-slate-400 font-bold uppercase">
            Passed
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-2 text-center">
          <p className="text-sm font-bold text-red-600">{stats.fail}</p>
          <p className="text-[9px] text-slate-400 font-bold uppercase">
            Failed
          </p>
        </div>
      </div>

      {/* Grade Distribution */}
      <div className="relative overflow-hidden bg-white/70 backdrop-blur-lg rounded-xl border border-gray-100/50 p-3">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400" />
        <h4 className="font-bold text-slate-800 text-[11px] mb-2">
          Grade Distribution
        </h4>
        <div className="space-y-1">
          {Object.entries(stats.gradeDistribution)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([grade, count]) => {
              const pct = stats.total > 0 ? (count / stats.total) * 100 : 0;
              return (
                <div key={grade} className="flex items-center gap-1.5">
                  <span
                    className={`w-8 text-center px-1.5 py-0.5 rounded text-[9px] font-bold ${getGradeBadge(grade)}`}
                  >
                    {grade}
                  </span>
                  <div className="flex-1 bg-slate-100 rounded-full h-3 overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-[#0284C7] to-[#14B8A6] h-3 rounded-full flex items-center justify-end pr-1 transition-all"
                      style={{ width: `${Math.max(pct, 5)}%` }}
                    >
                      <span className="text-[9px] font-bold text-white">
                        {count}
                      </span>
                    </div>
                  </div>
                  <span className="text-[9px] text-slate-400 w-10 text-right">
                    {pct.toFixed(1)}%
                  </span>
                </div>
              );
            })}
        </div>
      </div>

      {/* Top 10 */}
      {stats.top10.length > 0 && (
        <div className="relative overflow-hidden bg-white/70 backdrop-blur-lg rounded-xl border border-gray-100/50 p-3">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400" />
          <h4 className="font-bold text-slate-800 text-[11px] mb-1.5">
            Top 10 Students
          </h4>
          <div className="space-y-1">
            {stats.top10.map((pc, i) => (
              <div
                key={pc.id}
                className="flex items-center gap-1.5 px-2 py-1 bg-gradient-to-r from-amber-50 to-yellow-50 rounded-lg border border-amber-100"
              >
                <span className="bg-gradient-to-r from-amber-400 to-yellow-500 text-white w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold">
                  {pc.rank}
                </span>
                <span className="font-semibold text-slate-800 text-[11px] flex-1">
                  {pc.student_name}
                </span>
                <span className="text-[11px] font-bold text-slate-600">
                  {pc.percentage}%
                </span>
                {pc.grade && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${getGradeBadge(pc.grade)}`}
                  >
                    {pc.grade}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* -----------------------------------------------
   TAB 10: LEARNING ACHIEVEMENT
   ----------------------------------------------- */
function LearningAchievementTab({
  filters,
  students: studs,
  exams,
  subjects,
}: any) {
  const [evaluations, setEvaluations] = useState<LearningEvaluation[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState<Partial<LearningEvaluation>>({});
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);

  const load = useCallback(() => {
    if (!filters.exam) {
      setEvaluations([]);
      return;
    }
    setLoading(true);
    examApi.learningEvaluations
      .list({ exam: filters.exam })
      .then((r) => setEvaluations(r.data.results || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [filters.exam]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async () => {
    if (!form.student || !form.subject || !form.competency?.trim()) {
      toast.error("Fill required fields");
      return;
    }
    try {
      if (editing) await examApi.learningEvaluations.update(editing, form);
      else
        await examApi.learningEvaluations.create({
          ...form,
          exam: filters.exam,
        });
      toast.success(editing ? "Updated" : "Created");
      setShowModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Failed");
    }
  };

  const levelColors: Record<string, string> = {
    beginning: "bg-red-100 text-red-700",
    developing: "bg-amber-100 text-amber-700",
    proficient: "bg-sky-100 text-[#075985]",
    advanced: "bg-emerald-100 text-emerald-700",
  };

  const levelCounts = useMemo(() => {
    const counts: Record<string, number> = {
      beginning: 0,
      developing: 0,
      proficient: 0,
      advanced: 0,
    };
    evaluations.forEach((e) => {
      if (counts[e.achievement_level] !== undefined)
        counts[e.achievement_level]++;
    });
    return counts;
  }, [evaluations]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-slate-800 text-[11px]">
          Competency-Based Learning Achievement
        </h3>
        <button
          onClick={() => {
            setEditing(null);
            setForm({
              subject: 0,
              competency: "",
              learning_indicator: "",
              achievement_level: "developing",
            });
            setShowModal(true);
          }}
          className="px-3 py-1.5 bg-gradient-to-r from-[#0284C7] to-[#14B8A6] text-white rounded-xl text-[11px] font-bold shadow-md hover:shadow-lg"
        >
          + Add Evaluation
        </button>
      </div>

      {filters.exam && evaluations.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {(["beginning", "developing", "proficient", "advanced"] as const).map(
            (level) => (
              <div
                key={level}
                className={`rounded-xl p-2 text-center border ${levelColors[level].replace("text-", "border-").replace("bg-", "border-")}`}
              >
                <p className="text-lg font-bold">{levelCounts[level]}</p>
                <p className="text-[9px] font-bold uppercase">{level}</p>
              </div>
            ),
          )}
        </div>
      )}

      {!filters.exam ? (
        <div className="relative flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-emerald-50/30 border border-dashed border-emerald-200/70">
          <div className="w-16 h-16 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-3xl flex items-center justify-center text-3xl mb-3 shadow-inner">
            🎓
          </div>
          <p className="font-semibold text-slate-500 text-[11px]">
            Select an exam to view learning achievements
          </p>
        </div>
      ) : evaluations.length === 0 ? (
        <div className="relative flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-emerald-50/30 border border-dashed border-emerald-200/70">
          <div className="w-16 h-16 bg-gradient-to-br from-emerald-100 to-teal-100 rounded-3xl flex items-center justify-center text-3xl mb-3 shadow-inner">
            📝
          </div>
          <p className="font-semibold text-slate-500 mb-0.5 text-[11px]">
            No evaluations yet
          </p>
          <p className="text-slate-400 text-[11px]">
            Add learning evaluations to track student competency
          </p>
        </div>
      ) : (
        <div className="relative overflow-hidden bg-white/70 backdrop-blur-lg rounded-2xl border border-gray-100/50 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400" />
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-[11px]"><caption className="cute-caption">📋 Examination Management</caption>
              <thead>
                <tr className="bg-gradient-to-r from-[#075985] via-[#0284C7] to-[#14B8A6] text-white">
                  <th className="px-2 py-1.5 text-left font-bold text-[9px] uppercase">
                    Student
                  </th>
                  <th className="px-2 py-1.5 text-left font-bold text-[9px] uppercase">
                    Subject
                  </th>
                  <th className="px-2 py-1.5 text-left font-bold text-[9px] uppercase">
                    Competency
                  </th>
                  <th className="px-2 py-1.5 text-center font-bold text-[9px] uppercase">
                    Level
                  </th>
                  <th className="px-2 py-1.5 text-left font-bold text-[9px] uppercase">
                    Teacher Observation
                  </th>
                  <th className="px-2 py-1.5 text-center font-bold text-[9px] uppercase">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {evaluations.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/50">
                    <td className="px-2 py-1 font-semibold text-slate-800">
                      {e.student_name}
                    </td>
                    <td className="px-2 py-1 text-slate-500">
                      {e.subject_name}
                    </td>
                    <td className="px-2 py-1 font-medium text-slate-700">
                      {e.competency}
                    </td>
                    <td className="px-2 py-1 text-center">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${levelColors[e.achievement_level] || ""}`}
                      >
                        {e.achievement_level}
                      </span>
                    </td>
                    <td className="px-2 py-1 text-slate-500 max-w-[200px] truncate">
                      {e.teacher_observation || "-"}
                    </td>
                    <td className="px-2 py-1 text-center">
                      <button
                        onClick={() => {
                          setEditing(e.id);
                          setForm({ ...e });
                          setShowModal(true);
                        }}
                        className="text-[#0284C7] hover:text-blue-800 text-[11px] font-bold"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            onClick={() => setShowModal(false)}
          />
          <div className="relative bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden max-h-[90vh] overflow-y-auto">
            <div className="relative bg-gradient-to-r from-emerald-600 via-teal-500 to-cyan-500 px-4 py-3 overflow-hidden">
              <div className="absolute -top-8 -right-8 w-24 h-24 bg-white/10 rounded-full blur-xl" />
              <div className="relative z-10 flex items-center justify-between">
                <h3 className="font-heading font-bold text-white text-base">
                  {editing ? "Edit" : "Add"} Learning Evaluation
                </h3>
                <button
                  onClick={() => setShowModal(false)}
                  className="text-white/70 hover:text-white hover:bg-white/20 rounded-lg p-1.5 transition-colors"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                  Student *
                </label>
                <SearchableSelect
                  value={form.student || 0}
                  onChange={(v) =>
                    setForm((p) => ({ ...p, student: Number(v) }))
                  }
                  options={[
                    { value: 0, label: "Select" },
                    ...studs.map((s: Student) => ({
                      value: s.id,
                      label: s.full_name,
                    })),
                  ]}
                  className="w-full"
                />
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                  Subject *
                </label>
                <SearchableSelect
                  value={form.subject || 0}
                  onChange={(v) =>
                    setForm((p) => ({ ...p, subject: Number(v) }))
                  }
                  options={[
                    { value: 0, label: "Select" },
                    ...subjects.map((s: Subject) => ({
                      value: s.id,
                      label: s.name,
                    })),
                  ]}
                  className="w-full"
                />
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                  Competency *
                </label>
                <input
                  type="text"
                  value={form.competency || ""}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, competency: e.target.value }))
                  }
                  className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
                  placeholder="e.g. Reading Comprehension"
                />
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                  Learning Indicator
                </label>
                <input
                  type="text"
                  value={form.learning_indicator || ""}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      learning_indicator: e.target.value,
                    }))
                  }
                  className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
                />
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                  Achievement Level
                </label>
                <select
                  value={form.achievement_level || "developing"}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      achievement_level: e.target.value,
                    }))
                  }
                  className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] min-h-[28px]"
                >
                  <option value="beginning">Beginning</option>
                  <option value="developing">Developing</option>
                  <option value="proficient">Proficient</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                  Teacher Observation
                </label>
                <textarea
                  value={form.teacher_observation || ""}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      teacher_observation: e.target.value,
                    }))
                  }
                  rows={3}
                  className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] resize-none"
                />
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase mb-0.5 block">
                  Improvement Plan
                </label>
                <textarea
                  value={form.improvement_plan || ""}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, improvement_plan: e.target.value }))
                  }
                  rows={2}
                  className="w-full px-2 py-1 border border-slate-200 rounded-lg text-[11px] resize-none"
                />
              </div>
              <div className="flex justify-end gap-1.5 pt-1">
                <button
                  onClick={() => setShowModal(false)}
                  className="px-3 py-1.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  className="px-3 py-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-lg text-[11px] font-bold shadow-md"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* --------------------- Student List — class-wise roster ---------------------
   Self-contained: loads the whole roll for the chosen session (or every
   session) and groups it by class, so "kun class ma kun student" is visible
   in one place. It does NOT touch the page-level `studentList`, which is
   filtered to a single class and feeds the other tabs. */
function StudentRosterTab({
  filters,
  classRooms,
  sessionName,
}: {
  filters: { academic_year: number };
  classRooms: ClassRoom[];
  sessionName?: string;
}) {
  const [list, setList] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [activeClass, setActiveClass] = useState(0); // 0 = every class

  /* The backend scopes /students/ to the active session when academic_year is
     omitted, so the roster always follows the Session picker above. */
  useEffect(() => {
    let alive = true;
    setLoading(true);
    const params: Record<string, any> = { page_size: 1000, is_active: true };
    if (filters.academic_year) params.academic_year = filters.academic_year;
    students
      .list(params)
      .then((r) => {
        if (alive) setList(r.data.results || []);
      })
      .catch(() => {
        if (alive) toast.error("Failed to load student list");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [filters.academic_year]);

  const byRoll = (a: Student, b: Student) =>
    String(a.roll_no ?? "").localeCompare(String(b.roll_no ?? ""), undefined, {
      numeric: true,
    });

  const nameOf = useCallback(
    (id: number) => {
      const room = classRooms.find((c) => c.id === id);
      if (room) return room.name;
      const fromStudent = list.find((s) => s.current_class === id);
      if (fromStudent?.class_room_name) return fromStudent.class_room_name;
      return id ? `Class ${id}` : "No class";
    },
    [classRooms, list],
  );

  const groups = useMemo(() => {
    const m = new Map<number, Student[]>();
    list.forEach((s) => {
      const k = s.current_class || 0;
      const arr = m.get(k);
      if (arr) arr.push(s);
      else m.set(k, [s]);
    });
    m.forEach((arr) => arr.sort(byRoll));
    return m;
  }, [list]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Classes in syllabus order, plus any stray class ids only students carry. */
  const rosterClasses = useMemo(() => {
    const ids = [...groups.keys()];
    const known = [...classRooms]
      .sort((a, b) => a.order - b.order || a.id - b.id)
      .filter((c) => ids.includes(c.id))
      .map((c) => c.id);
    const stray = ids
      .filter((id) => !classRooms.some((c) => c.id === id))
      .sort((a, b) => a - b);
    return [...known, ...stray];
  }, [groups, classRooms]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const base = activeClass
      ? groups.get(activeClass) || []
      : rosterClasses.flatMap((id) => groups.get(id) || []);
    if (!needle) return base;
    return base.filter((s) =>
      [
        s.full_name,
        s.nepali_name,
        s.roll_no,
        s.admission_no,
        s.symbol_no,
        s.section_name,
        s.guardian_phone,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(needle)),
    );
  }, [q, activeClass, groups, rosterClasses]);

  const boys = list.filter((s) => s.gender === "M").length;
  const girls = list.filter((s) => s.gender === "F").length;

  return (
    <div className="animate-fadeIn space-y-3">
      <Panel className="px-4 py-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 mr-auto">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-fuchsia-100 to-pink-100 flex items-center justify-center">
              🧑‍🎓
            </span>
            <div className="leading-tight">
              <p className="text-sm font-extrabold text-slate-700">
                Class-wise Student List
              </p>
              <p className="text-[11px] text-slate-400">
                {list.length} students · {rosterClasses.length} classes ·{" "}
                {boys} boys / {girls} girls
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="px-2.5 py-1.5 rounded-lg font-bold bg-slate-100 text-slate-500 whitespace-nowrap">
              📚 {sessionName || "Current session"}
            </span>
          </div>

          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Search name / roll / admission no…"
          />
        </div>
      </Panel>

      {/* Class chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => setActiveClass(0)}
          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
            activeClass === 0
              ? "bg-gradient-to-r from-fuchsia-500 to-pink-500 text-white border-transparent shadow-md shadow-pink-500/30"
              : "bg-white/70 border-slate-200 text-slate-500 hover:border-pink-300"
          }`}
        >
          🏫 All classes
          <span className="ml-1.5 opacity-80">{list.length}</span>
        </button>
        {rosterClasses.map((id) => {
          const on = activeClass === id;
          const arr = groups.get(id) || [];
          return (
            <button
              key={id}
              onClick={() => setActiveClass(id)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                on
                  ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white border-transparent shadow-md shadow-sky-500/30"
                  : "bg-white/70 border-slate-200 text-slate-600 hover:border-sky-300"
              }`}
            >
              🏫 {nameOf(id)}
              <span
                className={`ml-1.5 text-[10px] px-1.5 py-0.5 rounded-md ${
                  on ? "bg-white/25" : "bg-slate-100 text-slate-500"
                }`}
              >
                {arr.length}
              </span>
            </button>
          );
        })}
      </div>

      <Panel className="overflow-hidden">
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading students…" />
        ) : visible.length === 0 ? (
          <EmptyState
            emoji="🪑"
            title={q ? "No student matches that search" : "No students yet"}
            hint={
              q
                ? "Try a roll number or part of a name."
                : "Admit students from the Students page — they will show up here class-wise."
            }
            theme={THEMES.sky}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Examination Management</caption>
              <thead>
                <tr className="bg-slate-50/80">
                  <Th dense>Roll</Th>
                  <Th dense>Student</Th>
                  <Th dense>Class</Th>
                  <Th dense>Section</Th>
                  <Th dense>Admission No</Th>
                  <Th dense>Symbol No</Th>
                  <Th dense>Gender</Th>
                  <Th dense>Guardian Phone</Th>
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => (
                  <Tr key={s.id} theme={THEMES.sky}>
                    <td className="px-2.5 py-1.5 font-extrabold text-slate-600">
                      {s.roll_no || "—"}
                    </td>
                    <td className="px-2.5 py-1.5">
                      <p className="font-bold text-slate-700 whitespace-nowrap">
                        {s.full_name}
                      </p>
                      {s.nepali_name && s.nepali_name !== s.full_name && (
                        <p className="text-[10px] text-slate-400">
                          {s.nepali_name}
                        </p>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50 text-sky-600 px-1.5 py-0.5 font-bold whitespace-nowrap">
                        {nameOf(s.current_class)}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-500">
                      {s.section_name || "—"}
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-500 whitespace-nowrap">
                      {s.admission_no || "—"}
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-500 whitespace-nowrap">
                      {s.symbol_no || "—"}
                    </td>
                    <td className="px-2.5 py-1.5">
                      <span
                        className={`rounded-lg px-1.5 py-0.5 font-bold ${
                          s.gender === "M"
                            ? "bg-indigo-50 text-indigo-600"
                            : s.gender === "F"
                              ? "bg-pink-50 text-pink-600"
                              : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {s.gender === "M"
                          ? "♂ Male"
                          : s.gender === "F"
                            ? "♀ Female"
                            : s.gender || "—"}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-500 whitespace-nowrap">
                      {s.guardian_phone || s.phone || "—"}
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

/* ---------------- Students & Seating — exam placement register ----------------
   The office's record of how each student sits the examination: hall, seat,
   exam roll & symbol, invigilator and note, one row per student per session.
   Rows are keyed by student and written in a single request; the same data is
   rendered hall-wise (and printed) as a seating chart from the second view. */
type PlacementRow = {
  id: number | null;
  roll_no: string;
  symbol_no: string;
  hall: string;
  seat_no: string;
  invigilator: number | null;
  remarks: string;
  dirty: boolean;
};

const EMPTY_PLACEMENT_ROW: PlacementRow = {
  id: null,
  roll_no: "",
  symbol_no: "",
  hall: "",
  seat_no: "",
  invigilator: null,
  remarks: "",
  dirty: false,
};

const PLACEMENT_INPUT =
  "border border-slate-200 rounded-xl px-2 py-1 text-[11px] bg-white focus:outline-none focus:ring-2 focus:ring-emerald-400/40";

type HallCapacity = { name: string; benches: number };

/* "Hall 1:12, Hall 2:10" -> per-hall bench counts. A plain hall name (no colon)
   is still accepted so old habits don't break, using a sensible default. */
function parseHallCapacities(input: string): {
  halls: HallCapacity[];
  error?: string;
} {
  const halls: HallCapacity[] = [];
  const seen = new Set<string>();
  for (const raw of input.split(",")) {
    const token = raw.trim();
    if (!token) continue;
    const colon = token.lastIndexOf(":");
    const name = (colon === -1 ? token : token.slice(0, colon)).trim();
    const countText = colon === -1 ? "" : token.slice(colon + 1).trim();
    if (!name) return { halls, error: `Invalid hall entry "${token}"` };
    if (seen.has(name)) return { halls, error: `Duplicate hall "${name}"` };
    const benches = countText === "" ? 10 : Number(countText);
    if (!Number.isInteger(benches) || benches < 1 || benches > 200) {
      return {
        halls,
        error: `Invalid bench count for "${name}" — use e.g. ${name}:12 (1–200)`,
      };
    }
    seen.add(name);
    halls.push({ name, benches });
  }
  if (!halls.length)
    return { halls, error: "Type at least one hall, e.g. Hall 1:12, Hall 2:10" };
  return { halls };
}

/** Small deterministic PRNG (mulberry32) so a shuffled seating plan can be
 *  reproduced from its seed — useful when re printing or re checking a chart. */
function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates shuffle driven by a seed rather than Math.random. */
function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  const out = [...items];
  const rnd = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function ExamPlacementTab({
  filters,
  classRooms,
  sessionName,
}: {
  filters: { academic_year: number };
  classRooms: ClassRoom[];
  sessionName?: string;
}) {
  const [studentList, setStudentList] = useState<Student[]>([]);
  const [rows, setRows] = useState<Record<number, PlacementRow>>({});
  const [teachers, setTeachers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState("");
  const [activeClass, setActiveClass] = useState(0);
  const [view, setView] = useState<"register" | "seating">("register");
  const [hallInput, setHallInput] = useState("Hall 1:12, Hall 2:12, Hall 3:12");
  const [perBench, setPerBench] = useState(2);
  const [randomOrder, setRandomOrder] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(1);
  const [printHtml, setPrintHtml] = useState("");
  const printFrameRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    const year = filters.academic_year;
    let alive = true;
    if (!year) {
      setStudentList([]);
      setRows({});
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([
      students.list({ academic_year: year, page_size: 1000, is_active: true }),
      examApi.placements.list({ academic_year: year, page_size: 1000 }),
      loadAllTeachers(),
    ])
      .then(([sRes, pRes, teacherList]) => {
        if (!alive) return;
        const list: Student[] = sRes.data.results || [];
        const placements: ExamPlacement[] = pRes.data.results || [];
        const byStudent: Record<number, ExamPlacement> = {};
        placements.forEach((p) => (byStudent[p.student] = p));
        const next: Record<number, PlacementRow> = {};
        list.forEach((s) => {
          const p = byStudent[s.id];
          next[s.id] = {
            id: p?.id ?? null,
            roll_no: p?.roll_no ?? "",
            symbol_no: p?.symbol_no ?? "",
            hall: p?.hall ?? "",
            seat_no: p?.seat_no ?? "",
            invigilator: p?.invigilator ?? null,
            remarks: p?.remarks ?? "",
            dirty: false,
          };
        });
        setStudentList(list);
        setRows(next);
        setTeachers(teacherList);
      })
      .catch(() => {
        if (alive) toast.error("Failed to load placement data");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [filters.academic_year]);

  const nameOf = useCallback(
    (id: number) => {
      const room = classRooms.find((c) => c.id === id);
      if (room) return room.name;
      const fromStudent = studentList.find((s) => s.current_class === id);
      return fromStudent?.class_room_name || (id ? `Class ${id}` : "No class");
    },
    [classRooms, studentList],
  );

  const orderedClasses = useMemo(() => {
    const ids = [...new Set(studentList.map((s) => s.current_class).filter(Boolean))] as number[];
    const known = [...classRooms]
      .sort((a, b) => a.order - b.order || a.id - b.id)
      .filter((c) => ids.includes(c.id))
      .map((c) => c.id);
    const stray = ids.filter((id) => !classRooms.some((c) => c.id === id)).sort((a, b) => a - b);
    return [...known, ...stray];
  }, [studentList, classRooms]);

  const byRoll = (a: Student, b: Student) => {
    const ra = String(a.roll_no ?? "").trim();
    const rb = String(b.roll_no ?? "").trim();
    if (!ra && rb) return 1;
    if (ra && !rb) return -1;
    return (
      ra.localeCompare(rb, undefined, { numeric: true }) ||
      String(a.full_name ?? "").localeCompare(String(b.full_name ?? "")) ||
      String(a.admission_no ?? "").localeCompare(String(b.admission_no ?? ""), undefined, {
        numeric: true,
      })
    );
  };

  const classIndex = (id: number) => {
    const i = orderedClasses.indexOf(id);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };

  /* Seating always follows class order then roll number, regardless of the
     search box or which class chip is selected. */
  const seatingTargets = useMemo(() => {
    const scoped = activeClass
      ? studentList.filter((s) => s.current_class === activeClass)
      : [...studentList];
    return [...scoped].sort((a, b) => {
      const ca = classIndex(a.current_class);
      const cb = classIndex(b.current_class);
      return ca !== cb ? ca - cb : byRoll(a, b);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentList, activeClass, orderedClasses]);

  /** Order used by both the register list and seat allocation. When random
   *  order is on, the same seed is reused until "Reshuffle" is pressed. */
  const seatingOrder = useMemo(
    () => (randomOrder ? shuffleWithSeed(seatingTargets, shuffleSeed) : seatingTargets),
    [seatingTargets, randomOrder, shuffleSeed],
  );

  const parsedHalls = useMemo(
    () => parseHallCapacities(hallInput).halls,
    [hallInput],
  );
  const totalBenches = useMemo(
    () => parsedHalls.reduce((n, h) => n + h.benches, 0),
    [parsedHalls],
  );

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return seatingOrder;
    return seatingOrder.filter((s) =>
      [
        s.full_name,
        s.nepali_name,
        s.roll_no,
        s.symbol_no,
        s.admission_no,
        rows[s.id]?.hall,
        rows[s.id]?.seat_no,
        rows[s.id]?.remarks,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(needle)),
    );
  }, [seatingOrder, q, rows]);

  const hallList = useMemo(() => {
    const set = new Set<string>();
    Object.values(rows).forEach((r) => r.hall && set.add(r.hall.trim()));
    parsedHalls.forEach((h) => set.add(h.name));
    return [...set];
  }, [rows, parsedHalls]);

  const dirtyCount = useMemo(
    () => Object.values(rows).filter((r) => r.dirty).length,
    [rows],
  );

  const rowOf = (studentId: number): PlacementRow =>
    rows[studentId] || EMPTY_PLACEMENT_ROW;

  const patch = (studentId: number, change: Partial<PlacementRow>) =>
    setRows((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || EMPTY_PLACEMENT_ROW),
        ...change,
        dirty: true,
      },
    }));

  const teacherName = (id: number | null) => {
    if (!id) return "";
    const t = teachers.find((x) => x.id === id);
    return t ? t.full_name || t.username : "";
  };

  /* Seat every student in scope into the listed halls, in class + roll order.
     Each hall holds `benches` benches, each bench holds `perBench` students:
     bench 1 of a 3-per-bench hall gets 1-1, 1-2, 1-3, then bench 2, and so on. */
  const handleAutoSeat = () => {
    const parsed = parseHallCapacities(hallInput);
    if (parsed.error) {
      toast.error(parsed.error);
      return;
    }
    const per = Math.max(1, Math.min(4, Number(perBench) || 2));
    const targets = seatingOrder;
    if (targets.length === 0) {
      toast.error("No students to seat");
      return;
    }
    const totalSeats = parsed.halls.reduce(
      (n, h) => n + h.benches * per,
      0,
    );
    if (targets.length > totalSeats) {
      toast.error(
        `${targets.length} students need more than ${totalSeats} seats — add benches or increase students/bench`,
      );
      return;
    }

    const plan: { id: number; hall: string; seat_no: string }[] = [];
    const perHall: string[] = [];
    let cursor = 0;
    parsed.halls.forEach((h) => {
      const count = Math.min(h.benches * per, targets.length - cursor);
      if (count <= 0) return;
      for (let i = 0; i < count; i++) {
        plan.push({
          id: targets[cursor + i].id,
          hall: h.name,
          seat_no: `${Math.floor(i / per) + 1}-${(i % per) + 1}`,
        });
      }
      perHall.push(`${h.name}: ${count}`);
      cursor += count;
    });

    setRows((prev) => {
      const next = { ...prev };
      plan.forEach(({ id, hall, seat_no }) => {
        next[id] = {
          ...(prev[id] || EMPTY_PLACEMENT_ROW),
          hall,
          seat_no,
          dirty: true,
        };
      });
      return next;
    });
    toast.success(
      `Seated ${targets.length} students ${randomOrder ? `randomly (seed ${shuffleSeed})` : "by class & roll"} · ${perHall.join(" · ")} — check, then Save`,
    );
  };

  const handleSave = async () => {
    if (!filters.academic_year) {
      toast.error("Select an academic session first");
      return;
    }
    const dirty = Object.entries(rows).filter(([, r]) => r.dirty);
    if (dirty.length === 0) {
      toast("Nothing to save yet");
      return;
    }
    setSaving(true);
    try {
      const res = await examApi.bulkSavePlacements({
        academic_year: filters.academic_year,
        rows: dirty.map(([studentId, r]) => ({
          student: Number(studentId),
          roll_no: r.roll_no,
          symbol_no: r.symbol_no,
          hall: r.hall,
          seat_no: r.seat_no,
          invigilator: r.invigilator,
          remarks: r.remarks,
        })),
      });
      const savedIds: number[] = res.data.ids || [];
      setRows((prev) => {
        const next = { ...prev };
        dirty.forEach(([studentId, r], i) => {
          next[Number(studentId)] = {
            ...r,
            dirty: false,
            id: savedIds[i] ?? r.id,
          };
        });
        return next;
      });
      toast.success(
        `${res.data.saved} placement${res.data.saved === 1 ? "" : "s"} saved`,
      );
    } catch (err: any) {
      toast.error(describeApiError(err?.response?.data) || "Failed to save placements");
    } finally {
      setSaving(false);
    }
  };

  /* Hall-wise view of the students currently in scope, seats in numeric order. */
  const grouped = useMemo(() => {
    const map = new Map<string, Student[]>();
    visible.forEach((s) => {
      const hall = (rowOf(s.id).hall || "").trim();
      const arr = map.get(hall);
      if (arr) arr.push(s);
      else map.set(hall, [s]);
    });
    const seatKey = (s: Student) => {
      const n = parseInt(rowOf(s.id).seat_no, 10);
      return Number.isNaN(n) ? Number.MAX_SAFE_INTEGER : n;
    };
    const halls = [...map.keys()].sort((a, b) => {
      if (a === "") return 1;
      if (b === "") return -1;
      return a.localeCompare(b, undefined, { numeric: true });
    });
    return halls.map((hall) => ({
      hall,
      items: (map.get(hall) || []).sort((x, y) => seatKey(x) - seatKey(y)),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, rows]);

  /** Group a hall's students into benches using their seat_no (e.g. "2-3"). */
  const benchGroups = (items: Student[]) => {
    const per = Math.max(1, Math.min(4, Number(perBench) || 2));
    const map = new Map<number, Student[]>();
    items.forEach((s) => {
      const n = parseInt(rowOf(s.id).seat_no, 10);
      const bench = Number.isNaN(n) ? Math.floor([...map.keys()].length / per) + 1 : n;
      const arr = map.get(bench);
      if (arr) arr.push(s);
      else map.set(bench, [s]);
    });
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  };

  const buildPrintHtml = () => {
    const per = Math.max(1, Math.min(4, Number(perBench) || 2));
    const halls = grouped.filter((g) => g.hall && g.items.length);
    if (halls.length === 0) {
      toast.error("Nobody is seated yet — use Auto seat first");
      return;
    }
    if (unseated > 0) {
      toast(`${unseated} unseated student(s) are not included in this chart`);
    }
    const benchOf = (s: Student) => {
      const n = parseInt(rowOf(s.id).seat_no, 10);
      return Number.isNaN(n) ? 0 : n;
    };
    const body = halls
      .map((g) => {
        const byBench = new Map<number, Student[]>();
        g.items.forEach((s) => {
          const b = benchOf(s) || Math.floor([...byBench.keys()].length / per) + 1;
          const arr = byBench.get(b);
          if (arr) arr.push(s);
          else byBench.set(b, [s]);
        });
        const benchNums = [...byBench.keys()].sort((a, b) => a - b);
        const benches = benchNums
          .map((b) => {
            const cells = (byBench.get(b) || [])
              .map((s) => {
                const r = rowOf(s.id);
                return `<div class="stu">
                  <b>${escapeHtml(r.seat_no || "—")}</b>
                  <span>Roll ${escapeHtml(r.roll_no || s.roll_no || "—")} · ${escapeHtml(r.symbol_no || s.symbol_no || "—")}</span>
                  <strong>${escapeHtml(s.full_name)}</strong>
                  <small>${escapeHtml(nameOf(s.current_class))}${s.section_name ? ` / ${escapeHtml(s.section_name)}` : ""}</small>
                </div>`;
              })
              .join("");
            return `<div class="bench">
              <div class="bench-label">BENCH ${b}</div>
              <div class="students" style="display:grid;grid-template-columns:repeat(${per},1fr)">${cells}</div>
            </div>`;
          })
          .join("");
        const invigilator = teacherName(rowOf(g.items[0].id).invigilator) || "-";
        return `<section class="hall">
          <h2>${escapeHtml(g.hall)} <span>${g.items.length} students · ${benchNums.length} benches</span></h2>
          <p class="inv">Invigilator: ${escapeHtml(invigilator)}</p>
          <div class="benches">${benches}</div>
        </section>`;
      })
      .join("");
    setPrintHtml(`<!doctype html>
<html><head><meta charset="utf-8"><title>Seating Chart</title>
<style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

  @page{size:A4;margin:12mm}
  body{font-family:'Noto Sans',Arial,sans-serif;color:#111;margin:0;font-size:11px}
  h1{font-size:17px;margin:0 0 2px}
  .meta{font-size:11px;color:#555;margin:0 0 10px}
  h2{font-size:13px;margin:12px 0 4px;display:flex;justify-content:space-between;
     border-bottom:2px solid #111;padding-bottom:3px;page-break-after:avoid}
  h2 span{font-weight:400;font-size:10px;color:#555}
  .inv{font-size:10px;color:#444;margin:0 0 6px}
  .hall{page-break-inside:auto;break-inside:auto}
  .benches{display:flex;flex-direction:column;gap:4mm}
  .bench{border:1px solid #444;border-radius:3px;page-break-inside:avoid;break-inside:avoid}
  .bench-label{background:#eee;padding:2px 6px;font-size:10px;font-weight:700;border-bottom:1px solid #bbb}
  .stu{border-right:1px dashed #aaa;padding:5px 7px;min-height:16mm;page-break-inside:avoid}
  .stu:last-child{border-right:0}
  .stu b{display:block;font-size:13px;color:#0f766e}
  .stu span{display:block;font-size:9px;color:#555}
  .stu strong{display:block;font-size:11px;margin-top:2px}
  .stu small{display:block;font-size:9px;color:#666}
  .foot{margin-top:12px;font-size:10px;color:#555;display:flex;justify-content:space-between}
</style></head>
<body>
  <h1>Examination Seating Chart</h1>
  <p class="meta">${escapeHtml(sessionName || "")} · ${halls.reduce((n, g) => n + g.items.length, 0)} students in ${halls.length} hall(s) · ${per} student(s) per bench ·${randomOrder ? ` random order (seed ${shuffleSeed}) ·` : ""} printed ${escapeHtml(getLocalDateString())}</p>
  ${body}
  <div class="foot"><span>Prepared by: ____________________</span><span>Chief Invigilator: ____________________</span></div>
</body></html>`);
  };

  const doPrint = () => {
    const frame = printFrameRef.current;
    const win = frame?.contentWindow;
    if (!frame || !win) return;
    // The iframe may still be painting the freshly generated chart.
    if (frame.contentDocument?.readyState === "complete") {
      win.focus();
      win.print();
    } else {
      frame.onload = () => {
        win.focus();
        win.print();
        frame.onload = null;
      };
    }
  };

  const seatedCount = grouped.reduce(
    (n, g) => n + (g.hall ? g.items.length : 0),
    0,
  );
  const unseated = grouped.find((g) => !g.hall)?.items.length || 0;

  if (loading)
    return (
      <Panel>
        <LoadingState theme={THEMES.emerald} label="Loading students & seating…" />
      </Panel>
    );

  return (
    <div className="animate-fadeIn space-y-3 expense-cute-page">
      <Panel className="px-4 py-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 mr-auto">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-100 to-emerald-100 flex items-center justify-center">
              🪑
            </span>
            <div className="leading-tight">
              <p className="text-sm font-extrabold text-slate-700">
                Students & Seating
              </p>
              <p className="text-[11px] text-slate-400">
                {studentList.length} students · {seatedCount} seated ·{" "}
                {unseated > 0 ? `${unseated} not seated` : "all seated"} ·{" "}
                {sessionName || "current session"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-100 text-[11px]">
            {(
              [
                ["register", "📋 Register"],
                ["seating", "🪑 Seating chart"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-2.5 py-1.5 rounded-lg font-bold transition-colors ${
                  view === v
                    ? "bg-white text-emerald-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Search name / roll / hall / seat…"
          />
        </div>
      </Panel>

      {/* Class chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => setActiveClass(0)}
          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
            activeClass === 0
              ? "bg-gradient-to-r from-teal-500 to-emerald-500 text-white border-transparent shadow-md shadow-emerald-500/30"
              : "bg-white/70 border-slate-200 text-slate-500 hover:border-emerald-300"
          }`}
        >
          🏫 All classes
          <span className="ml-1.5 opacity-80">{studentList.length}</span>
        </button>
        {orderedClasses.map((id) => {
          const on = activeClass === id;
          const count = studentList.filter((s) => s.current_class === id).length;
          return (
            <button
              key={id}
              onClick={() => setActiveClass(id)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                on
                  ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white border-transparent shadow-md shadow-sky-500/30"
                  : "bg-white/70 border-slate-200 text-slate-600 hover:border-sky-300"
              }`}
            >
              🏫 {nameOf(id)}
              <span
                className={`ml-1.5 text-[10px] px-1.5 py-0.5 rounded-md ${
                  on ? "bg-white/25" : "bg-slate-100 text-slate-500"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Actions */}
      <Panel className="px-4 py-2.5">
        <div className="flex items-center gap-2 flex-wrap text-[11px]">
          <span className="font-extrabold text-slate-400 uppercase tracking-wider">
            Halls & benches
          </span>
          <input
            value={hallInput}
            onChange={(e) => setHallInput(e.target.value)}
            placeholder="Hall 1:12, Hall 2:10"
            list="exam-placement-halls"
            className={`${PLACEMENT_INPUT} w-64`}
          />
          <span className="font-extrabold text-slate-400 uppercase tracking-wider">
            Students/bench
          </span>
          <input
            type="number"
            min={1}
            max={4}
            value={perBench}
            onChange={(e) =>
              setPerBench(Math.max(1, Math.min(4, Number(e.target.value) || 1)))
            }
            className={`${PLACEMENT_INPUT} w-14`}
          />
          <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-xl border border-dashed border-violet-300 bg-violet-50/60">
            <button
              onClick={() => setRandomOrder((v) => !v)}
              className={`flex items-center gap-1 px-2 py-1 font-extrabold rounded-lg transition-colors ${
                randomOrder
                  ? "bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-md shadow-violet-200"
                  : "text-violet-600 hover:bg-violet-100"
              }`}
              title="Randomize the student order used by the register and seat allocation"
            >
              <Shuffle className="w-3.5 h-3.5" /> Random {randomOrder ? "ON" : "OFF"}
            </button>
            {randomOrder && (
              <button
                onClick={() => setShuffleSeed((s) => s + 1)}
                className="flex items-center gap-1 px-2 py-1 font-bold text-violet-600 hover:bg-violet-100 rounded-lg transition-colors"
                title="Generate a new random order"
              >
                <RefreshCw className="w-3.5 h-3.5" /> #{shuffleSeed}
              </button>
            )}
          </div>
          <button
            onClick={handleAutoSeat}
            className="flex items-center gap-1 px-3 py-2 font-bold bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-xl hover:bg-emerald-100 transition-colors"
            title={randomOrder ? "Fill halls by bench count in a shuffled order" : "Fill halls by bench count in class + roll order"}
          >
            <Sparkles className="w-3.5 h-3.5" /> Auto seat {seatingOrder.length}
          </button>
          <span className="text-slate-400">
            {totalBenches} bench{totalBenches === 1 ? "" : "es"} ·{" "}
            {totalBenches * Math.max(1, Math.min(4, Number(perBench) || 2))}{" "}
            seats · format <b className="font-bold text-slate-500">Hall:benches</b>
          </span>

          <div className="ml-auto flex items-center gap-2">
            {dirtyCount > 0 && (
              <span className="px-2 py-1 rounded-lg bg-amber-50 text-amber-700 font-bold">
                {dirtyCount} unsaved
              </span>
            )}
            <button
              onClick={buildPrintHtml}
              className="flex items-center gap-1 px-3 py-2 font-bold bg-white text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" /> Print chart
            </button>
            <button
              onClick={handleSave}
              disabled={saving || dirtyCount === 0}
              className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-emerald-400 to-teal-500 text-white rounded-xl font-bold shadow-lg shadow-emerald-200/50 hover:shadow-xl transition-all disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving…" : dirtyCount ? `Save ${dirtyCount}` : "Saved"}
            </button>
          </div>
        </div>
      </Panel>

      <datalist id="exam-placement-halls">
        {hallList.map((h) => (
          <option key={h} value={h} />
        ))}
      </datalist>

      {visible.length === 0 ? (
        <Panel>
          <EmptyState
            emoji="🪑"
            title={q ? "No student matches that search" : "No students in this session"}
            hint="Admit students first — they appear here automatically, ready to be seated."
            theme={THEMES.emerald}
          />
        </Panel>
      ) : view === "register" ? (
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto max-h-[calc(100vh-17rem)] overflow-y-auto">
            <table className="cute-table w-full min-w-[1150px] text-[11px]"><caption className="cute-caption">📋 Examination Management</caption>
              <thead className="border-b border-slate-100 bg-slate-50/80 sticky top-0 z-10">
                <tr>
                  {[
                    "SN",
                    "Student",
                    "Class",
                    "Sec",
                    "Exam Roll",
                    "Symbol No",
                    "Hall",
                    "Seat",
                    "Invigilator",
                    "Remarks",
                    "Status",
                  ].map((h) => (
                    <Th key={h} className="!px-2 !py-2">
                      {h}
                    </Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((s, idx) => {
                  const r = rowOf(s.id);
                  return (
                    <Tr key={s.id} theme={THEMES.emerald}>
                      <td className="px-2 py-1 text-slate-400">{idx + 1}</td>
                      <td className="px-2 py-1 whitespace-nowrap">
                        <p className="font-bold text-slate-700">{s.full_name}</p>
                        <p className="text-[9px] text-slate-400">
                          {s.admission_no}
                          {s.gender ? ` · ${s.gender}` : ""}
                        </p>
                      </td>
                      <td className="px-2 py-1">
                        <span className="rounded-lg bg-emerald-50 text-emerald-700 px-1.5 py-0.5 font-bold whitespace-nowrap">
                          {nameOf(s.current_class)}
                        </span>
                      </td>
                      <td className="px-2 py-1 text-slate-500">
                        {s.section_name || "—"}
                      </td>
                      <td className="px-1 py-1">
                        <input
                          value={r.roll_no}
                          placeholder={s.roll_no || "—"}
                          onChange={(e) => patch(s.id, { roll_no: e.target.value })}
                          className={`${PLACEMENT_INPUT} w-[70px]`}
                        />
                      </td>
                      <td className="px-1 py-1">
                        <input
                          value={r.symbol_no}
                          placeholder={s.symbol_no || "—"}
                          onChange={(e) => patch(s.id, { symbol_no: e.target.value })}
                          className={`${PLACEMENT_INPUT} w-[95px]`}
                        />
                      </td>
                      <td className="px-1 py-1">
                        <input
                          value={r.hall}
                          list="exam-placement-halls"
                          placeholder="Hall"
                          onChange={(e) => patch(s.id, { hall: e.target.value })}
                          className={`${PLACEMENT_INPUT} w-[105px]`}
                        />
                      </td>
                      <td className="px-1 py-1">
                        <input
                          value={r.seat_no}
                          placeholder="Seat"
                          onChange={(e) => patch(s.id, { seat_no: e.target.value })}
                          className={`${PLACEMENT_INPUT} w-[60px]`}
                        />
                      </td>
                      <td className="px-1 py-1">
                        <select
                          value={r.invigilator ?? ""}
                          onChange={(e) =>
                            patch(s.id, {
                              invigilator: e.target.value
                                ? Number(e.target.value)
                                : null,
                            })
                          }
                          className={`${PLACEMENT_INPUT} w-[130px]`}
                        >
                          <option value="">-</option>
                          {teachers.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.full_name || t.username}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-1 py-1">
                        <input
                          value={r.remarks}
                          placeholder="Note"
                          onChange={(e) => patch(s.id, { remarks: e.target.value })}
                          className={`${PLACEMENT_INPUT} w-[150px]`}
                        />
                      </td>
                      <td className="px-2 py-1 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            r.dirty
                              ? "bg-amber-50 text-amber-700"
                              : r.id
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {r.dirty ? "edited" : r.id ? "saved" : "new"}
                        </span>
                      </td>
                    </Tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-3 py-2 bg-slate-50/60 border-t border-slate-100 flex items-center gap-3 flex-wrap text-[11px]">
            <span className="text-slate-400">
              Blank roll / symbol means the student profile value is used.
            </span>
          </div>
        </Panel>
      ) : (
        /* --------- hall-wise seating chart --------- */
        <div className="grid gap-3 lg:grid-cols-2">
          {grouped.map((g) => (
            <section
              key={g.hall || "__none__"}
              className={`rounded-2xl border bg-white overflow-hidden ${
                g.hall ? "border-emerald-100" : "border-dashed border-amber-200"
              }`}
            >
              <header className="flex items-center gap-2 px-3 py-2 bg-gradient-to-r from-emerald-50 to-teal-50 border-b border-emerald-100">
                <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-500 text-white text-[11px] font-extrabold flex items-center justify-center shadow-md shadow-emerald-200">
                  🪑
                </span>
                <p className="text-xs font-extrabold text-slate-700">
                  {g.hall || "Not assigned"}
                </p>
                <span className="text-[10px] font-semibold text-slate-400">
                  {g.items.length} student{g.items.length === 1 ? "" : "s"}
                </span>
                {!g.hall && (
                  <span className="ml-auto text-[10px] font-bold text-amber-600">
                    run Auto seat to place them
                  </span>
                )}
              </header>
              <div className="p-2.5 space-y-2">
                {g.hall ? (
                  benchGroups(g.items).map(([bench, students]) => (
                    <div key={bench} className="rounded-xl border border-emerald-100 overflow-hidden">
                      <div className="px-2.5 py-1 bg-emerald-50/80 text-[10px] font-extrabold text-emerald-700 border-b border-emerald-100">
                        🪑 BENCH {bench}
                        <span className="ml-1 font-semibold text-emerald-500">
                          · {students.length} student{students.length === 1 ? "" : "s"}
                        </span>
                      </div>
                      <div
                        className="grid divide-x divide-emerald-100"
                        style={{
                          gridTemplateColumns: `repeat(${Math.max(1, Math.min(4, Number(perBench) || 2))}, minmax(0, 1fr))`,
                        }}
                      >
                        {students.map((s) => {
                          const r = rowOf(s.id);
                          return (
                            <div key={s.id} className="px-2.5 py-1.5 min-h-[54px]">
                              <p className="text-[11px] font-extrabold text-emerald-700">
                                {r.seat_no || "—"}
                              </p>
                              <p className="text-[11px] font-bold text-slate-700 truncate" title={s.full_name}>
                                {s.full_name}
                              </p>
                              <p className="text-[9px] text-slate-400 truncate">
                                {r.roll_no || s.roll_no || "—"} · {nameOf(s.current_class)}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="space-y-1">
                    {g.items.map((s) => (
                      <div key={s.id} className="flex items-center gap-2 text-[11px] px-2 py-1 rounded-lg bg-amber-50/60">
                        <span className="font-bold text-slate-700">{s.full_name}</span>
                        <span className="text-slate-400">{nameOf(s.current_class)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Print preview */}
      {printHtml && (
        <Modal
          theme={THEMES.emerald}
          wide
          emoji="🖨️"
          title="Seating Chart Preview"
          subtitle={`${seatedCount} students · ${grouped.filter((g) => g.hall).length} hall(s) · ${Math.max(1, Math.min(4, Number(perBench) || 2))} per bench${randomOrder ? " · random order" : ""}`}
          onClose={() => setPrintHtml("")}
          footer={
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPrintHtml("")}
                className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
              >
                Close
              </button>
              <button
                onClick={doPrint}
                className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl shadow-lg shadow-emerald-200/50 hover:shadow-xl transition-all flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Print
              </button>
            </div>
          }
        >
          <div className="bg-slate-100 rounded-2xl p-3">
            <iframe
              ref={printFrameRef}
              title="Seating chart preview"
              srcDoc={printHtml}
              className="w-full bg-white border border-slate-200 rounded-xl shadow-lg"
              style={{ height: "190mm" }}
            />
          </div>
        </Modal>
      )}
    </div>
  );
}
