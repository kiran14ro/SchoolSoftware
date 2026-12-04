import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { examApi, students, classrooms, sections } from "../api";
import { useActiveAcademicYear } from "../context/AcademicYearContext";
import type {
  ClassRoom,
  Exam,
  ExamType,
  Section as SectionType,
  Subject,
} from "../types";
import SearchableSelect from "./SearchableSelect";
import {
  THEMES,
  themeInputCls,
  Panel,
  Field,
  NoticeBar,
  SectionTitle,
  Badge,
  EmptyState,
  LoadingState,
  Th,
} from "./CuteUI";
import { FileDown } from "lucide-react";

type Filters = {
  academic_year: number;
  class_room: number;
  section: number;
  exam: number;
  subject: number;
  exam_type?: number;
};

type Props = {
  filters: Filters;
  onOpenTab?: (tab: string) => void;
};

const theme = THEMES.sky;

// ---------- helpers ----------
const cellText = (v: unknown): string => {
  if (v == null) return "";
  if (v instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  }
  if (typeof v === "number" && Number.isInteger(v)) return String(v);
  return String(v);
};

const norm = (s: unknown): string =>
  String(s ?? "").toLowerCase().replace(/[^0-9a-z\u0900-\u097f]+/g, "");

const identKey = (v: unknown): string =>
  String(v ?? "").trim().toLowerCase().replace(/\.0$/, "").replace(/[\s\-_/]+/g, "");

const nameKey = (v: unknown): string =>
  String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[.,]+$/, "");

const ABSENT_TOKENS = ["absent", "ab", "a", "अनुपस्थित", "अ/प", "n/a"];

const parseMark = (raw: unknown): { value?: number; absent?: boolean; error?: string } => {
  const t = String(raw ?? "").trim();
  if (!t) return {};
  const low = t.toLowerCase();
  if (ABSENT_TOKENS.includes(low) || low === "tm" || low === "-" || low === "*" || low === "n/a") {
    return { value: 0, absent: true };
  }
  let cleaned = t;
  if (cleaned.includes("/")) cleaned = cleaned.split("/")[0];
  // strip trailing non-numeric junk (e.g. "14*" -> "14", "8 *" -> "8")
  cleaned = cleaned.replace(/[^0-9.\s].*$/, "").trim();
  cleaned = cleaned.replace(/,/g, "").replace(/\s+/g, "");
  if (!cleaned) return { value: 0, absent: true };
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return { error: `"${t}" is not a number` };
  if (n < 0) return { error: `"${t}" cannot be negative` };
  return { value: n };
};

// ---------- alias sets ----------
const ROLL_KEYS = new Set(["roll", "rollno", "rollnumber", "classroll", "classrollno", "studentroll", "studentrollno", "examroll", "examrollno", "रोल", "रोलनम्बर"]);
const ADM_KEYS = new Set(["admission", "admissionno", "admissionnumber", "admno", "adm", "admnumber", "code", "studentcode", "admissioncode", "rollcode", "भर्नानम्बर", "नामांकन", "कोड"]);
const ID_KEYS = new Set(["studentid", "id"]);
const NAME_KEYS = new Set(["name", "studentname", "studentnames", "studentsname", "sname", "studname", "fullname", "studentfullname", "student", "विद्यार्थी", "विद्यार्थीनाम", "नाम"]);
const SYMBOL_KEYS = new Set(["symbol", "symbolno", "symbolnumber", "examsymbol", "examsymbolno", "ticketno"]);
const REMARKS_KEYS = new Set(["remarks", "remark", "comment", "comments", "note", "notes", "teacherremarks", "teacherremark", "teachercomment", "टिप्पणी", "विवरण"]);
const THEORY_KEYS = new Set(["theory", "th", "t", "written", "theoretical", "theorymarks", "thmarks", "writtenmarks", "essay"]);
const PRACTICAL_KEYS = new Set(["practical", "prac", "p", "practicalmarks", "pracmarks", "internal", "internalmarks", "objective", "oral", "lab", "labmarks", "in", "int"]);
const VALUE_KEYS = new Set(["marks", "mark", "score", "obtained", "obtainedmarks", "total", "totalmarks", "grandtotal", "marksobtained", "scored"]);
const IGNORE_KEYS = new Set(["percentage", "percent", "pct", "per", "grade", "gradepoint", "gpa", "rank", "crank", "srank", "position", "positionno", "result", "resultfs", "fs", "status", "pass", "fail", "passfail", "attendance", "sdays", "pdays", "days", "date", "dob", "age", "gender", "sex", "section", "class", "classname", "father", "fathername", "mother", "mothername", "guardian", "guardianname", "phone", "mobile", "address", "signature", "teacher", "serial", "serialno", "srno", "sno", "slno", "sl", "no", "fullmarks", "full", "maxmarks", "max", "outof", "out", "average", "avg", "sum", "division", "remarksby", "rmrk", "dev", "tot", "totm", "tt", "pm"]);

const PRACTICAL_SUFFIX = ["practical", "prac", "internal", "objective", "oral", "labmarks", "lab", "practicalmarks", "pracmarks", "internalmarks"];
const THEORY_SUFFIX = ["theory", "written", "essay", "theoretical", "theorymarks", "writtenmarks", "thmarks", "th"];
const IGNORE_SUFFIX = ["fullmarks", "maxmarks", "max", "outof", "out", "percentage", "percent", "pct", "per", "grade", "gradepoint", "gpa", "rank", "crank", "srank", "position", "positionno", "result", "resultfs", "fs", "status", "pass", "fail", "passfail", "attendance", "sdays", "pdays", "days", "date", "dob", "age", "gender", "sex", "section", "class", "classname", "father", "fathername", "mother", "mothername", "guardian", "guardianname", "phone", "mobile", "address", "signature", "teacher", "serial", "serialno", "srno", "sno", "slno", "sl", "average", "avg", "sum", "division", "remarksby", "rmrk", "dev", "tot", "totm", "tt", "pm"];
const VALUE_SUFFIX = ["grandtotal", "totalmarks", "total", "obtainedmarks", "marksobtained", "scored", "marks", "mark", "score", "obtained"];
const REMARKS_SUFFIX = ["remarks", "remark", "comments", "comment", "notes", "note", "teacherremarks", "teacherremark", "teachercomment"];

const endsWithAny = (s: string, list: string[]): boolean => list.some((x) => s === x || s.endsWith(x));

const restToKind = (rest: string): "theory" | "practical" | "remarks" | "ignored" | "value" | null => {
  if (!rest) return "theory";
  if (REMARKS_KEYS.has(rest) || endsWithAny(rest, REMARKS_SUFFIX)) return "remarks";
  if (PRACTICAL_KEYS.has(rest) || endsWithAny(rest, PRACTICAL_SUFFIX)) return "practical";
  if (IGNORE_KEYS.has(rest) || endsWithAny(rest, IGNORE_SUFFIX)) return "ignored";
  if (VALUE_KEYS.has(rest) || endsWithAny(rest, VALUE_SUFFIX)) return "value";
  if (THEORY_KEYS.has(rest) || endsWithAny(rest, THEORY_SUFFIX)) return "theory";
  if (rest === "p") return "practical";
  if (rest === "t") return "theory";
  return null;
};

// Tokenize a header composite into lowercase words
const tokenize = (s: unknown): string[] =>
  String(s ?? "")
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097f]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

// Find a subject whose name is contained in (or token-overlaps with) the header composite
const findSubjectInHeader = (headerComposite: string, subjects: Subject[]): Subject | null => {
  const h = headerComposite.toLowerCase();
  // 1. exact contains (longest subject first)
  const sorted = [...subjects].sort((a, b) => b.name.length - a.name.length);
  let best: Subject | null = null;
  let bestLen = 0;
  for (const s of sorted) {
    const sn = s.name.toLowerCase().trim();
    if (sn.length < 3) continue;
    if (h.includes(sn) && sn.length > bestLen) {
      best = s;
      bestLen = sn.length;
    }
  }
  if (best) return best;
  // 2. token overlap: every subject token must be found (as substring) in the header tokens
  const hTokens = tokenize(headerComposite);
  let bestOverlap = 0;
  let bestSubj: Subject | null = null;
  for (const s of sorted) {
    const sTokens = tokenize(s.name);
    if (sTokens.length === 0) continue;
    if (!sTokens.some((t) => t.length >= 4)) continue; // need at least one meaningful token
    const overlap = sTokens.filter((st) =>
      // A one-letter token ("s", "m") must never match a whole subject just
      // because it happens to be a substring ("mathematics" has "m" and "s").
      st.length >= 3 && hTokens.some((ht) =>
        ht === st || (ht.length >= 3 && (ht.includes(st) || st.includes(ht)))
      )
    ).length;
    if (overlap === sTokens.length && sTokens.length > bestOverlap) {
      bestOverlap = sTokens.length;
      bestSubj = s;
    }
  }
  return bestSubj;
};

// When "auto-create from sheet" is on, an unknown mark-looking column becomes
// a brand-new Subject. Strip the qualifier (TH / IN / Practical / Marks …) and
// use whatever is left as the subject name.
const deriveAutoSubject = (header: string): AutoSubject | null => {
  // Keep the original casing — the field name in the database should match
  // the Excel header exactly, not a lower-cased tokenised version of it.
  const rawTokens = String(header ?? "")
    .split(/[^a-z0-9\u0900-\u097f]+/i)
    .filter((t) => t.length > 0);
  const lowerTokens = rawTokens.map((t) => t.toLowerCase());
  if (!lowerTokens.length) return null;

  const prefixWords = new Set(["subject", "sub"]);
  // TM / marks / total are aggregate suffixes, not the theory/practical marker.
  // The marker can be anywhere ("Science IN TM"), so scan for the last real one.
  const kindWords = new Set([...THEORY_KEYS, ...PRACTICAL_KEYS]);
  const qualifierWords = new Set([
    ...THEORY_KEYS, ...PRACTICAL_KEYS, ...VALUE_KEYS, ...REMARKS_KEYS,
    "tm", "tot", "totm", "tt", "pm",
  ]);
  // "Com." / "Optional" are part of the subject's name in mark sheets — keep them.

  let kind: "theory" | "practical" = "theory";
  for (let i = lowerTokens.length - 1; i >= 0; i--) {
    const token = lowerTokens[i];
    if (!kindWords.has(token)) continue;
    kind = PRACTICAL_KEYS.has(token) || endsWithAny(token, PRACTICAL_SUFFIX) ? "practical" : "theory";
    break;
  }

  const nameTokens = rawTokens.filter(
    (_, i) => !qualifierWords.has(lowerTokens[i]) && !prefixWords.has(lowerTokens[i]) && lowerTokens[i].length > 1,
  );
  const name = nameTokens.join(" ").trim();
  if (!name || IGNORE_KEYS.has(norm(name))) return null;
  return { name, kind };
};

const subjectRefOf = (col: Column): SubjectRef =>
  col.autoSubject ? `auto:${norm(col.autoSubject.name)}` : Number(col.subjectId);

// ---------- types ----------
type RosterStudent = { id: number; full_name: string; admission_no: string; roll_no: string };

type ColKind = "roll" | "admission" | "student_id" | "name" | "symbol" | "theory" | "practical" | "remarks" | "ignored";
type SubjectRef = number | string;
type AutoSubject = { name: string; kind: "theory" | "practical" };

type Column = {
  index: number;
  header: string;
  kind: ColKind;
  subjectId?: number;
  autoSubject?: AutoSubject;
  chip: string;
  problem?: string;
};

type RowEntry = {
  subjectId: SubjectRef;
  subjectName: string;
  theory?: number;
  practical?: number;
  remarks?: string;
  absent?: boolean;
};
type ParsedRow = {
  excelRow: number;
  student?: RosterStudent;
  matchedBy?: string;
  identity: { roll: string; admission: string; name: string; id: string };
  willCreateStudent?: boolean;
  entries: RowEntry[];
  errors: string[];
  hasMarkText: boolean;
  status: "ready" | "empty" | "error";
};

type DisplaySubject = {
  key: SubjectRef;
  name: string;
  full_marks: number;
  pass_marks: number;
  practical_marks: number;
  practical_pass_marks: number;
  has_practical: boolean;
  isAuto?: boolean;
};

type SheetState = { fileName: string; grid: string[][] };

// ---------- component ----------
export default function ExcelMarksTab({ filters, onOpenTab }: Props) {
  const { currentYear } = useActiveAcademicYear();
  // filters state (self-contained)
  const [selClass, setSelClass] = useState<number>(filters.class_room || 0);
  const [selSection, setSelSection] = useState<number>(filters.section || 0);
  const [selExamType, setSelExamType] = useState<number>(filters.exam_type || 0);
  const [selSubject, setSelSubject] = useState<number>(filters.subject || 0);

  // sync with parent when it auto-picks a class
  useEffect(() => {
    if (filters.class_room && !selClass) setSelClass(filters.class_room);
  }, [filters.class_room, selClass]);
  useEffect(() => {
    if (filters.section && !selSection) setSelSection(filters.section);
  }, [filters.section, selSection]);

  const [allClassRooms, setAllClassRooms] = useState<ClassRoom[]>([]);
  const [sectionList, setSectionList] = useState<SectionType[]>([]);
  const [examTypes, setExamTypes] = useState<ExamType[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);

  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);

  const [exam, setExam] = useState<Exam | null>(null);
  const [examError, setExamError] = useState<string | null>(null);

  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [reading, setReading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(false);
  const [justSaved, setJustSaved] = useState<Set<string>>(new Set());
  const [importVersion, setImportVersion] = useState(0);

  const [existing, setExisting] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-create mode: every field named in the sheet (class, section, exam
  // type, subjects, students) is created in the database if it does not exist.
  const [autoCreate, setAutoCreate] = useState(true);
  const [sheetClass, setSheetClass] = useState("");
  const [sheetSection, setSheetSection] = useState("");
  const [sheetExamType, setSheetExamType] = useState("");

  // Class / section read from the sheet's title rows ("Class : Ten", "Section : A").
  const [detectedClass, setDetectedClass] = useState("");
  const [detectedSection, setDetectedSection] = useState("");

  const yearId = currentYear?.id || filters.academic_year || 0;

  // load base lists
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const ayParams = yearId ? { academic_year: yearId } : {};
        const [etRes, crRes] = await Promise.all([examApi.examTypes.list(ayParams), classrooms.list()]);
        if (cancelled) return;
        setExamTypes(etRes.data.results || []);
        setAllClassRooms(crRes.data.results || []);
      } catch (e: any) {
        if (!cancelled) toast.error(e?.response?.data?.detail || "Failed to load data");
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [yearId, importVersion]);

  // sections
  useEffect(() => {
    if (!selClass) {
      setSectionList([]);
      return;
    }
    let cancelled = false;
    sections
      .list({ class_rooms: selClass })
      .then((r) => {
        if (!cancelled) setSectionList(r.data.results || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selClass]);

  // auto-pick the class/section printed in the sheet's title rows, as soon as
  // the matching lists are available.
  useEffect(() => {
    if (!detectedClass || !allClassRooms.length) return;
    const words: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12" };
    const wanted = detectedClass.toLowerCase().replace(/[^\w\u0900-\u097f]/g, "");
    const numeric = words[wanted] || wanted.match(/\d+/)?.[0] || wanted;
    const found = allClassRooms.find((c) => {
      const n = String(c.name ?? "").toLowerCase();
      return n === wanted || n === numeric || n.replace(/\D/g, "") === numeric.replace(/\D/g, "");
    });
    if (found && found.id !== selClass) setSelClass(found.id);
  }, [detectedClass, allClassRooms, selClass]);

  useEffect(() => {
    if (!detectedSection || !sectionList.length) return;
    const wanted = detectedSection.toLowerCase().replace(/[^\w\u0900-\u097f]/g, "");
    const found = sectionList.find((s) => String(s.name ?? "").toLowerCase() === wanted);
    if (found && found.id !== selSection) setSelSection(found.id);
  }, [detectedSection, sectionList, selSection]);

  // Text values drive auto-creation (they may name fields not in the dropdowns).
  useEffect(() => {
    if (detectedClass) setSheetClass(detectedClass);
  }, [detectedClass]);
  useEffect(() => {
    if (detectedSection) setSheetSection(detectedSection);
  }, [detectedSection]);
  useEffect(() => {
    const name = examTypes.find((e) => e.id === selExamType)?.name;
    if (name && !sheetExamType) setSheetExamType(name);
  }, [examTypes, selExamType, sheetExamType]);

  // subjects
  useEffect(() => {
    if (!selClass) {
      setSubjects([]);
      return;
    }
    let cancelled = false;
    const ayParams = yearId ? { academic_year: yearId } : {};
    examApi.subjects
      .list({ ...ayParams, class_room: selClass })
      .then((r) => {
        if (!cancelled) setSubjects(r.data.results || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selClass, yearId, importVersion]);

  // Auto-pick an exam type when none is selected. The parent page no longer
  // exposes an Exam Type picker, so without this the sheet upload / import
  // flow is dead-ended even though all preview rows say "ready".
  useEffect(() => {
    if (selExamType || !examTypes.length) return;
    setSelExamType(examTypes[0].id);
  }, [examTypes, selExamType]);

  // roster (paginated)
  useEffect(() => {
    if (!yearId || !selClass) {
      setRoster([]);
      return;
    }
    let cancelled = false;
    const load = async () => {
      setRosterLoading(true);
      try {
        const all: RosterStudent[] = [];
        let page = 1;
        while (page <= 10) {
          const params: Record<string, any> = {
            academic_year: yearId,
            current_class: selClass,
            is_active: true,
            page,
            page_size: 1000,
          };
          if (selSection) params.section = selSection;
          const res = await students.list(params);
          (res.data.results || []).forEach((s: any) => {
            all.push({ id: s.id, full_name: s.full_name, admission_no: s.admission_no, roll_no: s.roll_no });
          });
          if (!res.data.next) break;
          page++;
        }
        if (!cancelled) setRoster(all);
      } catch (e: any) {
        if (!cancelled) toast.error(e?.response?.data?.detail || "Could not load students");
      } finally {
        if (!cancelled) setRosterLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [yearId, selClass, selSection]);

  // ensure exam
  useEffect(() => {
    if (!yearId || !selClass || !selExamType) {
      setExam(null);
      setExamError(null);
      return;
    }
    let cancelled = false;
    setExamError(null);
    examApi
      .ensureExam({ academic_year: yearId, class_room: selClass, exam_type: selExamType })
      .then((res) => {
        if (!cancelled) setExam(res.data);
      })
      .catch((e: any) => {
        if (!cancelled) {
          setExam(null);
          setExamError(e?.response?.data?.detail || "Could not create/find the exam for this class + exam type");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [yearId, selClass, selExamType]);

  // existing marks (paginated, max 1000 per page)
  useEffect(() => {
    if (!exam) {
      setExisting(new Set());
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const keys = new Set<string>();
        let page = 1;
        while (page <= 10) {
          const res = await examApi.marks.list({ exam: exam.id, page, page_size: 1000 });
          (res.data.results || []).forEach((m: any) => keys.add(`${m.student}:${m.subject}`));
          if (!res.data.next) break;
          page++;
        }
        if (!cancelled) setExisting(keys);
      } catch {
        if (!cancelled) setExisting(new Set());
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [exam?.id, importVersion]);

  // ---------- parsing ----------
  const sortedSubjects = useMemo(
    () => [...subjects].sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name)),
    [subjects],
  );

  const parsed = useMemo(() => {
    if (!sheet) return null;
    const grid = sheet.grid;
    // ---- multi-row header detection ----
    // Scan the first 8 rows; a row is a "header row" if it contains at least one
    // identifier keyword or a subject name. Consecutive header rows from the top
    // are merged (concatenated per column) to support multi-row headers.
    const isHeaderRow = (row: any[]) => {
      const cells = row.map(norm);
      const idHits = cells.filter((k) =>
        ROLL_KEYS.has(k) || ADM_KEYS.has(k) || ID_KEYS.has(k) || NAME_KEYS.has(k) || SYMBOL_KEYS.has(k),
      ).length;
      const subjHits = cells.filter((k) =>
        sortedSubjects.some((s) => {
          const sn = norm(s.name);
          return sn.length >= 3 && (k === sn || k.includes(sn) || findSubjectInHeader(k, sortedSubjects) === s);
        }),
      ).length;
      // a row of TH/IN/T/P codes is also a header row (second line of a 2-line header)
      const qualHits = cells.filter((k) => THEORY_KEYS.has(k) || PRACTICAL_KEYS.has(k)).length;
      return idHits >= 1 || subjHits >= 1 || qualHits >= 2;
    };
    const headerRowIndices: number[] = [];
    for (let i = 0; i < Math.min(8, grid.length); i++) {
      if (isHeaderRow(grid[i] || [])) headerRowIndices.push(i);
      else if (headerRowIndices.length > 0) break;
    }
    if (headerRowIndices.length === 0) headerRowIndices.push(0);
    const lastHeaderIdx = headerRowIndices[headerRowIndices.length - 1];
    // composite header per column = unique non-empty values from the header rows, joined
    const maxCols = Math.max(...headerRowIndices.map((i) => (grid[i] || []).length), 0);
    const headerRow: string[] = [];
    for (let c = 0; c < maxCols; c++) {
      const parts: string[] = [];
      const seen = new Set<string>();
      for (const ri of headerRowIndices) {
        const v = cellText((grid[ri] || [])[c]);
        if (v.trim() && !seen.has(v.trim().toLowerCase())) {
          seen.add(v.trim().toLowerCase());
          parts.push(v.trim());
        }
      }
      headerRow.push(parts.join(" "));
    }
    // Merged-cell headers: a subject name may span two columns, leaving the
    // second column with only a qualifier (e.g. "TH"/"IN"). Carry the previous
    // subject name forward so "Com. Nepali" + "IN" becomes "Com. Nepali IN".
    for (let c = 1; c < headerRow.length; c++) {
      const curr = headerRow[c].trim();
      const currKey = norm(curr);
      if (!curr || !(THEORY_KEYS.has(currKey) || PRACTICAL_KEYS.has(currKey))) continue;
      const prev = headerRow[c - 1].trim();
      if (!prev || !findSubjectInHeader(prev, sortedSubjects)) continue;
      headerRow[c] = `${prev} ${curr}`;
    }
    // data rows = everything after the last header row
    const dataRows = grid.slice(lastHeaderIdx + 1).filter((r) => r.some((c) => cellText(c) !== ""));

    // classify columns
    const columns: Column[] = headerRow.map((h, idx) => {
      const k = norm(h);
      if (!k) return { index: idx, header: h, kind: "ignored", chip: "empty" };

      // identity
      if (ROLL_KEYS.has(k)) return { index: idx, header: h, kind: "roll", chip: "🪪 Roll No" };
      if (ADM_KEYS.has(k)) return { index: idx, header: h, kind: "admission", chip: "🪪 Admission No" };
      if (ID_KEYS.has(k)) return { index: idx, header: h, kind: "student_id", chip: "🪪 Student ID" };
      if (SYMBOL_KEYS.has(k)) return { index: idx, header: h, kind: "symbol", chip: "🪪 Symbol No" };
      if (NAME_KEYS.has(k)) return { index: idx, header: h, kind: "name", chip: "🧑 Name" };
      if (k === "subject" || k === "sub" || k === "subjectname")
        return {
          index: idx,
          header: h,
          kind: "ignored",
          chip: "⏭ ignored",
          problem: `Column "${h}" looks like a per-row Subject column (long format). That layout isn't supported — use one column per subject (see the template).`,
        };
      if (REMARKS_KEYS.has(k)) return { index: idx, header: h, kind: "remarks", chip: "💬 Remarks (global)" };

      // subject matching: contains-based (handles "Com. English TH", "Social Studies and Human Values TH", etc.)
      const matchedSubject = findSubjectInHeader(h, sortedSubjects);
      if (matchedSubject) {
        const s = matchedSubject;
        // Detect the qualifier (TH / IN / P / T / Theory / Practical ...) from
        // the header tokens. Real-world sheets use abbreviations and prefixes
        // ("Com. English TH", "Social Studies and Human Values IN"), so we look
        // for a known qualifier token anywhere in the header, preferring the
        // last one (usually the trailing TH/IN code).
        const hTokens = tokenize(h);
        const qToken = [...hTokens].reverse().find((t) =>
          THEORY_KEYS.has(t) || PRACTICAL_KEYS.has(t) || REMARKS_KEYS.has(t) || IGNORE_KEYS.has(t) || VALUE_KEYS.has(t),
        );
        let kind = qToken ? restToKind(qToken) : null;
        if (!kind) {
          const subjNorm = norm(s.name);
          let rest = k;
          const pos = k.indexOf(subjNorm);
          if (pos >= 0) rest = (k.slice(0, pos) + k.slice(pos + subjNorm.length)).trim();
          kind = restToKind(rest.replace(/^(com|compulsory|optional|opt)/, "").trim());
        }
        if (!kind) kind = "theory"; // default if subject matched but no clear qualifier
        // Internal/practical columns are only useful when the subject actually
        // has a practical component configured; otherwise ignore them instead
        // of reporting a duplicate theory column or "no practical marks" errors.
        if (kind === "practical" && !s.has_practical) kind = "ignored";
        const chip =
          kind === "theory"
            ? `📘 ${s.name} (T)`
            : kind === "practical"
              ? `🧪 ${s.name} (P)`
              : kind === "remarks"
                ? `💬 ${s.name} Remarks`
                : kind === "value"
                  ? `⚠️ ${s.name} (ambiguous)`
                  : `⏭ ${s.name} (ignored)`;
        if (kind === "value") {
          return {
            index: idx,
            header: h,
            kind: "theory",
            subjectId: s.id,
            chip: `⚠️ ${s.name} (ambiguous)`,
            problem: `Column "${h}" is ambiguous — rename it to "${s.name} Theory" or "${s.name} Practical".`,
          };
        }
        if (kind === "ignored") {
          return { index: idx, header: h, kind: "ignored", subjectId: s.id, chip: `⏭ ${s.name} (ignored)` };
        }
        if (kind === "remarks") {
          return { index: idx, header: h, kind: "remarks", subjectId: s.id, chip: `💬 ${s.name} Remarks` };
        }
        return { index: idx, header: h, kind: kind as ColKind, subjectId: s.id, chip };
      }

      // generic
      const g = restToKind(k);
      if (g === "ignored") return { index: idx, header: h, kind: "ignored", chip: "⏭ ignored" };
      if (g === "remarks") return { index: idx, header: h, kind: "remarks", chip: "💬 Remarks (global)" };
      const auto = autoCreate ? deriveAutoSubject(h) : null;
      if (auto) {
        return {
          index: idx,
          header: h,
          kind: auto.kind,
          autoSubject: auto,
          chip: `✨ ${auto.name} (${auto.kind === "theory" ? "T" : "P"}) — will create`,
        };
      }
      if (g === null) return { index: idx, header: h, kind: "ignored", chip: "⏭ ignored" };
      if (!selSubject) {
        if (g === "value") return { index: idx, header: h, kind: "ignored", chip: "⏭ ignored (summary?)" };
        return {
          index: idx,
          header: h,
          kind: "ignored",
          chip: "⏭ needs subject",
          problem: `Column "${h}" doesn't name a subject — choose a Subject above or rename it (e.g. "English Theory").`,
        };
      }
      const s = subjects.find((x) => x.id === selSubject);
      if (!s) return { index: idx, header: h, kind: "ignored", chip: "⏭ ignored" };
      if (g === "value" && s.has_practical && (s.practical_marks || 0) > 0) {
        return {
          index: idx,
          header: h,
          kind: "ignored",
          chip: "⚠️ ambiguous",
          problem: `Column "${h}" is ambiguous for ${s.name} — rename it to "${s.name} Theory" or "${s.name} Practical".`,
        };
      }
      const kind: ColKind = g === "value" ? "theory" : (g as ColKind);
      return {
        index: idx,
        header: h,
        kind,
        subjectId: s.id,
        chip: kind === "theory" ? `📘 ${s.name} (T)` : `🧪 ${s.name} (P)`,
      };
    });

    // ---- content-based identifier detection (fallback for messy/merged headers) ----
    const assignedIdx = new Set(columns.filter((c) => c.kind !== "ignored" && c.kind !== "empty" as any).map((c) => c.index));
    // recompute: a column is "used" if its kind is not ignored/empty
    const usedIdx = new Set(columns.filter((c) => c.kind !== "ignored").map((c) => c.index));
    const hasRoll = columns.some((c) => c.kind === "roll");
    const hasName = columns.some((c) => c.kind === "name");
    const hasAdm = columns.some((c) => c.kind === "admission");
    if (!hasRoll) {
      let bestIdx = -1, bestScore = 0;
      for (let c = 0; c < headerRow.length; c++) {
        if (usedIdx.has(c)) continue;
        const vals = dataRows.map((r) => cellText(r[c])).filter((v) => v.trim() !== "");
        if (vals.length < 2) continue;
        const intCount = vals.filter((v) => /^-?\d+(\.0)?$/.test(v.trim())).length;
        if (intCount > bestScore && intCount >= Math.ceil(vals.length * 0.5)) {
          bestScore = intCount; bestIdx = c;
        }
      }
      if (bestIdx >= 0) {
        columns[bestIdx].kind = "roll";
        columns[bestIdx].chip = "🪪 Roll No (auto)";
        usedIdx.add(bestIdx);
      }
    }
    if (!hasName) {
      let bestIdx = -1, bestScore = 0;
      for (let c = 0; c < headerRow.length; c++) {
        if (usedIdx.has(c)) continue;
        const vals = dataRows.map((r) => cellText(r[c])).filter((v) => v.trim() !== "");
        if (vals.length < 2) continue;
        const textCount = vals.filter((v) => /[a-zA-Z\u0900-\u097f]/.test(v) && v.trim().includes(" ")).length;
        if (textCount > bestScore && textCount >= Math.ceil(vals.length * 0.4)) {
          bestScore = textCount; bestIdx = c;
        }
      }
      if (bestIdx >= 0) {
        columns[bestIdx].kind = "name";
        columns[bestIdx].chip = "🧑 Name (auto)";
        usedIdx.add(bestIdx);
      }
    }
    // if still no admission column, try to find one with adm-like values (optional) — skip

    // duplicate detection (per subject+type)
    const seen = new Map<string, number>();
    columns.forEach((c) => {
      if (c.kind === "theory" || c.kind === "practical") {
        const label = c.autoSubject?.name ?? subjects.find((s) => s.id === c.subjectId)?.name ?? "";
        const key = `${norm(label)}:${c.kind}`;
        const prev = seen.get(key);
        if (prev !== undefined) {
          // Never block an import because of a repeated header. Keep the first
          // column and quietly merge/ignore the rest.
          c.kind = "ignored";
          c.autoSubject = undefined;
          c.chip = "⏭ duplicate (ignored)";
        } else {
          seen.set(key, c.index);
        }
      }
    });

    const problems = columns.map((c) => c.problem).filter(Boolean) as string[];
    const idCols = columns.filter((c) => ["roll", "admission", "student_id", "name", "symbol"].includes(c.kind));
    const usableIdCols = columns.filter((c) => ["roll", "admission", "student_id", "name"].includes(c.kind));
    const markCols = columns.filter((c) => c.kind === "theory" || c.kind === "practical");

    // matching maps
    const byId = new Map<number, RosterStudent>();
    roster.forEach((s) => byId.set(s.id, s));
    const byAdmission = new Map<string, RosterStudent>();
    const byRoll = new Map<string, RosterStudent>();
    const byName = new Map<string, RosterStudent>();
    // build maps, dropping keys that map to more than one student (ambiguous)
    const buildMap = (fn: (s: RosterStudent) => string) => {
      const m = new Map<string, RosterStudent>();
      const dup = new Set<string>();
      for (const s of roster) {
        const k = fn(s);
        if (!k) continue;
        if (dup.has(k)) continue;
        if (m.has(k)) {
          m.delete(k);
          dup.add(k);
        } else {
          m.set(k, s);
        }
      }
      return m;
    };
    const admMap = buildMap((s) => identKey(s.admission_no));
    const rollMap = buildMap((s) => identKey(s.roll_no));
    const nameMap = buildMap((s) => nameKey(s.full_name));

    const seenStudents = new Set<number>();
    const seenNewStudents = new Set<string>();

    const rows: ParsedRow[] = dataRows.map((row, ri) => {
      const values = headerRow.map((_, i) => cellText(row[i]));
      const get = (kind: ColKind) => {
        const c = columns.find((x) => x.kind === kind);
        return c ? values[c.index] : "";
      };
      const rollVal = get("roll");
      const admVal = get("admission");
      const idVal = get("student_id");
      const nameVal = get("name");
      const identity = { roll: rollVal, admission: admVal, name: nameVal, id: idVal };

      let student: RosterStudent | undefined;
      let matchedBy: string | undefined;
      const idNum = Number(identKey(idVal));
      if (admVal && admMap.has(identKey(admVal))) {
        student = admMap.get(identKey(admVal));
        matchedBy = "admission";
      } else if (idVal && Number.isInteger(idNum) && byId.has(idNum)) {
        student = byId.get(idNum);
        matchedBy = "id";
      } else if (rollVal && rollMap.has(identKey(rollVal))) {
        student = rollMap.get(identKey(rollVal));
        matchedBy = "roll";
      } else if (nameVal && nameMap.has(nameKey(nameVal))) {
        student = nameMap.get(nameKey(nameVal));
        matchedBy = "name";
      }

      const hasMarkText = markCols.some((c) => values[c.index].trim() !== "");

      const errors: string[] = [];
      let willCreateStudent = false;
      if (!student && hasMarkText) {
        if (autoCreate && (nameVal || admVal || rollVal)) {
          willCreateStudent = true;
        } else if (usableIdCols.length === 0) {
          errors.push("No usable identifier column (Roll No / Admission No / Student ID / Name) — see the template.");
        } else {
          errors.push("Student not found — check Roll No / Admission No / Name.");
        }
      }
      if (student && seenStudents.has(student.id)) {
        errors.push(`Duplicate row for ${student.full_name}.`);
      }
      if (student) seenStudents.add(student.id);
      if (willCreateStudent) {
        const newKey = norm(nameVal || admVal || rollVal);
        if (seenNewStudents.has(newKey)) errors.push(`Duplicate new student row for ${nameVal || admVal || rollVal}.`);
        else seenNewStudents.add(newKey);
      }

      // entries per subject (existing DB subject or one that will be created)
      const entryMap = new Map<SubjectRef, RowEntry>();
      const subjectRefs: SubjectRef[] = Array.from(
        new Set(markCols.map((c) => subjectRefOf(c)).filter(Boolean)),
      ) as SubjectRef[];
      for (const sid of subjectRefs) {
        const col = markCols.find((c) => subjectRefOf(c) === sid)!;
        const name = col.autoSubject?.name ?? subjects.find((s) => s.id === col.subjectId)?.name ?? `Subject ${sid}`;
        entryMap.set(sid, { subjectId: sid, subjectName: name });
      }
      for (const c of markCols) {
        const sid = subjectRefOf(c);
        const e = entryMap.get(sid)!;
        const autoSub = c.autoSubject;
        const sub = autoSub ? undefined : subjects.find((x) => x.id === c.subjectId);
        const subName = autoSub?.name ?? sub?.name ?? "Subject";
        const parsed = parseMark(values[c.index]);
        if (parsed.error) {
          errors.push(`${subName}: ${parsed.error}`);
          continue;
        }
        if (parsed.absent) e.absent = true;
        if (parsed.value === undefined) continue;
        if (c.kind === "theory") {
          const maxTheory = autoSub ? Number.POSITIVE_INFINITY : (sub?.full_marks || 0);
          if (parsed.value > maxTheory)
            errors.push(`${subName}: theory ${parsed.value} exceeds max ${sub?.full_marks}`);
          else e.theory = parsed.value;
        } else {
          const maxP = autoSub ? Number.POSITIVE_INFINITY : (sub?.practical_marks || 0);
          const hasPractical = autoSub ? true : !!sub?.has_practical;
          if (!hasPractical || maxP <= 0) {
            if (parsed.value > 0 && !autoSub) errors.push(`${subName}: no practical marks are configured`);
            else e.practical = parsed.value;
          } else {
            if (parsed.value > maxP) errors.push(`${subName}: practical ${parsed.value} exceeds max ${maxP}`);
            else e.practical = parsed.value;
          }
        }
      }

      // remarks columns
      const remarksCols = columns.filter((c) => c.kind === "remarks");
      for (const c of remarksCols) {
        const val = values[c.index].trim();
        if (!val) continue;
        if (c.subjectId) {
          const e = entryMap.get(c.subjectId);
          if (e) e.remarks = val;
        } else {
          // global: attach to first subject entry that has marks
          let target: RowEntry | undefined;
          for (const sid of subjectRefs) {
            const e = entryMap.get(sid)!;
            if (e.theory !== undefined || e.practical !== undefined) {
              target = e;
              break;
            }
          }
          if (target) {
            target.remarks = target.remarks ? `${target.remarks}; ${val}` : val;
          } else if (subjectRefs.length === 1) {
            const e = entryMap.get(subjectRefs[0]);
            if (e) e.remarks = val;
          }
        }
      }

      // keep only entries that have at least one mark value or absent flag
      const entries: RowEntry[] = [];
      for (const sid of subjectRefs) {
        const e = entryMap.get(sid)!;
        if (e.theory !== undefined || e.practical !== undefined || e.absent) {
          entries.push(e);
        }
      }

      const status: ParsedRow["status"] =
        errors.length > 0 ? "error" : entries.length === 0 ? "empty" : "ready";

      return {
        excelRow: lastHeaderIdx + 2 + ri,
        student,
        matchedBy,
        identity,
        willCreateStudent,
        entries,
        errors,
        hasMarkText,
        status,
      };
    });

    const idColsCount = idCols.length;
    const markColsCount = markCols.length;

    return {
      headerRow,
      columns,
      problems,
      rows,
      idColsCount,
      markColsCount,
      usableIdColsCount: usableIdCols.length,
      hasSymbolOnly: columns.some((c) => c.kind === "symbol") && usableIdCols.length === 0,
      autoSubjects: markCols
        .filter((c) => c.autoSubject)
        .map((c) => c.autoSubject!)
        .filter((a, i, arr) => arr.findIndex((x) => norm(x.name) === norm(a.name)) === i),
      willCreateStudents: rows.filter((r) => r.willCreateStudent).length,
    };
  }, [sheet, subjects, selSubject, roster, sortedSubjects, autoCreate]);

  // ---------- file reading ----------
  const pickFile = async (file?: File | null) => {
    if (!file) return;
    setImported(false);
    setJustSaved(new Set());
    if (!/\.(xlsx|xlsm|xls|csv)$/i.test(file.name)) {
      toast.error("Only .xlsx / .xls / .csv files work");
      return;
    }
    setReading(true);
    try {
      const buffer = await file.arrayBuffer();
      const X = await import("xlsx");
      const workbook = X.read(buffer, { type: "array", cellDates: true });
      const sheetObj = workbook.Sheets[workbook.SheetNames[0]];
      const grid = X.utils.sheet_to_json<unknown[]>(sheetObj, {
        header: 1,
        defval: "",
        blankrows: false,
        raw: false,
      });
      if (!grid.length) {
        toast.error("That sheet is empty");
        return;
      }
      const normGrid = grid.map((r: any) => (Array.isArray(r) ? r.map(cellText) : [cellText(r)]));
      // Class and section are often printed above the table, not as a column.
      const titleText = normGrid.slice(0, 8).flat().join(" ");
      const cm = titleText.match(/class\s*[:：]?\s*([a-z0-9\u0900-\u097f]+)/i);
      const sm = titleText.match(/section\s*[:：]?\s*([a-z0-9\u0900-\u097f]+)/i);
      setDetectedClass(cm?.[1] || "");
      setDetectedSection(sm?.[1] || "");
      setSheet({ fileName: file.name, grid: normGrid });
      if (cm || sm) toast.success(`Class auto-detected: ${cm?.[1] || "?"}${sm?.[1] ? ` · Section ${sm[1]}` : ""}`);
    } catch {
      toast.error("Could not read that file — is it really an Excel workbook?");
    } finally {
      setReading(false);
    }
  };

  const clearSheet = () => {
    setSheet(null);
    setDetectedClass("");
    setDetectedSection("");
    setImported(false);
    setJustSaved(new Set());
    if (inputRef.current) inputRef.current.value = "";
  };

  // ---------- template download ----------
  const downloadTemplate = async () => {
    if (!roster.length) {
      toast.error("Students not loaded yet — pick a class first");
      return;
    }
    try {
      const X = await import("xlsx");
      const sortedRoster = [...roster].sort((a, b) => {
        const an = Number(a.roll_no);
        const bn = Number(b.roll_no);
        if (!isNaN(an) && !isNaN(bn)) return an - bn;
        return a.roll_no.localeCompare(b.roll_no) || a.full_name.localeCompare(b.full_name);
      });

      const head: string[] = ["Roll No", "Student Name", "Admission No"];
      const subjectCols: { subject: Subject; kind: "theory" | "practical" }[] = [];
      const templateSubjects = selSubject
        ? [subjects.find((s) => s.id === selSubject)].filter(Boolean)
        : subjects.filter((s) => !selClass || !s.class_rooms?.length || s.class_rooms.includes(selClass));
      for (const s of templateSubjects as Subject[]) {
        subjectCols.push({ subject: s, kind: "theory" });
        if (s.has_practical) subjectCols.push({ subject: s, kind: "practical" });
      }
      subjectCols.forEach(({ subject, kind }) => {
        head.push(kind === "theory" ? (subject.has_practical ? `${subject.name} Theory` : subject.name) : `${subject.name} Practical`);
      });
      head.push("Remarks");

      const rows: string[][] = [head];
      sortedRoster.forEach((s) => {
        const row: string[] = [s.roll_no ?? "", s.full_name ?? "", s.admission_no ?? ""];
        subjectCols.forEach(() => row.push(""));
        row.push("");
        rows.push(row);
      });

      const ws = X.utils.aoa_to_sheet(rows);
      ws["!cols"] = [
        { wch: 10 },
        { wch: 26 },
        { wch: 14 },
        ...subjectCols.map(() => ({ wch: 14 })),
        { wch: 22 },
      ];
      const wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, ws, "Marks");
      const notes = [
        ["Marks import template — how to fill"],
        [""],
        ["1. Do not change Roll No, Student Name or Admission No — they identify the student."],
        ["2. Enter marks as numbers only. Leave a cell blank to keep whatever is already saved."],
        ['3. Use "AB" (or "Absent") for an absent student — it is stored as 0.'],
        ["4. Do not exceed the subject's full marks / practical marks."],
        ["5. Upload this file under Examination → Excel Marks Entry, then press Import."],
        ["6. Re-uploading is safe: existing marks for the same student + subject are updated."],
        [""],
        ["Class: " + (allClassRooms.find((c) => c.id === selClass)?.name || "")],
        ["Exam type: " + (examTypes.find((e) => e.id === selExamType)?.name || "")],
        ["Session: " + (currentYear?.name || "")],
      ];
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(notes), "Read me");

      const className = allClassRooms.find((c) => c.id === selClass)?.name || "class";
      const examName = examTypes.find((e) => e.id === selExamType)?.name || "exam";
      X.writeFile(wb, `Marks_Template_${className}_${examName}.xlsx`.replace(/\s+/g, "_"));
    } catch {
      toast.error("Could not build the template");
    }
  };

  // ---------- import ----------
  const handleImport = async () => {
    if (!parsed) return;
    if (!autoCreate && !exam) return;
    const readyRows = parsed.rows.filter((r) => r.status === "ready");
    if (!readyRows.length) return;
    setImporting(true);
    try {
      if (autoCreate) {
        // Everything the sheet names is sent as-is; the backend creates any
        // missing class / section / exam type / subject / student first.
        // The sheet's own highest marks define each subject's maximum — a
        // 75-mark theory column must not be stored as "out of 100", otherwise
        // everyone falls into the NG grade band.
        const observed = new Map<string, { theory: number; practical: number }>();
        for (const r of parsed.rows) {
          for (const e of r.entries) {
            const key = norm(e.subjectName);
            const o = observed.get(key) || { theory: 0, practical: 0 };
            if (e.theory !== undefined && Number.isFinite(e.theory)) o.theory = Math.max(o.theory, e.theory);
            if (e.practical !== undefined && Number.isFinite(e.practical)) o.practical = Math.max(o.practical, e.practical);
            observed.set(key, o);
          }
        }
        const subjectDefs = new Map<string, { name: string; full_marks: number; practical_marks: number; has_practical: boolean }>();
        for (const c of parsed.columns) {
          if (c.kind !== "theory" && c.kind !== "practical") continue;
          const name = c.autoSubject?.name ?? subjects.find((s) => s.id === c.subjectId)?.name;
          if (!name) continue;
          const key = norm(name);
          const def = subjectDefs.get(key) || { name, full_marks: 0, practical_marks: 0, has_practical: false };
          const o = observed.get(key);
          if (c.kind === "theory" && o?.theory) def.full_marks = Math.max(def.full_marks, Math.ceil(o.theory));
          if (c.kind === "practical") {
            def.has_practical = true;
            if (o?.practical) def.practical_marks = Math.max(def.practical_marks, Math.ceil(o.practical));
          }
          subjectDefs.set(key, def);
        }

        const rowsPayload = readyRows.map((r) => ({
          student_id: r.student?.id ?? null,
          roll_no: r.identity.roll,
          admission_no: r.identity.admission,
          full_name: r.identity.name,
          marks: r.entries.flatMap((e) => {
            const list: any[] = [];
            if (e.theory !== undefined) list.push({ subject: e.subjectName, kind: "theory", value: e.theory, remarks: e.remarks ?? "" });
            if (e.practical !== undefined) list.push({ subject: e.subjectName, kind: "practical", value: e.practical, remarks: e.remarks ?? "" });
            if (list.length === 0 && e.absent) list.push({ subject: e.subjectName, kind: "theory", value: 0, remarks: e.remarks ?? "" });
            return list;
          }),
        }));

        const res = await examApi.importExcel({
          academic_year: yearId,
          class_name: sheetClass.trim(),
          section_name: sheetSection.trim(),
          exam_type_name: sheetExamType.trim(),
          subjects: Array.from(subjectDefs.values()),
          rows: rowsPayload,
        });
        const data = res.data || {};
        const made = data.created || {};
        const extra = [
          made.class_room ? "1 class" : "",
          made.section ? "1 section" : "",
          made.exam_type ? "1 exam type" : "",
          (made.subjects || []).length ? `${made.subjects.length} subject(s)` : "",
          (made.students || []).length ? `${made.students.length} student(s)` : "",
        ].filter(Boolean);
        setImported(true);
        setJustSaved(new Set());
        setImportVersion((v) => v + 1);
        toast.success(
          `🎉 ${data.marks_saved ?? 0} marks saved for ${readyRows.length} students` +
            (extra.length ? ` · created: ${extra.join(", ")}` : ""),
        );
        return;
      }

      const payload: any[] = [];
      const savedKeys = new Set<string>();
      readyRows.forEach((r) => {
        r.entries.forEach((e) => {
          payload.push({
            exam: exam!.id,
            subject: e.subjectId,
            student: r.student!.id,
            theory_marks: e.theory ?? (e.absent ? 0 : 0),
            practical_marks: e.practical ?? 0,
            remarks: e.remarks ?? "",
          });
          savedKeys.add(`${r.student!.id}:${e.subjectId}`);
        });
      });
      // chunk to avoid huge requests
      const CHUNK = 500;
      for (let i = 0; i < payload.length; i += CHUNK) {
        await examApi.bulkMarks(payload.slice(i, i + CHUNK));
      }
      setJustSaved(savedKeys);
      setImported(true);
      setImportVersion((v) => v + 1);
      toast.success(`🎉 ${payload.length} mark entries saved for ${readyRows.length} students`);
    } catch (e: any) {
      toast.error(
        "Import failed: " +
          (e?.response?.data?.detail ||
            (typeof e?.response?.data === "string" ? e.response.data : JSON.stringify(e?.response?.data)) ||
            e?.message ||
            "Unknown error"),
      );
    } finally {
      setImporting(false);
    }
  };

  // ---------- derived stats ----------
  const stats = useMemo(() => {
    if (!parsed) return null;
    const ready = parsed.rows.filter((r) => r.status === "ready").length;
    const empty = parsed.rows.filter((r) => r.status === "empty").length;
    const err = parsed.rows.filter((r) => r.status === "error").length;
    const entries = parsed.rows.reduce((a, r) => a + r.entries.length, 0);
    const overwrite = parsed.rows.reduce((a, r) => {
      if (r.status !== "ready" || !r.student) return a;
      return a + r.entries.filter((e) => existing.has(`${r.student!.id}:${e.subjectId}`)).length;
    }, 0);
    const newStudents = parsed.rows.filter((r) => r.status === "ready" && r.willCreateStudent).length;
    return { ready, empty, err, entries, overwrite, newStudents };
  }, [parsed, existing]);

  const detectedSubjects = useMemo(() => {
    if (!parsed) return [] as DisplaySubject[];
    const list: DisplaySubject[] = [];
    const seen = new Set<string>();
    parsed.columns.forEach((c) => {
      if (c.kind !== "theory" && c.kind !== "practical") return;
      const key = String(subjectRefOf(c));
      if (seen.has(key)) return;
      seen.add(key);
      if (c.autoSubject) {
        list.push({
          key,
          name: c.autoSubject.name,
          full_marks: 100,
          pass_marks: 35,
          practical_marks: 50,
          practical_pass_marks: 17,
          has_practical: true,
          isAuto: true,
        });
      } else {
        const s = subjects.find((x) => x.id === c.subjectId);
        if (!s) return;
        list.push({
          key,
          name: s.name,
          full_marks: s.full_marks ?? 100,
          pass_marks: s.pass_marks ?? 35,
          practical_marks: s.practical_marks ?? 0,
          practical_pass_marks: s.practical_pass_marks ?? 0,
          has_practical: !!s.has_practical,
        });
      }
    });
    return list;
  }, [parsed, subjects]);

  const autoSetupReady = !autoCreate || !!(sheetClass.trim() && sheetExamType.trim());
  const canImport = !!parsed && (autoCreate || parsed.problems.length === 0) &&
    (autoCreate || !!exam) && !!stats && stats.ready > 0 && autoSetupReady && !importing;

  // A "ready" row in the preview is not enough on its own. Tell the user
  // exactly why Import is still greyed out instead of leaving it a mystery.
  const missingSetup = [
    !sheetClass.trim() && "Class name",
    !sheetExamType.trim() && "Exam Type name",
  ].filter(Boolean) as string[];
  const disabledReason = !parsed
    ? "Upload an Excel file first."
    : !stats || stats.ready === 0
      ? "No rows with marks were recognised — check the column mapping above."
      : !autoSetupReady
        ? `Fill in ${missingSetup.join(" and ")} above (or pick them in the filters) to enable Import.`
        : !autoCreate && parsed.problems.length > 0
          ? "Fix the red column-mapping problems above to enable Import."
          : !autoCreate && !exam
            ? "Select an Exam Type above (or enable Auto-create) to prepare the exam."
            : importing
              ? "Saving…"
              : null;

  const blocked = !yearId
    ? "year"
    : autoCreate
      ? (!autoSetupReady ? "setup" : null)
      : (!selClass
        ? "class"
        : rosterLoading && roster.length === 0
          ? "loading-roster"
          : roster.length === 0
            ? "roster"
            : examError
              ? "exam-error"
              : !exam && selExamType
                ? "preparing"
                : null);

  // ---------- render ----------
  const className = allClassRooms.find((c) => c.id === selClass)?.name || "";
  const examTypeName = examTypes.find((t) => t.id === selExamType)?.name || "";
  const sectionName = sectionList.find((s) => s.id === selSection)?.name || "All";

  return (
    <div className="animate-fadeIn space-y-3.5">
      <NoticeBar tone="sky" emoji="📥">
        <b>Marks Entry by Excel</b> — download the template, fill marks in Excel, upload it here. Nothing is saved until you press Import.
      </NoticeBar>

      {/* Filters */}
      <Panel className="px-3 py-2.5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <Field label="Class *" required>
            <SearchableSelect
              value={selClass}
              onChange={(v) => {
                setSelClass(Number(v));
                setSelSection(0);
                setSelExamType(0);
                setSelSubject(0);
                clearSheet();
              }}
              options={[
                { value: 0, label: "Select Class" },
                ...allClassRooms
                  .sort((a, b) => (a.order || 0) - (b.order || 0))
                  .map((c) => ({ value: c.id, label: c.name })),
              ]}
              className={themeInputCls(theme)}
              placeholder="Class..."
            />
          </Field>
          <Field label="Section *" required>
            <SearchableSelect
              value={selSection}
              onChange={(v) => {
                setSelSection(Number(v));
                clearSheet();
              }}
              options={[
                { value: 0, label: "All" },
                ...sectionList.map((s) => ({ value: s.id, label: s.name })),
              ]}
              className={themeInputCls(theme)}
              placeholder="Section..."
              disabled={!selClass}
            />
          </Field>
          <Field label="Exam Type *" required>
            <SearchableSelect
              value={selExamType}
              onChange={(v) => {
                setSelExamType(Number(v));
                clearSheet();
              }}
              options={[
                { value: 0, label: "Select Exam Type" },
                ...examTypes.map((e) => ({ value: e.id, label: e.name })),
              ]}
              className={themeInputCls(theme)}
              placeholder="Exam Type..."
              disabled={!selClass}
            />
          </Field>
          <Field label="Subject (optional)" hint="Leave empty to import ALL subjects from a wide sheet.">
            <SearchableSelect
              value={selSubject}
              onChange={(v) => {
                setSelSubject(Number(v));
                // re-parse happens automatically via useMemo
              }}
              options={[
                { value: 0, label: "All subjects (wide sheet)" },
                ...subjects.map((s) => ({ value: s.id, label: s.name })),
              ]}
              className={themeInputCls(theme)}
              placeholder="Subject..."
              disabled={!selClass}
            />
          </Field>
        </div>
      </Panel>

      {/* Auto-create: every field named in the sheet becomes a DB record */}
      <Panel className="px-3 py-2.5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <p className="text-[12px] font-bold text-slate-700">✨ Auto-create fields from the sheet</p>
            <p className="text-[11px] text-slate-400">
              Class, section, exam type, subjects ra students DB ma chaina bhane sheet ko name bata bani — tyaspachi marks upload hunchha.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-[12px] font-bold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={autoCreate}
              onChange={(e) => setAutoCreate(e.target.checked)}
              className="w-4 h-4 accent-sky-500"
            />
            Enabled
          </label>
        </div>
        {autoCreate && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 mt-2.5">
            <Field label="Class name" hint="Auto-created if missing">
              <input className={themeInputCls(theme)} value={sheetClass} onChange={(e) => setSheetClass(e.target.value)} placeholder="e.g. Ten" />
            </Field>
            <Field label="Section name" hint="Optional — auto-created if missing">
              <input className={themeInputCls(theme)} value={sheetSection} onChange={(e) => setSheetSection(e.target.value)} placeholder="e.g. A" />
            </Field>
            <Field label="Exam Type name" hint="Auto-created if missing">
              <input className={themeInputCls(theme)} value={sheetExamType} onChange={(e) => setSheetExamType(e.target.value)} placeholder="e.g. First Terminal" />
            </Field>
          </div>
        )}
      </Panel>

      {selClass > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <Badge tone="sky">🗓️ Session: {currentYear?.name || "—"}</Badge>
          {className && <Badge tone="indigo">🏫 Class: {className}</Badge>}
          <Badge tone="emerald">👥 Section: {sectionName}</Badge>
          {examTypeName && <Badge tone="amber">📝 Exam: {examTypeName}</Badge>}
          {selSubject > 0 && (
            <Badge tone="violet">📚 Subject: {subjects.find((s) => s.id === selSubject)?.name}</Badge>
          )}
        </div>
      )}
      {autoCreate && (
        <div className="flex items-center gap-2 flex-wrap">
          {sheetClass.trim() && <Badge tone="indigo">🏫 Will create/use class: {sheetClass.trim()}</Badge>}
          {sheetSection.trim() && <Badge tone="emerald">👥 Section: {sheetSection.trim()}</Badge>}
          {sheetExamType.trim() && <Badge tone="amber">📝 Exam type: {sheetExamType.trim()}</Badge>}
          {parsed?.autoSubjects.length ? (
            <Badge tone="violet">✨ {parsed.autoSubjects.length} subject(s) will be created</Badge>
          ) : null}
          {parsed?.willCreateStudents ? (
            <Badge tone="rose">👤 {parsed.willCreateStudents} new student(s)</Badge>
          ) : null}
        </div>
      )}

      {blocked === "year" ? (
        <Panel>
          <EmptyState theme={theme} emoji="🎯" title="Select an academic session" hint="Pick the active session on the filter above first." />
        </Panel>
      ) : blocked === "setup" ? (
        <Panel>
          <EmptyState theme={theme} emoji="✨" title="Name the class and exam type" hint="Auto-create mode is on — type the Class and Exam Type exactly as they appear in your sheet." />
        </Panel>
      ) : blocked === "class" ? (
        <Panel>
          <EmptyState theme={theme} emoji="🏫" title="Select a Class to begin" hint="Pick the class whose marks you want to import." />
        </Panel>
      ) : blocked === "loading-roster" ? (
        <Panel>
          <LoadingState theme={theme} label="Loading students…" />
        </Panel>
      ) : blocked === "roster" ? (
        <Panel>
          <EmptyState theme={theme} emoji="👤" title="No students found" hint={`Session: ${currentYear?.name} · Class: ${className} · Section: ${sectionName}`} />
        </Panel>
      ) : blocked === "exam-error" ? (
        <Panel>
          <EmptyState theme={theme} emoji="😵" title="Exam problem" hint={examError || ""} />
        </Panel>
      ) : blocked === "preparing" ? (
        <Panel>
          <LoadingState theme={theme} label="Preparing exam…" />
        </Panel>
      ) : (
        <>
          {/* Step 1: template + upload */}
          <Panel className="p-3.5">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
              <SectionTitle emoji="①" title="Download template & upload your sheet" sub="Get the roster pre-filled, fill marks in Excel, then drop the file here." />
              <button
                onClick={downloadTemplate}
                className="px-3.5 py-2 text-sm font-bold text-sky-600 hover:bg-sky-100 rounded-xl transition-colors flex items-center gap-1.5"
              >
                <FileDown size={15} /> Download template
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-2">
                <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">How it works</p>
                <ol className="space-y-1.5 text-[12px] text-slate-600 list-decimal list-inside">
                  <li>Download the template (students already listed with Roll / Name / Admission).</li>
                  <li>Fill marks as numbers. Leave a cell blank to keep what's already saved.</li>
                  <li>Use <b>AB</b> for absent students — stored as 0.</li>
                  <li>Upload here, check the preview, then press Import.</li>
                </ol>
                <p className="text-[11px] text-slate-400 mt-2">
                  Supports both single-subject sheets and wide multi-subject sheets (one column per subject). Re-uploading is safe — existing marks are updated, not duplicated.
                </p>
              </div>

              <label className="block rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/50 p-6 text-center cursor-pointer transition-all hover:border-sky-400 hover:bg-sky-50">
                <input
                  ref={inputRef}
                  type="file"
                  accept=".xlsx,.xlsm,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    void pickFile(f);
                  }}
                />
                <span className="text-3xl">{reading ? "⏳" : "📄"}</span>
                <p className="mt-2 text-sm font-bold text-slate-700">
                  {reading ? "Reading your sheet…" : sheet ? "🔄 Choose a different file" : "Click to choose your Excel file"}
                </p>
                <p className="mt-1 text-xs text-slate-400">.xlsx / .xls / .csv · first sheet is read · first row = headers</p>
              </label>
            </div>

            {sheet && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Badge tone="sky">📎 {sheet.fileName}</Badge>
                <Badge tone="violet">{parsed?.rows.length ?? 0} rows</Badge>
                <Badge tone="slate">{parsed?.columns.length ?? 0} columns</Badge>
                <Badge tone="emerald">{detectedSubjects.length} subject(s) detected</Badge>
                <button onClick={clearSheet} className="ml-auto text-xs font-bold text-slate-400 hover:text-rose-500 transition-colors">
                  ✕ Clear
                </button>
              </div>
            )}
          </Panel>

          {/* Step 2: preview */}
          {sheet && parsed && (
            <Panel className="p-3.5">
              <SectionTitle emoji="②" title="Check the mapping & preview" sub="Each column below has been matched automatically. Fix any red items, then import." />

              {parsed.hasSymbolOnly && (
                <NoticeBar tone="amber" emoji="⚠️">
                  Symbol numbers can't be matched on their own — add a Roll No / Admission No / Name column, or use the downloaded template.
                </NoticeBar>
              )}

              {parsed.idColsCount === 0 && (
                <NoticeBar tone="rose" emoji="🚫">
                  No identifier column found (Roll No / Admission No / Student ID / Name). Download the template to see the expected layout.
                </NoticeBar>
              )}

              {parsed.markColsCount === 0 && (
                <NoticeBar tone="rose" emoji="🚫">
                  No marks column found. If your sheet uses a single "Marks"/"Total" column, pick that subject above. Otherwise add columns like "English Theory" / "English Practical".
                </NoticeBar>
              )}

              {parsed.problems.length > 0 && (
                <NoticeBar tone="rose" emoji="🚫">
                  <div className="space-y-0.5">
                    {parsed.problems.map((p, i) => (
                      <div key={i}>{p}</div>
                    ))}
                  </div>
                </NoticeBar>
              )}

              {/* column mapping chips */}
              <div className="mt-3">
                <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider mb-1.5">Column mapping</p>
                <div className="flex flex-wrap gap-1.5">
                  {parsed.columns.map((c, i) => {
                    const cls =
                      c.problem
                        ? "bg-rose-50 text-rose-600 border border-rose-300"
                        : c.kind === "roll" || c.kind === "admission" || c.kind === "student_id" || c.kind === "name"
                          ? "bg-sky-50 text-sky-700 border border-sky-200"
                          : c.kind === "theory"
                            ? "bg-violet-50 text-violet-700 border border-violet-200"
                            : c.kind === "practical"
                              ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                              : c.kind === "remarks"
                                ? "bg-amber-50 text-amber-700 border border-amber-200"
                                : "bg-slate-100 text-slate-500 border border-slate-200";
                    return (
                      <span key={i} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold border ${cls}`}>
                        {c.header || `Col ${c.index + 1}`} <span className="opacity-60">→</span> {c.chip}
                      </span>
                    );
                  })}
                </div>
              </div>

              {stats && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Badge tone="emerald">✓ {stats.ready} ready</Badge>
                  <Badge tone="slate">— {stats.empty} no marks (skipped)</Badge>
                  {stats.err > 0 && <Badge tone="rose">✗ {stats.err} need fixing</Badge>}
                  <Badge tone="violet">{stats.entries} mark entries</Badge>
                  {stats.newStudents > 0 && <Badge tone="rose">✨ {stats.newStudents} student(s) will be created</Badge>}
                  {stats.overwrite > 0 && <Badge tone="amber">↻ {stats.overwrite} will overwrite existing</Badge>}
                </div>
              )}

              {/* preview table */}
              <div className="mt-3 overflow-x-auto rounded-xl border border-slate-100">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Excel Marks Tab</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th className="w-8">#</Th>
                      <Th>Student</Th>
                      {detectedSubjects.map((s) => (
                        <Th key={s.key} align="right">
                          {s.name}
                          <span className="block text-[9px] font-semibold text-slate-300 normal-case tracking-normal">
                            {s.full_marks}/{s.pass_marks}
                            {s.has_practical ? ` + ${s.practical_marks}/${s.practical_pass_marks}` : ""}
                            {s.isAuto ? " · will create" : ""}
                          </span>
                        </Th>
                      ))}
                      <Th>Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.rows.slice(0, 300).map((row, ri) => {
                      const isErr = row.status === "error";
                      const isEmpty = row.status === "empty";
                      const key = row.student ? `${row.student.id}` : "";
                      return (
                        <tr
                          key={ri}
                          className={`border-b border-slate-50 last:border-0 ${isErr ? "bg-rose-50/40" : isEmpty ? "bg-slate-50/40" : ""}`}
                        >
                          <td className="px-3 py-2 text-[11px] text-slate-400">{row.excelRow}</td>
                          <td className="px-3 py-2">
                            {row.student ? (
                              <>
                                <div className="font-semibold text-slate-700 text-[13px]">{row.student.full_name}</div>
                                <div className="text-[10px] text-slate-400">
                                  Roll {row.student.roll_no || "—"} · Adm {row.student.admission_no || "—"}
                                  {row.matchedBy ? ` · matched by ${row.matchedBy}` : ""}
                                </div>
                              </>
                            ) : (
                              <div>
                                <div className="font-semibold text-slate-600 text-[13px]">
                                  {row.identity.name || row.identity.admission || row.identity.roll || "—"}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  Roll {row.identity.roll || "—"} · Adm {row.identity.admission || "—"}
                                  {row.willCreateStudent ? " · ✨ will create" : " — not matched —"}
                                </div>
                              </div>
                            )}
                          </td>
                          {detectedSubjects.map((s) => {
                            const e = row.entries.find((x) => x.subjectId === s.key);
                            if (!e) return <td key={s.key} className="px-3 py-2 text-right text-slate-300">—</td>;
                            const t = e.theory !== undefined ? e.theory : "—";
                            const p = e.practical !== undefined ? e.practical : null;
                            const showP = parsed.columns.some((c) => c.kind === "practical" && subjectRefOf(c) === s.key);
                            return (
                              <td key={s.key} className="px-3 py-2 text-right">
                                <span className="font-bold text-slate-700">{t}</span>
                                {showP && (
                                  <span className="text-slate-400"> / {p !== null ? p : "—"}</span>
                                )}
                                {e.absent && (
                                  <span className="ml-1 text-[10px] font-bold text-amber-600">AB</span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-3 py-2">
                            {isErr ? (
                              <span className="text-[11px] text-rose-600" title={row.errors.join(" · ")}>
                                {row.errors.join(" · ")}
                              </span>
                            ) : isEmpty ? (
                              <span className="text-[11px] text-slate-400">no marks</span>
                            ) : (
                              <div className="flex flex-col gap-0.5">
                                <Badge tone="emerald">✓ ready</Badge>
                                {row.student &&
                                  row.entries.map((e) => {
                                    const k = `${row.student!.id}:${e.subjectId}`;
                                    if (justSaved.has(k)) return <Badge key={k} tone="emerald">✓ saved</Badge>;
                                    if (existing.has(k)) return <Badge key={k} tone="amber">↻ update</Badge>;
                                    return null;
                                  })}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {parsed.rows.length > 300 && (
                      <tr>
                        <td colSpan={2 + detectedSubjects.length + 1} className="px-3 py-2 text-center text-[11px] text-slate-400">
                          Showing 300 of {parsed.rows.length} rows.
                        </td>
                      </tr>
                    )}
                    {parsed.rows.length === 0 && (
                      <tr>
                        <td colSpan={2 + detectedSubjects.length + 1} className="px-3 py-6 text-center text-[11px] text-slate-400">
                          No data rows found below the header.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {imported && (
                <NoticeBar tone="emerald" emoji="🎉">
                  Import finished. {stats?.entries ?? 0} mark entries saved for {stats?.ready ?? 0} students.
                  {onOpenTab && (
                    <button
                      onClick={() => onOpenTab("marks-details")}
                      className="ml-2 underline font-bold text-emerald-700 hover:text-emerald-900"
                    >
                      Open Marks Details →
                    </button>
                  )}
                </NoticeBar>
              )}

              <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
                <p className={`text-[11px] font-semibold ${disabledReason ? "text-amber-600" : "text-slate-400"}`}>
                  {disabledReason ?? "Nothing is saved until you press Import. Re-uploading updates existing marks."}
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={clearSheet}
                    className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
                  >
                    Clear
                  </button>
                  <button
                    onClick={handleImport}
                    disabled={!canImport}
                    title={disabledReason ?? undefined}
                    className={`px-5 py-2 text-sm font-bold bg-gradient-to-r ${theme.btn} text-white rounded-xl shadow-lg ${theme.btnShadow} hover:shadow-xl transition-all disabled:opacity-40`}
                  >
                    {importing ? "Saving…" : `📥 Import ${stats?.entries ?? 0} marks`}
                  </button>
                </div>
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
