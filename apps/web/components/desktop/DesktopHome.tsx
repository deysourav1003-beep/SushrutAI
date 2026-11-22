"use client";

import {
  Activity, ArrowRight, Bell, Calendar as CalendarIcon, Check,
  ChevronLeft, ChevronRight, Clock, Droplet, FileText, Heart, Lock,
  Mic, Moon, Pill, Plus, ShieldCheck, Sparkles, User, Video
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useActiveProfile } from "@/components/Family";
import { api } from "@/lib/api";

export function DesktopHome() {
  const router = useRouter();
  const who = useActiveProfile();
  const displayName = who?.name || "there";

  // Dynamic greeting & date
  const [greeting, setGreeting] = useState("Good morning");
  const [currentDateString, setCurrentDateString] = useState("Friday, November 14, 2026");

  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");
    setCurrentDateString(
      new Date().toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    );
  }, []);

  // State for interactive features
  const [typedQuestion, setTypedQuestion] = useState("");
  const [medsTaken, setMedsTaken] = useState<Record<string, boolean>>({
    lisinopril: true,
    metformin: false,
    omega3: false,
  });
  const [refillRequested, setRefillRequested] = useState(false);
  const [testScheduled, setTestScheduled] = useState(false);
  const [calendarFilter, setCalendarFilter] = useState<"all" | "visits" | "labs">("all");

  // Dynamic working calendar state
  const [viewDate, setViewDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());

  const askWith = (text: string) => {
    try {
      sessionStorage.setItem("sushrut.pendingAsk", text);
    } catch {
      /* ignore */
    }
    router.push("/ask");
  };

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (typedQuestion.trim()) {
      askWith(typedQuestion.trim());
    }
  };

  const markMetforminTaken = () => {
    setMedsTaken((prev) => ({ ...prev, metformin: true }));
    window.dispatchEvent(new Event("sushrut:data-changed"));
  };

  // Compute taken count dynamically
  const takenCount = (medsTaken.lisinopril ? 1 : 0) + (medsTaken.metformin ? 1 : 0) + (medsTaken.omega3 ? 1 : 0);

  const suggestions = [
    "How do I protect my family from dengue?",
    "Healthy breakfast ideas for balanced glucose",
    "Optimal daily water intake for my activity",
    "Recommended health check-ups at age 35+",
  ];

  return (
    <div className="space-y-6 max-w-[1520px] mx-auto text-[#183C3A]">
      {/* ---------------- 1. Greeting Row & Vitals Strip ---------------- */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-extrabold text-[#075E59] tracking-tight flex items-center gap-2">
            <span>{greeting}, {displayName}</span>
          </h1>
          <p className="text-xs lg:text-sm text-[#708B88] mt-1 font-medium">
            Here is your health overview for {currentDateString}.
          </p>
        </div>

        {/* 3 Compact Vitals Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full lg:w-auto">
          {/* Blood Pressure */}
          <div className="interactive-card bg-[#FFFFFF] border border-[#D8EBE8] rounded-2xl px-3.5 py-2.5 flex items-center gap-3 min-w-[170px] shadow-sm hover:border-[#BDE9E2] group">
            <div className="w-9 h-9 rounded-xl bg-[#E1F5F1] text-[#087F79] flex items-center justify-center shrink-0 border border-[#BDE9E2] shadow-sm group-hover:scale-105 transition-transform">
              <Heart className="w-4 h-4 fill-current" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] text-[#708B88] font-medium">Blood Pressure</span>
                <span className="bg-[#E1F5F1] text-[#249B76] border border-[#249B76]/30 text-[9px] font-bold px-1.5 py-0.5 rounded-full">
                  Normal
                </span>
              </div>
              <p className="text-sm font-extrabold text-[#075E59] font-mono mt-0.5">
                118/76 <span className="text-[10px] font-normal text-[#708B88]">mmHg</span>
              </p>
            </div>
          </div>

          {/* Fasting Glucose */}
          <div className="interactive-card bg-[#FFFFFF] border border-[#D8EBE8] rounded-2xl px-3.5 py-2.5 flex items-center gap-3 min-w-[170px] shadow-sm hover:border-[#BDE9E2] group">
            <div className="w-9 h-9 rounded-xl bg-[#E1F5F1] text-[#159D94] flex items-center justify-center shrink-0 border border-[#BDE9E2] shadow-sm group-hover:scale-105 transition-transform">
              <Droplet className="w-4 h-4 fill-current" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] text-[#708B88] font-medium">Fasting Glucose</span>
                <span className="bg-[#E1F5F1] text-[#159D94] border border-[#159D94]/30 text-[9px] font-bold px-1.5 py-0.5 rounded-full">
                  Optimal
                </span>
              </div>
              <p className="text-sm font-extrabold text-[#075E59] font-mono mt-0.5">
                98 <span className="text-[10px] font-normal text-[#708B88]">mg/dL</span>
              </p>
            </div>
          </div>

          {/* Resting HR */}
          <div className="interactive-card bg-[#FFFFFF] border border-[#D8EBE8] rounded-2xl px-3.5 py-2.5 flex items-center gap-3 min-w-[170px] shadow-sm hover:border-[#BDE9E2] group">
            <div className="w-9 h-9 rounded-xl bg-[#E1F5F1] text-[#087F79] flex items-center justify-center shrink-0 border border-[#BDE9E2] shadow-sm group-hover:scale-105 transition-transform">
              <Activity className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] text-[#708B88] font-medium">Resting HR</span>
                <span className="text-[9px] text-[#708B88] font-medium">Today 8:15 AM</span>
              </div>
              <p className="text-sm font-extrabold text-[#075E59] font-mono mt-0.5">
                64 <span className="text-[10px] font-normal text-[#708B88]">bpm</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------- 2. Ask Sushrut Health Assistant Card (Style C: Deep Teal Banner) ---------------- */}
      <section aria-label="Ask Sushrut Health Assistant" className="bg-gradient-to-r from-[#064B47] via-[#075E59] to-[#087F79] border border-[#159D94]/30 rounded-3xl p-5 lg:p-6 shadow-[0_12px_36px_rgba(7,94,89,0.22)] hover:shadow-[0_18px_48px_rgba(7,94,89,0.3)] transition-shadow duration-300 space-y-4 text-white relative overflow-hidden">
        {/* Subtle glow circles */}
        <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-[#159D94]/25 blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 -left-12 w-48 h-48 rounded-full bg-white/10 blur-2xl pointer-events-none" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 relative z-10">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              <span>Ask Sushrut Health Assistant</span>
              <Sparkles className="w-4 h-4 text-[#BDE9E2]" />
            </h2>
            <p className="text-xs text-[#D7F1EF] mt-0.5">
              Search drug interactions, understand lab reports, or ask everyday symptom guidance.
            </p>
          </div>
          <div className="flex items-center gap-1.5 self-start sm:self-auto text-xs text-[#BDE9E2] font-semibold bg-[#064B47] border border-[#BDE9E2]/30 px-3 py-1 rounded-full shadow-inner">
            <span className="w-2 h-2 rounded-full bg-[#249B76] animate-pulse" />
            <span>Medical Reference Engine active</span>
          </div>
        </div>

        {/* Input Field: Light Aqua Background */}
        <form onSubmit={handleAskSubmit} className="bg-[#EAF8F7] border border-[#BDE9E2] focus-within:border-[#087F79] focus-within:ring-2 focus-within:ring-[#087F79]/20 rounded-xl flex items-center px-4 py-2.5 transition-all shadow-inner relative z-10">
          <button
            type="button"
            onClick={() => askWith(typedQuestion || "Check my symptoms")}
            title="Voice input"
            className="text-[#087F79] hover:text-[#075E59] p-1.5 mr-2 transition-colors cursor-pointer rounded-lg hover:bg-[#E1F5F1]"
          >
            <Mic className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={typedQuestion}
            onChange={(e) => setTypedQuestion(e.target.value)}
            placeholder="Type a health question or describe symptoms..."
            className="w-full bg-transparent text-xs lg:text-sm text-[#183C3A] placeholder-[#708B88] outline-none"
          />
          <button
            type="submit"
            className="ml-2 bg-[#087F79] hover:bg-[#075E59] hover:-translate-y-0.5 hover:shadow-md active:scale-95 text-white text-xs font-bold px-4 py-2.5 rounded-lg flex items-center gap-1.5 transition-all duration-200 shadow-sm shrink-0 cursor-pointer"
          >
            <span>Ask</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* Suggestions Row */}
        <div className="flex flex-wrap items-center gap-2 pt-1 relative z-10">
          <span className="text-xs font-semibold text-[#D7F1EF] mr-1">Suggestions:</span>
          {suggestions.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => askWith(item)}
              className="bg-[#064B47] border border-[#BDE9E2]/30 hover:border-[#5EEAD4] hover:bg-[#087F79] text-[#E1F5F1] text-xs px-3.5 py-1.5 rounded-lg transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:scale-95 cursor-pointer font-medium"
            >
              {item}
            </button>
          ))}
        </div>
      </section>

      {/* ---------------- 3. Three Metric / Status Cards: Mix of Style A & Style B ---------------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Card 1: Today's Regimen (Style B: Soft Mint card) */}
        <div className="interactive-card bg-[#E1F5F1] border border-[#BDE9E2] rounded-2xl p-4 flex flex-col justify-between shadow-xs hover:border-[#087F79]/40">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#075E59] font-bold uppercase tracking-wider">Today&apos;s Regimen</span>
            <div className="w-7 h-7 rounded-lg bg-white text-[#087F79] flex items-center justify-center border border-[#BDE9E2] shadow-xs">
              <Pill className="w-4 h-4" />
            </div>
          </div>
          <div className="my-2.5">
            <p className="text-2xl font-black text-[#075E59] tracking-tight">{takenCount} of 3 taken</p>
            <div className="w-full bg-white h-2 rounded-full overflow-hidden mt-2.5 border border-[#BDE9E2]">
              <div
                className="bg-[#087F79] h-full rounded-full transition-all duration-500 ease-out"
                style={{ width: `${(takenCount / 3) * 100}%` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[#BDE9E2]">
            <span className="font-semibold text-[#183C3A]">Metformin 500mg</span>
            <span className="text-[#087F79] font-mono font-bold">1:30 PM</span>
          </div>
        </div>

        {/* Card 2: Upcoming Visit (Style A: Pure White Card) */}
        <div className="interactive-card bg-[#FFFFFF] border border-[#D8EBE8] rounded-2xl p-4 flex flex-col justify-between shadow-sm hover:border-[#BDE9E2]">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#708B88] font-medium">Upcoming Visit</span>
            <div className="w-7 h-7 rounded-lg bg-[#E1F5F1] text-[#159D94] flex items-center justify-center border border-[#BDE9E2]">
              <Video className="w-4 h-4" />
            </div>
          </div>
          <div className="my-2">
            <p className="text-base font-bold text-[#075E59] leading-tight">Cardiology Specialist</p>
            <p className="text-xs text-[#708B88] mt-0.5 font-medium">Scheduled Telehealth Consult</p>
          </div>
          <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[#D8EBE8]">
            <span className="text-[#708B88]">Tomorrow, 10:00 AM</span>
            <Link href="/records?tab=visits" className="font-semibold text-[#087F79] hover:text-[#075E59] transition-colors flex items-center gap-1 group">
              <span>Join Call</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </div>
        </div>

        {/* Card 3: Recent Lab Work */}
        <div className="interactive-card bg-[#FFFFFF] border border-[#D8EBE8] rounded-2xl p-4 flex flex-col justify-between shadow-sm hover:border-[#BDE9E2] sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#708B88] font-medium">Recent Lab Work</span>
            <div className="w-7 h-7 rounded-lg bg-[#E1F5F1] text-[#249B76] flex items-center justify-center border border-[#BDE9E2]">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="my-2">
            <p className="text-base font-bold text-[#075E59] leading-tight">Metabolic Panel (CMP)</p>
            <p className="text-xs text-[#249B76] mt-0.5 font-semibold flex items-center gap-1">
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              <span>All 14 values normal</span>
            </p>
          </div>
          <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[#D8EBE8]">
            <span className="text-[#708B88]">Completed Nov 12</span>
            <Link href="/records?tab=labs" className="font-medium text-[#087F79] hover:underline">
              View Report
            </Link>
          </div>
        </div>
      </div>

      {/* ---------------- 4. Bottom Grid: Calendar & Meds (Left) + Care Alerts (Right) ---------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): Calendar & Today's Medication Schedule */}
        <div className="lg:col-span-7 space-y-6">
          {/* Fully Working Dynamic Calendar Card */}
          {(() => {
            const currentYear = viewDate.getFullYear();
            const currentMonthIdx = viewDate.getMonth();
            const todayObj = new Date();

            const firstDayOfWeek = new Date(currentYear, currentMonthIdx, 1).getDay();
            const daysInCurrentMonth = new Date(currentYear, currentMonthIdx + 1, 0).getDate();
            const daysInPrevMonth = new Date(currentYear, currentMonthIdx, 0).getDate();

            type CalCell = { day: number; monthType: "prev" | "current" | "next"; dateObj: Date };
            const calendarCells: CalCell[] = [];

            // Leading days
            for (let i = firstDayOfWeek - 1; i >= 0; i--) {
              const d = daysInPrevMonth - i;
              calendarCells.push({ day: d, monthType: "prev", dateObj: new Date(currentYear, currentMonthIdx - 1, d) });
            }
            // Current month days
            for (let d = 1; d <= daysInCurrentMonth; d++) {
              calendarCells.push({ day: d, monthType: "current", dateObj: new Date(currentYear, currentMonthIdx, d) });
            }
            // Trailing days
            const totalCellsNeeded = calendarCells.length <= 35 ? 35 : 42;
            const remaining = totalCellsNeeded - calendarCells.length;
            for (let d = 1; d <= remaining; d++) {
              calendarCells.push({ day: d, monthType: "next", dateObj: new Date(currentYear, currentMonthIdx + 1, d) });
            }

            const monthTitle = viewDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });

            // Sample events mapped to days
            const scheduledEvents = [
              { day: 7, title: "Annual Comprehensive Health Exam", type: "visits" as const, time: "09:30 AM", dot: "bg-[#E8A84A]" },
              { day: 12, title: "Metabolic Panel (CMP)", type: "labs" as const, time: "11:00 AM", dot: "bg-[#159D94]" },
              { day: 14, title: "Cardiology Specialist Follow-up", type: "visits" as const, time: "10:00 AM", dot: "bg-[#E8A84A]" },
              { day: 15, title: "Blood Pressure & Vitals Follow-up", type: "visits" as const, time: "02:00 PM", dot: "bg-[#159D94]" },
              { day: 24, title: "HbA1c Diagnostic Lab Order", type: "labs" as const, time: "08:30 AM", dot: "bg-[#249B76]" },
            ];

            const isSameDay = (d1: Date, d2: Date) =>
              d1.getFullYear() === d2.getFullYear() &&
              d1.getMonth() === d2.getMonth() &&
              d1.getDate() === d2.getDate();

            const selectedEvents = scheduledEvents.filter(
              (ev) =>
                ev.day === selectedDate.getDate() &&
                selectedDate.getMonth() === currentMonthIdx &&
                (calendarFilter === "all" || calendarFilter === ev.type)
            );

            return (
              <div className="bg-[#FFFFFF] border border-[#D8EBE8] rounded-2xl p-5 lg:p-6 shadow-sm space-y-4 hover:border-[#BDE9E2] transition-colors">
                {/* Header with Navigation */}
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-[#075E59] tracking-tight">{monthTitle}</h3>
                    <p className="text-xs text-[#708B88]">Upcoming consultations and scheduled check-ups</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        setViewDate(now);
                        setSelectedDate(now);
                      }}
                      className="bg-[#E1F5F1] hover:bg-[#D7F1EF] text-xs px-2.5 py-1.5 rounded-lg text-[#075E59] font-medium transition-colors cursor-pointer border border-[#BDE9E2]"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1))}
                      aria-label="Previous month"
                      className="bg-[#F4FBFA] hover:bg-[#E1F5F1] p-1.5 rounded-lg text-[#183C3A] transition-colors cursor-pointer border border-[#D8EBE8]"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1))}
                      aria-label="Next month"
                      className="bg-[#F4FBFA] hover:bg-[#E1F5F1] p-1.5 rounded-lg text-[#183C3A] transition-colors cursor-pointer border border-[#D8EBE8]"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Filter Tabs */}
                <div className="flex items-center gap-2 border-b border-[#D8EBE8] pb-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setCalendarFilter("all")}
                    className={`px-3 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                      calendarFilter === "all"
                        ? "bg-[#E1F5F1] text-[#087F79] border border-[#BDE9E2] shadow-sm"
                        : "text-[#708B88] hover:text-[#183C3A] hover:bg-[#F4FBFA]"
                    }`}
                  >
                    All Events (12)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalendarFilter("visits")}
                    className={`px-3 py-1 rounded-full font-medium transition-all cursor-pointer ${
                      calendarFilter === "visits"
                        ? "bg-[#E1F5F1] text-[#087F79] border border-[#BDE9E2] shadow-sm"
                        : "text-[#708B88] hover:text-[#183C3A] hover:bg-[#F4FBFA]"
                    }`}
                  >
                    Doctor Visits (2)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalendarFilter("labs")}
                    className={`px-3 py-1 rounded-full font-medium transition-all cursor-pointer ${
                      calendarFilter === "labs"
                        ? "bg-[#E1F5F1] text-[#087F79] border border-[#BDE9E2] shadow-sm"
                        : "text-[#708B88] hover:text-[#183C3A] hover:bg-[#F4FBFA]"
                    }`}
                  >
                    Lab Tests (1)
                  </button>
                </div>

                {/* Month View Grid */}
                <div className="w-full">
                  {/* Day Labels */}
                  <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-[#708B88] pb-2">
                    <div>Sun</div>
                    <div>Mon</div>
                    <div>Tue</div>
                    <div>Wed</div>
                    <div>Thu</div>
                    <div>Fri</div>
                    <div>Sat</div>
                  </div>

                  {/* Day Cells Matrix */}
                  <div className="grid grid-cols-7 gap-1 text-xs">
                    {calendarCells.map((cell, idx) => {
                      const isCurrentMonth = cell.monthType === "current";
                      const isToday = isSameDay(cell.dateObj, todayObj);
                      const isSelected = isSameDay(cell.dateObj, selectedDate);
                      const evs = isCurrentMonth
                        ? scheduledEvents.filter(
                            (ev) => ev.day === cell.day && (calendarFilter === "all" || calendarFilter === ev.type)
                          )
                        : [];

                      return (
                        <div
                          key={idx}
                          onClick={() => {
                            setSelectedDate(cell.dateObj);
                            if (cell.monthType === "prev") {
                              setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1));
                            } else if (cell.monthType === "next") {
                              setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1));
                            }
                          }}
                          className={`h-10 flex flex-col items-center justify-center rounded-lg transition-all cursor-pointer relative ${
                            isToday
                              ? "bg-[#087F79] text-white font-bold shadow-[0_2px_10px_rgba(8,127,121,0.35)] scale-105 z-10"
                              : isSelected
                              ? "bg-[#E1F5F1] border border-[#087F79] text-[#075E59] font-semibold"
                              : isCurrentMonth
                              ? "text-[#183C3A] hover:bg-[#E1F5F1]"
                              : "text-[#708B88]/40 hover:bg-[#F4FBFA]"
                          }`}
                        >
                          <span className="text-[11px] leading-tight">{cell.day}</span>
                          {isToday && (
                            <span className="text-[7.5px] font-extrabold uppercase tracking-tighter leading-none">
                              TODAY
                            </span>
                          )}
                          {evs.length > 0 && !isToday && (
                            <span className={`w-1.5 h-1.5 rounded-full mt-0.5 ${evs[0].dot}`} />
                          )}
                          {isToday && <span className="w-1 h-1 rounded-full bg-white mt-0.5" />}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Date Event Strip */}
                <div className="mt-3 pt-3 border-t border-[#D8EBE8] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <CalendarIcon className="w-4 h-4 text-[#087F79] shrink-0" />
                    <span className="font-semibold text-[#075E59]">
                      {selectedDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}:
                    </span>
                    <span className="text-[#708B88]">
                      {selectedEvents.length > 0
                        ? `${selectedEvents.map((e) => `${e.title} (${e.time})`).join("; ")}`
                        : "Medication Regimen Active • No consultations scheduled"}
                    </span>
                  </div>
                  {selectedEvents.length > 0 ? (
                    <Link
                      href="/records?tab=visits"
                      className="text-[#087F79] hover:underline font-semibold flex items-center gap-1 shrink-0"
                    >
                      <span>View Details</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  ) : (
                    <Link
                      href="/records?tab=visits"
                      className="text-[#708B88] hover:text-[#087F79] flex items-center gap-1 shrink-0"
                    >
                      <span>+ Schedule consult</span>
                    </Link>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Today's Medication Schedule Card */}
          <div className="bg-[#FFFFFF] border border-[#D8EBE8] rounded-2xl p-5 lg:p-6 shadow-sm space-y-3.5 hover:border-[#BDE9E2] transition-colors">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#075E59] tracking-tight">Today&apos;s Medication Schedule</h3>
                <p className="text-xs text-[#708B88]">Prescriptions synced with your care plan</p>
              </div>
              <Link
                href="/medicines"
                className="border border-[#BDE9E2] bg-[#E1F5F1] hover:bg-[#D7F1EF] text-xs font-semibold text-[#075E59] px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Dose</span>
              </Link>
            </div>

            {/* List of Medications */}
            <div className="space-y-2.5">
              {/* Item 1: Lisinopril */}
              <div className="bg-[#F4FBFA] border border-[#D8EBE8] rounded-xl p-3 flex items-center gap-3 hover:border-[#BDE9E2] transition-colors">
                <div className="w-8 h-8 rounded-lg bg-[#E1F5F1] text-[#249B76] flex items-center justify-center shrink-0 border border-[#249B76]/30">
                  <Check className="w-4 h-4 stroke-[3]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[#075E59] leading-tight">Lisinopril 10mg</p>
                  <p className="text-xs text-[#708B88] mt-0.5">8:00 AM • Taken with breakfast</p>
                </div>
                <span className="bg-[#E1F5F1] text-[#249B76] text-xs font-semibold px-3 py-1 rounded-md border border-[#249B76]/30">
                  Taken
                </span>
              </div>

              {/* Item 2: Metformin */}
              <div className="bg-[#F4FBFA] border border-[#D8EBE8] rounded-xl p-3 flex items-center gap-3 hover:border-[#BDE9E2] transition-colors">
                <div className="w-8 h-8 rounded-lg bg-[#E1F5F1] text-[#087F79] flex items-center justify-center shrink-0 border border-[#BDE9E2]">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[#075E59] leading-tight">Metformin 500mg</p>
                  <p className="text-xs text-[#708B88] mt-0.5">1:30 PM • Due in 45 mins (after lunch)</p>
                </div>
                {medsTaken.metformin ? (
                  <span className="bg-[#E1F5F1] text-[#249B76] text-xs font-semibold px-3 py-1 rounded-md flex items-center gap-1 border border-[#249B76]/30 animate-in fade-in">
                    <Check className="w-3.5 h-3.5" />
                    <span>Taken</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={markMetforminTaken}
                    className="bg-[#087F79] hover:bg-[#075E59] active:scale-[0.98] text-white text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all shadow-sm cursor-pointer"
                  >
                    Mark as Taken
                  </button>
                )}
              </div>

              {/* Item 3: Omega-3 */}
              <div className="bg-[#F4FBFA] border border-[#D8EBE8] rounded-xl p-3 flex items-center gap-3 hover:border-[#BDE9E2] transition-colors">
                <div className="w-8 h-8 rounded-lg bg-[#E1F5F1] text-[#159D94] flex items-center justify-center shrink-0 border border-[#BDE9E2]">
                  <Moon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[#075E59] leading-tight">Omega-3 Fish Oil 1000mg</p>
                  <p className="text-xs text-[#708B88] mt-0.5">9:00 PM • Scheduled at bedtime</p>
                </div>
                <span className="bg-[#EAF8F7] text-[#708B88] border border-[#D8EBE8] text-xs font-semibold px-3 py-1 rounded-md">
                  Pending
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (5 cols): Care Alerts & Security/Privacy Footer */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[#FFFFFF] border border-[#D8EBE8] rounded-2xl p-5 lg:p-6 shadow-sm space-y-4 hover:border-[#BDE9E2] transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#FEF3E2] border border-[#E8A84A]/30 text-[#E8A84A] flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </div>
                <h3 className="text-lg font-bold text-[#075E59] tracking-tight">Care Alerts</h3>
              </div>
              <span className="bg-[#FEF3E2] text-[#E8A84A] border border-[#E8A84A]/30 text-xs font-bold px-2.5 py-0.5 rounded-full">
                2 Actions Pending
              </span>
            </div>

            {/* Alert 1: Refill Required */}
            <div className="bg-[#FDECEE]/40 border border-[#E36B70]/20 rounded-xl p-4 space-y-2 hover:border-[#E36B70]/40 transition-colors">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#E36B70] font-bold tracking-wider flex items-center gap-1.5 uppercase text-[11px]">
                  <span className="w-2 h-2 rounded-full bg-[#E36B70] animate-pulse" />
                  REFILL REQUIRED
                </span>
                <span className="text-[#708B88] font-medium">4 doses remaining</span>
              </div>
              <div>
                <p className="text-base font-bold text-[#183C3A] leading-tight">Atorvastatin 20mg</p>
                <p className="text-xs text-[#708B88] mt-1 leading-relaxed">
                  Local Partner Pharmacy • Ready for automatic refill authorization.
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#E36B70]/15">
                <span className="text-xs font-bold text-[#183C3A]">Co-pay: $12.40</span>
                {refillRequested ? (
                  <span className="text-xs font-bold text-[#249B76] flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>Requested</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRefillRequested(true)}
                    className="bg-[#E36B70] hover:bg-[#d6575c] active:scale-[0.98] text-white text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all cursor-pointer shadow-sm"
                  >
                    Request Refill
                  </button>
                )}
              </div>
            </div>

            {/* Alert 2: Routine Screening Due */}
            <div className="bg-[#F4FBFA] border border-[#D8EBE8] rounded-xl p-4 space-y-2 hover:border-[#BDE9E2] transition-colors">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#087F79] font-bold tracking-wider flex items-center gap-1.5 uppercase text-[11px]">
                  <span className="w-2 h-2 rounded-full bg-[#087F79]" />
                  ROUTINE SCREENING DUE
                </span>
                <span className="text-[#708B88] font-medium">Annual</span>
              </div>
              <div>
                <p className="text-base font-bold text-[#075E59] leading-tight">Annual HbA1c Lab Panel</p>
                <p className="text-xs text-[#708B88] mt-1 leading-relaxed">
                  Recommended annual screening. Clinical lab order is active and ready to schedule.
                </p>
              </div>
              <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#D8EBE8]">
                <button
                  type="button"
                  className="text-xs text-[#708B88] hover:text-[#075E59] font-medium transition-colors cursor-pointer"
                >
                  Remind Later
                </button>
                {testScheduled ? (
                  <span className="text-xs font-bold text-[#087F79] flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>Scheduled</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTestScheduled(true)}
                    className="bg-[#E1F5F1] hover:bg-[#D7F1EF] active:scale-[0.98] border border-[#BDE9E2] text-[#075E59] text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all cursor-pointer"
                  >
                    Schedule Test
                  </button>
                )}
              </div>
            </div>

            {/* Alert 3: Hydration Streak */}
            <div className="bg-[#F4FBFA] border border-[#D8EBE8] rounded-xl p-3 flex items-center gap-3 hover:border-[#BDE9E2] transition-colors">
              <div className="w-8 h-8 rounded-lg bg-[#E1F5F1] text-[#249B76] flex items-center justify-center shrink-0 border border-[#249B76]/30">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-[#075E59]">Hydration Streak</p>
                <p className="text-[11px] text-[#708B88]">5 consecutive days meeting 2.0L goal</p>
              </div>
              <span className="text-xs font-bold text-[#249B76]">Great pace</span>
            </div>
          </div>

          {/* Security & HIPAA Footer */}
          <div className="flex items-center justify-between text-xs text-[#708B88] px-2 pt-1 font-medium">
            <div className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#708B88]" />
              <span>Encrypted &amp; HIPAA Compliant</span>
            </div>
            <Link href="/privacy" className="hover:text-[#087F79] underline underline-offset-2 transition-colors">
              Privacy Policy
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
