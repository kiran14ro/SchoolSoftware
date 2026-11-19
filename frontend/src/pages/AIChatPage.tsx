import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { THEMES, themeInputCls } from '../components/CuteUI';

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  tool_calls?: ToolCall[];
  created_at?: string;
}

interface ToolCall {
  tool_name: string;
  arguments: Record<string, any>;
  result: {
    success: boolean;
    data: any;
    message: string;
  };
}

interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
  last_message?: {
    content: string;
    role: string;
    created_at: string;
  };
}

interface PendingAction {
  tool_name: string;
  arguments: Record<string, any>;
  message: string;
}

const API_BASE = '/api/ai';

const ROLE_PROMPTS: Record<string, string[]> = {
  ADMIN: [
    'Show me today\'s school summary',
    'List all students with low attendance',
    'What\'s the total fee collection this month?',
    'Generate a daily school report',
    'Show me all overdue fee payments',
  ],
  TEACHER: [
    'Show my class attendance for today',
    'Generate homework for my class',
    'Analyze my class exam results',
    'Which students need extra help?',
    'Create a lesson plan for next week',
  ],
  STUDENT: [
    'Show my attendance summary',
    'What are my exam results?',
    'Show my fee status',
    'Help me with homework',
    'What classes do I have today?',
  ],
  PARENT: [
    'Show my child\'s attendance',
    'What are my child\'s exam results?',
    'Show fee status for my child',
    'Send a message to the teacher',
    'My child\'s daily summary',
  ],
  ACCOUNTANT: [
    'Show today\'s fee collection',
    'List all outstanding fees',
    'Monthly revenue report',
    'Show payment history',
    'Which classes have the most dues?',
  ],
};

export default function AIChatPage() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>([]);
  const [showSidebar, setShowSidebar] = useState(true);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const token = localStorage.getItem('access_token');

  const apiCall = async (url: string, options: RequestInit = {}) => {
    const res = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        ...options.headers,
      },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`API ${res.status}: ${body.substring(0, 200)}`);
    }
    return res.json();
  };

  const loadConversations = useCallback(async () => {
    try {
      const data = await apiCall('/conversations/');
      setConversations(data.results || data || []);
    } catch (e) { console.error(e); }
  }, []);

  const loadSuggestedPrompts = useCallback(async () => {
    const role = user?.role as string;
    if (ROLE_PROMPTS[role]) {
      setSuggestedPrompts(ROLE_PROMPTS[role]);
    } else {
      try {
        const data = await apiCall('/conversations/suggested_prompts/');
        setSuggestedPrompts(data || []);
      } catch (e) { console.error(e); }
    }
  }, [user?.role]);

  const loadConversation = async (id: string) => {
    setActiveConversation(id);
    setLoading(true);
    try {
      const data = await apiCall(`/conversations/${id}/`);
      setMessages(data.messages || []);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  const startNewConversation = () => {
    setActiveConversation(null);
    setMessages([]);
    setInput('');
    setAttachedFile(null);
    inputRef.current?.focus();
  };

  const sendMessage = async (text?: string) => {
    const msg = (text || input).trim();
    if (!msg || sending) return;

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: msg,
    };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setSending(true);
    setAttachedFile(null);

    try {
      const payload: any = {
        message: msg,
        conversation_id: activeConversation,
      };

      if (attachedFile) {
        const formData = new FormData();
        formData.append('file', attachedFile);
        formData.append('message', msg);
        if (activeConversation) formData.append('conversation_id', activeConversation);

        const uploadRes = await fetch(`${API_BASE}/conversations/upload/`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          body: formData,
        });
        if (!uploadRes.ok) throw new Error(`Upload error: ${uploadRes.status}`);
        const uploadData = await uploadRes.json();

        if (!activeConversation && uploadData.conversation_id) {
          setActiveConversation(uploadData.conversation_id);
          loadConversations();
        }

        const assistantMsg: Message = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: uploadData.response,
          tool_calls: uploadData.tool_calls || [],
        };
        setMessages(prev => [...prev, assistantMsg]);
        setSending(false);
        inputRef.current?.focus();
        return;
      }

      const data = await apiCall('/conversations/chat/', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (data.error) {
        const errorMsg: Message = {
          id: `error-${Date.now()}`,
          role: 'system',
          content: data.response || 'An error occurred. Please try again.',
        };
        setMessages(prev => [...prev, errorMsg]);
        setSending(false);
        return;
      }

      if (data.requires_confirmation) {
        setPendingAction({
          tool_name: data.tool_name,
          arguments: data.arguments,
          message: data.confirmation_message || `Do you want to execute ${data.tool_name}?`,
        });
        setSending(false);
        return;
      }

      if (!activeConversation && data.conversation_id) {
        setActiveConversation(data.conversation_id);
        loadConversations();
      }

      const assistantMsg: Message = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: data.response,
        tool_calls: data.tool_calls || [],
      };
      setMessages(prev => [...prev, assistantMsg]);
    } catch (e: any) {
      console.error('AI Chat error:', e);
      const detail = e?.message || String(e);
      const errorMsg: Message = {
        id: `error-${Date.now()}`,
        role: 'system',
        content: `Error: ${detail}. Check browser console (F12) for details.`,
      };
      setMessages(prev => [...prev, errorMsg]);
    }
    setSending(false);
    inputRef.current?.focus();
  };

  const confirmAction = async (approved: boolean) => {
    if (!pendingAction) return;
    setSending(true);

    try {
      const data = await apiCall('/conversations/confirm_action/', {
        method: 'POST',
        body: JSON.stringify({
          tool_name: pendingAction.tool_name,
          arguments: pendingAction.arguments,
          approved,
          conversation_id: activeConversation,
        }),
      });

      const assistantMsg: Message = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: data.response,
        tool_calls: data.tool_calls || [],
      };
      setMessages(prev => [...prev, assistantMsg]);
    } catch (e) {
      toast.error('Failed to process action');
    }

    setPendingAction(null);
    setSending(false);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error('File size must be under 10MB');
        return;
      }
      setAttachedFile(file);
      toast.success(`Attached: ${file.name}`);
    }
  };

  useEffect(() => {
    loadConversations();
    loadSuggestedPrompts();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const deleteConversation = async (id: string) => {
    try {
      await apiCall(`/conversations/${id}/`, { method: 'DELETE' });
      if (activeConversation === id) startNewConversation();
      loadConversations();
    } catch (e) { console.error(e); }
  };

  return (
    <div className="flex h-[calc(100vh-64px)] bg-gradient-to-br from-sky-50 via-indigo-50 to-violet-50">
      <input ref={fileInputRef} type="file" className="hidden" accept=".pdf,.doc,.docx,.txt,.csv,.xlsx,.xls,.png,.jpg,.jpeg" onChange={handleFileSelect} />

      {/* Sidebar */}
      {showSidebar && (
        <div className="w-72 bg-white/80 backdrop-blur-xl border-r border-white/70 flex flex-col shadow-lg shadow-sky-100/40">
          <div className="p-3 border-b border-slate-100">
            <button onClick={startNewConversation}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] transition-all">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
              ✨ New Chat
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {conversations.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-4">💬 No conversations yet</p>
            )}
            {conversations.map(c => (
              <div key={c.id}
                onClick={() => loadConversation(c.id)}
                className={`group flex items-center gap-2 px-3 py-2.5 rounded-2xl cursor-pointer transition-all ${activeConversation === c.id ? 'bg-sky-50 border border-sky-200 shadow-sm' : 'hover:bg-white/70 border border-transparent' }`}>
                <div className="w-8 h-8 bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600 rounded-xl flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">{c.title}</p>
                  <p className="text-[10px] text-slate-400">{c.message_count} messages</p>
                </div>
                <button onClick={(e) => { e.stopPropagation(); deleteConversation(c.id); }}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-50 text-slate-300 hover:text-rose-500 transition-all">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </div>
            ))}
          </div>
          <div className="p-3 border-t border-slate-100">
            <div className="flex items-center gap-2 px-3 py-2 bg-gradient-to-r from-sky-50 to-indigo-50 rounded-2xl border border-sky-100">
              <div className="w-7 h-7 bg-gradient-to-br from-sky-400 to-indigo-500 rounded-full flex items-center justify-center text-white text-[10px] font-bold">
                {user?.full_name?.charAt(0) || user?.username?.charAt(0) || '?' }
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-slate-800 truncate">{user?.full_name || user?.username}</p>
                <p className="text-[9px] text-slate-400 uppercase font-semibold">{user?.role}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Chat Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Chat Header */}
        <div className="flex items-center gap-3 px-4 py-3 bg-white/80 backdrop-blur-xl border-b border-white/70 shadow-sm">
          <button onClick={() => setShowSidebar(!showSidebar)}
            className="p-2 rounded-xl hover:bg-sky-50 text-slate-500 transition-all">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 bg-gradient-to-br from-sky-400 to-indigo-500 rounded-2xl flex items-center justify-center shadow-md shadow-sky-200/60">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" /></svg>
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 font-heading">🤖 School AI Agent</h1>
              <p className="text-[10px] text-slate-400">Intelligent School Assistant</p>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              Online
            </span>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {messages.length === 0 && !loading && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="w-20 h-20 bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 rounded-3xl flex items-center justify-center mb-4 shadow-lg shadow-sky-200/50">
                <svg className="w-10 h-10 text-sky-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" /></svg>
              </div>
              <h2 className="text-xl font-bold text-slate-800 mb-1 font-heading">School AI Agent</h2>
              <p className="text-sm text-slate-500 mb-6 max-w-md">Ask me anything about your school - students, attendance, fees, exams, or any school operations.</p>

              {suggestedPrompts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-lg w-full">
                  {suggestedPrompts.map((prompt, i) => (
                    <button key={i} onClick={() => sendMessage(prompt)}
                      className="text-left px-4 py-3 bg-white/80 backdrop-blur-md border border-slate-100 rounded-2xl text-xs font-semibold text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 transition-all shadow-sm hover:shadow-md">
                      ✨ {prompt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start' }`}>
              <div className={`max-w-[75%] ${msg.role === 'user' ? 'order-2' : 'order-1' }`}>
                {msg.role !== 'user' && (
                  <div className="flex items-center gap-2 mb-1.5">
                    <div className="w-6 h-6 bg-gradient-to-br from-sky-400 to-indigo-500 rounded-lg flex items-center justify-center shadow-sm">
                      <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" /></svg>
                    </div>
                    <span className="text-[10px] font-bold text-slate-500">🤖 AI Agent</span>
                  </div>
                )}
                <div className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-br-md shadow-md shadow-sky-200/50'
                    : msg.role === 'system'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-white/90 text-slate-800 border border-slate-100 rounded-bl-md'
                }`}>
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                </div>

                {msg.tool_calls && msg.tool_calls.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {msg.tool_calls.map((tc, i) => (
                      <div key={i} className="bg-white/80 backdrop-blur-md border border-sky-100 rounded-2xl px-3 py-2 shadow-sm">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className={`w-2 h-2 rounded-full ${tc.result?.success ? 'bg-emerald-500' : 'bg-rose-500' }`} />
                          <span className="text-[10px] font-bold text-slate-600">🔧 {tc.tool_name}</span>
                          <span className="text-[9px] text-slate-400">
                            {tc.result?.success ? '✓ Success' : '✗ Failed' }
                          </span>
                        </div>
                        {tc.result?.message && (
                          <p className="text-[10px] text-slate-500">{tc.result.message}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex justify-start">
              <div className="max-w-[75%]">
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="w-6 h-6 bg-gradient-to-br from-sky-400 to-indigo-500 rounded-lg flex items-center justify-center shadow-sm">
                    <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" /></svg>
                  </div>
                  <span className="text-[10px] font-bold text-slate-500">🤖 AI Agent</span>
                </div>
                <div className="bg-white/90 border border-slate-100 rounded-2xl rounded-bl-md px-4 py-3 shadow-sm">
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1">
                      <span className="w-2 h-2 bg-sky-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-2 h-2 bg-sky-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="w-2 h-2 bg-sky-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                    <span className="text-xs text-slate-400">Thinking...</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Action Confirmation Dialog */}
          {pendingAction && (
            <div className="flex justify-start">
              <div className="max-w-[85%] bg-amber-50 border-2 border-amber-200 rounded-2xl rounded-bl-md px-5 py-4 shadow-md shadow-amber-100/60">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-6 h-6 bg-amber-100 rounded-lg flex items-center justify-center">
                    <svg className="w-4 h-4 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
                  </div>
                  <span className="text-xs font-bold text-amber-800">⚠️ Action Required</span>
                </div>
                <p className="text-sm text-amber-900 mb-1">{pendingAction.message}</p>
                <p className="text-[10px] text-amber-600 mb-3 font-mono">Tool: {pendingAction.tool_name}</p>
                <div className="flex gap-2">
                  <button onClick={() => confirmAction(true)} disabled={sending}
                    className="flex-1 px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-200/50 hover:shadow-lg transition-all disabled:opacity-50">
                    {sending ? 'Processing...' : '✅ Approve' }
                  </button>
                  <button onClick={() => confirmAction(false)} disabled={sending}
                    className="flex-1 px-4 py-2 bg-gradient-to-r from-rose-500 to-rose-400 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-200/50 hover:shadow-lg transition-all disabled:opacity-50">
                    ✕ Deny
                  </button>
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="p-4 bg-white/80 backdrop-blur-xl border-t border-white/70 shadow-lg shadow-sky-100/40">
          {/* Attached File Indicator */}
          {attachedFile && (
            <div className="max-w-4xl mx-auto mb-2 flex items-center gap-2 px-3.5 py-2 bg-sky-50 border border-sky-200 rounded-2xl">
              <svg className="w-4 h-4 text-sky-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
              <span className="text-xs text-sky-700 font-semibold truncate flex-1">{attachedFile.name}</span>
              <span className="text-[10px] text-sky-500 font-bold">{(attachedFile.size / 1024).toFixed(1)}KB</span>
              <button onClick={() => setAttachedFile(null)} className="text-sky-500 hover:text-rose-500 transition-colors">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
          )}

          <div className="flex items-end gap-2 max-w-4xl mx-auto">
            <button onClick={() => fileInputRef.current?.click()}
              className="w-10 h-10 bg-sky-50 hover:bg-sky-100 rounded-2xl flex items-center justify-center text-sky-500 hover:text-sky-600 transition-all shrink-0 shadow-sm"
              title="Attach file">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
            </button>
            <div className="flex-1 relative">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask me anything about your school..."
                rows={1}
                className={`${themeInputCls(THEMES.sky)} pr-12 resize-none min-h-[48px] max-h-[120px]`}
                style={{ height: 'auto' }}
                onInput={(e) => {
                  const target = e.target as HTMLTextAreaElement;
                  target.style.height = 'auto';
                  target.style.height = Math.min(target.scrollHeight, 120) + 'px';
                }}
              />
            </div>
            <button
              onClick={() => sendMessage()}
              disabled={!input.trim() || sending}
              className="w-12 h-12 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl flex items-center justify-center hover:shadow-xl hover:shadow-sky-200/60 hover:scale-105 active:scale-95 transition-all shadow-lg shadow-sky-200/50 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 shrink-0"
            >
              {sending ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" /></svg>
              )}
            </button>
          </div>
          <p className="text-[9px] text-slate-400 text-center mt-2">
            AI Agent uses real school data. Responses are generated by AI and should be verified for critical decisions.
          </p>
        </div>
      </div>
    </div>
  );
}
