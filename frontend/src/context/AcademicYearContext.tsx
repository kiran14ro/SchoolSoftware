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
      const current = years.find((y: AcademicYear) => y.is_current) || years[0] || null;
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
