import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  Copy,
  FileText,
  History,
  MessageSquarePlus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { authFetch } from '../lib/firebase';
import type { CampusDocument, ChatConversation, ChatMessage } from '../types';
import { FormattedText } from '../components/ui/FormattedText';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

const SUGGESTED_QUESTIONS = [
  'What is the timetable for my semester?',
  'What assignments are currently available?',
  'What is the minimum attendance requirement in the handbook?',
  'Summarize Unit 1 Python data types and recursion from my notes.',
  'What announcements were published recently?',
  'Explain the grading policy (CIE vs SEE).',
];

export const CampusGptPage: React.FC = () => {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [documents, setDocuments] = useState<CampusDocument[]>([]);
  const [scopedDocId, setScopedDocId] = useState<string>('');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteConvId, setDeleteConvId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const [cRes, dRes] = await Promise.all([
        authFetch('/api/chat/conversations'),
        authFetch('/api/documents'),
      ]);
      const cData = await cRes.json();
      const dData = await dRes.json();
      setConversations(cData.conversations ?? []);
      setDocuments(dData.documents ?? []);
    } catch {
      showToast('Could not load CAMPUSGPT history.', 'error');
    }
  }, [showToast]);

  const loadMessages = useCallback(async (convId: string) => {
    setLoadingConv(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/chat/conversations/${convId}/messages`);
      if (!res.ok) throw new Error('Could not load messages.');
      const data = await res.json();
      setMessages(data.messages ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load messages.');
    } finally {
      setLoadingConv(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // Honor ?doc= and ?q= query parameters from Resources/Overview shortcuts
  useEffect(() => {
    const q = searchParams.get('q');
    const doc = searchParams.get('doc');
    if (doc) setScopedDocId(doc);
    if (q) setInput(q);
    if (q || doc) {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setErrorMsg(null);
    setHistoryOpen(false);
  };

  const selectConversation = async (conv: ChatConversation) => {
    setActiveConvId(conv.id);
    setScopedDocId(conv.documentId || '');
    setHistoryOpen(false);
    await loadMessages(conv.id);
  };

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || sending) return;

    setSending(true);
    setErrorMsg(null);
    setInput('');

    try {
      let convId = activeConvId;
      if (!convId) {
        const cRes = await authFetch('/api/chat/conversations', {
          method: 'POST',
          body: JSON.stringify({
            title: content.slice(0, 48),
            documentId: scopedDocId || null,
          }),
        });
        const cData = await cRes.json();
        if (!cRes.ok) throw new Error(cData.error || 'Could not start conversation.');
        convId = cData.conversation.id;
        setActiveConvId(convId);
      }

      // Optimistically render user prompt
      const tempId = `temp-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          conversationId: convId!,
          role: 'user',
          content,
          sourcesJson: [],
          createdAt: new Date().toISOString(),
        },
      ]);

      const res = await authFetch(`/api/chat/conversations/${convId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content,
          documentId: scopedDocId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'CAMPUSGPT failed to respond.');
      }

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        data.userMessage,
        data.assistantMessage,
      ]);
      await loadConversations();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send message.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      showToast('Could not copy response.', 'error');
    }
  };

  const handleDeleteConversation = async () => {
    if (!deleteConvId) return;
    try {
      await authFetch(`/api/chat/conversations/${deleteConvId}`, { method: 'DELETE' });
      if (activeConvId === deleteConvId) {
        setActiveConvId(null);
        setMessages([]);
      }
      setDeleteConvId(null);
      await loadConversations();
      showToast('Conversation deleted.', 'info');
    } catch {
      showToast('Could not delete conversation.', 'error');
    }
  };

  const activeDoc = documents.find((d) => d.id === scopedDocId);

  return (
    <div className="h-[calc(100vh-8rem)] min-h-[540px] flex rounded-xl border border-[#1E293B] bg-[#0D121C] overflow-hidden relative">
      {/* Mobile History Overlay */}
      {historyOpen && (
        <div
          className="absolute inset-0 z-20 bg-black/60 md:hidden"
          onClick={() => setHistoryOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Conversation History Rail */}
      <aside
        className={`absolute md:static inset-y-0 left-0 z-30 w-64 bg-[#0B0F18] border-r border-[#1E293B] flex flex-col transition-transform duration-200 ${
          historyOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="p-3 border-b border-[#1E293B] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={startNewChat}
            className="flex-1 inline-flex items-center justify-center gap-2 h-9 px-3 rounded-lg bg-[#182235] hover:bg-[#1F2C45] border border-[#2C3A52] text-xs font-medium text-white transition-colors"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>New Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setHistoryOpen(false)}
            className="md:hidden p-1.5 text-[#94A3B8]"
            aria-label="Close chat history"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations.length === 0 ? (
            <p className="text-xs text-[#64748B] px-3 py-6 text-center leading-relaxed">
              Your previous CAMPUSGPT conversations will appear here.
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={`group flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                  activeConvId === conv.id
                    ? 'bg-[#182235] text-white'
                    : 'text-[#94A3B8] hover:text-white hover:bg-[#121826]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectConversation(conv)}
                  className="flex-1 text-left truncate"
                >
                  {conv.title}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteConvId(conv.id)}
                  className="opacity-0 group-hover:opacity-100 text-[#64748B] hover:text-red-400 transition-opacity shrink-0"
                  aria-label="Delete conversation"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Pane */}
      <div className="flex-1 min-w-0 flex flex-col bg-[#080B11]">
        {/* Chat toolbar */}
        <div className="h-14 px-4 sm:px-6 border-b border-[#1E293B] bg-[#0D121C] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="md:hidden p-1.5 rounded-md text-[#94A3B8] hover:text-white hover:bg-[#182032]"
              aria-label="Open chat history"
            >
              <History className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-white truncate">
                CAMPUSGPT
              </h2>
              <p className="text-[11px] text-[#64748B] truncate">
                {activeDoc
                  ? `Scoped to: ${activeDoc.title}`
                  : 'Searching approved campus records & all authorized PDFs'}
              </p>
            </div>
          </div>

          <select
            value={scopedDocId}
            onChange={(e) => setScopedDocId(e.target.value)}
            aria-label="Filter AI knowledge source"
            className="h-8 max-w-[200px] sm:max-w-[240px] px-2.5 rounded-md bg-[#080B11] border border-[#2C3A52] text-xs text-[#CBD5E1] truncate"
          >
            <option value="">All Approved Documents</option>
            {documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </div>

        {/* Messages area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          {loadingConv ? (
            <p className="text-sm text-[#94A3B8] text-center py-12">Loading conversation…</p>
          ) : messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-8 sm:py-14 space-y-8">
              <div className="space-y-2 text-center">
                <h3 className="font-display text-2xl font-bold text-white">
                  Ask anything about your campus
                </h3>
                <p className="text-sm text-[#94A3B8] leading-relaxed">
                  CAMPUSGPT checks your live timetable, assignments, announcements, and
                  approved course documents before answering—citing exact page references.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="text-left p-4 rounded-xl bg-[#0D121C] border border-[#1E293B] hover:border-[#3B82F6]/50 text-sm text-[#CBD5E1] hover:text-white transition-colors leading-snug"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`rounded-xl px-4 py-3.5 max-w-[92%] sm:max-w-[85%] ${
                      msg.role === 'user'
                        ? 'bg-[#1D4ED8]/25 border border-[#3B82F6]/35 text-white text-sm leading-relaxed'
                        : 'bg-[#121826] border border-[#1E293B] text-[#E2E8F0]'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <FormattedText content={msg.content} />
                    )}
                  </div>

                  {msg.role === 'assistant' && (
                    <div className="mt-2 w-full max-w-[92%] sm:max-w-[85%] space-y-2">
                      {msg.sourcesJson && msg.sourcesJson.length > 0 && (
                        <div className="rounded-lg bg-[#0D121C] border border-[#1E293B] p-3 space-y-2">
                          <p className="text-[11px] font-medium text-[#94A3B8] flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-[#38BDF8]" />
                            <span>Referenced Document Sources</span>
                          </p>
                          <div className="space-y-1.5">
                            {msg.sourcesJson.map((src, i) => (
                              <div key={i} className="text-xs text-[#CBD5E1]">
                                <span className="font-medium text-white">
                                  {src.documentTitle}
                                </span>
                                <span className="mx-1.5 text-[#475569]">·</span>
                                <span className="font-mono text-[#38BDF8]">
                                  Page {src.pageNumber}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className="inline-flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#CBD5E1] transition-colors"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-400">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy response</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {sending && (
                <div className="flex items-start">
                  <div className="rounded-xl bg-[#121826] border border-[#1E293B] px-4 py-3 text-sm text-[#94A3B8]">
                    Searching campus records and generating grounded answer…
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                  {errorMsg}
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 border-t border-[#1E293B] bg-[#0D121C]"
        >
          <div className="max-w-3xl mx-auto flex items-end gap-3">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Ask about timetables, assignments, attendance rules, or uploaded notes…"
              className="flex-1 min-h-[44px] max-h-32 px-4 py-2.5 rounded-lg bg-[#080B11] border border-[#2C3A52] text-sm text-white placeholder-[#64748B] focus:border-[#3B82F6] focus:outline-none resize-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-white text-sm font-medium transition-colors disabled:opacity-50 shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
          <p className="max-w-3xl mx-auto text-[11px] text-[#64748B] mt-2">
            CAMPUSGPT answers from approved campus data and notes. Always verify official dates
            with your department notice board.
          </p>
        </form>
      </div>

      <ConfirmDialog
        open={Boolean(deleteConvId)}
        onClose={() => setDeleteConvId(null)}
        onConfirm={handleDeleteConversation}
        title="Delete conversation?"
        message="This permanently removes this chat thread from your history."
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
};
