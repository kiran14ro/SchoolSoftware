import React, { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { schoolSetup } from '../api';
import { useAuth } from './AuthContext';

type SchoolContextValue = { schoolName: string };

const SchoolContext = createContext<SchoolContextValue>({ schoolName: '' });

/** Loads the school profile once per signed-in session so every page header
 *  can show the school name without firing its own request.
 *
 *  It must not call the API while signed out: the response interceptor
 *  redirects 401s to /login, which would make the login page reload forever. */
export function SchoolProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [schoolName, setSchoolName] = useState('');

  useEffect(() => {
    if (!user) {
      setSchoolName('');
      return;
    }
    let alive = true;
    schoolSetup.getProfile()
      .then(res => {
        if (alive) setSchoolName((res.data as any)?.name || '');
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [user]);

  return <SchoolContext.Provider value={{ schoolName }}>{children}</SchoolContext.Provider>;
}

export const useSchool = () => useContext(SchoolContext);
