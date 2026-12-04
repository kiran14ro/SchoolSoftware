import toast from 'react-hot-toast';
import {
  THEMES, type Theme, themeInputCls, Panel, SectionTitle, Field,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

export function SMSSettings() {
  return (
    <Panel>
      <div className="p-4">
        <SectionTitle emoji="💬" title="SMS Settings" sub="Configure your SMS gateway provider" />
        <div className="mt-3 space-y-3.5 max-w-lg">
          <Field label="📡 SMS Provider">
            <select className={inp}>
              <option value="">-- Select Provider --</option>
              <option value="twilio">Twilio</option>
              <option value="nexmo">Nexmo</option>
              <option value="local">Local SMS Gateway</option>
            </select>
          </Field>
          <Field label="🔑 API Key">
            <input type="password" className={inp} placeholder="Enter API key" />
          </Field>
          <Field label="🏷️ Sender ID">
            <input type="text" className={inp} placeholder="e.g. SCHLMS" />
          </Field>
          <button onClick={() => toast.success('Saved!')}
            className={`px-5 py-2.5 bg-gradient-to-r ${theme.btn} text-white rounded-2xl text-sm font-bold shadow-lg ${theme.btnShadow} hover:shadow-xl hover:scale-105 active:scale-95 transition-all`}>
            💾 Save SMS Settings
          </button>
        </div>
      </div>
    </Panel>
  );
}

export function EmailSettings() {
  return (
    <Panel>
      <div className="p-4">
        <SectionTitle emoji="✉️" title="Email Settings" sub="SMTP configuration for outbound mail" />
        <div className="mt-3 space-y-3.5 max-w-lg">
          <Field label="🌐 SMTP Host">
            <input type="text" className={inp} placeholder="smtp.gmail.com" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="🔌 Port">
              <input type="number" className={inp} placeholder="587" />
            </Field>
            <Field label="🔒 Encryption">
              <select className={inp}><option>TLS</option><option>SSL</option><option>None</option></select>
            </Field>
          </div>
          <Field label="📧 Email">
            <input type="email" className={inp} placeholder="school@example.com" />
          </Field>
          <Field label="🗝️ Password">
            <input type="password" className={inp} placeholder="Enter password" />
          </Field>
          <button onClick={() => toast.success('Saved!')}
            className={`px-5 py-2.5 bg-gradient-to-r ${theme.btn} text-white rounded-2xl text-sm font-bold shadow-lg ${theme.btnShadow} hover:shadow-xl hover:scale-105 active:scale-95 transition-all`}>
            💾 Save Email Settings
          </button>
        </div>
      </div>
    </Panel>
  );
}

export function NotificationSettings() {
  return (
    <Panel>
      <div className="setup-empty-state text-center py-12 relative overflow-hidden">
        <div className="w-20 h-20 bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 rounded-3xl flex items-center justify-center mx-auto mb-4 shadow-inner">
          <span className="text-4xl">🔔</span>
        </div>
        <p className="text-slate-600 font-bold font-heading">🔔 Notification Settings — Coming Soon</p>
        <p className="text-slate-400 text-sm mt-1">Push notifications &amp; in-app alerts will be configurable here</p>
      </div>
    </Panel>
  );
}
