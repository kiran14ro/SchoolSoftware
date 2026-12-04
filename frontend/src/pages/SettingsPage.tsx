import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { rbacApi, backupApi, legacyBackupApi } from '../api';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, type Theme, PageHeader, StatCard, TabCards, Panel, SectionTitle,
  Th, Tr, EmptyState, LoadingState, Badge, StatusPill, AddButton, RowActions,
  Field, Modal, ModalFooter, themeInputCls,
  ACTION_EDIT, ACTION_DELETE,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type Tab = 'roles' | 'permissions' | 'users' | 'backup';

const TABS: { key: Tab; label: string; desc: string; emoji: string }[] = [
  { key: 'roles', label: 'Roles', desc: 'Manage user roles', emoji: '🛡️' },
  { key: 'permissions', label: 'Permissions', desc: 'Access control rules', emoji: '🔐' },
  { key: 'users', label: 'Users', desc: 'User accounts', emoji: '👥' },
  { key: 'backup', label: 'Backup', desc: 'Database backups', emoji: '🗄️' },
];

const MODULE_EMOJI: Record<string, string> = {
  students: '🎒', fees: '💰', exams: '📝', hr: '👨‍🏫', transport: '🚌',
  inventory: '📦', library: '📚', reports: '📊', users: '👥', settings: '⚙️',
};

export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>('roles');
  const [roles, setRoles] = useState<any[]>([]);
  const [permissions, setPermissions] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [backups, setBackups] = useState<any[]>([]);
  const [legacyFiles, setLegacyFiles] = useState<{ name: string; size: number; modified: string; folder: string }[]>([]);
  const [legacyFile, setLegacyFile] = useState('');
  const [restoringLegacy, setRestoringLegacy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [editingRole, setEditingRole] = useState<number | null>(null);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      if (tab === 'roles') { const r = await rbacApi.roles.list(); setRoles(r.data.results || []); }
      else if (tab === 'permissions') { const r = await rbacApi.permissions.list(); setPermissions(r.data.results || []); }
      else if (tab === 'users') { const r = await rbacApi.users.list(); setUsers(r.data.results || []); }
      else if (tab === 'backup') {
        const [r, lr] = await Promise.all([backupApi.list(), legacyBackupApi.list()]);
        setBackups(r.data.results || []);
        const files = lr.data.files || [];
        setLegacyFiles(files);
        setLegacyFile(prev => prev || files[0]?.name || '');
      }
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to load'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [tab]);

  const saveRole = async () => {
    if (!roleName.trim()) { toast.error('Name is required'); return; }
    try {
      if (editingRole) {
        await rbacApi.roles.update(editingRole, { name: roleName } as any);
        toast.success('Role updated');
      } else {
        await rbacApi.roles.create({ name: roleName } as any);
        toast.success('Role created');
      }
      setShowForm(false); setEditingRole(null); setRoleName(''); load();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Save failed'); }
  };

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const deleteRole = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try { await rbacApi.roles.delete(deleteTarget.id); toast.success('Deleted'); load(); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
    finally { setDeleting(false); setShowDeleteConfirm(false); setDeleteTarget(null); }
  };

  const createBackup = async () => {
    setCreatingBackup(true);
    try {
      await backupApi.create({ name: `Backup ${new Date().toLocaleDateString()}` } as any);
      toast.success('Backup started');
      setTimeout(load, 2000);
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Backup failed'); }
    finally { setCreatingBackup(false); }
  };

  const restoreBackup = async (id: number) => {
    if (!confirm('Restore database? This cannot be undone.')) return;
    try { await backupApi.restore(id); toast.success('Restore completed'); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Restore failed'); }
  };

  const restoreLegacy = async () => {
    if (!legacyFile) { toast.error('Backup file selection garanu hos.'); return; }
    if (!confirm(`"${legacyFile}" restore garna chahanchha? Halo data overwrite hunecha.`)) return;
    setRestoringLegacy(true);
    try {
      const r = await legacyBackupApi.restore(legacyFile);
      toast.success(r.data.detail || 'Restore completed');
      setTimeout(() => window.location.reload(), 1200);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Restore failed');
    } finally {
      setRestoringLegacy(false);
    }
  };

  const downloadBackup = async (id: number) => {
    try {
      const res = await backupApi.download(id);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url; a.download = `backup-${id}.sql`; a.click();
      window.URL.revokeObjectURL(url);
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Download failed'); }
  };

  const activeCount = tab === 'roles' ? roles.length : tab === 'permissions' ? permissions.length : tab === 'users' ? users.length : backups.length;
  const activeUsers = users.filter(u => u.is_active).length;
  const systemRoles = roles.filter(r => r.is_system).length;
  const customRoles = roles.length - systemRoles;
  const moduleCount = new Set(permissions.map(p => p.module).filter(Boolean)).size;
  const completedBackups = backups.filter(b => b.status === 'completed').length;

  const tabsWithCounts = TABS.map(t => ({
    ...t,
    count: t.key === 'roles' ? roles.length
      : t.key === 'permissions' ? permissions.length
        : t.key === 'users' ? users.length
          : backups.length,
  }));

  const statusTone = (s: string) =>
    s === 'completed' ? 'emerald' : s === 'failed' ? 'rose' : 'amber';

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="⚙️" title="System Settings"
        subtitle="Roles, permissions, users & database backups — all in one happy place 💙"
        badge={{ emoji: '📚', value: loading ? '—' : activeCount, label: TABS.find(t => t.key === tab)?.label || 'Total' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🛡️" label="Roles" value={loading ? '—' : roles.length} tint="bg-sky-400"
          hint={`${systemRoles} system · ${customRoles} custom`} />
        <StatCard dense theme={theme} emoji="🔐" label="Permissions" value={loading ? '—' : permissions.length} tint="bg-indigo-400"
          hint={`${moduleCount} modules`} />
        <StatCard dense theme={theme} emoji="👥" label="Users" value={loading ? '—' : users.length} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="💚" label="Active Users" value={loading ? '—' : activeUsers} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🗄️" label="Backups" value={loading ? '—' : backups.length} tint="bg-amber-400"
          hint={`${completedBackups} completed`} />
      </div>

      {/* ==================== TABS ==================== */}
      <TabCards dense theme={theme} cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
        tabs={tabsWithCounts} active={tab} onChange={k => setTab(k as Tab)} />

      {/* ==================== ROLES ==================== */}
      {tab === 'roles' && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="🛡️" title="Roles"
            sub={`${roles.length} role${roles.length === 1 ? '' : 's'} — ${systemRoles} system, ${customRoles} custom`}
            right={<AddButton theme={theme} onClick={() => { setEditingRole(null); setRoleName(''); setShowForm(true); }} label="New Role" />} />

          <Panel>
            {loading ? (
              <LoadingState theme={theme} label="Loading roles…" />
            ) : roles.length === 0 ? (
              <EmptyState theme={theme} emoji="🛡️" title="No roles yet"
                hint="Create a role to control who can see what in the system."
                actionLabel="New Role" onAction={() => { setEditingRole(null); setRoleName(''); setShowForm(true); }} />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 System Settings</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th className="w-12">#</Th>
                      <Th>Role</Th>
                      <Th className="hidden sm:table-cell">Type</Th>
                      <Th>Status</Th>
                      <Th align="right">Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {roles.map((r, idx) => (
                      <Tr key={r.id} theme={theme}>
                        <td className="px-3 py-2.5">
                          <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold text-white shadow-md ${r.is_system ? 'bg-gradient-to-br from-indigo-500 to-violet-500' : 'bg-gradient-to-br from-sky-500 to-indigo-500'}`}>
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className={`w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0`}>
                              {r.is_system ? '🔒' : '🔓'}
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-700 truncate">{r.name}</p>
                              <p className="text-[11px] text-slate-400 truncate">{r.is_system ? 'Built-in role' : 'Custom role'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 hidden sm:table-cell">
                          <Badge tone={r.is_system ? 'indigo' : 'slate'}>{r.is_system ? '🛡️ System' : '🧩 Custom'}</Badge>
                        </td>
                        <td className="px-3 py-2.5"><StatusPill active={r.is_active} /></td>
                        <td className="px-3 py-2.5">
                          <RowActions
                            onEdit={r.is_system ? undefined : () => { setEditingRole(r.id); setRoleName(r.name); setShowForm(true); }}
                            onDelete={r.is_system ? undefined : () => confirmDelete(r.id, r.name)} />
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ==================== PERMISSIONS ==================== */}
      {tab === 'permissions' && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="🔐" title="Permissions"
            sub={`${permissions.length} permission${permissions.length === 1 ? '' : 's'} across ${moduleCount} module${moduleCount === 1 ? '' : 's'}`} />

          <Panel>
            {loading ? (
              <LoadingState theme={theme} label="Loading permissions…" />
            ) : permissions.length === 0 ? (
              <EmptyState theme={theme} emoji="🔐" title="No permissions yet"
                hint="Permissions are generated from the installed modules." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 System Settings</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th className="w-12">#</Th>
                      <Th>Permission</Th>
                      <Th>Codename</Th>
                      <Th>Module</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {permissions.map((p, idx) => (
                      <Tr key={p.id} theme={theme}>
                        <td className="px-3 py-2.5 text-xs text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">
                              {MODULE_EMOJI[p.module] || '🔑'}
                            </span>
                            <span className="font-bold text-slate-700 truncate">{p.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-mono text-[10px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{p.codename}</span>
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone="sky">{MODULE_EMOJI[p.module] || '📦'} {p.module || '—'}</Badge>
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ==================== USERS ==================== */}
      {tab === 'users' && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="👥" title="Users"
            sub={`${users.length} user${users.length === 1 ? '' : 's'} · ${activeUsers} active`} />

          <Panel>
            {loading ? (
              <LoadingState theme={theme} label="Loading users…" />
            ) : users.length === 0 ? (
              <EmptyState theme={theme} emoji="👥" title="No users yet"
                hint="User accounts are created by your system administrator." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 System Settings</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>User</Th>
                      <Th>Role</Th>
                      <Th className="hidden md:table-cell">Email</Th>
                      <Th className="hidden lg:table-cell">Phone</Th>
                      <Th>Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u, idx) => (
                      <Tr key={u.id} theme={theme}>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-3">
                            <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-500 text-white flex items-center justify-center text-xs font-bold shadow-md ring-2 ring-white shrink-0">
                              {(u.full_name || u.username || '?').charAt(0).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-700 truncate">{u.full_name || u.username}</p>
                              <p className="text-[11px] text-slate-400 font-mono truncate">@{u.username}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5"><Badge tone="indigo">🛡️ {u.role || '—'}</Badge></td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 hidden md:table-cell">{u.email || '—'}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 font-mono hidden lg:table-cell">{u.phone || '—'}</td>
                        <td className="px-3 py-2.5"><StatusPill active={u.is_active} /></td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ==================== BACKUP ==================== */}
      {tab === 'backup' && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="🗄️" title="Database Backup"
            sub={`${backups.length} backup${backups.length === 1 ? '' : 's'} · ${completedBackups} completed`}
            right={
              <AddButton theme={theme} onClick={createBackup}
                label={creatingBackup ? 'Creating…' : 'New Backup'} />
            } />

          {/* Old on-disk dumps (the "previous database") */}
          <Panel>
            <div className="space-y-2.5">
              <div>
                <p className="font-bold text-slate-700">♻️ Restore old database</p>
                <p className="text-[11px] text-slate-400">
                  Pick an old backup file from the server and restore it. Current data will be overwritten.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <select className={inp} value={legacyFile}
                  onChange={e => setLegacyFile(e.target.value)} disabled={restoringLegacy}>
                  {legacyFiles.length === 0 && <option value="">No old backup files found</option>}
                  {legacyFiles.map(f => (
                    <option key={f.name} value={f.name}>
                      {f.name} — {(f.size / 1048576).toFixed(1)} MB · {f.folder}
                    </option>
                  ))}
                </select>
                <button onClick={restoreLegacy} disabled={restoringLegacy || !legacyFile}
                  className="px-4 py-2 text-xs font-bold rounded-xl text-white bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 disabled:opacity-50 transition-colors shrink-0">
                  {restoringLegacy ? 'Restoring…' : '♻️ Restore old data'}
                </button>
              </div>
            </div>
          </Panel>

          <Panel>
            {loading ? (
              <LoadingState theme={theme} label="Loading backups…" />
            ) : backups.length === 0 ? (
              <EmptyState theme={theme} emoji="🗄️" title="No backups yet"
                hint="Create your first backup so your data is always safe."
                actionLabel={creatingBackup ? 'Creating…' : 'New Backup'} onAction={createBackup} />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 System Settings</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>Name</Th>
                      <Th>Type</Th>
                      <Th className="hidden sm:table-cell">Size</Th>
                      <Th>Status</Th>
                      <Th className="hidden lg:table-cell">Created</Th>
                      <Th align="right">Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {backups.map((b, idx) => (
                      <Tr key={b.id} theme={theme}>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center text-sm shrink-0">
                              {b.backup_type === 'full' ? '💾' : '📀'}
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-700 truncate">{b.name}</p>
                              <p className="text-[11px] text-slate-400 font-mono">#{String(idx + 1).padStart(2, '0')}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5"><Badge tone="slate">💾 {b.backup_type || '—'}</Badge></td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 font-mono hidden sm:table-cell">{b.file_size_display || '—'}</td>
                        <td className="px-3 py-2.5">
                          <Badge tone={statusTone(b.status)}>
                            {b.status === 'completed' ? '✅' : b.status === 'failed' ? '❌' : '⏳'} {b.status}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell whitespace-nowrap">
                          {b.created_at ? new Date(b.created_at).toLocaleString() : '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          {b.status === 'completed' ? (
                            <RowActions
                              extra={
                                <>
                                  <button onClick={() => downloadBackup(b.id)} title="Download"
                                    className="ACTION_EDIT">⬇️ Download</button>
                                  <button onClick={() => restoreBackup(b.id)} title="Restore"
                                    className="px-3 py-1.5 text-xs font-bold text-amber-600 hover:bg-amber-50 rounded-xl transition-colors">♻️ Restore</button>
                                </>
                              } />
                          ) : (
                            <span className="text-[11px] text-slate-300">—</span>
                          )}
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ==================== ROLE MODAL ==================== */}
      {showForm && (
        <Modal theme={theme} emoji={editingRole ? '✏️' : '🛡️'}
          title={editingRole ? 'Edit Role' : 'New Role'}
          subtitle={editingRole ? 'Rename this role' : 'Create a new access role'}
          onClose={() => { setShowForm(false); setEditingRole(null); }}
          footer={<ModalFooter theme={theme} onCancel={() => { setShowForm(false); setEditingRole(null); }}
            onSubmit={saveRole} submitLabel={editingRole ? '💾 Update Role' : '✅ Create Role'} />}>
          <Field label="Role Name" required hint="e.g. Accountant, Teacher, Principal">
            <input value={roleName} onChange={e => setRoleName(e.target.value)}
              placeholder="Enter role name" className={inp} autoFocus />
          </Field>
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Role"
        deleting={deleting} onConfirm={deleteRole} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}
