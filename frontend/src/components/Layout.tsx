import { ReactNode, useState, useEffect, useRef, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { academicYears, backupApi } from '../api';
import { adToBs, formatBsFull } from '../utils/nepaliDate';
import { getLocalDateString } from '../utils/nepaliDate';

const IconHome = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" /></svg>);
const IconStudents = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" /></svg>);
const IconSchool = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.147a60.438 60.438 0 0 0-.029 6.167 48.04 48.04 0 0 1-2.308-1.088 2.18 2.18 0 0 1-.675-.586 2.21 2.21 0 0 1-.341-.784c-.114-.534.152-1.07.628-1.296l2.725-1.257zm16.325-3.87c.614.798 1.19 1.645 1.612 2.534.224.474.304 1.022.161 1.516a2.21 2.21 0 0 1-.677 1.09c-.218.2-.48.356-.774.465l-2.725 1.257c.091-2.05-.03-4.1-.358-6.116l2.76-1.746z" /><path strokeLinecap="round" strokeLinejoin="round" d="M12 7.5V3m0 0l-3 3m3-3l3 3m-7.5 6.75c0 .621.504 1.125 1.125 1.125h2.25c.621 0 1.125-.504 1.125-1.125V12c0-.621-.504-1.125-1.125-1.125h-2.25C8.004 10.875 7.5 11.379 7.5 12v.75z" /></svg>);
const IconSignature = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M6.75 12a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm2.625 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0zM12 12a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm2.625 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0zM17.25 12a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm-9.897 5.503c2.828-3.182 4.41-7.02 4.41-10.753A1.5 1.5 0 0113.263 5.25c.674.12 1.275.356 1.815.67M5.25 12a6.75 6.75 0 1013.5 0 6.75 6.75 0 00-13.5 0zM12 2.25A9.75 9.75 0 1021.75 12 9.75 9.75 0 0012 2.25zm0 2.25a7.5 7.5 0 100 15 7.5 7.5 0 000-15z" /></svg>);
const IconAttendance = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>);
const IconExam = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>);
const IconFee = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z" /><path strokeLinecap="round" strokeLinejoin="round" d="M6 6h.008v.008H6V6z" /></svg>);
const IconInvoice = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>);
const IconPayment = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0zm3 0h.008v.008H18V10.5zm-12 0h.008v.008H6V10.5z" /></svg>);
const IconAccounting = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941" /></svg>);
const IconExpense = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>);
const IconHR = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" /></svg>);
const IconInventory = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" /></svg>);
const IconLibrary = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" /></svg>);
const IconTransport = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9h-1.5c-2.142 0-4.122.742-5.688 1.98M15.75 4.5A5.25 5.25 0 0021 9.75h.75" /></svg>);
const IconHostel = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008z" /></svg>);
const IconNotification = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" /></svg>);
const IconReport = () => (<svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" /></svg>);
const IconChevronDown = ({ open }: { open: boolean }) => (<svg className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" /></svg>);

const I = {
  rupee: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0" /></svg>,
  receipt: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>,
  cash: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75" /></svg>,
  wallet: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M21 12a2.25 2.25 0 00-2.25-2.25H15a3 3 0 11-6 0H5.25A2.25 2.25 0 003 12m18 0v6a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 18v-6m18 0V9M3 12V9m18 0a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 9m18 0V6a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 6v3" /></svg>,
  tag: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z" /><path strokeLinecap="round" strokeLinejoin="round" d="M6 6h.008v.008H6V6z" /></svg>,
  minus: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 12h-15" /></svg>,
  plus: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>,
  search: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" /></svg>,
  list: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zM3.75 12h.007v.008H3.75V12zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm-.375 5.25h.007v.008H3.75v-.008zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" /></svg>,
  alert: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" /></svg>,
  partial: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  refund: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" /></svg>,
  discount: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z" /></svg>,
  chart: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" /></svg>,
  printer: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0021 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 00-1.913-.247M6.34 18H5.25A2.25 2.25 0 013 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 011.913-.247m0 0a48.159 48.159 0 0110.5 0m-10.5 0V5.625a2.25 2.25 0 012.25-2.25h5.25a2.25 2.25 0 012.25 2.25v2.796" /></svg>,
  ledger: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" /></svg>,
  book: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25v14.25" /></svg>,
  scale: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v17.25m0 0c-1.472 0-2.882.265-4.185.75M12 20.25c1.472 0 2.882.265 4.185.75M18.75 4.97A48.416 48.416 0 0012 4.5c-2.291 0-4.545.16-6.75.47m13.5 0c1.01.143 2.01.317 3 .52m-3-.52l2.62 10.726c.122.499-.106 1.028-.589 1.202a5.988 5.988 0 01-2.031.352 5.988 5.988 0 01-2.031-.352c-.483-.174-.711-.703-.589-1.202L18.75 4.971zm-16.5.52c.99-.203 1.99-.377 3-.52m0 0l2.62 10.726c.122.499-.106 1.028-.589 1.202a5.989 5.989 0 01-2.031.352 5.989 5.989 0 01-2.031-.352c-.483-.174-.711-.703-.589-1.202L5.25 4.971z" /></svg>,
  bank: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 21v-8.25M15.75 21v-8.25M8.25 21v-8.25M3 9l9-6 9 6m-1.5 12V10.332A48.36 48.36 0 0012 9.75c-2.551 0-5.056.2-7.5.582V21" /></svg>,
  building: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21" /></svg>,
  truck: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9h-1.5c-2.142 0-4.122.742-5.688 1.98" /></svg>,
  exchange: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" /></svg>,
  withdraw: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" /></svg>,
  cheque: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75" /></svg>,
  sync: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.992 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182" /></svg>,
  user: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" /></svg>,
  pay: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75" /></svg>,
  slip: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m3.75 9v6m3-3H9m1.5-12H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>,
  history: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  gift: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M21 11.25v8.25a1.5 1.5 0 01-1.5 1.5H5.25a1.5 1.5 0 01-1.5-1.5v-8.25M12 4.875A2.625 2.625 0 109.375 7.5H12m0-2.625V7.5m0-2.625A2.625 2.625 0 1114.625 7.5H12m0 0V21m-8.625-9.75h18c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125h-18c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" /></svg>,
  clock: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  advance: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22" /></svg>,
  doc: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>,
  dollar: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  basket: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" /></svg>,
  box: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" /></svg>,
  transfer: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" /></svg>,
  globe: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582m15.686 0A11.953 11.953 0 0112 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0121 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0112 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 013 12c0-1.605.42-3.113 1.157-4.418" /></svg>,
  settings: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>,
  profile: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0" /></svg>,
  lock: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" /></svg>,
  log: () => <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25" /></svg>,
};

const navGroups = [
  { label: 'Main', items: [
    { path: '/', label: 'Dashboard', icon: <IconHome /> },
  ]},
  { label: 'Setup', items: [
    { path: '/setup', label: 'Setup', icon: <I.settings /> },
    { path: '/school-setup', label: 'School Profile', icon: <IconSchool /> },
    { path: '/digital-bell', label: 'Digital Bell', icon: <IconNotification /> },
    { path: '/signatures', label: 'Signature Management', icon: <IconSignature /> },
    { path: '/academic-setup', label: 'Academic Setup', icon: <IconExam /> },
  ]},
  { label: 'Academic', items: [
    { path: '/students', label: 'Students', icon: <IconStudents />, roles: ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'RECEPTIONIST'] },
    { path: '/promotion-wizard', label: 'Students Promotion', icon: <IconExam />, roles: ['ADMIN', 'ACCOUNTANT'] },
    { path: '/attendance', label: 'Attendance', icon: <IconAttendance />, roles: ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STUDENT'] },
    { path: '/examination', label: 'Examination', icon: <IconExam />, roles: ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STUDENT'] },
    { path: '/cas', label: 'CAS Assessment', icon: <IconExam />, roles: ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STUDENT', 'PARENT'] },
    { path: '/scholarships', label: 'Scholarships', icon: <IconFee />, roles: ['ADMIN', 'ACCOUNTANT'] },
  ]},
  { label: 'Staff', items: [
    { label: 'Staff Management', icon: <IconHR />, children: [
      { path: '/staff/dashboard', label: 'Dashboard', icon: <I.chart /> },
      { path: '/staff/directory', label: 'Staff Directory', icon: <I.user /> },
      { path: '/staff/records', label: 'Records', icon: <I.list />, roles: ['ADMIN', 'ACCOUNTANT'] },
      { path: '/staff/exits', label: 'Exit & Clearance', icon: <I.log />, roles: ['ADMIN', 'ACCOUNTANT'] },
      { path: '/staff/reports', label: 'Reports', icon: <I.ledger />, roles: ['ADMIN', 'ACCOUNTANT'] },
      { path: '/staff/id-card', label: 'ID Card', icon: <I.doc />, roles: ['ADMIN', 'ACCOUNTANT'] },
      { path: '/hr', label: 'Staff & Teachers', icon: <IconHR />, roles: ['ADMIN', 'ACCOUNTANT'] },
      { path: '/payroll', label: 'Payroll', icon: <IconPayment />, roles: ['ADMIN', 'ACCOUNTANT'] },
      { path: '/leave-management', label: 'Leave Management', icon: <I.clock /> },
    ]},
  ]},
  { label: 'Finance', items: [
    { label: 'Student Fee Management', icon: <IconFee />, children: [
      { path: '/finance/fee-collection', label: 'Fee Collection', icon: <I.cash /> },

      { path: '/finance/fee-invoice', label: 'Fee Invoice', icon: <I.receipt /> },
      { path: '/finance/fee-receipt', label: 'Fee Receipt', icon: <I.printer /> },
      { path: '/finance/pending-fees', label: 'Pending Fees', icon: <I.alert /> },
      { path: '/finance/partial-payment', label: 'Partial Payment', icon: <I.partial /> },
      { path: '/finance/advance-payment', label: 'Advance Payment', icon: <I.advance /> },
      { path: '/finance/refund', label: 'Refund', icon: <I.refund /> },
      { path: '/finance/discount', label: 'Discount', icon: <I.discount /> },
      { path: '/finance/fine', label: 'Fine', icon: <I.alert /> },
      { path: '/finance/scholarship', label: 'Scholarship', icon: <I.gift /> },
      { path: '/finance/due-list', label: 'Due List', icon: <I.list /> },
      { path: '/finance/student-ledger', label: 'Student Ledger', icon: <I.ledger /> },
      { path: '/finance/daily-collection', label: 'Daily Collection', icon: <I.chart /> },
      { path: '/finance/cancel-receipt', label: 'Cancel Receipt', icon: <I.refund /> },
      { path: '/finance/reprint-receipt', label: 'Reprint Receipt', icon: <I.printer /> },
    ]},
    { label: 'Fee Structure', icon: <IconFee />, children: [
      { path: '/finance/fee-head', label: 'Fee Head', icon: <I.tag /> },
      { path: '/finance/fee-structure', label: 'Fee Structure', icon: <I.list /> },
      { path: '/finance/class-fee', label: 'Class Fee', icon: <I.list /> },
    ]},
    { label: 'Income', icon: <IconExpense />, children: [
      { path: '/finance/income', label: 'Income Management', icon: <I.wallet /> },
      { path: '/finance/other-income', label: 'Other Income', icon: <I.cash /> },
      { path: '/finance/donation', label: 'Donation', icon: <I.gift /> },
      { path: '/finance/admission-income', label: 'Admission Income', icon: <I.rupee /> },
      { path: '/finance/transport-income', label: 'Transport Income', icon: <I.truck /> },
      { path: '/finance/hostel-income', label: 'Hostel Income', icon: <I.building /> },
      { path: '/finance/library-income', label: 'Library Income', icon: <I.book /> },
      { path: '/finance/certificate-charge', label: 'Certificate Charge', icon: <I.receipt /> },
      { path: '/finance/fine-collection', label: 'Fine Collection', icon: <I.tag /> },
      { path: '/finance/misc-income', label: 'Misc Income', icon: <I.cash /> },
    ]},
    { label: 'Expense', icon: <IconExpense />, children: [
      { path: '/finance/expense-category', label: 'Expense Category', icon: <I.tag /> },
      { path: '/finance/add-expense', label: 'Add Expense', icon: <I.plus /> },
      { path: '/finance/recurring-expense', label: 'Recurring Expense', icon: <I.sync /> },
      { path: '/finance/vendor-payment', label: 'Vendor Payment', icon: <I.user /> },
      { path: '/finance/utility-bills', label: 'Utility Bills', icon: <I.receipt /> },
      { path: '/finance/purchase-payment', label: 'Purchase Payment', icon: <I.basket /> },
      { path: '/finance/maintenance', label: 'Maintenance', icon: <I.building /> },
      { path: '/finance/petty-cash-expense', label: 'Petty Cash Expense', icon: <I.wallet /> },
    ]},
    { label: 'Payroll', icon: <IconPayment />, children: [
      { path: '/finance/salary-setup', label: 'Salary Setup', icon: <I.settings /> },
      { path: '/finance/allowance', label: 'Allowance', icon: <I.plus /> },
      { path: '/finance/deduction', label: 'Deduction', icon: <I.minus /> },
      { path: '/finance/generate-salary', label: 'Generate Salary', icon: <I.pay /> },
      { path: '/finance/pay-salary', label: 'Pay Salary', icon: <I.cash /> },
      { path: '/finance/salary-slip', label: 'Salary Slip', icon: <I.slip /> },
      { path: '/finance/salary-history', label: 'Salary History', icon: <I.history /> },
      { path: '/finance/bonus', label: 'Bonus', icon: <I.gift /> },
      { path: '/finance/festival-allowance', label: 'Festival Allowance', icon: <I.gift /> },
      { path: '/finance/overtime', label: 'Overtime', icon: <I.clock /> },
      { path: '/finance/advance-salary', label: 'Advance Salary', icon: <I.advance /> },
      { path: '/finance/payroll-report', label: 'Payroll Report', icon: <I.chart /> },
    ]},
    { label: 'Accounting', icon: <IconAccounting />, children: [
      { path: '/finance/chart-of-accounts', label: 'Chart of Accounts', icon: <I.book /> },
      { path: '/finance/journal-entry', label: 'Journal Entry', icon: <I.doc /> },
      { path: '/finance/ledger', label: 'Ledger', icon: <I.ledger /> },
      { path: '/finance/cash-book', label: 'Cash Book', icon: <I.cash /> },
      { path: '/finance/bank-book', label: 'Bank Book', icon: <I.bank /> },
      { path: '/finance/general-ledger', label: 'General Ledger', icon: <I.ledger /> },
      { path: '/finance/trial-balance', label: 'Trial Balance', icon: <I.scale /> },
      { path: '/finance/opening-balance', label: 'Opening Balance', icon: <I.wallet /> },
      { path: '/finance/closing-balance', label: 'Closing Balance', icon: <I.wallet /> },
      { path: '/finance/contra-entry', label: 'Contra Entry', icon: <I.exchange /> },
      { path: '/finance/debit-note', label: 'Debit Note', icon: <I.minus /> },
      { path: '/finance/credit-note', label: 'Credit Note', icon: <I.plus /> },
    ]},
    { label: 'Voucher', icon: <IconInvoice />, children: [
      { path: '/finance/payment-voucher', label: 'Payment Voucher', icon: <I.pay /> },
      { path: '/finance/receipt-voucher', label: 'Receipt Voucher', icon: <I.receipt /> },
      { path: '/finance/journal-voucher', label: 'Journal Voucher', icon: <I.doc /> },
      { path: '/finance/contra-voucher', label: 'Contra Voucher', icon: <I.exchange /> },
      { path: '/finance/opening-voucher', label: 'Opening Voucher', icon: <I.book /> },
    ]},
    { label: 'Bank Management', icon: <IconPayment />, children: [
      { path: '/finance/bank-accounts', label: 'Bank Accounts', icon: <I.bank /> },
      { path: '/finance/cash-transfer', label: 'Cash Transfer', icon: <I.transfer /> },
      { path: '/finance/bank-deposit', label: 'Bank Deposit', icon: <I.bank /> },
      { path: '/finance/withdraw', label: 'Withdraw', icon: <I.withdraw /> },
      { path: '/finance/cheque-entry', label: 'Cheque Entry', icon: <I.cheque /> },
      { path: '/finance/cheque-clearance', label: 'Cheque Clearance', icon: <I.cheque /> },
      { path: '/finance/bank-reconciliation', label: 'Bank Reconciliation', icon: <I.sync /> },
    ]},
    { label: 'Purchase', icon: <IconInventory />, children: [
      { path: '/finance/suppliers', label: 'Suppliers', icon: <I.user /> },
      { path: '/finance/purchase-order', label: 'Purchase Order', icon: <I.doc /> },
      { path: '/finance/purchase-entry', label: 'Purchase Entry', icon: <I.plus /> },
      { path: '/finance/purchase-return', label: 'Purchase Return', icon: <I.refund /> },
      { path: '/finance/vendor-payment-purchase', label: 'Vendor Payment', icon: <I.user /> },
      { path: '/finance/purchase-report', label: 'Purchase Report', icon: <I.chart /> },
    ]},
    { label: 'Asset Management', icon: <IconInventory />, children: [
      { path: '/finance/school-assets', label: 'School Assets', icon: <I.box /> },
      { path: '/finance/furniture', label: 'Furniture', icon: <I.box /> },
      { path: '/finance/computers', label: 'Computers', icon: <I.box /> },
      { path: '/finance/laboratory', label: 'Laboratory', icon: <I.box /> },
      { path: '/finance/depreciation', label: 'Depreciation', icon: <I.sync /> },
      { path: '/finance/asset-register', label: 'Asset Register', icon: <I.list /> },
    ]},
    { label: 'Inventory', icon: <IconInventory />, children: [
      { path: '/finance/stock', label: 'Stock', icon: <I.box /> },
      { path: '/finance/stationery', label: 'Stationery', icon: <I.box /> },
      { path: '/finance/books', label: 'Books', icon: <I.book /> },
      { path: '/finance/uniform', label: 'Uniform', icon: <I.box /> },
      { path: '/finance/issue-item', label: 'Issue Item', icon: <I.transfer /> },
      { path: '/finance/receive-item', label: 'Receive Item', icon: <I.receipt /> },
      { path: '/finance/stock-report', label: 'Stock Report', icon: <I.chart /> },
    ]},
    { label: 'Online Payments', icon: <IconPayment />, children: [
      { path: '/finance/online-payment-setup', label: 'Online Payment Setup', icon: <I.globe /> },
    ]},
  ]},
  { label: 'Library', items: [
    { path: '/library/dashboard', label: 'Dashboard', icon: <IconLibrary /> },
    { label: 'Catalogue', icon: <IconLibrary />, children: [
      { path: '/library/books', label: 'Books', icon: <I.book /> },
      { path: '/library/authors', label: 'Authors', icon: <IconHR /> },
      { path: '/library/publishers', label: 'Publishers', icon: <I.doc /> },
      { path: '/library/categories', label: 'Categories', icon: <I.tag /> },
      { path: '/library/subjects', label: 'Subjects', icon: <I.doc /> },
      { path: '/library/locations', label: 'Locations', icon: <I.box /> },
      { path: '/library/copies', label: 'Book Copies', icon: <I.box /> },
    ]},
    { label: 'Circulation', icon: <IconLibrary />, children: [
      { path: '/library/issue', label: 'Issue Book', icon: <I.transfer /> },
      { path: '/library/return', label: 'Return Book', icon: <I.refund /> },
      { path: '/library/current-issues', label: 'Current Issues', icon: <I.list /> },
      { path: '/library/overdue', label: 'Overdue Books', icon: <I.alert /> },
      { path: '/library/reservations', label: 'Reservations', icon: <I.clock /> },
    ]},
    { label: 'Members', icon: <IconHR />, children: [
      { path: '/library/members', label: 'Members', icon: <IconStudents /> },
      { path: '/library/member-cards', label: 'Library Cards', icon: <I.doc /> },
      { path: '/library/clearance', label: 'Library Clearance', icon: <I.alert /> },
      { path: '/library/visits', label: 'Library Visits', icon: <IconAttendance /> },
    ]},
    { label: 'Financial', icon: <IconFee />, children: [
      { path: '/library/fines', label: 'Fines', icon: <I.dollar /> },
      { path: '/library/lost-damaged', label: 'Lost & Damaged', icon: <I.alert /> },
    ]},
    { label: 'Operations', icon: <IconInventory />, children: [
      { path: '/library/acquisition', label: 'Acquisition', icon: <I.basket /> },
      { path: '/library/suppliers', label: 'Suppliers', icon: <IconHR /> },
      { path: '/library/donations', label: 'Donations', icon: <I.gift /> },
      { path: '/library/stock-verification', label: 'Stock Verification', icon: <I.box /> },
    ]},
    { path: '/library/reports', label: 'Reports', icon: <IconReport /> },
    { path: '/library/opac', label: 'OPAC (Public Catalogue)', icon: <I.globe /> },
    { path: '/library/settings', label: 'Settings', icon: <I.settings /> },
  ]},
  { label: 'Facilities', items: [
    { path: '/facilities', label: 'Student Facilities', icon: <I.box /> },
      { path: '/facilities/setup', label: 'Facilities & Benefits', icon: <I.settings /> },
    { label: 'Transport', icon: <IconTransport />, children: [
      { path: '/transport', label: 'Transport Setup', icon: <IconTransport /> },
      { path: '/transport/allocations', label: 'Student Allocation', icon: <I.user /> },
      { path: '/finance/transport-fee', label: 'Fee Setup', icon: <I.rupee /> },
      { path: '/transport/settings', label: 'Settings', icon: <I.settings /> },
    ]},
    { label: 'Hostel', icon: <IconHostel />, children: [
      { path: '/hostel', label: 'Hostel Setup', icon: <IconHostel /> },
      { path: '/hostel/occupancy', label: 'Occupancy', icon: <I.list /> },
      { path: '/hostel/allocations', label: 'Student Allocation', icon: <I.user /> },
      { path: '/hostel/fee-setup', label: 'Fee Setup', icon: <I.rupee /> },
    ]},
  ]},
  { label: 'Reports', items: [
    { label: 'Financial Reports', icon: <IconReport />, children: [
      { path: '/reports/daily-collection-report', label: 'Daily Collection Report', icon: <I.chart /> },
      { path: '/reports/monthly-collection', label: 'Monthly Collection', icon: <I.chart /> },
      { path: '/reports/yearly-collection', label: 'Yearly Collection', icon: <I.chart /> },
      { path: '/reports/income-report', label: 'Income Report', icon: <I.chart /> },
      { path: '/reports/expense-report', label: 'Expense Report', icon: <I.chart /> },
      { path: '/reports/profit-loss', label: 'Profit Loss', icon: <I.scale /> },
      { path: '/reports/balance-sheet', label: 'Balance Sheet', icon: <I.scale /> },
      { path: '/reports/cash-book', label: 'Cash Book', icon: <I.cash /> },
      { path: '/reports/bank-book', label: 'Bank Book', icon: <I.bank /> },
      { path: '/reports/ledger-report', label: 'Ledger Report', icon: <I.ledger /> },
      { path: '/reports/student-ledger', label: 'Student Ledger', icon: <I.ledger /> },
      { path: '/reports/class-wise-collection', label: 'Class Wise Collection', icon: <I.chart /> },
      { path: '/reports/fee-head-report', label: 'Fee Head Report', icon: <I.tag /> },
      { path: '/reports/salary-report', label: 'Salary Report', icon: <I.pay /> },
      { path: '/reports/outstanding-due', label: 'Outstanding Due', icon: <I.alert /> },
      { path: '/reports/discount-report', label: 'Discount Report', icon: <I.discount /> },
      { path: '/reports/fine-report', label: 'Fine Report', icon: <I.alert /> },
      { path: '/reports/refund-report', label: 'Refund Report', icon: <I.refund /> },
      { path: '/reports/voucher-report', label: 'Voucher Report', icon: <I.doc /> },
      { path: '/reports/audit-report', label: 'Audit Report', icon: <I.log /> },
    ]},
    { label: 'Print', icon: <IconInvoice />, children: [
      { path: '/reports/print-receipt', label: 'Print Receipt', icon: <I.printer /> },
      { path: '/reports/print-invoice', label: 'Print Invoice', icon: <I.printer /> },
      { path: '/reports/print-voucher', label: 'Print Voucher', icon: <I.printer /> },
      { path: '/reports/print-salary-slip', label: 'Print Salary Slip', icon: <I.printer /> },
      { path: '/reports/print-ledger', label: 'Print Ledger', icon: <I.printer /> },
      { path: '/reports/print-reports', label: 'Print Reports', icon: <I.printer /> },
    ]},
  ]},
  { label: 'Communication', items: [
    { path: '/notifications', label: 'Notifications', icon: <IconNotification /> },
  ]},
  { label: 'System', items: [
    { path: '/settings', label: 'System Settings', icon: <I.settings /> },
    { label: 'Settings (Limited)', icon: <IconSchool />, children: [
      { path: '/system/financial-year', label: 'Financial Year', icon: <I.settings /> },
      { path: '/system/receipt-number-format', label: 'Receipt Number Format', icon: <I.settings /> },
      { path: '/system/invoice-number', label: 'Invoice Number', icon: <I.settings /> },
      { path: '/system/tax-setup', label: 'Tax Setup', icon: <I.settings /> },
      { path: '/system/school-bank-details', label: 'School Bank Details', icon: <I.bank /> },
      { path: '/system/receipt-footer', label: 'Receipt Footer', icon: <I.doc /> },
      { path: '/system/print-settings', label: 'Print Settings', icon: <I.printer /> },
    ]},
    { label: 'Profile', icon: <IconHR />, children: [
      { path: '/system/my-profile', label: 'My Profile', icon: <I.profile /> },
      { path: '/system/change-password', label: 'Change Password', icon: <I.lock /> },
      { path: '/system/activity-log', label: 'Activity Log', icon: <I.log /> },
      { path: '/auth-log', label: 'Authentication Log', icon: <I.lock /> },
    ]},
  ]},
  { label: 'AI', items: [
    { path: '/ai-chat', label: 'AI Chat', icon: <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" /></svg> },
    { path: '/ai-settings', label: 'AI Settings', icon: <I.settings /> },
    { path: '/ai-audit-log', label: 'AI Audit Log', icon: <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" /></svg> },
  ]},
];

// ---- Single-source-of-truth for the sidebar's active item -----------------
// A URL such as /students/12/edit has no exact menu entry. Without this helper
// nothing (or, with prefix matching, several things) lights up. We resolve it
// to exactly ONE nav path — the longest matching one — so every page always
// highlights one and only one menu item.
function collectNavPaths(groups: typeof navGroups): string[] {
  const out: string[] = [];
  for (const group of groups) {
    for (const item of (group.items || []) as any[]) {
      if (item.path) out.push(item.path);
      if (Array.isArray(item.children)) {
        for (const child of item.children) if (child.path) out.push(child.path);
      }
    }
  }
  return out;
}

function resolveActivePath(pathname: string, groups: typeof navGroups): string {
  const paths = collectNavPaths(groups);
  if (paths.includes(pathname)) return pathname;
  const matches = paths.filter(p => pathname.startsWith(`${p}/`));
  return matches.sort((a, b) => b.length - a.length)[0] || pathname;
}

function SubGroup({ item, activePath }: { item: { label: string; icon?: React.ReactNode; children: { path: string; label: string; icon?: React.ReactNode; roles?: string[] }[] }; activePath: string }) {
  const { user } = useAuth();
  // Hide children the current role cannot open, so the menu never links to a
  // page that would only bounce back with an access error.
  const visibleChildren = useMemo(
    () => item.children.filter(c => !c.roles || c.roles.includes(user?.role || '')),
    [item.children, user?.role]
  );
  const childActive = visibleChildren.some(c => c.path && c.path === activePath);
  const [childOpen, setChildOpen] = useState(childActive);
  // Keep the currently selected submenu open when navigating between pages.
  useEffect(() => { if (childActive) setChildOpen(true); }, [childActive]);
  if (visibleChildren.length === 0) return null;
  return (
    <div>
      <button onClick={() => setChildOpen(!childOpen)}
        className={`flex items-center gap-3 w-full px-3 py-1.5 rounded-xl text-[12px] font-medium transition-all group ${childActive ? 'text-violet-700' : 'text-slate-600 hover:text-violet-700' }`}>
        <span className="flex-shrink-0 w-5 h-5 flex items-center justify-center">{item.icon || <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6z" /></svg>}</span>
        <span className="truncate flex-1 text-left">{item.label}</span>
        <IconChevronDown open={childOpen} />
      </button>
      {childOpen && <div className="ml-3 space-y-0.5 border-l border-violet-200/70 pl-2">
        {visibleChildren.map((child, ci) => {
          if (!child.path) return null;
          const isActive = activePath === child.path;
          return (
            <Link key={child.path + ci} to={child.path} data-active={isActive} aria-current={isActive ? 'page' : undefined}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all ${
                isActive ? 'bg-white text-sky-700 shadow-md ring-2 ring-sky-300/80 border-l-[3px] border-sky-500' : 'text-slate-500 hover:bg-white/70 hover:text-violet-700'
              }`}>
              {child.icon && <span className="flex-shrink-0 w-4 h-4 flex items-center justify-center">{child.icon}</span>}
              <span className="truncate">{child.label}</span>
            </Link>
          );
        })}
      </div>}
    </div>
  );
}

function NavGroup({ group, collapsed, activePath, openByDefault }: { group: typeof navGroups[0]; collapsed: boolean; activePath: string; openByDefault?: boolean }) {
  const { user } = useAuth();
  const filteredItems = useMemo(() => {
    return (group.items || []).filter((item: any) => {
      if (item.roles && !item.roles.includes(user?.role)) return false;
      return true;
    });
  }, [group.items, user?.role]);

  const hasActive = filteredItems.some(i => {
    if ('path' in i) return i.path === activePath;
    if ('children' in i) return i.children.some((c: any) => c.path === activePath);
    return false;
  });
  // Only the section that owns the current page starts expanded. Expanding all
  // 14 sections at once made the whole sidebar look selected and buried the
  // active link, which is exactly the "everything is highlighted" symptom.
  const [open, setOpen] = useState(hasActive || openByDefault === true);
  useEffect(() => { if (hasActive || openByDefault) setOpen(true); }, [hasActive, openByDefault]);

  if (collapsed) {
    // Flatten subgroups too - otherwise a section like "Staff" that nests its
    // links under a subgroup would vanish entirely when the sidebar is collapsed.
    const flat: { path: string; label: string; icon?: React.ReactNode }[] = [];
    for (const item of filteredItems as any[]) {
      if (item.path) {
        flat.push(item);
      } else if (Array.isArray(item.children)) {
        for (const child of item.children) {
          if (child.path) flat.push({ ...child, icon: child.icon || item.icon });
        }
      }
    }
    return (
      <div className="space-y-0.5">
        {flat.map((item, idx) => {
          const isActive = activePath === item.path;
          return (
            <Link key={item.path + idx} to={item.path} data-active={isActive} aria-current={isActive ? 'page' : undefined}
              className={`flex items-center justify-center p-2.5 rounded-xl text-[13px] font-medium transition-all duration-200 group ${
                isActive ? 'bg-gradient-to-r from-sky-400 to-indigo-400 text-white shadow-md shadow-sky-200/50' : 'text-slate-600 hover:bg-white/70 hover:text-violet-700'
              }`} title={item.label}>
              <span className="flex-shrink-0">{item.icon}</span>
            </Link>
          );
        })}
      </div>
    );
  }
  return (
    <div className="mb-1">
      <button onClick={() => setOpen(!open)}
        className="flex items-center justify-between w-full px-3 py-1.5 text-[11px] font-semibold text-violet-500/80 uppercase tracking-wider hover:text-violet-600 transition-colors">
        {group.label}
        <IconChevronDown open={open} />
      </button>
      {open && <div className="space-y-0.5">
        {filteredItems.map((item, idx) => {
          if ('children' in item) {
            return <SubGroup key={item.label || idx} item={item as any} activePath={activePath} />;
          }
          if (!('path' in item) || !item.path) return null;
          const isActive = activePath === item.path;
          return (
            <Link key={item.path + idx} to={item.path} data-active={isActive} aria-current={isActive ? 'page' : undefined}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium transition-all duration-200 group ${
                isActive ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-lg ring-2 ring-white/80' : 'text-slate-600 hover:bg-white/70 hover:text-violet-700'
              }`}>
              <span className="flex-shrink-0">{item.icon}</span>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>}
    </div>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { currentYear, allYears, setCurrent } = useActiveAcademicYear();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [switchingSession, setSwitchingSession] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);

  // Switching the session changes which rows every screen reads (the API
  // scopes by X-Academic-Year). Persist the choice server-side so all devices
  // agree, then reload: every page then mounts with the new header.
  const switchSession = async (yearId: number) => {
    const next = allYears.find((y) => y.id === yearId);
    if (!next || next.id === currentYear?.id) return;
    setSwitchingSession(true);
    try {
      await academicYears.update(next.id, { is_current: true });
      setCurrent(next);
      toast.success(`Session switched to ${next.name}`, { duration: 1500 });
      window.setTimeout(() => window.location.reload(), 300);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not switch session');
      setSwitchingSession(false);
    }
  };

  const handleQuickBackup = async () => {
    if (backingUp) return;
    setBackingUp(true);
    try {
      await backupApi.create({
        name: `Manual backup ${new Date().toLocaleString()}`,
      } as any);
      toast.success('Database backup created');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Backup failed');
    } finally {
      setBackingUp(false);
    }
  };

  const roleGroups: Record<string, string[]> = useMemo(() => ({
    // Admin sees every group that actually exists in `navGroups`, so adding a
    // new section later can't silently hide it from the admin.
    ADMIN: navGroups.map(g => g.label),
    ACCOUNTANT: ['Main', 'Setup', 'Academic', 'Staff', 'Facilities', 'Finance', 'Library', 'Reports', 'Communication', 'System', 'AI'],
    TEACHER: ['Main', 'Academic', 'AI'],
    STUDENT: ['Main', 'Academic', 'Communication', 'AI'],
    PARENT: ['Main', 'Academic', 'Communication', 'AI'],
    // Staff management is admin/accountant territory - staff and teachers do
    // not get the Staff section.
    STAFF: ['Main', 'AI'],
    LIBRARIAN: ['Main', 'Library', 'AI'],
    RECEPTIONIST: ['Main', 'Academic', 'AI'],
  }), []);
  const allowedLabels = roleGroups[user?.role || 'ADMIN'] || roleGroups.ADMIN;
  const filteredGroups = useMemo(() => allowedLabels
    .map(label => navGroups.find(g => g.label === label))
    .filter(Boolean) as typeof navGroups, [allowedLabels]);

  // Exactly one active menu item, even on nested URLs (/students/12/edit).
  const activePath = useMemo(
    () => resolveActivePath(location.pathname, filteredGroups),
    [location.pathname, filteredGroups]
  );

  // Some real pages (dashboards, in-page detail views) deliberately have no
  // sidebar link. If nothing is active, keep the first section open so the
  // sidebar never looks broken/empty.
  const anyGroupActive = useMemo(
    () => collectNavPaths(filteredGroups).includes(activePath),
    [filteredGroups, activePath]
  );

  // Auto-scroll sidebar to active menu item
  useEffect(() => {
    if (navRef.current) {
      const activeItem = navRef.current.querySelector('[data-active="true"]');
      if (activeItem) {
        activeItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }, [activePath]);

  const pageTitle = useMemo(() => {
    const all: any[] = [];
    filteredGroups.forEach(g => (g.items || []).forEach(i => {
      all.push(i);
      ((i as any).children || []).forEach((c: any) => all.push(c));
    }));
    const found = all.find(n => n.path === activePath);
    return found?.label || 'SchoolSoftware';
  }, [filteredGroups, activePath]);

  return (
    <div className="flex min-h-screen app-datatable">
      {/* Sidebar */}
      <aside className={`${collapsed ? 'w-[68px]' : 'w-60' } bg-gradient-to-b from-pink-200 via-violet-200 to-sky-200 fixed top-0 left-0 bottom-0 z-30 transition-all duration-300 ease-out flex flex-col border-r border-white/70 shadow-[0_16px_40px_-20px_rgba(168,85,247,0.45)]`}>
        {/* Logo */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-white/70">
          {!collapsed && (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/80 backdrop-blur-sm flex items-center justify-center text-violet-500 text-sm shadow-sm ring-1 ring-white">
                🏫
              </div>
              <span className="font-heading font-bold text-slate-800 text-[15px] tracking-tight">SchoolSoftware</span>
            </div>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="w-7 h-7 rounded-lg bg-white/70 hover:bg-white flex items-center justify-center text-slate-500 hover:text-violet-600 shadow-sm transition-all duration-200"
          >
            <svg className={`w-3.5 h-3.5 transition-transform duration-300 ${collapsed ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
          </button>
        </div>

        {/* Nav */}
        <nav ref={navRef} className="flex-1 py-2 px-2 overflow-y-auto space-y-1">
          {filteredGroups.map((group, gi) => (
            <NavGroup key={group.label} group={group} collapsed={collapsed} activePath={activePath}
              openByDefault={!anyGroupActive && gi === 0} />
          ))}
        </nav>

        {/* User pill at bottom */}
        {!collapsed && (
          <div className="p-3 border-t border-white/70">
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/70 backdrop-blur-sm ring-1 ring-white">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-sky-400 to-indigo-400 flex items-center justify-center text-white text-xs font-bold shadow-sm">
                {user?.full_name?.charAt(0) || 'A' }
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[12px] font-semibold text-slate-800 truncate">{user?.full_name}</div>
                <div className="text-[10px] text-slate-500 capitalize">{user?.role}</div>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Main content.
          `min-w-0` is load-bearing: a flex item defaults to `min-width:auto`, so
          it refuses to shrink below its content's min-content width. A wide
          table inside an `overflow-x-auto` wrapper should scroll inside that
          wrapper, but without this the whole page - sidebar and all - stretches
          to the table's width instead and the layout falls apart sideways. */}
      <div className={`flex-1 min-w-0 ${collapsed ? 'ml-[68px]' : 'ml-60' } transition-all duration-300`}>
        {/* Topbar */}
        <header className="h-16 bg-white/70 backdrop-blur-md border-b border-slate-200/60 flex items-center justify-between px-6 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <h1 className="font-heading font-extrabold text-slate-800 text-lg tracking-tight">
              {pageTitle}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {currentYear && (
              user?.role === 'ADMIN' ? (
                <label className="flex items-center gap-1.5 text-xs text-slate-500" title="Data on every screen follows this session">
                  <span className="hidden md:inline">🗓️</span>
                  <select
                    value={currentYear.id}
                    disabled={switchingSession}
                    onChange={(e) => switchSession(Number(e.target.value))}
                    className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 hover:border-sky-300 focus:outline-none focus:ring-2 focus:ring-sky-100 disabled:opacity-50"
                  >
                    {allYears.map((y) => (
                      <option key={y.id} value={y.id}>{y.is_current ? '👑 ' : ''}{y.name}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-100" title="Academic session">
                  🗓️ {currentYear.name}
                </span>
              )
            )}
            <div className="hidden sm:flex items-center gap-2 text-xs text-gray-400">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {formatBsFull(new Date()) || adToBs(getLocalDateString())}
            </div>
            <div className="w-px h-5 bg-gray-200" />
            <span className="badge badge-info">{user?.role}</span>
            {user?.role === 'ADMIN' && (
              <button
                onClick={handleQuickBackup}
                disabled={backingUp}
                title="Back up the database now"
                className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 hover:text-emerald-700 transition-colors duration-200 px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                {backingUp ? 'Backing up…' : 'Backup Now'}
              </button>
            )}
            <button
              onClick={logout}
              className="flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-rose-500 transition-colors duration-200 px-2.5 py-1.5 rounded-lg hover:bg-rose-50"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
              </svg>
              Logout
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="p-6 animate-fadeIn app-canvas flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
