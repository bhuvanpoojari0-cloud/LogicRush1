import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  BookOpen,
  Bot,
  Eraser,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import {
  clearChatHistory,
  fetchChatHistory,
  sendChatMessage,
} from "../../api/chat";
import { useAuth } from "../../context/AuthContext";
import type { ChatMessage } from "../../types/chat";
import { FormattedExplanation } from "../lessons/FormattedExplanation";
import { useToast } from "../ui/ToastProvider";

interface PromptSuggestion {
  label: string;
  prompt: string;
  mode: string;
}

const STUDENT_PROMPTS: PromptSuggestion[] = [
  {
    label: "Explain this topic",
    prompt: "Explain this topic in simple English with a step-by-step example: ",
    mode: "simple_explanation",
  },
  {
    label: "Generate short notes",
    prompt: "Generate concise short notes with key points for quick revision on: ",
    mode: "short_notes",
  },
  {
    label: "Prepare MCQs",
    prompt: "Create 5 multiple-choice questions with answers and brief explanations on: ",
    mode: "mcqs",
  },
  {
    label: "Explain this program",
    prompt: "Explain this programming concept/code line by line with output: ",
    mode: "explain_code",
  },
  {
    label: "Help me prepare for exams",
    prompt: "Give me an exam preparation checklist, key formulas/concepts, and practice questions with answers for: ",
    mode: "exam_prep",
  },
  {
    label: "Summarize content",
    prompt: "Summarize the following educational content into clear bullet points: ",
    mode: "summarize",
  },
];

const TEACHER_PROMPTS: PromptSuggestion[] = [
  {
    label: "Generate lesson explanation",
    prompt: "Generate a clear, structured classroom lesson explanation with real-world examples for: ",
    mode: "lesson_explanation",
  },
  {
    label: "Create MCQ questions",
    prompt: "Create 5 classroom-ready MCQs (options A-D, answer key, and why each answer is right/wrong) on: ",
    mode: "mcqs",
  },
  {
    label: "Generate teaching notes",
    prompt: "Generate concise teaching notes and board-ready bullet points for: ",
    mode: "teaching_notes",
  },
  {
    label: "Summarize topic",
    prompt: "Summarize this topic into key takeaways suitable for a quick lecture recap: ",
    mode: "summarize",
  },
  {
    label: "Classroom activities",
    prompt: "Suggest 3 engaging classroom activities and discussion prompts for teaching: ",
    mode: "classroom_activities",
  },
  {
    label: "Question paper & exercises",
    prompt: "Generate a practice worksheet / question paper (short answer, long answer, and MCQs with marking scheme) for: ",
    mode: "question_paper",
  },
];

function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

interface EduMateChatbotProps {
  availableSubjects?: string[];
  initialSubject?: string;
}

export function EduMateChatbot({
  availableSubjects = [],
  initialSubject = "",
}: EduMateChatbotProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const isTeacher = user?.role === "teacher";
  const suggestedPrompts = isTeacher ? TEACHER_PROMPTS : STUDENT_PROMPTS;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [inputText, setInputText] = useState("");
  const [selectedSubject, setSelectedSubject] = useState(initialSubject);
  const [customSubject, setCustomSubject] = useState("");
  const [activeMode, setActiveMode] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (initialSubject) {
      setSelectedSubject(initialSubject);
    }
  }, [initialSubject]);

  const loadHistory = useCallback(async (signal?: AbortSignal) => {
    setIsLoadingHistory(true);
    setErrorMessage(null);
    try {
      const data = await fetchChatHistory(signal);
      setMessages(data.messages);
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to load previous chat messages."
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadHistory(controller.signal);
    return () => controller.abort();
  }, [loadHistory]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending]);

  const effectiveSubject =
    selectedSubject === "__custom__"
      ? customSubject.trim() || null
      : selectedSubject.trim() || null;

  const handleSendText = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;

    setErrorMessage(null);
    setIsSending(true);
    setInputText("");

    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: ChatMessage = {
      id: tempId,
      user_id: String(user?.uid || user?.id || "me"),
      role: "user",
      message: trimmed,
      subject_context: effectiveSubject,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const response = await sendChatMessage({
        message: trimmed,
        subject: effectiveSubject,
        mode: activeMode,
      });
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        response.user_message,
        response.assistant_message,
      ]);
      setActiveMode(null);
    } catch (error: unknown) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setInputText(trimmed);
      const msg =
        error instanceof Error
          ? error.message
          : "EduMate AI Assistant is currently unavailable. Please try again.";
      setErrorMessage(msg);
      showToast(msg, "error");
    } finally {
      setIsSending(false);
      inputRef.current?.focus();
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleSendText(inputText);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSendText(inputText);
    }
  };

  const handleSelectPrompt = (suggestion: PromptSuggestion) => {
    setActiveMode(suggestion.mode);
    setInputText(suggestion.prompt);
    inputRef.current?.focus();
  };

  const handleClearChat = async () => {
    if (isClearing || isSending) return;
    setIsClearing(true);
    setErrorMessage(null);
    try {
      await clearChatHistory();
      setMessages([]);
      setActiveMode(null);
      showToast("Started a fresh conversation.", "success");
      inputRef.current?.focus();
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : "Could not clear conversation history.";
      setErrorMessage(msg);
      showToast(msg, "error");
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <div className="flex flex-col rounded-3xl border border-slate-200/90 bg-white shadow-xl shadow-indigo-950/5 overflow-hidden h-[calc(100vh-8.5rem)] min-h-[540px] max-h-[820px]">
      {/* Gradient Header */}
      <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-4 sm:px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm border border-white/25 shadow-sm">
            <Bot className="h-6 w-6 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-base sm:text-lg font-bold tracking-tight truncate">
                EduMate AI Assistant
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
                <Sparkles className="h-3 w-3" />
                <span>
                  {isTeacher ? "AI Teaching Assistant" : "Student AI Assistant"}
                </span>
              </span>
            </div>
            <p className="text-xs text-blue-100 truncate">
              {isTeacher
                ? "Lesson explanations, MCQs, teaching notes, classroom activities & question papers"
                : "Step-by-step tutoring, short notes, MCQs, code explanations & exam prep"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/20 px-2.5 py-1.5 text-xs">
            <BookOpen className="h-3.5 w-3.5 text-blue-100 shrink-0" />
            <select
              aria-label="Subject focus"
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="bg-transparent text-white font-medium focus:outline-none cursor-pointer max-w-[140px]"
            >
              <option value="" className="text-slate-900">
                All Subjects
              </option>
              {availableSubjects.map((subj) => (
                <option key={subj} value={subj} className="text-slate-900">
                  {subj}
                </option>
              ))}
              <option value="__custom__" className="text-slate-900">
                Custom subject...
              </option>
            </select>
          </div>

          {selectedSubject === "__custom__" && (
            <input
              type="text"
              value={customSubject}
              onChange={(e) => setCustomSubject(e.target.value)}
              placeholder="Enter subject"
              className="w-32 rounded-xl bg-white/95 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          )}

          <button
            type="button"
            onClick={handleClearChat}
            disabled={isClearing || isSending}
            title="Start a new chat and clear saved history"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {isClearing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : messages.length > 0 ? (
              <Eraser className="h-3.5 w-3.5" />
            ) : (
              <MessageSquarePlus className="h-3.5 w-3.5" />
            )}
            <span>{messages.length > 0 ? "Clear Chat" : "New Chat"}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Conversation Area */}
      <div className="flex-1 overflow-y-auto bg-slate-50/60 px-4 sm:px-6 py-5 space-y-4">
        {isLoadingHistory ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
            <p className="text-sm font-medium">Loading your chat history...</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="max-w-2xl mx-auto py-4 sm:py-8 space-y-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
              <Bot className="h-8 w-8" />
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                Welcome, {user?.full_name || (isTeacher ? "Educator" : "Student")}!
              </h2>
              <p className="text-sm text-slate-600 max-w-lg mx-auto">
                {isTeacher
                  ? "I am your EduMate AI Teaching Assistant. Ask me to build lesson explanations, MCQs, teaching notes, topic summaries, classroom activities, or question papers."
                  : "I am your EduMate AI Assistant. Ask any academic question, paste code to understand, summarize notes, generate MCQs, or prepare for upcoming exams."}
              </p>
            </div>

            <div className="space-y-2.5 text-left">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 text-center">
                Suggested Prompts — Click one to start
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {suggestedPrompts.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleSelectPrompt(item)}
                    className="group flex items-start gap-2.5 rounded-2xl border border-indigo-100 bg-white p-3.5 text-left hover:border-indigo-300 hover:bg-indigo-50/40 shadow-2xs transition-all cursor-pointer"
                  >
                    <Sparkles className="mt-0.5 h-4 w-4 text-indigo-600 shrink-0 group-hover:scale-110 transition-transform" />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-900">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {item.prompt}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex items-end gap-2.5 ${
                    isUser ? "justify-end" : "justify-start"
                  }`}
                >
                  {!isUser && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-sm">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-2xs ${
                      isUser
                        ? "bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white rounded-br-sm"
                        : "border border-slate-200/90 bg-white text-slate-800 rounded-bl-sm"
                    }`}
                  >
                    {msg.subject_context && (
                      <div
                        className={`mb-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          isUser
                            ? "bg-white/20 text-white"
                            : "bg-indigo-50 text-indigo-700"
                        }`}
                      >
                        <BookOpen className="h-2.5 w-2.5" />
                        <span>{msg.subject_context}</span>
                      </div>
                    )}

                    {isUser ? (
                      <p className="whitespace-pre-wrap break-words">
                        {msg.message}
                      </p>
                    ) : (
                      <div className="space-y-2 break-words">
                        <FormattedExplanation text={msg.message} />
                      </div>
                    )}

                    <div
                      className={`mt-1.5 text-[10px] ${
                        isUser
                          ? "text-blue-100 text-right"
                          : "text-slate-400 text-left"
                      }`}
                    >
                      {formatTimestamp(msg.created_at)}
                    </div>
                  </div>

                  {isUser && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-700">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </motion.div>
              );
            })}

            {isSending && (
              <div className="flex items-end gap-2.5 justify-start">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-sm">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="rounded-2xl rounded-bl-sm border border-indigo-100 bg-white px-4 py-3 shadow-2xs flex items-center gap-2.5">
                  <div className="flex items-center gap-1" aria-label="AI typing">
                    <span className="h-2 w-2 rounded-full bg-indigo-600 animate-bounce [animation-delay:-0.3s]" />
                    <span className="h-2 w-2 rounded-full bg-indigo-500 animate-bounce [animation-delay:-0.15s]" />
                    <span className="h-2 w-2 rounded-full bg-violet-600 animate-bounce" />
                  </div>
                  <span className="text-xs font-medium text-slate-500">
                    EduMate AI Assistant is thinking...
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Prompt Strip when conversation already has messages */}
      {messages.length > 0 && (
        <div className="border-t border-slate-100 bg-white px-4 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto shrink-0">
          {suggestedPrompts.slice(0, 5).map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleSelectPrompt(item)}
              className="shrink-0 rounded-full border border-indigo-200/80 bg-indigo-50/70 px-3 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* Friendly Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="border-t border-rose-200 bg-rose-50 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-800 shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span className="truncate">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadHistory()}
            className="inline-flex items-center gap-1 rounded-lg bg-white border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 shrink-0 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Reload</span>
          </button>
        </div>
      )}

      {/* Input Box */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-200 bg-white p-3 sm:p-4 flex items-end gap-2.5 shrink-0"
      >
        <textarea
          ref={inputRef}
          rows={1}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isSending}
          placeholder={
            isTeacher
              ? "Ask for lesson explanations, MCQs, teaching notes, classroom activities, or question papers... (Enter to send)"
              : "Ask any academic question, paste code, request short notes, MCQs, or exam prep... (Enter to send)"
          }
          className="flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 max-h-36 min-h-[46px] disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isSending || !inputText.trim()}
          className="inline-flex h-[46px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-4 sm:px-5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 hover:shadow-lg disabled:opacity-50 cursor-pointer shrink-0 transition-all"
        >
          {isSending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
