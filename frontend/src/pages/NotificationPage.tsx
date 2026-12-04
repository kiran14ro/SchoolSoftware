import { useEffect, useState } from 'react';
import { notificationApi, students } from '../api';
import type { SMSLog, EmailLog, Notification, SMSTemplate, EmailTemplate, Student, PaginatedResponse } from '../types';
import SearchableSelect from '../components/SearchableSelect';
import toast from 'react-hot-toast';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, TabCards, Panel, SectionTitle,
  Th, Tr, EmptyState, LoadingState, StatusPill, Badge, AddButton, RowActions, Field,
  ToggleRow, Modal, ModalFooter,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type Tone = 'slate' | 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo';

const statusTones: Record<string, Tone> = {
  Sent: 'sky', Failed: 'rose',
  Pending: 'amber', Delivered: 'emerald',
  Read: 'sky', Unread: 'slate',
  Active: 'emerald', Inactive: 'slate',
};

const tabConfig = [
  { key: 'sms', label: 'SMS Logs', icon: '💬', desc: 'Read-only SMS history' },
  { key: 'email', label: 'Email Logs', icon: '📧', desc: 'Read-only email history' },
  { key: 'notifications', label: 'Notifications', icon: '🔔', desc: 'Send and manage notifications' },
  { key: 'templates', label: 'Templates', icon: '📝', desc: 'SMS and email message templates' },
];

export default function NotificationPage() {
  const [tab, setTab] = useState(0);
  const tabs = tabConfig.map(t => t.label);
  const [toastState, setToastState] = useState('');

  // SMS Logs
  const [smsLogs, setSmsLogs] = useState<SMSLog[]>([]);
  const [smsLoading, setSmsLoading] = useState(true);

  // Email Logs
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [emailLoading, setEmailLoading] = useState(true);

  // Notifications
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notifLoading, setNotifLoading] = useState(true);
  const [showNotifForm, setShowNotifForm] = useState(false);
  const [notifForm, setNotifForm] = useState<any>({});

  // SMS Templates
  const [smsTemplates, setSmsTemplates] = useState<SMSTemplate[]>([]);
  const [smsTplLoading, setSmsTplLoading] = useState(true);
  const [showSmsTplForm, setShowSmsTplForm] = useState(false);
  const [smsTplForm, setSmsTplForm] = useState<any>({ is_active: true });

  // Email Templates
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplate[]>([]);
  const [emailTplLoading, setEmailTplLoading] = useState(true);
  const [showEmailTplForm, setShowEmailTplForm] = useState(false);
  const [emailTplForm, setEmailTplForm] = useState<any>({ is_active: true });

  const [deleteId, setDeleteId] = useState(0);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const showToast = (msg: string) => { setToastState(msg); setTimeout(() => setToastState(''), 2500); };

  // Load SMS Logs
  useEffect(() => { setSmsLoading(true); notificationApi.smsLogs().then(r => setSmsLogs(r.data.results || [])).finally(() => setSmsLoading(false)); }, []);

  // Load Email Logs
  useEffect(() => { setEmailLoading(true); notificationApi.emailLogs().then(r => setEmailLogs(r.data.results || [])).finally(() => setEmailLoading(false)); }, []);

  // Load Notifications
  const loadNotifications = () => { setNotifLoading(true); notificationApi.notifications.list().then(r => setNotifications(r.data.results || [])).finally(() => setNotifLoading(false)); };
  useEffect(() => { loadNotifications(); }, []);

  // Load Templates
  const loadSmsTpl = () => { setSmsTplLoading(true); notificationApi.smsTemplates.list().then(r => setSmsTemplates(r.data.results || [])).finally(() => setSmsTplLoading(false)); };
  const loadEmailTpl = () => { setEmailTplLoading(true); notificationApi.emailTemplates.list().then(r => setEmailTemplates(r.data.results || [])).finally(() => setEmailTplLoading(false)); };

  useEffect(() => { loadSmsTpl(); loadEmailTpl(); }, []);

  // Submit Notifications
  const handleNotifSubmit = async () => {
    if (!notifForm.title) { toast.error('Title is required'); return; }
    if (!notifForm.message) { toast.error('Message is required'); return; }
    try {
      if (notifForm.id) await notificationApi.notifications.update(notifForm.id, notifForm);
      else await notificationApi.notifications.create(notifForm);
      setShowNotifForm(false); setNotifForm({}); loadNotifications();
      showToast(notifForm.id ? 'Notification updated' : 'Notification created');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error saving notification'); }
  };

  // Submit SMS Template
  const handleSmsTplSubmit = async () => {
    if (!smsTplForm.name) { toast.error('Name is required'); return; }
    try {
      if (smsTplForm.id) await notificationApi.smsTemplates.update(smsTplForm.id, smsTplForm);
      else await notificationApi.smsTemplates.create(smsTplForm);
      setShowSmsTplForm(false); setSmsTplForm({ is_active: true }); loadSmsTpl();
      showToast(smsTplForm.id ? 'SMS template updated' : 'SMS template created');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error saving SMS template'); }
  };

  // Submit Email Template
  const handleEmailTplSubmit = async () => {
    if (!emailTplForm.name) { toast.error('Name is required'); return; }
    try {
      if (emailTplForm.id) await notificationApi.emailTemplates.update(emailTplForm.id, emailTplForm);
      else await notificationApi.emailTemplates.create(emailTplForm);
      setShowEmailTplForm(false); setEmailTplForm({ is_active: true }); loadEmailTpl();
      showToast(emailTplForm.id ? 'Email template updated' : 'Email template created');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error saving email template'); }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      if (tab === 2) await notificationApi.notifications.delete(deleteId);
      else if (tab === 3) { /* handled by inner section */ }
      showToast('Deleted');
      setShowDelete(false);
      if (tab === 2) loadNotifications();
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error deleting'); }
    finally { setDeleting(false); }
  };

  const openDelete = (id: number) => { setDeleteId(id); setShowDelete(true); };

  const unreadCount = notifications.filter(n => !n.is_read).length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      {toastState && (
        <div className="fixed top-4 right-4 z-[100] bg-white/90 backdrop-blur-md shadow-lg shadow-sky-200/50 border border-sky-100 rounded-2xl px-5 py-3 text-sm font-semibold text-sky-700 animate-slideDown">
          <span className="mr-1.5">✅</span>{toastState}
        </div>
      )}

      <PageHeader dense theme={theme} emoji="🔔" title="Notifications"
        subtitle="Send and manage notifications to students, parents and staff 💙"
        decor={['🔔', '✨', '💫']}
        badge={{ emoji: '📬', value: notifications.length, label: 'Notifications' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="💬" label="SMS Logs" value={smsLoading ? '—' : smsLogs.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="📧" label="Email Logs" value={emailLoading ? '—' : emailLogs.length} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="🔔" label="Notifications" value={notifLoading ? '—' : notifications.length} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="📝" label="Templates" value={smsTplLoading || emailTplLoading ? '—' : smsTemplates.length + emailTemplates.length} tint="bg-emerald-400" hint="SMS + Email" />
        <StatCard dense theme={theme} emoji="📩" label="Unread" value={notifLoading ? '—' : unreadCount} tint="bg-amber-400" />
      </div>

      <TabCards dense theme={theme} cols="grid-cols-2 sm:grid-cols-4"
        tabs={[
          { key: '0', label: 'SMS Logs', desc: 'Read-only SMS history', emoji: '💬', count: smsLogs.length },
          { key: '1', label: 'Email Logs', desc: 'Read-only email history', emoji: '📧', count: emailLogs.length },
          { key: '2', label: 'Notifications', desc: 'Send and manage notifications', emoji: '🔔', count: notifications.length },
          { key: '3', label: 'Templates', desc: 'SMS and email message templates', emoji: '📝', count: smsTemplates.length + emailTemplates.length },
        ]}
        active={String(tab)} onChange={k => setTab(Number(k) || 0)} />

      {/* Tab 0: SMS Logs */}
      {tab === 0 && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="💬" title="SMS Logs" sub="Read-only SMS history" />
          <Panel>
            {smsLoading ? (
              <LoadingState theme={theme} label="Loading SMS history…" />
            ) : !smsLogs.length ? (
              <EmptyState theme={theme} emoji="📱" title="No SMS logs"
                hint="Once the school sends an SMS, it will appear right here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Notifications</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th className="w-12">S.N.</Th><Th>Date</Th><Th>Recipient</Th><Th>Message</Th><Th>Gateway</Th><Th>Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {smsLogs.map((l, idx) => (
                      <Tr key={l.id} theme={theme}>
                        <td className="px-3 py-2.5 text-xs text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-2.5 text-xs whitespace-nowrap text-slate-500">{l.created_at}</td>
                        <td className="px-3 py-2.5 font-mono text-xs text-slate-700">{l.recipient}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 max-w-[200px] truncate">{l.message}</td>
                        <td className="px-3 py-2.5 text-xs">{l.gateway || '-' }</td>
                        <td className="px-3 py-2.5"><Badge tone={statusTones[l.status] || 'slate'}>{l.status}</Badge></td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* Tab 1: Email Logs */}
      {tab === 1 && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="📧" title="Email Logs" sub="Read-only email history" />
          <Panel>
            {emailLoading ? (
              <LoadingState theme={theme} label="Loading email history…" />
            ) : !emailLogs.length ? (
              <EmptyState theme={theme} emoji="📧" title="No email logs"
                hint="Outgoing school emails will be listed here once they are sent." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Notifications</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th className="w-12">S.N.</Th><Th>Date</Th><Th>Recipient</Th><Th>Subject</Th><Th>Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {emailLogs.map((l, idx) => (
                      <Tr key={l.id} theme={theme}>
                        <td className="px-3 py-2.5 text-xs text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-2.5 text-xs whitespace-nowrap text-slate-500">{l.created_at}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-700">{l.recipient}</td>
                        <td className="px-3 py-2.5 text-xs max-w-[250px] truncate">{l.subject}</td>
                        <td className="px-3 py-2.5"><Badge tone={statusTones[l.status] || 'slate'}>{l.status}</Badge></td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* Tab 2: Notifications */}
      {tab === 2 && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="🔔" title="Notifications"
            sub={`${notifications.length} sent · ${unreadCount} still unread`}
            right={<AddButton theme={theme} onClick={() => { setNotifForm({}); setShowNotifForm(true); }} label="Add Notification" />} />

          <Panel>
            {notifLoading ? (
              <LoadingState theme={theme} label="Loading notifications…" />
            ) : !notifications.length ? (
              <EmptyState theme={theme} emoji="🔔" title="No notifications"
                hint="Send your first notification to students, parents or staff."
                actionLabel="Add Notification" onAction={() => { setNotifForm({}); setShowNotifForm(true); }} />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Notifications</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>Title</Th><Th>Message</Th><Th>Recipient</Th><Th>Role</Th><Th>Read</Th><Th>Type</Th><Th>Date</Th><Th align="right">Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {notifications.map(n => (
                      <Tr key={n.id} theme={theme}>
                        <td className="px-3 py-2.5 font-semibold text-slate-700">{n.title}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 max-w-[180px] truncate">{n.message}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">{n.recipient_user || '-' }</td>
                        <td className="px-3 py-2.5"><Badge tone="sky">{n.recipient_role || '-' }</Badge></td>
                        <td className="px-3 py-2.5"><Badge tone={n.is_read ? 'sky' : 'slate'}>{n.is_read ? '📖 Read' : '📩 Unread' }</Badge></td>
                        <td className="px-3 py-2.5 text-xs">{n.notification_type || '-' }</td>
                        <td className="px-3 py-2.5 text-xs whitespace-nowrap text-slate-500">{n.created_at}</td>
                        <td className="px-3 py-2.5">
                          <RowActions onEdit={() => { setNotifForm(n); setShowNotifForm(true); }} onDelete={() => openDelete(n.id)} />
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

      {/* Tab 3: Templates */}
      {tab === 3 && (
        <div className="animate-fadeIn space-y-3.5">
          {/* SMS Templates */}
          <Panel>
            <div className="p-4">
              <SectionTitle emoji="💬" title="SMS Templates" sub="Manage SMS message templates"
                right={<AddButton theme={theme} onClick={() => { setSmsTplForm({ is_active: true }); setShowSmsTplForm(true); }} label="Add SMS Template" />} />
              <div className="mt-3">
                {smsTplLoading ? (
                  <LoadingState theme={theme} label="Loading SMS templates…" />
                ) : !smsTemplates.length ? (
                  <EmptyState theme={theme} emoji="📝" title="No SMS templates"
                    hint="Create a template once and reuse it for every SMS."
                    actionLabel="Add SMS Template" onAction={() => { setSmsTplForm({ is_active: true }); setShowSmsTplForm(true); }} />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Notifications</caption>
                      <thead className="border-b border-slate-100 bg-slate-50/60">
                        <tr>
                          <Th className="w-12">S.N.</Th><Th>Name</Th><Th>Content</Th><Th>Status</Th><Th align="right">Actions</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {smsTemplates.map((t, idx) => (
                          <Tr key={t.id} theme={theme}>
                            <td className="px-3 py-2.5 text-xs text-slate-400">{idx + 1}</td>
                            <td className="px-3 py-2.5 font-semibold text-slate-700">{t.name}</td>
                            <td className="px-3 py-2.5 text-xs text-slate-500 max-w-[300px] truncate">{t.content}</td>
                            <td className="px-3 py-2.5"><StatusPill active={t.is_active} /></td>
                            <td className="px-3 py-2.5">
                              <RowActions onEdit={() => { setSmsTplForm(t); setShowSmsTplForm(true); }}
                                onDelete={() => { setDeleteId(t.id); setShowDelete(true); }} />
                            </td>
                          </Tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </Panel>

          {/* Email Templates */}
          <Panel>
            <div className="p-4">
              <SectionTitle emoji="📧" title="Email Templates" sub="Manage email message templates"
                right={<AddButton theme={theme} onClick={() => { setEmailTplForm({ is_active: true }); setShowEmailTplForm(true); }} label="Add Email Template" />} />
              <div className="mt-3">
                {emailTplLoading ? (
                  <LoadingState theme={theme} label="Loading email templates…" />
                ) : !emailTemplates.length ? (
                  <EmptyState theme={theme} emoji="📝" title="No email templates"
                    hint="Create a template once and reuse it for every email."
                    actionLabel="Add Email Template" onAction={() => { setEmailTplForm({ is_active: true }); setShowEmailTplForm(true); }} />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Notifications</caption>
                      <thead className="border-b border-slate-100 bg-slate-50/60">
                        <tr>
                          <Th className="w-12">S.N.</Th><Th>Name</Th><Th>Subject</Th><Th>Body</Th><Th>Status</Th><Th align="right">Actions</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {emailTemplates.map((t, idx) => (
                          <Tr key={t.id} theme={theme}>
                            <td className="px-3 py-2.5 text-xs text-slate-400">{idx + 1}</td>
                            <td className="px-3 py-2.5 font-semibold text-slate-700">{t.name}</td>
                            <td className="px-3 py-2.5 text-xs max-w-[150px] truncate">{t.subject}</td>
                            <td className="px-3 py-2.5 text-xs text-slate-500 max-w-[200px] truncate">{t.body}</td>
                            <td className="px-3 py-2.5"><StatusPill active={t.is_active} /></td>
                            <td className="px-3 py-2.5">
                              <RowActions onEdit={() => { setEmailTplForm(t); setShowEmailTplForm(true); }}
                                onDelete={() => { setDeleteId(t.id); setShowDelete(true); }} />
                            </td>
                          </Tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* ============ MODALS ============ */}

      {/* Notification Form */}
      {showNotifForm && (
        <Modal theme={theme} emoji="🔔"
          title={notifForm.id ? 'Edit Notification' : 'Add Notification'}
          subtitle="Send a message to students, parents or staff"
          onClose={() => setShowNotifForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowNotifForm(false)} onSubmit={handleNotifSubmit}
            submitLabel={`✅ ${notifForm.id ? 'Update' : 'Create'} Notification`} />}>
          <div className="space-y-3.5">
            <Field label="Title" required>
              <input className={inp} value={notifForm.title || ''} onChange={e => setNotifForm({...notifForm, title: e.target.value})} placeholder="e.g. Annual Sports Day" />
            </Field>
            <Field label="Message" required>
              <textarea className={`${inp} resize-none`} rows={3} value={notifForm.message || ''} onChange={e => setNotifForm({...notifForm, message: e.target.value})} placeholder="What do you want to tell them?" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Recipient User (optional)">
                <input className={inp} value={notifForm.recipient_user || ''} onChange={e => setNotifForm({...notifForm, recipient_user: e.target.value ? Number(e.target.value) : null})} placeholder="User ID" type="number" />
              </Field>
              <Field label="Recipient Role">
                <SearchableSelect className={inp} value={notifForm.recipient_role || ''} onChange={(val) => setNotifForm({...notifForm, recipient_role: val})}
                  placeholder="Select"
                  options={[
                    { value: '', label: 'Select' },
                    { value: 'Student', label: 'Student' },
                    { value: 'Teacher', label: 'Teacher' },
                    { value: 'Staff', label: 'Staff' },
                    { value: 'All', label: 'All' }
                  ]} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Notification Type">
                <SearchableSelect className={inp} value={notifForm.notification_type || ''} onChange={(val) => setNotifForm({...notifForm, notification_type: val})}
                  placeholder="Select"
                  options={[
                    { value: '', label: 'Select' },
                    { value: 'Info', label: 'Info' },
                    { value: 'Warning', label: 'Warning' },
                    { value: 'Alert', label: 'Alert' },
                    { value: 'Reminder', label: 'Reminder' }
                  ]} />
              </Field>
              <Field label="Link (optional)">
                <input className={inp} value={notifForm.link || ''} onChange={e => setNotifForm({...notifForm, link: e.target.value})} placeholder="https://…" />
              </Field>
            </div>
          </div>
        </Modal>
      )}

      {/* SMS Template Form */}
      {showSmsTplForm && (
        <Modal theme={theme} emoji="💬"
          title={smsTplForm.id ? 'Edit SMS Template' : 'Add SMS Template'}
          subtitle="Reusable SMS message content"
          onClose={() => setShowSmsTplForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowSmsTplForm(false)} onSubmit={handleSmsTplSubmit}
            submitLabel={`✅ ${smsTplForm.id ? 'Update' : 'Create'} SMS Template`} />}>
          <div className="space-y-3.5">
            <Field label="Name" required>
              <input className={inp} value={smsTplForm.name || ''} onChange={e => setSmsTplForm({...smsTplForm, name: e.target.value})} placeholder="e.g. Fee Reminder" />
            </Field>
            <Field label="Content" required>
              <textarea className={`${inp} resize-none`} rows={4} value={smsTplForm.content || ''} onChange={e => setSmsTplForm({...smsTplForm, content: e.target.value})} placeholder="Message body…" />
            </Field>
            <ToggleRow checked={smsTplForm.is_active} onChange={v => setSmsTplForm({...smsTplForm, is_active: v})}
              title="Active template" sub="Shows up in the template picker" />
          </div>
        </Modal>
      )}

      {/* Email Template Form */}
      {showEmailTplForm && (
        <Modal theme={theme} emoji="📧"
          title={emailTplForm.id ? 'Edit Email Template' : 'Add Email Template'}
          subtitle="Reusable email subject and body"
          onClose={() => setShowEmailTplForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowEmailTplForm(false)} onSubmit={handleEmailTplSubmit}
            submitLabel={`✅ ${emailTplForm.id ? 'Update' : 'Create'} Email Template`} />}>
          <div className="space-y-3.5">
            <Field label="Name" required>
              <input className={inp} value={emailTplForm.name || ''} onChange={e => setEmailTplForm({...emailTplForm, name: e.target.value})} placeholder="e.g. Result Published" />
            </Field>
            <Field label="Subject" required>
              <input className={inp} value={emailTplForm.subject || ''} onChange={e => setEmailTplForm({...emailTplForm, subject: e.target.value})} placeholder="Email subject line" />
            </Field>
            <Field label="Body" required>
              <textarea className={`${inp} resize-none`} rows={5} value={emailTplForm.body || ''} onChange={e => setEmailTplForm({...emailTplForm, body: e.target.value})} placeholder="Email body…" />
            </Field>
            <ToggleRow checked={emailTplForm.is_active} onChange={v => setEmailTplForm({...emailTplForm, is_active: v})}
              title="Active template" sub="Shows up in the template picker" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDelete} name="this item" label={tabs[tab]} onConfirm={handleDelete} onCancel={() => setShowDelete(false)} />
    </div>
  );
}
