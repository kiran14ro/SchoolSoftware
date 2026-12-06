import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, ReactNode } from 'react';
import { academicYears } from '../api';
import { useAuth } from './AuthContext';
import type { AcademicYear } from '../types';

interface AcademicYearContextType {
  currentYear: AcademicYear | null;
  allYears: AcademicYear[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  setCurrent: (year: AcademicYear) => void;
}

const AcademicYearContext = createContext<AcademicYearContextType>({
  currentYear: null,
  allYears: [],
  loading: true,
  error: null,
  refresh: async () => {},
  setCurrent: () => {},
});

export function AcademicYearProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [currentYear, setCurrentYear] = useState<AcademicYear | null>(null);
  const [allYears, setAllYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchYears = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await academicYears.list();
      const years = res.data.results || [];
      setAllYears(years);
      // Keep the session the user picked from the switcher. Without this the
      // context always fell back to is_current, so a screen rebuilt while the
      // other session was selected changed the data underneath the user.
      // The server's is_current flag is the school-wide truth (the switcher
      // persists it), so every device follows the same session. The stored id
      // is only a fallback for data restored from an older backend.
      const stored = Number(localStorage.getItem('active_academic_year') || 0);
      const remembered = years.find((y: AcademicYear) => y.id === stored);
      const current = years.find((y: AcademicYear) => y.is_current)
        || remembered
        || years[0]
        || null;
      if (current) {
        localStorage.setItem('active_academic_year', String(current.id));
      } else {
        localStorage.removeItem('active_academic_year');
      }
      setCurrentYear(current);
    } catch (err: any) {
      setError(err?.message || 'Failed to load academic years');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    fetchYears();
  }, [user?.id, fetchYears]);

  const setCurrent = useCallback((year: AcademicYear) => {
    setCurrentYear(year);
    localStorage.setItem('active_academic_year', String(year.id));
  }, []);

  const value = useMemo(() => ({
    currentYear,
    allYears,
    loading,
    error,
    refresh: fetchYears,
    setCurrent,
  }), [currentYear, allYears, loading, error, fetchYears, setCurrent]);

  return (
    <AcademicYearContext.Provider value={value}>
      {children}
    </AcademicYearContext.Provider>
  );
}

export function useActiveAcademicYear() {
  return useContext(AcademicYearContext);
}

export function useActiveYearId(): number | undefined {
  const { currentYear } = useActiveAcademicYear();
  return currentYear?.id;
}
