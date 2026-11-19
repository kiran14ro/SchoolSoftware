import { lazy } from 'react';
import { academicYears, examApi, faculties, feeHeads, levels, programs, schoolSetup } from '../api';
import type { AcademicYear, ClassRoom, ExamType, Faculty, Grade, Level, Program, Section, Subject } from '../types';
import SimpleCrudTab from '../components/SimpleCrudTab';
import { THEMES } from './themes';
import type { SetupGroup } from './types';

// Tab bodies are code-split. Importing them statically made /setup pull 31
// modules (~9k lines) before it could paint, even though only one tab is ever
// visible. Each tab's module is now fetched the first time that tab is opened.
const AcademicYearTab = lazy(() => import('./tabs/academic').then(m => ({ default: m.AcademicYearTab })));
const ClassSetupTab = lazy(() => import('./tabs/academic').then(m => ({ default: m.ClassSetupTab })));
const ClassSubjectMapper = lazy(() => import('./tabs/ClassSubjectMapper').then(m => ({ default: m.ClassSubjectMapper })));
const SectionsTab = lazy(() => import('./tabs/academic').then(m => ({ default: m.SectionsTab })));
const SubjectDataTable = lazy(() => import('./tabs/academic').then(m => ({ default: m.SubjectDataTable })));
const SubjectSelector = lazy(() => import('./tabs/academic').then(m => ({ default: m.SubjectSelector })));

const DivisionConfig = lazy(() => import('./tabs/examination').then(m => ({ default: m.DivisionConfig })));
const RemarksConfig = lazy(() => import('./tabs/examination').then(m => ({ default: m.RemarksConfig })));
const EvaluationConfig = lazy(() => import('./tabs/examination').then(m => ({ default: m.EvaluationConfig })));
const CASTitleConfig = lazy(() => import('./tabs/examination').then(m => ({ default: m.CASTitleConfig })));
const MarkDerivationConfig = lazy(() => import('./tabs/examination').then(m => ({ default: m.MarkDerivationConfig })));
const ResultPublishConfig = lazy(() => import('./tabs/examination').then(m => ({ default: m.ResultPublishConfig })));

const DiscountConfig = lazy(() => import('./tabs/finance').then(m => ({ default: m.DiscountConfig })));
const FineConfig = lazy(() => import('./tabs/finance').then(m => ({ default: m.FineConfig })));
const ReceiptConfig = lazy(() => import('./tabs/finance').then(m => ({ default: m.ReceiptConfig })));

const CertificatesTab = lazy(() => import('./tabs/certificate').then(m => ({ default: m.CertificatesTab })));
const IDCardTab = lazy(() => import('./tabs/certificate').then(m => ({ default: m.IDCardTab })));
const ReportCardTab = lazy(() => import('./tabs/certificate').then(m => ({ default: m.ReportCardTab })));

const SMSSettings = lazy(() => import('./tabs/communication').then(m => ({ default: m.SMSSettings })));
const EmailSettings = lazy(() => import('./tabs/communication').then(m => ({ default: m.EmailSettings })));
const NotificationSettings = lazy(() => import('./tabs/communication').then(m => ({ default: m.NotificationSettings })));

const AIProviderAutoSetup = lazy(() => import('./tabs/ai').then(m => ({ default: m.AIProviderAutoSetup })));
const AIFeaturesTab = lazy(() => import('./tabs/ai').then(m => ({ default: m.AIFeaturesTab })));
const AIPermissionsTab = lazy(() => import('./tabs/ai').then(m => ({ default: m.AIPermissionsTab })));

const DepartmentSetupPage = lazy(() => import('../pages/staff/DepartmentSetupPage'));
const DesignationSetupPage = lazy(() => import('../pages/staff/DesignationSetupPage'));
const StaffTypeSetupPage = lazy(() => import('../pages/staff/StaffTypeSetupPage'));
const EmploymentTypeSetupPage = lazy(() => import('../pages/staff/EmploymentTypeSetupPage'));
const ShiftSetupPage = lazy(() => import('../pages/staff/ShiftSetupPage'));
const DocumentTypeSetupPage = lazy(() => import('../pages/staff/DocumentTypeSetupPage'));
const TrainingTypeSetupPage = lazy(() => import('../pages/staff/TrainingTypeSetupPage'));
const PerformanceCriteriaSetupPage = lazy(() => import('../pages/staff/PerformanceCriteriaSetupPage'));
const ContractTypeSetupPage = lazy(() => import('../pages/staff/ContractTypeSetupPage'));
const ExitTypeSetupPage = lazy(() => import('../pages/staff/ExitTypeSetupPage'));
const HRSettingsSetupPage = lazy(() => import('../pages/staff/HRSettingsSetupPage'));

type AcademicData = {
  years: AcademicYear[]; classRooms: ClassRoom[]; sections: Section[];
  subjects: Subject[]; examTypes: ExamType[];
  faculties: Faculty[]; levels: Level[]; programs: Program[];
};
type ExaminationData = { examTypes: ExamType[]; grades: Grade[]; subjects: Subject[] };
type FinanceData = { feeHeads: any[] };

/**
 * Single source of truth for everything shown on /setup.
 *
 * To add a setup feature: write the component, then append one entry to a
 * group's `tabs` (or add a whole new group below). No other file changes.
 */
export const SETUP_GROUPS: SetupGroup<any>[] = [
  {
    key: 'academic',
    label: 'Academic Setup',
    icon: '🎓',
    desc: 'Sessions, classes, sections & subjects',
    theme: THEMES.sky,
    load: () => Promise.all([
      academicYears.list(),
      schoolSetup.classrooms.list({ ordering: 'order', page_size: 500 }),
      schoolSetup.sections.list({ page_size: 500 }),
      examApi.subjects.list(),
      examApi.examTypes.list(),
      faculties.list({ page_size: 500 }),
      levels.list({ page_size: 500 }),
      programs.list({ page_size: 500 }),
    ]).then(([yr, cl, sec, sub, et, fa, le, pr]) => ({
      years: (yr.data.results || []) as AcademicYear[],
      classRooms: (cl.data.results || []) as ClassRoom[],
      sections: (sec.data.results || []) as Section[],
      subjects: (sub.data.results || []) as Subject[],
      examTypes: (et.data.results || []) as ExamType[],
      faculties: ((fa as any)?.data?.results || []) as Faculty[],
      levels: ((le as any)?.data?.results || []) as Level[],
      programs: ((pr as any)?.data?.results || []) as Program[],
    })),
    tabs: [
      {
        key: 'session', label: 'Academic Session', icon: '📅',
        render: (d: AcademicData, refresh) => <AcademicYearTab years={d.years} onRefresh={refresh} />,
      },
      {
        key: 'class', label: 'Class Setup', icon: '🏛️',
        render: (d: AcademicData, refresh) => (
          <ClassSetupTab classrooms={d.classRooms} faculties={d.faculties}
            levels={d.levels} programs={d.programs} onRefresh={refresh} />
        ),
      },
      {
        key: 'section', label: 'Section Setup', icon: '📋',
        render: (d: AcademicData, refresh) => <SectionsTab sections={d.sections} allClassRooms={d.classRooms} onRefresh={refresh} />,
      },
      {
        key: 'subject', label: 'Subject Setup', icon: '📚',
        render: (d: AcademicData, refresh) => (
          <SimpleCrudTab label="Subject" icon="📚" description="Academic subjects maintained by the school" api={examApi.subjects} items={d.subjects} onRefresh={refresh} extraFields={[
            { key: 'code', label: 'Code', placeholder: 'ENG, NEP' },
            { key: 'full_marks', label: 'Full Marks', type: 'number', defaultValue: 100 },
            { key: 'pass_marks', label: 'Pass Marks', type: 'number', defaultValue: 35 },
            { key: 'credit_hours', label: 'Credit Hours', type: 'number', defaultValue: 1 },
            { key: 'order', label: 'Order', type: 'number', defaultValue: 0 },
            { key: 'is_optional', label: 'Optional', type: 'checkbox', placeholder: 'Is this an optional/elective subject?' },
          ]} />
        ),
      },
      {
        key: 'class-subject', label: 'Class Subject', icon: '🔗',
        render: (d: AcademicData, refresh) => <ClassSubjectMapper classRooms={d.classRooms} subjects={d.subjects} examTypes={d.examTypes} onRefresh={refresh} />,
      },
      {
        key: 'subject-selection', label: 'Subject Selection', icon: '✅',
        render: (d: AcademicData) => <SubjectSelector subjects={d.subjects} />,
      },
    ],
  },
  {
    key: 'examination',
    label: 'Examination Setup',
    icon: '📝',
    desc: 'Exam types, grades, marking & results',
    theme: THEMES.emerald,
    load: () => Promise.all([
      examApi.examTypes.list(),
      examApi.grades.list(),
      examApi.subjects.list(),
    ]).then(([et, gr, sub]) => ({
      examTypes: (et.data.results || []) as ExamType[],
      grades: (gr.data.results || []) as Grade[],
      subjects: (sub.data.results || []) as Subject[],
    })),
    tabs: [
      {
        key: 'subject', label: 'Subject', icon: '📚',
        render: (d: ExaminationData, refresh) => <SubjectDataTable items={d.subjects} onRefresh={refresh} />,
      },
      {
        key: 'exam-type', label: 'Exam Type', icon: '📋',
        render: (d: ExaminationData, refresh) => (
          <SimpleCrudTab label="Exam Type" icon="🧪" description="Exam categories (Terminal, Final...)" api={examApi.examTypes} items={d.examTypes} onRefresh={refresh} extraFields={[
            { key: 'code', label: 'Code', placeholder: 'FT, HY, SY' },
            { key: 'order', label: 'Order', type: 'number', defaultValue: 0 },
          ]} />
        ),
      },
      {
        key: 'grade', label: 'Grade', icon: '🏅',
        render: (d: ExaminationData, refresh) => (
          <SimpleCrudTab label="Grade" icon="🏅" description="Letter grades (A+, A, B+) with GPA values" api={examApi.grades} items={d.grades} onRefresh={refresh}
            seedData={[
              { name: 'A+', min_percentage: 90, max_percentage: 100, grade_point: 4.0, description: 'Outstanding' },
              { name: 'A', min_percentage: 80, max_percentage: 89.99, grade_point: 3.7, description: 'Excellent' },
              { name: 'B+', min_percentage: 70, max_percentage: 79.99, grade_point: 3.3, description: 'Very Good' },
              { name: 'B', min_percentage: 60, max_percentage: 69.99, grade_point: 3.0, description: 'Good' },
              { name: 'C', min_percentage: 50, max_percentage: 59.99, grade_point: 2.7, description: 'Satisfactory' },
              { name: 'C+', min_percentage: 40, max_percentage: 49.99, grade_point: 2.0, description: 'Average' },
              { name: 'D', min_percentage: 0, max_percentage: 39.99, grade_point: 1.0, description: 'Needs Improvement' },
            ]}
            extraFields={[
            { key: 'min_percentage', label: 'Min %', type: 'number', defaultValue: 0 },
            { key: 'max_percentage', label: 'Max %', type: 'number', defaultValue: 100 },
            { key: 'grade_point', label: 'Grade Point (GPA)', type: 'number', defaultValue: 0 },
            { key: 'description', label: 'Description' },
          ]} />
        ),
      },
      { key: 'division', label: 'Division', icon: '🏆', render: () => <DivisionConfig /> },
      { key: 'remarks', label: 'Remarks', icon: '💬', render: () => <RemarksConfig /> },
      { key: 'mark-derivation', label: 'Mark Derivation', icon: '🔢', render: () => <MarkDerivationConfig /> },
      { key: 'evaluation', label: 'Evaluation', icon: '📊', render: () => <EvaluationConfig /> },
      { key: 'result-publish', label: 'Result Publish', icon: '📢', render: () => <ResultPublishConfig /> },
      { key: 'cas-title', label: 'CAS Title', icon: '🎯', render: () => <CASTitleConfig /> },
    ],
  },
  {
    key: 'finance',
    label: 'Finance Setup',
    icon: '💰',
    desc: 'Fee heads, discounts, fines & receipts',
    theme: THEMES.amber,
    load: () => feeHeads.list()
      .catch(() => ({ data: { results: [] } }))
      .then(r => ({ feeHeads: r.data.results || [] })),
    tabs: [
      {
        key: 'fee-head', label: 'Fee Heading', icon: '🏷️',
        render: (d: FinanceData, refresh) => (
          <SimpleCrudTab label="Fee Head" icon="💰" description="Fee categories used in structure setup" api={feeHeads} items={d.feeHeads} onRefresh={refresh} extraFields={[
            { key: 'code', label: 'Code', placeholder: 'ADM, TUI, COMP' },
            { key: 'category', label: 'Category', placeholder: 'e.g. Mandatory, Optional' },
          ]} />
        ),
      },
      { key: 'discount', label: 'Discount Setup', icon: '💲', render: () => <DiscountConfig /> },
      { key: 'fine', label: 'Fine Setup', icon: '⚠️', render: () => <FineConfig /> },
      { key: 'receipt', label: 'Receipt Settings', icon: '🧾', render: () => <ReceiptConfig /> },
    ],
  },
  {
    key: 'staff',
    label: 'Staff Management',
    icon: '🧑‍🏫',
    desc: 'Departments, types, shifts & HR settings',
    theme: THEMES.sky,
    tabs: [
      { key: 'departments', label: 'Departments', icon: '🏢', render: () => <DepartmentSetupPage /> },
      { key: 'designations', label: 'Designations', icon: '🏷️', render: () => <DesignationSetupPage /> },
      { key: 'staff-types', label: 'Staff Types', icon: '🧑‍🏫', render: () => <StaffTypeSetupPage /> },
      { key: 'employment-types', label: 'Employment Types', icon: '📑', render: () => <EmploymentTypeSetupPage /> },
      { key: 'shifts', label: 'Shifts', icon: '⏰', render: () => <ShiftSetupPage /> },
      { key: 'document-types', label: 'Document Types', icon: '📄', render: () => <DocumentTypeSetupPage /> },
      { key: 'training-types', label: 'Training Types', icon: '🎓', render: () => <TrainingTypeSetupPage /> },
      { key: 'performance-criteria', label: 'Performance Criteria', icon: '📊', render: () => <PerformanceCriteriaSetupPage /> },
      { key: 'contract-types', label: 'Contract Types', icon: '📝', render: () => <ContractTypeSetupPage /> },
      { key: 'exit-types', label: 'Exit Types', icon: '🚪', render: () => <ExitTypeSetupPage /> },
      { key: 'hr-settings', label: 'HR Settings', icon: '⚙️', render: () => <HRSettingsSetupPage /> },
    ],
  },
  {
    key: 'certificate',
    label: 'Certificate Setup',
    icon: '📜',
    desc: 'ID cards, report cards & certificates',
    theme: THEMES.rose,
    tabs: [
      { key: 'id-card', label: 'ID Card', icon: '🪪', render: () => <IDCardTab /> },
      { key: 'report-card', label: 'Report Card', icon: '📊', render: () => <ReportCardTab /> },
      { key: 'certificates', label: 'Certificates', icon: '📜', render: () => <CertificatesTab /> },
    ],
  },
  {
    key: 'communication',
    label: 'Communication',
    icon: '📡',
    desc: 'SMS, email & notifications',
    theme: THEMES.cyan,
    tabs: [
      { key: 'sms', label: 'SMS Settings', icon: '💬', render: () => <SMSSettings /> },
      { key: 'email', label: 'Email Settings', icon: '✉️', render: () => <EmailSettings /> },
      { key: 'notifications', label: 'Notifications', icon: '🔔', render: () => <NotificationSettings /> },
    ],
  },
  {
    key: 'ai',
    label: 'AI Setup',
    icon: '🤖',
    desc: 'AI provider, features & permissions',
    theme: THEMES.violet,
    tabs: [
      { key: 'provider', label: 'AI Provider', icon: '🔧', render: () => <AIProviderAutoSetup /> },
      { key: 'features', label: 'AI Features', icon: '⚡', render: () => <AIFeaturesTab /> },
      { key: 'permissions', label: 'AI Permissions', icon: '🔐', render: () => <AIPermissionsTab /> },
    ],
  },
];
