"use client";

import {
  ArrowDown, Check, ClipboardList, Copy, Droplet, Headphones, History, Lightbulb,
  Mic, PanelRight, Paperclip, Pencil, Plus, RotateCcw,
  SendHorizonal, Shield, ShieldCheck, Square, Stethoscope, Sun, Volume2, X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AnswerCard, RedFlagBanner, summaryOf } from "@/components/AnswerCard";
import { ChatHistory } from "@/components/ChatHistory";
import { ModelSwitch, useChatModel } from "@/components/ModelSwitch";
import { ProfileStrip } from "@/components/ProfileStrip";
import { Inspector } from "@/components/desktop/Inspector";
import { useUiMode } from "@/lib/ui-mode";
import { Suggestions } from "@/components/Suggestions";
import { Sheet } from "@/components/ui/Sheet";
import { useSOS } from "@/components/Emergency";
import { PageTitle } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Medical";
import { Banner } from "@/components/ui/Trust";
import { ActionCard, HeardConfirm, VoiceWell, VoiceError, Waveform, useVoiceCapture, useVoiceCommands } from "@/components/Voice";
import { api, postSSE } from "@/lib/api";
import { bcp47, fill, useI18n } from "@/lib/i18n";
import { SYMPTOM_CHIPS } from "@/lib/symptoms";
import { heard, langOfText, readPage, speak, startHandsFree, stopSpeaking, type HandsFree } from "@/lib/voice";
import { discardDoc, ImageCheckBanner, uploadDoc, type ImageIssue } from "@/components/ImageCheck";
import { MatrixDotBackground } from "@/components/ui/MatrixDotBackground";

type Turn = {
  role: "user" | "assistant";
  text: string;
  answer?: any;
  redFlag?: any;
  error?: string;
  photos?: string[];
  stopped?: boolean;
};

type Attached = {
  id: string;
  name: string;
  preview?: string;
  issue?: ImageIssue | null;
};

const MAX_FILES = 3;
const THINKING_KEYS = ["checkingSources", "thinking"] as const;

function AskInner() {
  const { t, lang, setLang } = useI18n();
  const params = useSearchParams();
  const router = useRouter();
  const { openSOS } = useSOS();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const openedPast = useRef(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [about, setAbout] = useState<{ ref: string; label: string } | null>(null);

  useEffect(() => {
    const ref = params.get("ref");
    if (ref) setAbout({ ref, label: params.get("about") ?? ref });
  }, [params]);

  const [busy, setBusy] = useState(false);
  const [thinkIdx, setThinkIdx] = useState(0);
  const [files, setFiles] = useState<Attached[]>([]);
  const [draft, setDraft] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [heroSpot, setHeroSpot] = useState<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });

  useEffect(() => {
    if (params.get("chats")) setHistoryOpen(true);
  }, [params]);

  const [model, setModel, modelOptions] = useChatModel();
  const desktop = useUiMode() === "desktop";
  const [inspector, setInspector] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const KEEP_TURNS = 6;
  const [listKey, setListKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [attachErr, setAttachErr] = useState<string | null>(null);
  const [stage, setStage] = useState<string>("thinking");
  const [handsFree, setHandsFree] = useState(false);
  const [hfState, setHfState] = useState<"idle" | "speech" | "transcribing">("idle");
  const hf = useRef<HandsFree | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const sendRef = useRef<(m: string, spoken?: boolean) => void>(() => {});

  const langRef = useRef(lang);
  langRef.current = lang;

  const startNew = useCallback(() => {
    abort.current?.abort();
    setTurns([]);
    setDraft(null);
    setFiles([]);
    setText("");
    api<{ id: string }>("/chat/sessions", {
      method: "POST",
      body: JSON.stringify({ lang: langRef.current }),
    })
      .then((s) => setSessionId(s.id))
      .catch(() => {});
  }, []);

  const resumeId = params.get("session");
  useEffect(() => {
    if (resumeId) {
      api<any>(`/chat/sessions/${resumeId}`)
        .then((s) => {
          setSessionId(s.id);
          openedPast.current = true;
          setTurns(
            s.messages.map((m: any) =>
              m.role === "user"
                ? { role: "user", text: m.content }
                : {
                    role: "assistant",
                    text: m.content,
                    answer: { reply: m.content, structured: m.structured, citations: m.citations },
                  }
            )
          );
        })
        .catch(() => startNew());
      return;
    }
    startNew();
  }, [resumeId, startNew]);

  const newChat = () => {
    setHistoryOpen(false);
    if (resumeId) router.push("/ask");
    else startNew();
  };

  const nearEnd = useRef(true);
  const [newReply, setNewReply] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      nearEnd.current = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 200;
      if (nearEnd.current) setNewReply(false);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const toEnd = () => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    setNewReply(false);
  };

  useEffect(() => {
    const opened = openedPast.current && turns.length > 0;
    if (opened) openedPast.current = false;
    if (!turns.length) return;
    const last = turns[turns.length - 1];
    if (last?.role === "assistant" && (nearEnd.current || opened)) {
      setNewReply(false);
      requestAnimationFrame(() =>
        document.querySelector("[data-last-answer]")?.scrollIntoView({
          behavior: opened ? "auto" : "smooth",
          block: "start",
        })
      );
    } else if (nearEnd.current || last?.role === "user") toEnd();
    else setNewReply(true);
  }, [turns, busy]);

  useEffect(() => {
    if (draft && nearEnd.current) bottom.current?.scrollIntoView({ block: "end" });
  }, [draft]);

  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 168)}px`;
  }, [text]);

  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setThinkIdx((i) => (i + 1) % THINKING_KEYS.length), 3000);
    return () => clearInterval(id);
  }, [busy]);

  const send = useCallback(
    async (msg: string, spoken = false, prior?: Turn[], withFiles: Attached[] = files) => {
      if ((!msg.trim() && !withFiles.length) || !sessionId || busy || uploading || withFiles.some((f) => f.issue)) return;
      const base = prior ?? turns;
      const L = spoken && heard.lang ? heard.lang : /[ऀ-෿]/.test(msg) ? langOfText(msg, lang) : lang;
      const history = base
        .filter((x) => !x.error && !x.stopped)
        .map((x) => ({ role: x.role, content: x.role === "user" ? x.text : x.answer?.reply ?? "" }));
      const photos = withFiles.map((f) => f.preview).filter((x): x is string => !!x);
      setTurns([...base, { role: "user", text: msg.trim() || "📎 " + withFiles.map((f) => f.name).join(", "), photos }]);
      setStage(withFiles.length ? "readingAttachment" : "thinking");
      setText("");
      setFiles([]);
      setBusy(true);
      setDraft(null);
      const ctrl = new AbortController();
      abort.current = ctrl;
      let redFlag: any = null;
      let written = "";
      try {
        await postSSE(
          `/chat/sessions/${sessionId}/messages`,
          {
            text: msg,
            lang: L,
            history,
            image_document_ids: withFiles.map((f) => f.id),
            context_refs: about ? [about.ref] : [],
            model_pref: model,
          },
          (ev, data) => {
            if (ev === "status" && data.stage === "thinking") setStage("thinking");
            if (ev === "delta") {
              written = data.text;
              setDraft(data.text);
            }
            if (ev === "red_flag") {
              redFlag = data;
              if (data.kind === "emergency" || data.kind === "mental_health") openSOS();
            }
            if (ev === "answer") {
              setDraft(null);
              setTurns((p) => [...p, { role: "assistant", text: data.reply, answer: data, redFlag }]);
              if (spoken) speak(summaryOf(data.reply), L);
            }
            if (ev === "error")
              setTurns((p) => [
                ...p,
                { role: "assistant", text: "", error: t.thinking.replace("…", "") + " — " + (data.hint ?? data.message) },
              ]);
          },
          ctrl.signal
        );
      } catch (e: any) {
        if (e?.name === "AbortError") {
          if (written) setTurns((p) => [...p, { role: "assistant", text: written, answer: { reply: written }, stopped: true }]);
        } else {
          setTurns((p) => [...p, { role: "assistant", text: "", error: e.message }]);
        }
      } finally {
        setBusy(false);
        setDraft(null);
        abort.current = null;
        setListKey((k) => k + 1);
      }
    },
    [sessionId, busy, uploading, turns, lang, files, about, openSOS, t, model]
  );

  const stop = () => abort.current?.abort();
  useEffect(() => () => abort.current?.abort(), []);

  const lastUser = (() => {
    for (let i = turns.length - 1; i >= 0; i--) if (turns[i].role === "user") return i;
    return -1;
  })();

  const askAgain = () => {
    if (lastUser < 0) return;
    send(turns[lastUser].text, false, turns.slice(0, lastUser), []);
  };

  const editLast = () => {
    if (lastUser < 0) return;
    setText(turns[lastUser].text.startsWith("📎") ? "" : turns[lastUser].text);
    setTurns(turns.slice(0, lastUser));
    box.current?.focus();
  };

  const copyAnswer = async (s: string) => {
    try {
      await navigator.clipboard.writeText(s);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  sendRef.current = send;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, [contenteditable]") !== null;
      if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        box.current?.focus();
      }
      if (e.key === "i" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && document.documentElement.dataset.ui === "desktop")
        setInspector((o) => !o);
      if (e.key === "Escape") {
        stopSpeaking();
        if (abort.current) abort.current.abort();
      }
      if (e.altKey && (e.key === "m" || e.key === "M")) {
        e.preventDefault();
        voiceToggle.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const foldAt = !showAll && turns.length > KEEP_TURNS + 2 ? turns.length - KEEP_TURNS : 0;
  const editSuggestion = (q: string) => {
    setText(q);
    requestAnimationFrame(() => box.current?.focus());
  };

  useEffect(() => {
    if (!sessionId) return;
    try {
      const pending = sessionStorage.getItem("sushrut.pendingAsk");
      if (pending) {
        sessionStorage.removeItem("sushrut.pendingAsk");
        sendRef.current(pending, true);
      }
    } catch {
      /* ignore */
    }
  }, [sessionId]);

  const GREETINGS: Record<string, { welcome: string; speech: string; statusListening: string; statusIdle: string; subtitle: string; placeholder: string }> = {
    en: {
      welcome: "Hello! Please tell me your health concern.",
      speech: "Hello! Please tell me your health concern.",
      statusListening: "Listening to you...",
      statusIdle: "Ready to listen",
      subtitle: "Tell me what's bothering you today.",
      placeholder: "Describe symptoms or ask about medicine...",
    },
    hi: {
      welcome: "नमस्कार! कृपया अपनी समस्या बताइए।",
      speech: "नमस्कार! कृपया अपनी समस्या बताइए।",
      statusListening: "आपकी बात सुन रहा हूँ...",
      statusIdle: "सुनने के लिए तैयार",
      subtitle: "आज आपको क्या परेशानी हो रही है?",
      placeholder: "अपने लक्षण बताएं या दवा के बारे में पूछें...",
    },
    bn: {
      welcome: "নমস্কার! আপনার সমস্যার কথা বলুন।",
      speech: "নমস্কার! আপনার সমস্যার কথা বলুন।",
      statusListening: "আপনার কথা শুনছি...",
      statusIdle: "শোনার জন্য প্রস্তুত",
      subtitle: "আজ আপনার কী সমস্যা হচ্ছে বলুন।",
      placeholder: "আপনার লক্ষণ বলুন বা ওষুধ সম্পর্কে জিজ্ঞাসা করুন...",
    },
  };

  const currentLang = (lang === "hi" || lang === "bn") ? lang : "en";
  const currentGreeting = GREETINGS[currentLang] ?? GREETINGS.en;

  const voice = useVoiceCapture((said) => {
    setText(said);
    send(said, true);
  });
  const voiceToggle = useRef(voice.toggle);
  voiceToggle.current = voice.toggle;
  const commands = useVoiceCommands();
  const actionsRef = useRef(voice.actions);
  actionsRef.current = voice.actions;

  async function toggleHandsFree() {
    if (handsFree) {
      hf.current?.stop();
      hf.current = null;
      setHandsFree(false);
      setHfState("idle");
      return;
    }
    try {
      hf.current = await startHandsFree(lang, {
        onUtterance: async (s) => {
          if (commands.run(s)) return;
          if (await actionsRef.current.handle(s)) return;
          sendRef.current(s, true);
        },
        onState: setHfState,
        onError: () => setHfState("idle"),
      });
      setHandsFree(true);
    } catch {
      /* mic blocked */
    }
  }

  useEffect(() => () => hf.current?.stop(), []);

  async function attach(list: File[]) {
    setAttachErr(null);
    const ok = list.filter((f) => f.type.startsWith("image/") || f.type === "application/pdf");
    const room = MAX_FILES - files.length;
    if (ok.length > room) setAttachErr(t.maxAttachments);
    if (room <= 0 || !ok.length) return;
    setUploading(true);
    try {
      for (const f of ok.slice(0, room)) {
        const d = await uploadDoc(f, "other");
        setFiles((cur) => [
          ...cur,
          {
            id: d.id,
            name: f.name || "photo",
            issue: d.issue,
            preview: f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined,
          },
        ]);
      }
    } catch (e: any) {
      setAttachErr(`${t.attachFailed}: ${e.message}`);
    } finally {
      setUploading(false);
    }
  }

  const flagged = files.find((f) => f.issue);
  const unattach = (id: string) =>
    setFiles((cur) => {
      const f = cur.find((x) => x.id === id);
      if (f?.preview) URL.revokeObjectURL(f.preview);
      return cur.filter((x) => x.id !== id);
    });

  return (
    <div className="mx-auto w-full max-w-6xl px-1 sm:px-2 md:px-4">
      <div className="min-w-0">
        <Inspector
          open={desktop && inspector}
          onClose={() => setInspector(false)}
          profile={<ProfileStrip />}
          questions={turns.flatMap((x, i) => (x.role === "user" ? [{ i, text: x.text }] : []))}
          onJump={(i) => {
            setShowAll(true);
            requestAnimationFrame(() =>
              document.querySelector(`[data-turn="${i}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" })
            );
          }}
          sources={(() => {
            const a = [...turns].reverse().find((x) => x.answer)?.answer;
            return [...(a?.citations ?? []), ...(a?.structured?.consulted ?? [])];
          })()}
        />

        <Sheet open={historyOpen} onClose={() => setHistoryOpen(false)} title={t.chatHistory} closeLabel={t.close} placement="left">
          {historyOpen && (
            <div className="space-y-4">
              {turns.filter((x) => x.role === "user").length > 1 && (
                <section aria-label={t.inThisChat}>
                  <h3 className="mb-1.5 text-[0.875rem] font-semibold text-muted">{t.inThisChat}</h3>
                  <ol className="space-y-1">
                    {turns.map(
                      (x, i) =>
                        x.role === "user" && (
                          <li key={i}>
                            <button
                              type="button"
                              onClick={() => {
                                setHistoryOpen(false);
                                setShowAll(true);
                                requestAnimationFrame(() =>
                                  document.querySelector(`[data-turn="${i}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" })
                                );
                              }}
                              className="w-full truncate rounded-[10px] px-2 py-1.5 text-left text-[0.9375rem] hover:bg-surface-2"
                            >
                              {x.text}
                            </button>
                          </li>
                        )
                    )}
                  </ol>
                </section>
              )}
              <ChatHistory current={sessionId} onNew={newChat} onPick={() => setHistoryOpen(false)} refreshKey={listKey} />
            </div>
          )}
        </Sheet>

        {/* ----------------- 3D VIRTUAL ASSISTANT HERO (when turns.length === 0) ----------------- */}
        {turns.length === 0 ? (
          <div className="w-full flex-1 min-h-0 flex flex-col justify-between h-full lg:h-[calc(100vh-125px)] max-h-none lg:max-h-[820px] pb-0.5 sm:pb-1">
            {/* Top Sub-Bar */}
            <section className="w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1.5 sm:gap-2.5 mb-1.5 sm:mb-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-[#087F79] shadow-[0_0_8px_#087F79]"></div>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#075E59]">{t.askTitle}</h1>
                <span className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-[#E1F5F1] text-[#087F79] border border-[#BDE9E2]">
                  REALTIME TELEMETRY
                </span>
              </div>
              {/* Quick Action Capsules */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => readPage(lang)}
                  className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 backdrop-blur-sm hover:bg-white border border-[#D8EBE8] hover:border-[#087F79]/40 text-xs font-medium text-[#183C3A] hover:text-[#087F79] transition-all duration-200 shadow-xs hover:shadow-md hover:-translate-y-0.5 active:scale-95 cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#087F79] group-hover:scale-110 transition-transform" />
                  <span>Read page</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 backdrop-blur-sm hover:bg-white border border-[#D8EBE8] hover:border-[#087F79]/40 text-xs font-medium text-[#183C3A] hover:text-[#087F79] transition-all duration-200 shadow-xs hover:shadow-md hover:-translate-y-0.5 active:scale-95 cursor-pointer"
                >
                  <History className="h-3.5 w-3.5 text-[#159D94] group-hover:scale-110 transition-transform" />
                  <span>{t.chatHistory}</span>
                </button>
                <Link
                  href="/ask/check"
                  className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 backdrop-blur-sm hover:bg-white border border-[#D8EBE8] hover:border-[#087F79]/40 text-xs font-medium text-[#183C3A] hover:text-[#087F79] transition-all duration-200 shadow-xs hover:shadow-md hover:-translate-y-0.5 active:scale-95"
                >
                  <Stethoscope className="h-3.5 w-3.5 text-[#249B76] group-hover:scale-110 transition-transform" />
                  <span>{t.checkSymptoms}</span>
                </Link>
                {desktop && (
                  <button
                    type="button"
                    onClick={() => setInspector(!inspector)}
                    aria-pressed={inspector}
                    title={`${t.inspector} (i)`}
                    className={`group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl backdrop-blur-sm border text-xs font-medium transition-all duration-200 shadow-xs hover:shadow-md hover:-translate-y-0.5 active:scale-95 cursor-pointer ${
                      inspector
                        ? "bg-[#087F79] text-white border-[#087F79]"
                        : "bg-white/90 hover:bg-white border-[#D8EBE8] hover:border-[#087F79]/40 text-[#183C3A] hover:text-[#087F79]"
                    }`}
                  >
                    <PanelRight className={`h-3.5 w-3.5 group-hover:scale-110 transition-transform ${inspector ? "text-white" : "text-[#087F79]"}`} />
                    <span>Clinical Details</span>
                  </button>
                )}
              </div>
            </section>

            {/* TWO-COLUMN BALANCED SINGLE-SCREEN HERO CARD */}
            <div
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setHeroSpot({ x: e.clientX - rect.left, y: e.clientY - rect.top, active: true });
              }}
              onMouseLeave={() => setHeroSpot((s) => ({ ...s, active: false }))}
              className="relative w-full flex-1 min-h-0 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#053D39] via-[#075E59] to-[#087F79] p-3 sm:p-6 lg:p-7 shadow-[0_20px_60px_rgba(7,94,89,0.32)] border border-[#5EEAD4]/25 ring-1 ring-inset ring-white/10 overflow-hidden text-white flex flex-col justify-between transition-shadow duration-300 hover:shadow-[0_24px_70px_rgba(8,127,121,0.38)]"
            >
              {/* Dynamic Mouse-Tracking Glass Spotlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-300"
                style={{
                  opacity: heroSpot.active ? 1 : 0,
                  background: `radial-gradient(520px circle at ${heroSpot.x}px ${heroSpot.y}px, rgba(94, 234, 212, 0.14), transparent 65%)`,
                }}
              />

              {/* Responsive Interactive Matrix Dot Effect */}
              <MatrixDotBackground className="absolute inset-0 z-0 opacity-75 pointer-events-none" theme="dark" gap={16} baseRadius={1.0} interactiveRadius={135} />
              
              {/* Radial Pedestal Background Glow & Ambient lighting */}
              <div className="absolute top-1/2 left-1/4 -translate-x-1/2 -translate-y-1/2 w-80 h-80 rounded-full bg-gradient-to-tr from-[#159D94]/30 via-[#BDE9E2]/15 to-transparent blur-3xl pointer-events-none" />
              <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />
              <div className="absolute -bottom-20 -left-20 w-64 h-64 rounded-full bg-[#159D94]/20 blur-3xl pointer-events-none" />

              {/* Grid Container: Two columns on desktop (>=lg), stacked/compact on mobile */}
              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 items-center h-full">
                
                {/* ---------------- LEFT COLUMN: AI Doctor Avatar & Clinical Identity (5 cols) ---------------- */}
                <div className="lg:col-span-5 flex flex-col items-center text-center justify-center py-1 sm:py-2">
                  {/* Floating Glowing Avatar Ring */}
                  <div className="relative w-24 h-24 sm:w-48 sm:h-48 lg:w-52 lg:h-52 flex items-center justify-center shrink-0 group/avatar">
                    {/* Concentric Teal & Mint Radiance Layers */}
                    <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#159D94]/50 via-[#BDE9E2]/35 to-transparent blur-xl pointer-events-none animate-pulse group-hover/avatar:opacity-90 transition-opacity"></div>
                    {/* Rotating Orbital Telemetry Ring */}
                    <div className="absolute -inset-2 rounded-full border border-dashed border-[#5EEAD4]/35 animate-[spin_28s_linear_infinite] pointer-events-none"></div>
                    <div className="absolute -inset-1.5 rounded-full bg-gradient-to-b from-[#BDE9E2]/70 via-transparent to-[#159D94]/40 pointer-events-none p-0.5">
                      <div className="w-full h-full rounded-full bg-[#064B47]/60"></div>
                    </div>
                    <div className="absolute inset-1 rounded-full bg-[#064B47]/80 border border-[#BDE9E2]/40 shadow-2xl"></div>

                    {/* 3D Female Doctor Avatar */}
                    <div className="relative w-20 h-20 sm:w-44 sm:h-44 lg:w-48 lg:h-48 rounded-full overflow-hidden bg-gradient-to-b from-[#075E59] to-[#064B47] border-2 border-[#BDE9E2] shadow-[0_0_30px_rgba(189,233,226,0.35)] group-hover/avatar:shadow-[0_0_45px_rgba(94,234,212,0.55)] group-hover/avatar:border-[#5EEAD4] transition-all duration-500">
                      <img
                        src="/doctor-avatar.jpg?v=3"
                        alt="Dr. Sushrut AI - Clinical Healthcare Assistant"
                        className="w-full h-full object-cover object-top transform group-hover/avatar:scale-105 transition-transform duration-500"
                      />
                    </div>

                    {/* Live Clinician Online Badge */}
                    <div className="absolute -bottom-2 flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#064B47] border border-[#5EEAD4]/60 shadow-lg text-[#BDE9E2] text-[10px] sm:text-[11px] font-bold tracking-wide">
                      <span className="w-2 h-2 rounded-full bg-[#34D399] animate-pulse shadow-[0_0_8px_#34D399]"></span>
                      <span>CLINICIAN ONLINE</span>
                    </div>
                  </div>

                  {/* Character Title & Interactive Multilingual Welcome Bubble */}
                  <div className="mt-4 space-y-1 max-w-sm">
                    <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight leading-snug">
                      Dr. Sushrut AI
                    </h2>
                    <p className="text-xs text-[#BDE9E2] font-medium">
                      Virtual Clinical Health Assistant
                    </p>
                    <button
                      type="button"
                      onClick={() => speak(currentGreeting.speech, currentLang, bcp47(lang))}
                      title="Click to hear greeting"
                      className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 hover:border-[#5EEAD4]/50 text-white text-[11px] sm:text-xs transition-all duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer shadow-sm"
                    >
                      <Volume2 className="h-3 w-3 text-[#5EEAD4] shrink-0" />
                      <span>{currentGreeting.welcome}</span>
                    </button>
                  </div>
                </div>

                {/* ---------------- RIGHT COLUMN: Complete Speaking Interface (7 cols) ---------------- */}
                <div className="lg:col-span-7 flex flex-col justify-center space-y-3.5 w-full">
                  {/* Header & Multilingual Welcome Text */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-white leading-tight">
                        {currentGreeting.welcome}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#D7F1EF] mt-0.5">
                        {currentGreeting.subtitle}
                      </p>
                    </div>
                  </div>

                  {/* Large Tap to Speak Trigger, Repositioned Status & Language Selector Row */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 py-1">
                    {/* Big Mic Button with harmonic rings & Listening Animation */}
                    <div className="flex items-center gap-3.5">
                      <div className="relative flex items-center justify-center shrink-0">
                        {/* Harmonic Listening Pulse Rings */}
                        <div
                          className={`absolute w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#BDE9E2]/25 pointer-events-none transition-all duration-300 ${
                            voice.state === "listening" ? "scale-125 animate-ping opacity-90" : "mic-wave-pulse"
                          }`}
                        />
                        {voice.state === "listening" && (
                          <div className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-[#BDE9E2]/60 animate-pulse pointer-events-none" />
                        )}
                        <button
                          id="btn-voice-trigger"
                          type="button"
                          onClick={() => {
                            stopSpeaking();
                            voice.toggle();
                          }}
                          aria-label={voice.state === "listening" ? currentGreeting.statusListening : "Tap to Speak"}
                          className={`relative z-10 w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex items-center justify-center text-white shadow-[0_0_25px_rgba(189,233,226,0.4)] hover:scale-105 active:scale-95 transition-all cursor-pointer group ${
                            voice.state === "listening"
                              ? "bg-gradient-to-tr from-[#087F79] via-[#159D94] to-[#249B76] border-white shadow-[0_0_35px_rgba(189,233,226,0.7)] animate-pulse"
                              : "bg-gradient-to-tr from-[#064B47] via-[#087F79] to-[#159D94] border-[#BDE9E2]"
                          }`}
                        >
                          <Mic className="h-6 w-6 sm:h-7 sm:w-7 group-hover:scale-110 transition-transform text-[#BDE9E2]" />
                        </button>
                      </div>

                      {/* Repositioned Listening Status Indicator DIRECTLY BELOW / BESIDE the mic button */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm sm:text-base font-bold text-white">Tap to Speak</span>
                          <span className="text-[10px] font-semibold text-[#BDE9E2] bg-white/10 px-2 py-0.5 rounded-full">
                            Voice Mode
                          </span>
                        </div>
                        
                        {/* Elegant Listening Status Pill underneath the mic */}
                        <div
                          className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border shadow-sm transition-all duration-300 ${
                            voice.state === "listening"
                              ? "bg-[#064B47] border-[#BDE9E2] text-white shadow-[0_0_12px_rgba(189,233,226,0.3)]"
                              : "bg-[#064B47]/80 border-[#BDE9E2]/30 text-[#D7F1EF]"
                          }`}
                        >
                          <div className="relative flex items-center justify-center w-2 h-2">
                            <span
                              className={`absolute w-full h-full rounded-full bg-[#BDE9E2] ${
                                voice.state === "listening" ? "animate-ping opacity-90" : "opacity-40"
                              }`}
                            />
                            <span className="relative w-1.5 h-1.5 rounded-full bg-[#BDE9E2]" />
                          </div>
                          {/* Animated Listening Waveform Bars */}
                          <div className="flex items-center gap-0.5 h-3 px-0.5">
                            <span className={`w-0.5 bg-[#BDE9E2] rounded-full ${voice.state === "listening" ? "eq-bar-1" : "h-1"}`} />
                            <span className={`w-0.5 bg-[#159D94] rounded-full ${voice.state === "listening" ? "eq-bar-2" : "h-2"}`} />
                            <span className={`w-0.5 bg-[#BDE9E2] rounded-full ${voice.state === "listening" ? "eq-bar-3" : "h-1.5"}`} />
                            <span className={`w-0.5 bg-[#159D94] rounded-full ${voice.state === "listening" ? "eq-bar-4" : "h-2.5"}`} />
                          </div>
                          <span className="text-[11px] font-semibold tracking-wide">
                            {voice.state === "listening" ? currentGreeting.statusListening : currentGreeting.statusIdle}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Language Selector Pill Tabs */}
                    <div className="sm:ml-auto flex flex-col items-start sm:items-end space-y-1">
                      <span className="text-[11px] text-[#D7F1EF] font-medium">Select Language</span>
                      <div className="inline-flex p-1 rounded-xl bg-[#053D39]/90 backdrop-blur-md border border-[#5EEAD4]/25 gap-1 shadow-inner">
                        <button
                          type="button"
                          onClick={() => {
                            stopSpeaking();
                            setLang("en");
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all duration-200 active:scale-95 cursor-pointer ${
                            lang === "en"
                              ? "bg-gradient-to-r from-[#BDE9E2] to-[#99E2D0] text-[#053D39] font-bold shadow-[0_2px_10px_rgba(189,233,226,0.4)]"
                              : "text-[#D7F1EF] hover:text-white hover:bg-white/10"
                          }`}
                        >
                          English
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            stopSpeaking();
                            setLang("bn");
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all duration-200 active:scale-95 cursor-pointer ${
                            lang === "bn"
                              ? "bg-gradient-to-r from-[#BDE9E2] to-[#99E2D0] text-[#053D39] font-bold shadow-[0_2px_10px_rgba(189,233,226,0.4)]"
                              : "text-[#D7F1EF] hover:text-white hover:bg-white/10"
                          }`}
                        >
                          বাংলা
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            stopSpeaking();
                            setLang("hi");
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all duration-200 active:scale-95 cursor-pointer ${
                            lang === "hi"
                              ? "bg-gradient-to-r from-[#BDE9E2] to-[#99E2D0] text-[#053D39] font-bold shadow-[0_2px_10px_rgba(189,233,226,0.4)]"
                              : "text-[#D7F1EF] hover:text-white hover:bg-white/10"
                          }`}
                        >
                          हिन्दी
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Docked Multimodal Command & Search Input Bar */}
                  <div
                    className={`w-full rounded-2xl bg-[#EAF8F7]/95 backdrop-blur-xl border ${
                      dragging ? "border-[#5EEAD4] ring-2 ring-[#5EEAD4]/50" : "border-white/60 focus-within:border-[#5EEAD4] focus-within:ring-2 focus-within:ring-[#5EEAD4]/40"
                    } p-2 shadow-[0_12px_32px_rgba(5,61,57,0.3)] text-[#183C3A] relative transition-all duration-300`}
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes("Files")) {
                        e.preventDefault();
                        setDragging(true);
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      attach(Array.from(e.dataTransfer.files));
                    }}
                  >
                    {/* Dragging Overlay */}
                    {dragging && (
                      <p aria-hidden className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-2xl bg-[#E1F5F1]/95 font-bold text-[#075E59] text-xs">
                        {t.dropToAttach}
                      </p>
                    )}

                    {/* Uploaded attachments list */}
                    {(files.length > 0 || uploading) && (
                      <ul className="mb-2 flex flex-wrap gap-2 px-1">
                        {files.map((f) => (
                          <li key={f.id} className="flex max-w-full items-center gap-2 rounded-xl bg-white py-0.5 pl-1 pr-0 border border-[#BDE9E2] shadow-xs">
                            {f.preview ? (
                              <img src={f.preview} alt="" className="h-8 w-8 rounded-lg object-cover" />
                            ) : (
                              <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-[#E1F5F1]">
                                <Paperclip className="h-3.5 w-3.5 text-[#087F79]" />
                              </span>
                            )}
                            <span className="max-w-[8rem] truncate text-xs text-[#183C3A]">{f.name}</span>
                            <button
                              type="button"
                              aria-label={`${t.removeAttachment}: ${f.name}`}
                              onClick={() => {
                                discardDoc(f.id);
                                unattach(f.id);
                              }}
                              className="grid h-7 w-7 place-items-center rounded-full hover:bg-[#E1F5F1] text-[#708B88] hover:text-[#183C3A]"
                            >
                              <X aria-hidden className="h-3 w-3" />
                            </button>
                          </li>
                        ))}
                        {uploading && <li className="flex min-h-8 items-center px-2 text-xs text-[#708B88]">{t.uploading}</li>}
                      </ul>
                    )}

                    {about && (
                      <div className="mb-1.5 space-y-1 px-1">
                        <p className="flex items-center gap-2 rounded-full bg-[#E1F5F1] border border-[#BDE9E2] py-0.5 pl-3 pr-1 text-xs font-semibold text-[#075E59]">
                          <span className="min-w-0 flex-1 truncate">
                            {t.askingAbout}: {about.label}
                          </span>
                          <button
                            type="button"
                            aria-label={t.removeAttachment}
                            onClick={() => setAbout(null)}
                            className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white"
                          >
                            <X aria-hidden className="h-3 w-3" />
                          </button>
                        </p>
                      </div>
                    )}

                    {attachErr && <p role="alert" className="mb-1 px-2 text-xs font-semibold text-rose-500">{attachErr}</p>}

                    {flagged?.issue && (
                      <div className="mb-1.5 px-1">
                        <ImageCheckBanner
                          issue={flagged.issue}
                          onSend={() => setFiles((cur) => cur.map((f) => (f.id === flagged.id ? { ...f, issue: null } : f)))}
                          onRetake={(f) => {
                            discardDoc(flagged.id);
                            unattach(flagged.id);
                            attach([f]);
                          }}
                        />
                      </div>
                    )}

                    {voice.state === "listening" && (
                      <div className="flex items-center gap-2 px-2 pb-1 bg-[#E1F5F1]/80 rounded-lg mb-1 py-1">
                        <Waveform levels={voice.levels} className="w-24 text-[#087F79]" />
                        <span aria-live="polite" className="text-xs text-[#087F79] font-bold truncate">
                          {voice.interim || currentGreeting.statusListening}
                        </span>
                      </div>
                    )}

                    {(voice.notice || commands.notice) && (
                      <p aria-live="polite" className="px-2 pb-1 text-xs font-semibold text-[#075E59]">
                        {voice.notice || commands.notice}
                      </p>
                    )}
                    {voice.error && <div className="flex justify-center pb-1"><VoiceError v={voice} /></div>}

                    {/* Compact Integrated Form Controls */}
                    <form
                      className="flex items-center gap-1.5"
                      id="assistant-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        send(text);
                      }}
                    >
                      {/* Left Tool Cluster */}
                      <div className="flex items-center gap-0.5 pl-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={toggleHandsFree}
                          aria-pressed={handsFree}
                          className={`p-1.5 rounded-lg transition flex items-center justify-center ${
                            handsFree ? "bg-[#E1F5F1] text-[#087F79]" : "text-[#708B88] hover:text-[#087F79] hover:bg-white"
                          }`}
                          title={handsFree ? t.handsFreeOn : t.handsFree}
                        >
                          <Headphones className="h-4 w-4" />
                        </button>
                        <label
                          className={`p-1.5 rounded-lg transition flex items-center justify-center cursor-pointer ${
                            files.length >= MAX_FILES ? "opacity-50" : "text-[#708B88] hover:text-[#087F79] hover:bg-white"
                          }`}
                          title={t.attachImage}
                        >
                          <Paperclip className="h-4 w-4" />
                          <span className="sr-only">{t.attachImage}</span>
                          <input
                            type="file"
                            multiple
                            accept="image/*,application/pdf"
                            className="sr-only"
                            disabled={files.length >= MAX_FILES}
                            onChange={(e) => {
                              const l = Array.from(e.target.files ?? []);
                              e.target.value = "";
                              if (l.length) attach(l);
                            }}
                          />
                        </label>
                        <ModelSwitch value={model} onChange={setModel} options={modelOptions} />
                      </div>

                      {/* Central Text Input Field */}
                      <div className="flex-1 min-w-0">
                        <input
                          id="symptom-input"
                          type="text"
                          value={text}
                          onChange={(e) => setText(e.target.value)}
                          placeholder={currentGreeting.placeholder}
                          className="w-full bg-white border border-[#D8EBE8] rounded-xl px-3 py-2 text-xs sm:text-sm text-[#183C3A] placeholder:text-[#708B88] focus:outline-none focus:border-[#087F79] focus:ring-1 focus:ring-[#087F79]/20 transition shadow-inner"
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              send(text);
                            }
                          }}
                        />
                      </div>

                      {/* Right Send Action Buttons */}
                      <div className="flex items-center gap-1 shrink-0 pr-0.5">
                        <button
                          type="button"
                          onClick={() => speak(currentGreeting.speech, currentLang, bcp47(lang))}
                          className="p-1.5 rounded-lg text-[#708B88] hover:text-[#087F79] hover:bg-white transition flex items-center justify-center cursor-pointer"
                          title="Replay Assistant Greeting"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                        <button
                          type="submit"
                          disabled={uploading || !!flagged || (!text.trim() && !files.length)}
                          aria-label={t.send}
                          className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#087F79] to-[#159D94] hover:from-[#075E59] hover:to-[#087F79] text-white font-bold text-xs tracking-wide transition-all duration-200 shadow-sm hover:shadow-[0_4px_15px_rgba(21,157,148,0.45)] hover:-translate-y-0.5 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 cursor-pointer"
                        >
                          <span className="hidden sm:inline">Send</span>
                          <SendHorizonal className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </form>

                    {handsFree && (
                      <p className="flex items-center gap-1.5 px-2 pt-1 text-xs font-semibold text-[#087F79]">
                        <span aria-hidden className="h-2 w-2 rounded-full bg-[#087F79] animate-pulse" />
                        {t.handsFreeOn}
                        {hfState === "speech" ? ` — ${t.listening}` : hfState === "transcribing" ? ` — ${t.transcribing}` : ""}
                        <button type="button" onClick={stopSpeaking} className="ml-2 underline text-[#087F79] hover:text-[#075E59]">
                          {t.stop}
                        </button>
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Quick Suggestion Inquiries Strip (Fits into the single screen) */}
              <div className="relative z-10 pt-3 border-t border-white/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 text-white/90 font-medium shrink-0">
                  <Lightbulb className="h-3.5 w-3.5 text-[#BDE9E2]" />
                  <span className="font-bold text-[#BDE9E2]">Try asking:</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => send("How do I protect my family from dengue?")}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/20 hover:border-[#5EEAD4]/60 text-white text-[11px] font-medium transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(94,234,212,0.2)] active:scale-95 cursor-pointer"
                  >
                    Dengue protection
                  </button>
                  <button
                    type="button"
                    onClick={() => send("A healthy breakfast idea for today")}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/20 hover:border-[#5EEAD4]/60 text-white text-[11px] font-medium transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(94,234,212,0.2)] active:scale-95 cursor-pointer"
                  >
                    Healthy breakfast
                  </button>
                  <button
                    type="button"
                    onClick={() => send("How much water should I drink daily?")}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/20 hover:border-[#5EEAD4]/60 text-white text-[11px] font-medium transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(94,234,212,0.2)] active:scale-95 cursor-pointer"
                  >
                    Daily water intake
                  </button>
                  <button
                    type="button"
                    onClick={() => send("Which health check-ups should I get?")}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/20 hover:border-[#5EEAD4]/60 text-white text-[11px] font-medium transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(94,234,212,0.2)] active:scale-95 cursor-pointer"
                  >
                    Routine check-ups
                  </button>
                </div>
              </div>
            </div>

            {/* Compliance Footer Bar */}
            <div className="flex items-center justify-center gap-2 py-1 text-slate-500 text-[10px] sm:text-[11px] font-medium shrink-0">
              <ShieldCheck className="h-3.5 w-3.5 text-[#087F79] shrink-0" />
              <span>HIPAA &amp; Ayushman Bharat Digital Mission (ABDM) Compliant AI Consultation</span>
            </div>
          </div>
        ) : (
          /* ----------------- ACTIVE CONVERSATION FLOW (when turns.length > 0) ----------------- */
          <div className="flex-1 min-h-0 flex flex-col h-full md:h-auto md:block">
            {/* Header when in active chat */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-2 sm:mb-4 rounded-2xl bg-[#0E1726]/90 border border-cyan-500/20 px-3 sm:px-4 py-2 sm:py-3 shadow-md backdrop-blur-md">
              <div className="flex items-center gap-3">
                <div className="relative w-10 h-10 rounded-full overflow-hidden border border-cyan-400/50 shrink-0 shadow-sm">
                  <img src="/doctor-avatar.jpg?v=3" alt="" className="w-full h-full object-cover object-top" />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-cyan-400 ring-2 ring-[#0E1726]" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-white">Dr. Sushrut AI</span>
                    <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
                  </div>
                  <p className="text-[11px] text-cyan-300 font-medium">Virtual MD • Online</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={newChat}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-3 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 transition"
                >
                  <Plus aria-hidden className="h-4 w-4" />
                  <span>{t.newChat}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-semibold hover:bg-surface-2 transition"
                >
                  <History aria-hidden className="h-4 w-4" />
                  <span className="max-sm:sr-only">{t.chatHistory}</span>
                </button>
                <Link
                  href="/ask/check"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-semibold hover:bg-surface-2 transition"
                >
                  <Stethoscope aria-hidden className="h-4 w-4" />
                  <span>{t.checkSymptoms}</span>
                </Link>
                {desktop && (
                  <button
                    type="button"
                    onClick={() => setInspector(!inspector)}
                    aria-pressed={inspector}
                    title={`${t.inspector} (i)`}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-semibold hover:bg-surface-2 transition"
                  >
                    <PanelRight aria-hidden className="h-4 w-4" />
                    <span className="max-[1279px]:sr-only">{t.inspector}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Conversation Messages */}
            <section aria-live="polite" aria-label="Conversation" className="flex-1 min-h-0 overflow-y-auto md:overflow-visible pr-1 md:pr-0 space-y-4">
              {foldAt > 0 && (
                <div className="rounded-2xl border border-dashed border-border p-3 bg-surface/50">
                  <p className="mb-1.5 text-xs font-semibold text-muted">{t.earlierInChat}</p>
                  <ol className="space-y-1">
                    {turns.slice(0, foldAt).map(
                      (x, i) =>
                        x.role === "user" && (
                          <li key={i}>
                            <button
                              type="button"
                              onClick={() => {
                                setShowAll(true);
                                requestAnimationFrame(() =>
                                  document.querySelector(`[data-turn="${i}"]`)?.scrollIntoView({ block: "start" })
                                );
                              }}
                              className="flex w-full min-w-0 items-baseline gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-surface-2"
                            >
                              <span className="shrink-0 font-semibold text-xs">{x.text.slice(0, 70)}{x.text.length > 70 ? "…" : ""}</span>
                              <span className="min-w-0 truncate text-xs text-muted">
                                {summaryOf(turns[i + 1]?.answer?.reply ?? turns[i + 1]?.text ?? "")}
                              </span>
                            </button>
                          </li>
                        )
                    )}
                  </ol>
                  <button
                    type="button"
                    onClick={() => setShowAll(true)}
                    className="mt-1.5 text-xs font-semibold text-cyan-400 underline"
                  >
                    {fill(t.showEarlier, { n: foldAt })}
                  </button>
                </div>
              )}

              {turns.map((m, i) =>
                i < foldAt ? null : m.role === "user" ? (
                  <div key={i} data-turn={i} className="ml-auto flex max-w-[85%] scroll-mt-20 flex-col items-end">
                    <div className="w-fit max-w-full space-y-2 whitespace-pre-wrap break-words rounded-2xl rounded-br-[4px] border border-cyan-500/20 bg-[#141F36] px-4 py-2.5 text-white shadow-sm">
                      {!!m.photos?.length && (
                        <div className="flex flex-wrap gap-2">
                          {m.photos.map((p) => (
                            <img key={p} src={p} alt="" className="max-h-40 rounded-xl object-cover" />
                          ))}
                        </div>
                      )}
                      {m.text}
                    </div>
                    {i === lastUser && !busy && (
                      <div className="mt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={editLast}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted hover:bg-surface-2 hover:text-text"
                        >
                          <Pencil aria-hidden className="h-3.5 w-3.5" />
                          {t.editQuestion}
                        </button>
                      </div>
                    )}
                  </div>
                ) : m.error ? (
                  <div key={i}>
                    <Banner
                      tone="warning"
                      action={
                        i === turns.length - 1 && !busy ? (
                          <button type="button" onClick={askAgain} className="btn btn-outline text-xs">
                            <RotateCcw aria-hidden className="h-4 w-4" />
                            {t.retry}
                          </button>
                        ) : undefined
                      }
                    >
                      {m.error}
                    </Banner>
                  </div>
                ) : (
                  <div
                    key={i}
                    data-turn={i}
                    data-last-answer={i === turns.length - 1 ? "" : undefined}
                    className="scroll-mt-20 space-y-3 rounded-2xl border border-slate-700/60 bg-[#0E1726]/90 p-4 shadow-md sm:p-5"
                  >
                    {m.redFlag && <RedFlagBanner rf={m.redFlag} />}
                    {m.stopped ? (
                      <>
                        <p className="whitespace-pre-wrap text-base leading-relaxed text-muted">{m.text}</p>
                        <Banner tone="warning">{t.answerStopped}</Banner>
                      </>
                    ) : m.answer?.structured || !m.redFlag?.triggered ? (
                      <AnswerCard
                        a={m.answer}
                        onFollowUp={(q) => editSuggestion(q + " ")}
                        onAsk={(q) => send(q)}
                        question={turns[i - 1]?.role === "user" ? turns[i - 1].text : undefined}
                      />
                    ) : null}
                    {i === turns.length - 1 && !busy && !m.error && (
                      <div className="border-t border-slate-700/60 pt-3">
                        <Suggestions sessionId={sessionId} refreshKey={listKey} onSend={(q) => send(q)} onEdit={editSuggestion} />
                      </div>
                    )}
                    {i === turns.length - 1 && !busy && (
                      <div className="flex flex-wrap gap-2 border-t border-slate-700/60 pt-3">
                        <button
                          type="button"
                          onClick={() => copyAnswer(m.text)}
                          aria-live="polite"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-xs font-semibold hover:bg-surface"
                        >
                          {copied ? <Check aria-hidden className="h-3.5 w-3.5 text-ok" /> : <Copy aria-hidden className="h-3.5 w-3.5" />}
                          {copied ? t.copiedAnswer : t.copyAnswer}
                        </button>
                        {lastUser >= 0 && (
                          <button
                            type="button"
                            onClick={askAgain}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-xs font-semibold hover:bg-surface"
                          >
                            <RotateCcw aria-hidden className="h-3.5 w-3.5" />
                            {t.regenerate}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              )}

              {busy &&
                (draft ? (
                  <div className="space-y-2 rounded-2xl border border-slate-700/60 bg-[#0E1726]/90 p-4 shadow-md sm:p-5">
                    <p className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                      <Simmer />
                      {t.writingDraft}
                    </p>
                    <p aria-hidden className="whitespace-pre-wrap text-base leading-relaxed text-slate-100">
                      {draft}
                      <span className="ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[3px] animate-pulse bg-cyan-400" />
                    </p>
                  </div>
                ) : (
                  <div role="status" className="flex items-center gap-3 rounded-2xl border border-cyan-500/25 bg-[#0E1726]/90 p-4 font-semibold text-cyan-300 shadow-md">
                    <Simmer />
                    {stage === "readingAttachment" ? t.readingAttachment : t[THINKING_KEYS[thinkIdx]]}
                  </div>
                ))}
              <div ref={bottom} />
            </section>

            {/* Sticky Composer for Active Chat */}
            <form
              className="composer sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 mt-4 md:bottom-4 desk:bottom-6"
              onSubmit={(e) => {
                e.preventDefault();
                send(text);
              }}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("Files")) {
                  e.preventDefault();
                  setDragging(true);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                attach(Array.from(e.dataTransfer.files));
              }}
            >
              {newReply && (
                <div className="pointer-events-none mb-2 flex justify-center">
                  <button
                    type="button"
                    onClick={toEnd}
                    className="pointer-events-auto inline-flex min-h-10 items-center gap-1.5 rounded-full bg-cyan-500 px-4 text-xs font-semibold text-[#070C15] shadow-lg hover:bg-cyan-400"
                  >
                    <ArrowDown aria-hidden className="h-4 w-4" />
                    {t.newReply}
                  </button>
                </div>
              )}
              <div
                className={`relative rounded-2xl border bg-[#0E1726]/95 p-2 shadow-2xl backdrop-blur-xl ${
                  dragging ? "border-2 border-cyan-400" : "border-cyan-500/30"
                }`}
              >
                {dragging && (
                  <p aria-hidden className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-2xl bg-cyan-950/90 font-bold text-cyan-200">
                    {t.dropToAttach}
                  </p>
                )}
                {(files.length > 0 || uploading) && (
                  <ul className="mb-2 flex flex-wrap gap-2 px-1">
                    {files.map((f) => (
                      <li key={f.id} className="flex max-w-full items-center gap-2 rounded-xl bg-surface-2 py-1 pl-1 pr-0">
                        {f.preview ? (
                          <img src={f.preview} alt="" className="h-10 w-10 rounded-lg object-cover" />
                        ) : (
                          <span aria-hidden className="grid h-10 w-10 place-items-center rounded-lg bg-surface">
                            <Paperclip className="h-4 w-4" />
                          </span>
                        )}
                        <span className="max-w-[9rem] truncate text-xs">{f.name}</span>
                        <button
                          type="button"
                          aria-label={`${t.removeAttachment}: ${f.name}`}
                          onClick={() => {
                            discardDoc(f.id);
                            unattach(f.id);
                          }}
                          className="grid h-8 w-8 place-items-center rounded-full hover:bg-surface"
                        >
                          <X aria-hidden className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                    {uploading && <li className="flex min-h-10 items-center px-2 text-xs text-muted">{t.uploading}</li>}
                  </ul>
                )}
                {about && (
                  <div className="mb-2 space-y-2 px-1">
                    <p className="flex items-center gap-2 rounded-full bg-cyan-500/15 border border-cyan-500/30 py-1 pl-3 pr-1 text-xs font-semibold text-cyan-300">
                      <span className="min-w-0 flex-1 truncate">
                        {t.askingAbout}: {about.label}
                      </span>
                      <button
                        type="button"
                        aria-label={t.removeAttachment}
                        onClick={() => setAbout(null)}
                        className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface"
                      >
                        <X aria-hidden className="h-3 w-3" />
                      </button>
                    </p>
                  </div>
                )}
                {attachErr && <p role="alert" className="mb-1 px-2 text-xs font-semibold text-rose-400">{attachErr}</p>}
                {flagged?.issue && (
                  <div className="mb-2 px-1">
                    <ImageCheckBanner
                      issue={flagged.issue}
                      onSend={() => setFiles((cur) => cur.map((f) => (f.id === flagged.id ? { ...f, issue: null } : f)))}
                      onRetake={(f) => {
                        discardDoc(flagged.id);
                        unattach(flagged.id);
                        attach([f]);
                      }}
                    />
                  </div>
                )}
                <ActionCard a={voice.actions} className="mb-2" />
                <HeardConfirm v={voice} className="mb-2" />
                {voice.state === "listening" && (
                  <div className="flex items-center gap-2 px-2 pb-1">
                    <Waveform levels={voice.levels} className="w-28" />
                    <span aria-live="polite" className="text-xs text-cyan-300">{voice.interim || t.listening}</span>
                  </div>
                )}
                {(voice.notice || commands.notice) && (
                  <p aria-live="polite" className="px-2 pb-1 text-xs font-semibold text-slate-200">
                    {voice.notice || commands.notice}
                  </p>
                )}
                {voice.error && <div className="flex justify-center pb-1"><VoiceError v={voice} /></div>}
                <div className="flex flex-wrap items-end gap-1.5 sm:flex-nowrap">
                  <button
                    type="button"
                    onClick={voice.toggle}
                    aria-label={voice.state === "listening" ? t.listening : t.speak}
                    aria-pressed={voice.state === "listening"}
                    className="shrink-0 rounded-full"
                  >
                    <VoiceWell state={voice.state} className="h-11 w-11">
                      {voice.state === "listening" ? <span className="h-4 w-4 rounded-sm bg-current" /> : <Mic className="h-5 w-5" />}
                    </VoiceWell>
                  </button>
                  <button
                    type="button"
                    onClick={toggleHandsFree}
                    aria-pressed={handsFree}
                    aria-label={handsFree ? `${t.handsFreeOn}` : t.handsFree}
                    title={t.handsFree}
                    className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition ${
                      handsFree ? "bg-teal-500/20 text-teal-400" : "bg-surface-2 text-slate-300 hover:text-white"
                    }`}
                  >
                    <Headphones aria-hidden className="h-4 w-4" />
                  </button>
                  <label
                    className={`grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full bg-surface-2 text-slate-300 hover:text-white transition ${
                      files.length >= MAX_FILES ? "opacity-50" : ""
                    }`}
                    title={t.attachImage}
                  >
                    <Paperclip aria-hidden className="h-4 w-4" />
                    <span className="sr-only">{t.attachImage}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*,application/pdf"
                      className="sr-only"
                      disabled={files.length >= MAX_FILES}
                      onChange={(e) => {
                        const l = Array.from(e.target.files ?? []);
                        e.target.value = "";
                        if (l.length) attach(l);
                      }}
                    />
                  </label>
                  <ModelSwitch value={model} onChange={setModel} options={modelOptions} />
                  <label htmlFor="ask-text" className="sr-only">{t.askPlaceholder}</label>
                  <textarea
                    id="ask-text"
                    ref={box}
                    rows={1}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={t.askPlaceholder}
                    maxLength={4000}
                    className="input order-first min-h-11 basis-full resize-none sm:order-none sm:basis-0 sm:flex-1 rounded-xl bg-[#070C15]/70 border border-slate-700/60 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60 focus:ring-1 focus:ring-cyan-400/60"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        send(text);
                      }
                    }}
                    onPaste={(e) => {
                      const l = Array.from(e.clipboardData.files);
                      if (l.length) {
                        e.preventDefault();
                        attach(l);
                      }
                    }}
                  />
                  <span aria-hidden className="flex-1 sm:hidden" />
                  {busy ? (
                    <button
                      type="button"
                      onClick={stop}
                      aria-label={t.stopAnswer}
                      title={t.stopAnswer}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-rose-500/60 bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 transition"
                    >
                      <Square aria-hidden className="h-4 w-4 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={uploading || !!flagged || (!text.trim() && !files.length)}
                      aria-label={t.send}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-r from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 text-[#070C15] font-bold shadow-md transition disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <SendHorizonal aria-hidden className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {handsFree && (
                  <p className="flex items-center gap-1.5 px-2 pt-1 text-xs font-semibold text-teal-300">
                    <span aria-hidden className="h-2 w-2 rounded-full bg-teal-400 animate-pulse" />
                    {t.handsFreeOn}
                    {hfState === "speech" ? ` — ${t.listening}` : hfState === "transcribing" ? ` — ${t.transcribing}` : ""}
                    <button type="button" onClick={stopSpeaking} className="ml-2 underline text-slate-300 hover:text-white">
                      {t.stop}
                    </button>
                  </p>
                )}
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

function Simmer() {
  return (
    <span aria-hidden className="simmer flex shrink-0 gap-1.5">
      <span />
      <span />
      <span />
    </span>
  );
}

export default function Ask() {
  return (
    <Suspense>
      <AskInner />
    </Suspense>
  );
}
