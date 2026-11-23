"use client";

import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FilePenLine,
  FileText,
  Filter,
  Globe,
  Info,
  Languages,
  Loader2,
  MessageSquare,
  Pencil,
  Pill,
  Plus,
  RefreshCw,
  ScanText,
  Search,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
  Volume2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AskAbout } from "@/components/AskAbout";
import { DosePictogram } from "@/components/ui/Medical";
import { Banner } from "@/components/ui/Trust";
import { api } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { readPage } from "@/lib/voice";
import { uploadDoc } from "@/components/ImageCheck";

const rs = (n?: number | null) => (n == null ? "—" : `₹${n.toFixed(2)}`);

type Dose = {
  medication_id: string;
  name: string;
  slot: string;
  time: string | null;
  timing: string | null;
  frequency: any;
  status: "taken" | "skipped" | null;
  days_left: number | null;
};

type DosesData = {
  items: Dose[];
  progress: { done: number; total: number };
};

type Warning = {
  kind: "allergy" | "interaction";
  level: "high" | "medium";
  allergy?: string;
  with?: string;
  severity?: string;
  generics: string[];
};

const FILTER_TABS = ["All", "Morning", "Afternoon", "Evening", "Bedtime", "As Needed"] as const;
type FilterTab = (typeof FILTER_TABS)[number];

const SLOTS = ["morning", "afternoon", "evening", "bedtime"] as const;
const TIMINGS = [
  { id: "after_food", label: "After Meals" },
  { id: "before_food", label: "Before Meals" },
  { id: "with_food", label: "With Food" },
  { id: "any", label: "Any Time" },
] as const;

export default function MedicinesPage() {
  const { t, lang } = useI18n();
  const router = useRouter();

  // Data states
  const [mine, setMine] = useState<any[] | null>(null);
  const [doses, setDoses] = useState<DosesData | null>(null);
  const [rx, setRx] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & Filter
  const [cabinetSearch, setCabinetSearch] = useState("");
  const [activeTab, setActiveTab] = useState<FilterTab>("All");
  const [globalResults, setGlobalResults] = useState<any[] | null>(null);
  const [searchingGlobal, setSearchingGlobal] = useState(false);
  const [draggingRx, setDraggingRx] = useState(false);

  // Modal / Form state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [dosage, setDosage] = useState("");
  const [medType, setMedType] = useState("Tablet");
  const [slots, setSlots] = useState<Set<string>>(new Set(["morning"]));
  const [timing, setTiming] = useState<string>("after_food");
  const [days, setDays] = useState("");
  const [instructions, setInstructions] = useState("");
  const [savingMed, setSavingMed] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<{ name: string; items: Warning[] } | null>(null);

  // Upload state
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sample card toggle
  const [showSampleCard, setShowSampleCard] = useState(false);

  // WhatsApp Reminders toggle
  const [whatsappReminders, setWhatsappReminders] = useState(true);

  // Delete state
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Load Data
  const loadMine = async () => {
    try {
      const data = await api<any[]>("/me/medications");
      setMine(data);
    } catch {
      setMine([]);
    }
  };

  const loadDoses = async () => {
    try {
      const data = await api<DosesData>("/me/doses");
      setDoses(data);
    } catch {
      setDoses({ items: [], progress: { done: 0, total: 0 } });
    }
  };

  const loadRx = async () => {
    try {
      const data = await api<any[]>("/prescriptions");
      setRx(data);
    } catch {
      setRx([]);
    }
  };

  const refreshAll = () => {
    setLoading(true);
    Promise.all([loadMine(), loadDoses(), loadRx()]).finally(() => setLoading(false));
  };

  useEffect(() => {
    refreshAll();
    const handleDataChanged = () => {
      loadMine();
      loadDoses();
    };
    window.addEventListener("sushrut:data-changed", handleDataChanged);
    return () => window.removeEventListener("sushrut:data-changed", handleDataChanged);
  }, []);

  // Global medicine search
  useEffect(() => {
    if (cabinetSearch.trim().length < 2) {
      setGlobalResults(null);
      setSearchingGlobal(false);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingGlobal(true);
      try {
        const res = await api<any>(`/medicines/search?q=${encodeURIComponent(cabinetSearch.trim())}`);
        setGlobalResults(res.results || []);
      } catch {
        setGlobalResults([]);
      } finally {
        setSearchingGlobal(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [cabinetSearch]);

  // Mark Dose Taken / Skipped
  async function markDose(item: Dose, status: "taken" | "skipped") {
    const next = item.status === status ? "clear" : status;
    setDoses((cur) =>
      cur
        ? {
            ...cur,
            items: cur.items.map((i) =>
              i.medication_id === item.medication_id && i.slot === item.slot ? { ...i, status: next === "clear" ? null : next } : i
            ),
            progress: {
              ...cur.progress,
              done: next === "taken" ? cur.progress.done + 1 : item.status === "taken" ? Math.max(0, cur.progress.done - 1) : cur.progress.done,
            },
          }
        : null
    );
    try {
      await api("/me/doses", {
        method: "POST",
        body: JSON.stringify({ medication_id: item.medication_id, slot: item.slot, status: next }),
      });
      window.dispatchEvent(new Event("sushrut:data-changed"));
    } catch {
      loadDoses();
    }
  }

  // Delete Medicine
  async function handleDeleteMedicine(id: string, medName: string) {
    if (!confirm(`Are you sure you want to remove "${medName}" from your active medications?`)) return;
    setDeletingId(id);
    try {
      await api(`/me/medications/${id}`, { method: "DELETE" });
      window.dispatchEvent(new Event("sushrut:data-changed"));
      loadMine();
    } catch (e: any) {
      alert(`Could not delete medicine: ${e.message}`);
    } finally {
      setDeletingId(null);
    }
  }

  // Handle Prescription Upload
  async function handleRxUpload(file: File) {
    setUploading(true);
    setUploadError(null);
    setUploadStatus("Uploading & scanning prescription with AI...");
    try {
      const doc = await uploadDoc(file, "prescription");
      setUploadStatus("Reading medicines & dosages...");
      router.push(`/medicines/rx?doc=${doc.id}`);
    } catch (e: any) {
      setUploadError(e.message || "Failed to upload prescription. Please try again.");
      setUploading(false);
      setUploadStatus(null);
    }
  }

  // Save Medicine Form
  const toggleSlot = (s: string) =>
    setSlots((cur) => {
      const n = new Set(cur);
      n.has(s) ? n.delete(s) : n.add(s);
      return n;
    });

  async function handleSaveMedicine(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingMed(true);
    setAddError(null);
    const today = new Date();
    const n = parseInt(days, 10);
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const end = n > 0 ? new Date(today.getFullYear(), today.getMonth(), today.getDate() + n - 1) : null;

    const frequency = slots.size
      ? {
          morning: +slots.has("morning"),
          afternoon: +slots.has("afternoon"),
          evening: +slots.has("evening"),
          bedtime: +slots.has("bedtime"),
          night: +slots.has("evening") || +slots.has("bedtime"),
          per_day: slots.size,
        }
      : { per_day: null, label: "only when needed" };

    const fullName = dosage.trim() ? `${name.trim()} ${dosage.trim()}` : name.trim();

    try {
      const res = await api<{ warnings?: Warning[] }>("/me/medications", {
        method: "POST",
        body: JSON.stringify({
          name: fullName,
          frequency,
          timing: timing === "any" ? null : timing,
          start_date: iso(today),
          end_date: end ? iso(end) : null,
          instructions: instructions.trim() || undefined,
        }),
      });

      if (res.warnings && res.warnings.length > 0) {
        setWarnings({ name: fullName, items: res.warnings });
      } else {
        setWarnings(null);
      }

      setName("");
      setDosage("");
      setDays("");
      setInstructions("");
      setSlots(new Set(["morning"]));
      setAddModalOpen(false);
      window.dispatchEvent(new Event("sushrut:data-changed"));
      loadMine();
    } catch (err: any) {
      setAddError(err.message || "Could not save medication.");
    } finally {
      setSavingMed(false);
    }
  }

  // Quick preset helper
  const openWithSlot = (slotKey: string) => {
    setSlots(new Set([slotKey]));
    setAddError(null);
    setAddModalOpen(true);
  };

  // Populate Demo Regimen
  async function populateDemoRegimen() {
    const demoMeds = [
      {
        name: "Metformin 500mg SR",
        frequency: { morning: 1, afternoon: 0, evening: 1, bedtime: 0, per_day: 2 },
        timing: "after_food",
        instructions: "Take with water after breakfast and dinner",
      },
      {
        name: "Atorvastatin 20mg",
        frequency: { morning: 0, afternoon: 0, evening: 0, bedtime: 1, per_day: 1 },
        timing: "after_food",
        instructions: "Take at bedtime",
      },
      {
        name: "Pantoprazole 40mg",
        frequency: { morning: 1, afternoon: 0, evening: 0, bedtime: 0, per_day: 1 },
        timing: "before_food",
        instructions: "Take 30 mins before morning breakfast",
      },
    ];

    try {
      for (const med of demoMeds) {
        await api("/me/medications", { method: "POST", body: JSON.stringify(med) }).catch(() => {});
      }
      window.dispatchEvent(new Event("sushrut:data-changed"));
      refreshAll();
    } catch {
      // fallback
    }
  }

  // Filter Active Medicines
  const activeMeds = (mine ?? []).filter((m) => m.status === "active");

  const filteredMeds = activeMeds.filter((m) => {
    if (cabinetSearch.trim()) {
      const qLower = cabinetSearch.toLowerCase();
      const matchName = m.name?.toLowerCase().includes(qLower);
      if (!matchName) return false;
    }
    if (activeTab === "All") return true;
    if (activeTab === "Morning") return !!m.frequency?.morning;
    if (activeTab === "Afternoon") return !!m.frequency?.afternoon;
    if (activeTab === "Evening") return !!m.frequency?.evening || !!m.frequency?.night;
    if (activeTab === "Bedtime") return !!m.frequency?.bedtime || !!m.frequency?.night;
    if (activeTab === "As Needed") {
      return (
        !m.frequency?.morning &&
        !m.frequency?.afternoon &&
        !m.frequency?.night &&
        !m.frequency?.evening &&
        !m.frequency?.bedtime
      );
    }
    return true;
  });

  // Calculate Metrics
  const totalDosesToday = doses?.progress?.total ?? 0;
  const doneDosesToday = doses?.progress?.done ?? 0;
  const activeCount = activeMeds.length;

  // Format today's date
  const todayFormatted = `Today • ${new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  })}`;

  // Time Slot mapping for today's schedule
  const todayItems = doses?.items ?? [];
  const morningDoses = todayItems.filter((i) => i.slot === "morning");
  const afternoonDoses = todayItems.filter((i) => i.slot === "afternoon");
  const eveningDoses = todayItems.filter((i) => i.slot === "evening" || (i.slot === "night" && !todayItems.some((x) => x.slot === "evening")));
  const bedtimeDoses = todayItems.filter((i) => i.slot === "bedtime" || (i.slot === "night" && todayItems.some((x) => x.slot === "evening")));

  const allCaughtUp = totalDosesToday === 0 || doneDosesToday >= totalDosesToday;

  return (
    <div className="w-full max-w-[1440px] mx-auto px-1 sm:px-2 space-y-3.5 text-[#143B33]">
      {/* Hidden file inputs for Prescription upload */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleRxUpload(f);
          e.target.value = "";
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleRxUpload(f);
          e.target.value = "";
        }}
      />

      {/* ---------------- 1. Streamlined Header (Breadcrumbs, Title & Subtitle) ---------------- */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-[#CCE6DC]/60">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] mb-0.5">
            <Link href="/records" className="text-[#557B74] hover:text-[#143B33] transition">
              Health Records
            </Link>
            <span className="text-[#CCE6DC]">/</span>
            <span className="text-[#143B33] font-medium">Medicines &amp; Prescriptions</span>
            <span className="ml-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D4F3E5] border border-[#BDE8D5] text-[9px] font-bold text-[#184E44] uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-[#204E45]"></span>
              ACTIVE HORIZON
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-normal text-[#143B33] font-serif tracking-tight leading-none">
            My Medicines <span className="font-serif italic font-light">&amp;</span> Prescriptions
          </h1>
          <p className="text-[11px] text-[#557B74] mt-0.5 font-normal">
            Keep your daily treatments on track, log new prescriptions, and never miss a scheduled dose through apothecary precision.
          </p>
        </div>
        <button
          type="button"
          onClick={() => readPage(lang)}
          className="self-start sm:self-center inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white hover:bg-[#F2FAF6] border border-[#CCE6DC] text-xs font-medium text-[#143B33] transition shadow-2xs cursor-pointer shrink-0"
        >
          <Volume2 className="h-3 w-3 text-[#204E45]" />
          <span>Read this page</span>
        </button>
      </div>

      {/* Upload feedback / notifications */}
      {uploadStatus && (
        <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#EAF8F1] border border-[#CCE6DC] text-[#143B33] text-xs shadow-2xs">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#204E45]" />
          <span className="font-medium">{uploadStatus}</span>
        </div>
      )}
      {uploadError && (
        <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#FDE2DF] border border-[#F8B8B1] text-[#C23C37] text-xs shadow-2xs">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-3.5 w-3.5 text-[#C23C37] shrink-0" />
            <span>{uploadError}</span>
          </div>
          <button type="button" onClick={() => setUploadError(null)} className="p-1 hover:text-[#143B33]">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Drug safety warning banner after adding medicine */}
      {warnings && warnings.items.length > 0 && (
        <div className="space-y-1.5">
          {warnings.items.map((w, i) => (
            <Banner
              key={i}
              tone={w.level === "high" ? "danger" : "warning"}
              title={
                w.kind === "allergy"
                  ? fill(t.addMedAllergy, { name: warnings.name, allergy: w.allergy ?? "" })
                  : fill(t.addMedInteraction, {
                      name: warnings.name,
                      other: w.with ?? "",
                      severity: w.severity ?? "",
                    })
              }
            >
              <p>{t.addMedTalk}</p>
              <p className="text-xs text-muted">
                {w.generics.join(" + ")}
                {w.kind === "interaction" ? " · DDInter Interaction Database" : ""}
              </p>
            </Banner>
          ))}
        </div>
      )}

      {/* ---------------- 2. Main 2-Column Responsive Layout ---------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-start">
        {/* ================= LEFT COLUMN (Col span 7 on LG, 8 on XL) ================= */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-3.5">
          {/* ----- CARD 1: AI Vision Prescription Scanner ----- */}
          <div className="interactive-card rounded-[22px] bg-white border border-[#CEE6DC] p-4 sm:p-5 shadow-[0_4px_20px_rgba(20,55,50,0.03)] space-y-3">
            {/* Top row: Icon, Title, Subtitle, Auto-Fill badge */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#E6F7F0] border border-[#CDEEE1] flex items-center justify-center text-[#1E4E45] shrink-0">
                  <ScanText className="h-4.5 w-4.5 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-[#143B33] font-serif tracking-tight leading-snug">
                    AI Vision Prescription Scanner
                  </h2>
                  <p className="text-[10px] sm:text-[11px] text-[#527770] font-medium truncate">
                    Neural OCR Engine v4.0 <span className="mx-1 text-[#A5C8BE]">•</span> Realtime Posology Extraction
                  </p>
                </div>
              </div>
              <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D4F3E5] border border-[#BDE8D5] text-[11px] font-semibold text-[#184E44]">
                <Sparkles className="h-3 w-3 text-[#24826B]" />
                Instant Auto-Fill
              </span>
            </div>

            {/* Description */}
            <p className="text-[11px] sm:text-xs text-[#4F736C] leading-snug">
              Snap a picture of your physical doctor slip or upload a medical PDF. SushrutAI decodes physician
              handwriting, extracts medicines and dosages, schedules doses, and checks allergy safety in seconds.
            </p>

            {/* Refined Drag & Drop upload zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDraggingRx(true);
              }}
              onDragLeave={() => setDraggingRx(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDraggingRx(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleRxUpload(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-xl border border-dashed ${
                draggingRx ? "border-[#234E45] bg-[#DCF5E9]" : "border-[#B8DFCE] hover:border-[#234E45]/50 bg-[#EAF8F1]"
              } p-4 sm:p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-all group`}
            >
              <div className="w-10 h-10 rounded-full bg-white shadow-2xs border border-[#CCE8DC] flex items-center justify-center text-[#204E45] mb-2 group-hover:scale-105 transition-transform">
                <UploadCloud className="h-4.5 w-4.5 stroke-[2]" />
              </div>
              <p className="text-xs sm:text-sm font-bold text-[#143B33]">
                {draggingRx ? "Release to scan prescription..." : "Drag & drop prescription slip or PDF"}
              </p>
              <p className="text-[11px] text-[#527770] mt-0.5 max-w-md">
                Upload a prescription image or multi-page hospital summary for automated extraction
              </p>
              
              {/* Clean replaced supporting message (strictly without cursive mentions) */}
              <div className="mt-2.5 flex flex-col items-center gap-0.5 text-center">
                <p className="text-[11px] font-semibold text-[#2E6B5E]">
                  Accepted formats: JPG, JPEG, PNG and PDF
                </p>
                <p className="text-[10px] text-[#6C9189]">
                  Upload a clear prescription image for better text extraction.
                </p>
              </div>
            </div>

            {/* Horizontally aligned action buttons on tablet/desktop, stacked on mobile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
              <button
                type="button"
                disabled={uploading}
                onClick={() => cameraInputRef.current?.click()}
                className="h-9 sm:h-10 inline-flex items-center justify-center gap-2 px-3 rounded-xl bg-[#234E45] hover:bg-[#1A3D36] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] text-white font-bold text-xs tracking-wide shadow-2xs transition-all duration-200 cursor-pointer disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5 stroke-[2.2]" />
                <span>Camera Scan</span>
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="h-9 sm:h-10 inline-flex items-center justify-center gap-2 px-3 rounded-xl bg-[#CCEFE0] hover:bg-[#BEE8D5] hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] text-[#1E4E45] font-bold text-xs tracking-wide transition-all duration-200 cursor-pointer disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Slip or PDF</span>
              </button>
            </div>

            {/* Clean feature badges (cursive recognition completely removed) */}
            <div className="pt-2.5 border-t border-[#E4F3EC] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#3D645D]">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#24826B] shrink-0" />
                <span className="font-medium">Drug-Drug Interaction Safeguard</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Languages className="h-3.5 w-3.5 text-[#24826B] shrink-0" />
                <span className="font-medium">Hindi, Bengali &amp; 12+ Regional Scripts</span>
              </div>
            </div>
          </div>

          {/* ----- CARD 2: Active Medication Cabinet ----- */}
          <div className="rounded-[22px] bg-white border border-[#CEE6DC] p-4 sm:p-5 shadow-[0_4px_20px_rgba(20,55,50,0.03)] space-y-3">
            {/* Header: Title, Active Badge, Sample Card link */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-[#143B33] font-serif tracking-tight">
                  Active Medication Cabinet
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[#D4F3E5] border border-[#BDE8D5] text-[10px] font-semibold text-[#184E44]">
                  {activeCount} Active
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowSampleCard(!showSampleCard)}
                className="inline-flex items-center gap-1 text-[11px] text-[#204E45] hover:text-[#143B33] font-medium transition cursor-pointer"
              >
                {showSampleCard ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                <span>{showSampleCard ? "Hide sample" : "View sample card"}</span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6C9189]" />
              <input
                type="text"
                value={cabinetSearch}
                onChange={(e) => setCabinetSearch(e.target.value)}
                placeholder="Search e.g. Paracetamol, Metformin, Vitamin D3..."
                className="w-full bg-[#F2FAF6] border border-[#CCE8DC] rounded-xl pl-9 pr-11 py-1.5 text-xs text-[#143B33] placeholder-[#6C9189] focus:outline-none focus:border-[#204E45] focus:bg-white transition"
              />
              {cabinetSearch ? (
                <button
                  type="button"
                  onClick={() => setCabinetSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6C9189] hover:text-[#143B33]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] font-mono font-semibold text-[#6C9189] bg-[#DCF2E7] px-1 py-0.5 rounded border border-[#C0E7D6]">
                  ⌘F
                </kbd>
              )}
            </div>

            {/* Filter Tabs */}
            <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 py-0.5">
              {FILTER_TABS.map((tab) => {
                const count =
                  tab === "All"
                    ? activeMeds.length
                    : tab === "Morning"
                    ? activeMeds.filter((m) => !!m.frequency?.morning).length
                    : tab === "Afternoon"
                    ? activeMeds.filter((m) => !!m.frequency?.afternoon).length
                    : tab === "Evening"
                    ? activeMeds.filter((m) => !!m.frequency?.evening || !!m.frequency?.night).length
                    : tab === "Bedtime"
                    ? activeMeds.filter((m) => !!m.frequency?.bedtime || !!m.frequency?.night).length
                    : activeMeds.filter(
                        (m) =>
                          !m.frequency?.morning &&
                          !m.frequency?.afternoon &&
                          !m.frequency?.night &&
                          !m.frequency?.evening &&
                          !m.frequency?.bedtime
                      ).length;

                const isSelected = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition cursor-pointer ${
                      isSelected
                        ? "bg-[#234E45] text-white shadow-2xs"
                        : "bg-[#DCF5E9] hover:bg-[#CEEFE0] text-[#1E4E45] border border-[#C8EBDB]"
                    }`}
                  >
                    {tab} ({count})
                  </button>
                );
              })}
            </div>

            {/* Sample card preview if toggled */}
            {showSampleCard && (
              <div className="rounded-xl border border-[#CCE8DC] bg-[#EAF8F1] p-3 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#143B33] text-xs">Metformin 500mg SR (Sample)</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#D4F3E5] text-[#184E44] border border-[#BDE8D5] font-semibold text-[9px]">
                    Jan Aushadhi Generic
                  </span>
                </div>
                <p className="text-[11px] text-[#527770]">Take 1 tablet after food (Morning &amp; Evening). Used for blood sugar control.</p>
                <div className="flex items-center justify-between text-[10px] text-[#557B74] pt-1 border-t border-[#CCE8DC]">
                  <span>Avg Price: ₹18.00 / strip</span>
                  <span className="text-[#204E45] font-semibold">Save up to 60% with Generic</span>
                </div>
              </div>
            )}

            {/* Global database search results */}
            {globalResults && (
              <div className="rounded-xl border border-[#CCE8DC] bg-white p-2.5 space-y-1.5 shadow-2xs">
                <div className="flex items-center justify-between text-[11px] text-[#527770] pb-1 border-b border-[#E4F3EC]">
                  <span>Database Search Results</span>
                  {searchingGlobal && <Loader2 className="h-3 w-3 animate-spin text-[#204E45]" />}
                </div>
                {globalResults.length === 0 ? (
                  <p className="text-[11px] text-[#527770] p-1.5 text-center">No medicines match &quot;{cabinetSearch}&quot;.</p>
                ) : (
                  <ul className="space-y-1 max-h-48 overflow-y-auto pr-1">
                    {globalResults.slice(0, 4).map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between p-1.5 rounded-lg bg-[#F2FAF6] hover:bg-[#EAF8F1] border border-[#CCE8DC] text-xs transition"
                      >
                        <Link href={`/medicines/${item.id}`} className="flex-1 min-w-0 pr-2">
                          <span className="font-semibold text-[#143B33] block truncate text-xs">{item.name}</span>
                          <span className="text-[#557B74] text-[10px]">
                            {item.form} {item.release_type !== "IR" ? `· ${item.release_type}` : ""}{" "}
                            {item.is_janaushadhi && <span className="text-[#204E45] font-semibold">• Jan Aushadhi</span>}
                          </span>
                        </Link>
                        <div className="text-right shrink-0">
                          <span className="font-mono text-[#204E45] font-bold text-xs block">{rs(item.price?.per_unit_inr)}</span>
                          <span className="text-[9px] text-[#557B74]">per unit</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* List of active medicines or Google Stitch Empty State */}
            {mine === null || loading ? (
              <div className="space-y-2 py-2">
                <div className="h-12 rounded-xl bg-[#EAF8F1] animate-pulse" />
                <div className="h-12 rounded-xl bg-[#EAF8F1] animate-pulse" />
              </div>
            ) : filteredMeds.length > 0 ? (
              <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {filteredMeds.map((m) => (
                  <li
                    key={m.id}
                    className="rounded-xl border border-[#CCE8DC] bg-white p-2.5 space-y-1.5 hover:border-[#204E45]/40 transition shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-[#143B33] text-xs tracking-tight">{m.name}</p>
                        <p className="text-[10px] text-[#557B74]">
                          {m.timing === "before_food"
                            ? "Before meals"
                            : m.timing === "after_food"
                            ? "After meals"
                            : m.timing === "with_food"
                            ? "With meals"
                            : "Any time"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <AskAbout compact refId={`med:${m.id}`} label={m.name} />
                        <button
                          type="button"
                          disabled={deletingId === m.id}
                          onClick={() => handleDeleteMedicine(m.id, m.name)}
                          className="p-1 rounded-lg text-[#6C9189] hover:text-[#C23C37] hover:bg-[#FDE2DF] transition cursor-pointer"
                          title="Remove medicine"
                        >
                          {deletingId === m.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C23C37]" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <DosePictogram frequency={m.frequency} timing={m.timing} />
                  </li>
                ))}
              </ul>
            ) : (
              /* Google Stitch Pill / Keyboard Drawer Empty State (compact) */
              <div className="py-4 flex flex-col items-center justify-center text-center space-y-2">
                {/* Stylized keyboard/dock capsule */}
                <div className="flex items-center justify-center gap-1.5 p-1.5 rounded-xl bg-[#F0FAF5] border border-[#CCE8DC] shadow-2xs">
                  <div className="w-6 h-6 rounded-md bg-white border border-[#CCE8DC] flex items-center justify-center text-[#557B74] text-[10px] font-bold">
                    +
                  </div>
                  <div className="w-6 h-6 rounded-md bg-white border border-[#CCE8DC] flex items-center justify-center text-[#143B33] text-[10px] font-bold">
                    M
                  </div>
                  <div className="px-2.5 py-0.5 rounded-full bg-[#234E45] text-white text-[10px] font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#78BCA9]" />
                    <span>Active</span>
                  </div>
                  <div className="w-6 h-6 rounded-md bg-white border border-[#CCE8DC] flex items-center justify-center text-[#143B33] text-[10px] font-bold">
                    N
                  </div>
                </div>

                <div className="max-w-xs space-y-0.5">
                  <p className="text-xs font-bold text-[#143B33]">No active medications in your cabinet</p>
                  <p className="text-[10px] text-[#557B74] leading-tight">
                    Snap a prescription or add a medicine manually to start tracking.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={populateDemoRegimen}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#DCF5E9] hover:bg-[#CEEFE0] border border-[#BEE7D4] text-[11px] font-bold text-[#184E44] transition cursor-pointer shadow-2xs"
                >
                  <Plus className="h-3 w-3 text-[#24826B]" />
                  <span>Populate Demo Regimen</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ================= RIGHT COLUMN (Col span 5 on LG, 4 on XL) ================= */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-3.5">
          {/* ----- CARD 3: Add Medicine Manually ----- */}
          <div className="interactive-card rounded-[22px] bg-white border border-[#CEE6DC] p-4 sm:p-5 shadow-[0_4px_20px_rgba(20,55,50,0.03)] space-y-3">
            {/* Top row: Icon & QUICK ENTRY badge */}
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-[#E6F7F0] border border-[#CDEEE1] flex items-center justify-center text-[#1E4E45] shrink-0">
                <FilePenLine className="h-4.5 w-4.5 stroke-[2.2]" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-[#D4F3E5] border border-[#BDE8D5] text-[9px] font-bold tracking-wider uppercase text-[#184E44]">
                QUICK ENTRY
              </span>
            </div>

            {/* Title & Description */}
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#143B33] font-serif tracking-tight leading-snug">
                Add Medicine Manually
              </h3>
              <p className="text-[11px] sm:text-xs text-[#4F736C] leading-snug mt-0.5">
                Prefer manual entry? Add medicines with dosage, schedules, and custom reminders.
              </p>
            </div>

            {/* Preset timing slots section */}
            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center justify-between text-[9px] font-bold tracking-wider text-[#688D85] uppercase">
                <span>STANDARD INTAKE SLOTS</span>
                <span>4 PRESET BANDS</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => openWithSlot("morning")}
                  className="p-2 rounded-xl bg-[#DCF5E9] hover:bg-[#CEEFE0] border border-[#CDEEE0] hover:border-[#78BCA9] text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xs active:scale-95 cursor-pointer"
                >
                  <span className="text-xs font-bold text-[#143B33] block leading-tight">08:00 AM</span>
                  <span className="text-[10px] font-medium text-[#2E6B5E] block leading-tight">Morning Slot</span>
                </button>
                <button
                  type="button"
                  onClick={() => openWithSlot("afternoon")}
                  className="p-2 rounded-xl bg-[#DCF5E9] hover:bg-[#CEEFE0] border border-[#CDEEE0] hover:border-[#78BCA9] text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xs active:scale-95 cursor-pointer"
                >
                  <span className="text-xs font-bold text-[#143B33] block leading-tight">01:00 PM</span>
                  <span className="text-[10px] font-medium text-[#2E6B5E] block leading-tight">Afternoon</span>
                </button>
                <button
                  type="button"
                  onClick={() => openWithSlot("evening")}
                  className="p-2 rounded-xl bg-[#DCF5E9] hover:bg-[#CEEFE0] border border-[#CDEEE0] hover:border-[#78BCA9] text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xs active:scale-95 cursor-pointer"
                >
                  <span className="text-xs font-bold text-[#143B33] block leading-tight">06:30 PM</span>
                  <span className="text-[10px] font-medium text-[#2E6B5E] block leading-tight">Evening Post</span>
                </button>
                <button
                  type="button"
                  onClick={() => openWithSlot("bedtime")}
                  className="p-2 rounded-xl bg-[#DCF5E9] hover:bg-[#CEEFE0] border border-[#CDEEE0] hover:border-[#78BCA9] text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xs active:scale-95 cursor-pointer"
                >
                  <span className="text-xs font-bold text-[#143B33] block leading-tight">10:00 PM</span>
                  <span className="text-[10px] font-medium text-[#2E6B5E] block leading-tight">Night Rest</span>
                </button>
              </div>
            </div>

            {/* WhatsApp Reminders Row */}
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#F0FAF5] border border-[#D9EFE4]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#184E44]">
                <MessageSquare className="h-4 w-4 text-[#25D366]" />
                <span className="text-[11px]">WhatsApp Reminders</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={whatsappReminders}
                onClick={() => setWhatsappReminders(!whatsappReminders)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  whatsappReminders ? "bg-[#234E45]" : "bg-[#CCE6DC]"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    whatsappReminders ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {/* + Add Medicine Manually Full-Width Button */}
            <button
              type="button"
              onClick={() => {
                setAddModalOpen(true);
                setAddError(null);
              }}
              className="w-full h-9 sm:h-10 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#234E45] hover:bg-[#1A3D36] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] text-white font-bold text-xs tracking-wide shadow-2xs transition-all duration-200 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>+ Add Medicine Manually</span>
            </button>
          </div>

          {/* ----- CARD 4: Today's Medication Schedule ----- */}
          <div className="interactive-card rounded-[22px] bg-white border border-[#CEE6DC] p-4 sm:p-5 shadow-[0_4px_20px_rgba(20,55,50,0.03)] space-y-3">
            {/* Header: Title and Completed Badge */}
            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-bold text-[#143B33] font-serif tracking-tight">
                Today&apos;s Medication Schedule
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D4F3E5] border border-[#BDE8D5] text-[10px] font-semibold text-[#184E44]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#204E45]"></span>
                {doneDosesToday} / {totalDosesToday} completed
              </span>
            </div>

            {/* Date subtitle */}
            <div className="flex items-center gap-1.5 text-[11px] text-[#527770] font-medium">
              <Calendar className="h-3 w-3 text-[#24826B]" />
              <span>{todayFormatted}</span>
            </div>

            {/* 4 Time Slots Grid */}
            <div className="grid grid-cols-4 gap-1.5 text-center">
              <div className="rounded-lg bg-[#DCF5E9] border border-[#CDEEE0] p-1.5 space-y-0.5">
                <span className="text-[8px] font-bold text-[#476E67] uppercase tracking-wider block">MORN</span>
                <span className="text-[10px] font-mono font-bold text-[#143B33] block">08:00</span>
                <span className={`text-[9px] block ${morningDoses.length ? "text-[#184E44] font-bold" : "text-[#587D75]"}`}>
                  {morningDoses.length ? `${morningDoses.length}d` : "Empty"}
                </span>
              </div>
              <div className="rounded-lg bg-[#DCF5E9] border border-[#CDEEE0] p-1.5 space-y-0.5">
                <span className="text-[8px] font-bold text-[#476E67] uppercase tracking-wider block">NOON</span>
                <span className="text-[10px] font-mono font-bold text-[#143B33] block">13:00</span>
                <span className={`text-[9px] block ${afternoonDoses.length ? "text-[#184E44] font-bold" : "text-[#587D75]"}`}>
                  {afternoonDoses.length ? `${afternoonDoses.length}d` : "Empty"}
                </span>
              </div>
              <div className="rounded-lg bg-[#DCF5E9] border border-[#CDEEE0] p-1.5 space-y-0.5">
                <span className="text-[8px] font-bold text-[#476E67] uppercase tracking-wider block">EVE</span>
                <span className="text-[10px] font-mono font-bold text-[#143B33] block">18:30</span>
                <span className={`text-[9px] block ${eveningDoses.length ? "text-[#184E44] font-bold" : "text-[#587D75]"}`}>
                  {eveningDoses.length ? `${eveningDoses.length}d` : "Empty"}
                </span>
              </div>
              <div className="rounded-lg bg-[#DCF5E9] border border-[#CDEEE0] p-1.5 space-y-0.5">
                <span className="text-[8px] font-bold text-[#476E67] uppercase tracking-wider block">NIGHT</span>
                <span className="text-[10px] font-mono font-bold text-[#143B33] block">22:00</span>
                <span className={`text-[9px] block ${bedtimeDoses.length ? "text-[#184E44] font-bold" : "text-[#587D75]"}`}>
                  {bedtimeDoses.length ? `${bedtimeDoses.length}d` : "Empty"}
                </span>
              </div>
            </div>

            {/* Individual scheduled doses list (when doses exist and not completed) */}
            {todayItems.length > 0 && !allCaughtUp && (
              <div className="space-y-1.5 pt-1.5 border-t border-[#E4F3EC]">
                <span className="text-[10px] font-semibold text-[#527770] block">Scheduled Doses</span>
                <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {todayItems.map((item) => (
                    <li
                      key={`${item.medication_id}-${item.slot}`}
                      className={`rounded-lg border p-2 flex items-center justify-between gap-1.5 transition ${
                        item.status === "taken"
                          ? "bg-[#D4F3E5] border-[#BDE8D5] text-[#184E44]"
                          : item.status === "skipped"
                          ? "bg-[#F2FAF6] border-[#CCE8DC] text-[#6C9189]"
                          : "bg-white border-[#CCE8DC] text-[#143B33]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-[10px] font-bold text-[#204E45]">{item.time || "—"}</span>
                          <span className="text-[11px] font-semibold truncate text-[#143B33]">{item.name}</span>
                        </div>
                        <span className="text-[9px] text-[#557B74] capitalize">{item.slot}</span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => markDose(item, "taken")}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-0.5 transition cursor-pointer ${
                            item.status === "taken"
                              ? "bg-[#234E45] text-white"
                              : "bg-[#DCF5E9] border border-[#CCE8DC] text-[#184E44] hover:bg-[#234E45] hover:text-white"
                          }`}
                        >
                          <Check className="h-2.5 w-2.5" />
                          <span>Taken</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => markDose(item, "skipped")}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition cursor-pointer ${
                            item.status === "skipped"
                              ? "bg-[#CCE8DC] text-[#557B74]"
                              : "bg-white text-[#6C9189] hover:text-[#143B33] border border-[#CCE8DC]"
                          }`}
                        >
                          <span>Skip</span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Google Stitch Catch-up status card (compact) */}
            {allCaughtUp && (
              <div className="rounded-xl border border-[#CCE8DC] bg-[#EAF8F1] p-3.5 flex flex-col items-center justify-center text-center space-y-1.5">
                <div className="w-8 h-8 rounded-full bg-white border border-[#BDE8D5] flex items-center justify-center text-[#234E45] shadow-2xs">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[11px] font-bold text-[#143B33] block">✓ You are all caught up for today!</span>
                  <p className="text-[10px] text-[#557B74] max-w-xs leading-tight">
                    No pending doses in your schedule queue. SushrutAI will notify you when your next dose is due.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => router.push("/records?tab=timeline")}
                  className="px-3 py-1 rounded-lg bg-white hover:bg-[#F2FAF6] border border-[#CCE8DC] text-[10px] font-semibold text-[#143B33] shadow-2xs transition cursor-pointer"
                >
                  View Posology Calendar
                </button>
              </div>
            )}

            {/* Bottom Allergy Banner (compact) */}
            <div className="p-2 rounded-lg bg-[#EAF8F1] border border-[#CCE8DC] flex items-center gap-2 text-[10px] text-[#204E45]">
              <Shield className="h-3.5 w-3.5 shrink-0 text-[#24826B]" />
              <span>Cross-reactive allergy scanning is permanently enabled on this profile.</span>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------- 3. Previous Prescriptions History (if any) ---------------- */}
      {rx.length > 0 && (
        <div className="rounded-[22px] bg-white border border-[#CEE6DC] p-4 shadow-[0_4px_20px_rgba(20,55,50,0.03)] space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#143B33] font-serif tracking-tight">Prescription Records</h3>
            <span className="text-[10px] text-[#557B74]">{rx.length} uploaded</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {rx.map((r) => (
              <Link
                key={r.id}
                href={`/medicines/rx?id=${r.id}`}
                className="rounded-lg border border-[#CCE8DC] bg-[#F2FAF6] p-2 flex items-center justify-between gap-1.5 hover:border-[#204E45]/40 hover:bg-[#EAF8F1] transition group"
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-[#143B33] block truncate group-hover:text-[#204E45]">
                    {r.medications?.map((m: any) => m.name).join(", ") || "Prescription Slip"}
                  </span>
                  <span className="text-[9px] text-[#557B74]">
                    {r.created_at ? new Date(r.created_at).toLocaleDateString() : "Uploaded prescription"}
                  </span>
                </div>
                <span
                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                    r.status === "confirmed"
                      ? "bg-[#D4F3E5] text-[#184E44] border border-[#BDE8D5]"
                      : "bg-[#FEF3E2] text-[#E8A84A] border border-[#E8A84A]/30"
                  }`}
                >
                  {r.status === "confirmed" ? "✓ Verified" : "Review needed"}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- 4. Manual Medicine Entry Modal ---------------- */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#CEE6DC] p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E4F3EC]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#E6F7F0] border border-[#CDEEE1] flex items-center justify-center text-[#1E4E45]">
                  <Plus className="h-4 w-4" />
                </div>
                <h3 className="text-base font-bold text-[#143B33] font-serif">Add Medicine Manually</h3>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1 rounded-lg text-[#6C9189] hover:text-[#143B33] hover:bg-[#F2FAF6] transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {addError && (
              <div className="p-3 rounded-xl bg-[#FDE2DF] border border-[#F8B8B1] text-[#C23C37] text-xs">
                {addError}
              </div>
            )}

            <form onSubmit={handleSaveMedicine} className="space-y-4">
              {/* Medicine Name */}
              <div>
                <label className="block text-xs font-semibold text-[#143B33] mb-1">
                  Medicine Name <span className="text-[#204E45]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Paracetamol, Metformin, Telma"
                  className="w-full bg-[#F2FAF6] border border-[#CCE8DC] rounded-xl px-3.5 py-2 text-xs text-[#143B33] placeholder-[#6C9189] focus:outline-none focus:border-[#204E45] focus:bg-white transition"
                />
              </div>

              {/* Dosage & Form */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#143B33] mb-1">Dosage / Strength</label>
                  <input
                    type="text"
                    value={dosage}
                    onChange={(e) => setDosage(e.target.value)}
                    placeholder="e.g. 500mg, 40mg"
                    className="w-full bg-[#F2FAF6] border border-[#CCE8DC] rounded-xl px-3.5 py-2 text-xs text-[#143B33] placeholder-[#6C9189] focus:outline-none focus:border-[#204E45] focus:bg-white transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#143B33] mb-1">Type</label>
                  <select
                    value={medType}
                    onChange={(e) => setMedType(e.target.value)}
                    className="w-full bg-[#F2FAF6] border border-[#CCE8DC] rounded-xl px-3 py-2 text-xs text-[#143B33] focus:outline-none focus:border-[#204E45] focus:bg-white transition"
                  >
                    <option value="Tablet">Tablet</option>
                    <option value="Capsule">Capsule</option>
                    <option value="Syrup">Syrup</option>
                    <option value="Drops">Drops</option>
                    <option value="Injection">Injection</option>
                    <option value="Ointment">Ointment</option>
                  </select>
                </div>
              </div>

              {/* Schedule Slots */}
              <div>
                <label className="block text-xs font-semibold text-[#143B33] mb-1.5">
                  Daily Timing Slots <span className="text-[#557B74] font-normal">(select all that apply)</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SLOTS.map((s) => {
                    const isSelected = slots.has(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleSlot(s)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold capitalize border transition cursor-pointer ${
                          isSelected
                            ? "bg-[#234E45] border-[#234E45] text-white"
                            : "bg-[#DCF5E9] border-[#CCE8DC] text-[#1E4E45] hover:bg-[#CEEFE0]"
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
                {slots.size === 0 && (
                  <p className="text-[11px] text-[#A56B00] mt-1">No slots selected — saved as &quot;As Needed (PRN)&quot;.</p>
                )}
              </div>

              {/* Meal Timing */}
              <div>
                <label className="block text-xs font-semibold text-[#143B33] mb-1.5">Meal Relation</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {TIMINGS.map((tm) => (
                    <button
                      key={tm.id}
                      type="button"
                      onClick={() => setTiming(tm.id)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        timing === tm.id
                          ? "bg-[#234E45] border-[#234E45] text-white"
                          : "bg-[#DCF5E9] border-[#CCE8DC] text-[#1E4E45] hover:bg-[#CEEFE0]"
                      }`}
                    >
                      {tm.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Duration in Days */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#143B33] mb-1">
                    Duration (Days) <span className="text-[#557B74] font-normal">(optional)</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                    placeholder="e.g. 5, 14, 30"
                    className="w-full bg-[#F2FAF6] border border-[#CCE8DC] rounded-xl px-3.5 py-2 text-xs text-[#143B33] placeholder-[#6C9189] focus:outline-none focus:border-[#204E45] focus:bg-white transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#143B33] mb-1">Doctor Instructions (optional)</label>
                  <input
                    type="text"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="e.g. Take with warm water"
                    className="w-full bg-[#F2FAF6] border border-[#CCE8DC] rounded-xl px-3.5 py-2 text-xs text-[#143B33] placeholder-[#6C9189] focus:outline-none focus:border-[#204E45] focus:bg-white transition"
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E4F3EC]">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#557B74] hover:text-[#143B33] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMed || !name.trim()}
                  className="px-5 py-2.5 rounded-xl bg-[#234E45] hover:bg-[#1A3D36] text-white font-bold text-xs tracking-wide shadow-2xs transition cursor-pointer disabled:opacity-40"
                >
                  {savingMed ? "Saving & checking..." : "Save Medicine"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
