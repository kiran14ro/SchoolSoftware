import SetupShell from '../setup/SetupShell';
import { SETUP_GROUPS } from '../setup/registry';

/**
 * /setup is rendered entirely from the registry in `src/setup/registry.tsx`.
 * Adding or removing a setup group/tab happens there - not in this file.
 */
export default function SetupPage() {
  return <SetupShell groups={SETUP_GROUPS} initialGroup="academic" />;
}
