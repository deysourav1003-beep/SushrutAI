"use client";

import {
  ArrowUp, Bell, Calendar, ChevronsUpDown, FolderHeart, Globe,
  HelpCircle, History, LayoutGrid, Menu, Moon, PanelLeftClose, PanelLeftOpen, Pill,
  Search, Settings, Sun, Users, WifiOff, X
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useActiveProfile } from "@/components/Family";
import { useSOS } from "@/components/Emergency";
import { LanguageButton } from "@/components/LanguagePicker";
import { useI18n } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";
import { MatrixDotBackground } from "@/components/ui/MatrixDotBackground";

export type NavItem = { href: string; label: string; icon: any };

export function DesktopShell({ nav: _nav, active: _active, online, localOnly: _localOnly, logo: _logo, children }: {
  nav: NavItem[]; active: (href: string) => boolean; online: boolean; localOnly: boolean; logo: ReactNode; children: ReactNode;
}) {
  const { t } = useI18n();
  const { prefs, setPrefs } = usePrefs();
  const path = usePathname();
  const router = useRouter();
  const who = useActiveProfile();
  const { openSOS } = useSOS();

  const [systemDark, setSystemDark] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemDark(mq.matches);
    const on = () => setSystemDark(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  const isDark = prefs.theme === "dark" || (prefs.theme === "auto" && systemDark);
  const toggleTheme = () => setPrefs({ theme: isDark ? "light" : "dark" });

  const [searchQuery, setSearchQuery] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadAlerts, setUnreadAlerts] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileNavOpen(false);
  }, [path]);

  // Global ⌘K / Ctrl+K search focus & Escape handling
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        setNotificationsOpen(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Close notifications dropdown on outside click
  useEffect(() => {
    if (!notificationsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [notificationsOpen]);

  // Scroll-to-top visibility
  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 320);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      try { sessionStorage.setItem("sushrut.pendingAsk", searchQuery); } catch { /* ignore */ }
      router.push("/ask");
    }
  };

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutGrid, active: path === "/" },
    { href: "/ask", label: "AI Assistant", icon: Globe, active: path.startsWith("/ask") },
    { href: "/medicines", label: "Medicines & Prescriptions", icon: Pill, active: path.startsWith("/medicines"), badge: "1 due" },
    { href: "/records", label: "Health Records", icon: FolderHeart, active: path.startsWith("/records") },
    { href: "/records?tab=visits", label: "Appointments", icon: Calendar, active: path.includes("tab=visits") },
    { href: "/records?tab=timeline", label: "Care History", icon: History, active: path.includes("tab=timeline") },
  ];

  const secondaryNavItems = [
    { href: "/me/family", label: "Profile & Family", icon: Users, active: path.startsWith("/me/family") },
    { href: "/me/settings", label: "Settings", icon: Settings, active: path.startsWith("/me/settings") },
  ];

  const accountHolderName = "Sourav Dey";
  const defaultActiveProfileName = "Priya Thapar";
  const activeProfileName = who?.name || defaultActiveProfileName;
  const activeProfileInitials = activeProfileName.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  const accountHolderInitials = accountHolderName.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();

  const collapsedDesktop = sidebarCollapsed;
  const sidebarWidthClass = collapsedDesktop ? "w-[288px] lg:w-[78px]" : "w-[288px] lg:w-[268px] xl:w-[284px]";
  const contentMarginClass = collapsedDesktop ? "ml-0 lg:ml-[78px]" : "ml-0 lg:ml-[268px] xl:ml-[284px]";
  const matrixLeftClass = collapsedDesktop ? "left-0 lg:left-[78px]" : "left-0 lg:left-[268px] xl:left-[284px]";

  return (
    <div className="min-h-screen bg-[#EAF8F1] text-[#143B33] flex flex-row">
      {/* Mobile/Tablet Drawer Scrim */}
      {mobileNavOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-[#143B33]/35 backdrop-blur-xs lg:hidden sheet-scrim"
        />
      )}

      {/* ---------------- Responsive Left Sidebar (Sage Palette) ---------------- */}
      <aside
        aria-label="Main Navigation"
        className={`${sidebarWidthClass} bg-[#D7EFE4] border-r border-[#CCE6DC] min-h-screen flex flex-col p-3.5 shrink-0 fixed top-0 left-0 bottom-0 z-40 shadow-[2px_0_18px_rgba(20,55,50,0.06)] transition-[transform,width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Brand Header with Prototype Logo */}
        <div className="flex items-center justify-between gap-2 mb-5">
          <Link
            href="/"
            title="SushrutAI Home"
            className={`flex items-center gap-2.5 px-2 py-2 rounded-xl hover:bg-[#C9E8DB]/70 transition-all duration-200 group flex-1 min-w-0 ${
              collapsedDesktop ? "lg:justify-center lg:px-1" : ""
            }`}
          >
            <div className="w-8 h-8 rounded-xl bg-white p-0.5 flex items-center justify-center shrink-0 shadow-xs border border-[#CCE6DC] group-hover:scale-105 transition-transform duration-200 overflow-hidden">
              <img src="/icons/logo-96.png" alt="SushrutAI" className="w-full h-full object-contain" />
            </div>
            <span className={`text-[1.05rem] font-bold text-[#143B33] tracking-tight leading-tight font-serif whitespace-nowrap ${collapsedDesktop ? "lg:hidden" : ""}`}>
              SushrutAI
            </span>
            <span className={`ml-auto text-[10px] font-bold tracking-wider text-[#234E45] border border-[#234E45]/40 px-1.5 py-0.5 rounded shrink-0 ${collapsedDesktop ? "lg:hidden" : ""}`}>
              PRO
            </span>
          </Link>

          {/* Close button on mobile/tablet drawer */}
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-2 rounded-xl text-[#335B54] hover:text-[#143B33] hover:bg-[#C9E8DB]/80 active:scale-95 transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Primary Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ul className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    title={collapsedDesktop ? item.label : undefined}
                    className={`relative flex items-center gap-2.5 px-3 py-2 rounded-xl text-[0.8rem] font-medium tracking-tight transition-all duration-200 active:scale-[0.98] group ${
                      collapsedDesktop ? "lg:justify-center lg:px-0 lg:py-2.5" : ""
                    } ${
                      item.active
                        ? "bg-gradient-to-r from-[#234E45] to-[#1B423A] text-white font-bold shadow-sm"
                        : "text-[#335B54] hover:text-[#143B33] hover:bg-[#CCEAE0]/75 hover:translate-x-0.5 border border-transparent"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                        item.active ? "text-white" : "text-[#476E67]"
                      }`}
                      strokeWidth={item.active ? 2.4 : 2}
                    />
                    <span className={`whitespace-nowrap ${collapsedDesktop ? "lg:hidden" : ""}`}>{item.label}</span>
                    {item.badge && (
                      <span
                        className={`ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          collapsedDesktop ? "lg:hidden" : ""
                        } ${
                          item.active
                            ? "bg-[#78BCA9] text-[#143B33]"
                            : "bg-[#DCF5E9] text-[#234E45] border border-[#CCE8DC]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {item.badge && collapsedDesktop && (
                      <span className="hidden lg:block absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-[#249B76] ring-2 ring-[#D7EFE4]" />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="pt-2.5 pb-2">
            <div className="border-t border-[#CCE6DC]/70" />
          </div>

          <ul className="space-y-1">
            {secondaryNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    title={collapsedDesktop ? item.label : undefined}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-[0.8rem] font-medium tracking-tight transition-all duration-200 active:scale-[0.98] group ${
                      collapsedDesktop ? "lg:justify-center lg:px-0 lg:py-2.5" : ""
                    } ${
                      item.active
                        ? "bg-gradient-to-r from-[#234E45] to-[#1B423A] text-white font-bold shadow-sm"
                        : "text-[#335B54] hover:text-[#143B33] hover:bg-[#CCEAE0]/75 hover:translate-x-0.5 border border-transparent"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                        item.active ? "text-white" : "text-[#476E67]"
                      }`}
                      strokeWidth={item.active ? 2.4 : 2}
                    />
                    <span className={`whitespace-nowrap ${collapsedDesktop ? "lg:hidden" : ""}`}>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Bottom User Card & Help */}
        <div className="mt-auto space-y-2.5 pt-3 border-t border-[#CCE6DC]">
          <Link
            href="/docs"
            title={collapsedDesktop ? "Help & Docs" : undefined}
            className={`flex items-center gap-2 px-2.5 py-1.5 text-xs text-[#335B54] hover:text-[#143B33] hover:bg-[#CCEAE0]/60 rounded-lg transition-all font-medium ${
              collapsedDesktop ? "lg:justify-center lg:px-0" : ""
            }`}
          >
            <HelpCircle className="w-4 h-4 text-[#476E67] shrink-0" />
            <span className={collapsedDesktop ? "lg:hidden" : ""}>Help &amp; Docs</span>
          </Link>

          <Link
            href="/me/family"
            title={collapsedDesktop ? `${activeProfileName} — Active Profile` : undefined}
            className={`flex items-center gap-2.5 p-2 rounded-xl bg-white/75 hover:bg-white border border-[#CCE6DC] hover:border-[#78BCA9] transition-all duration-200 hover:shadow-sm active:scale-[0.98] cursor-pointer group shadow-2xs ${
              collapsedDesktop ? "lg:justify-center lg:p-1.5" : ""
            }`}
          >
            <div className="w-8 h-8 rounded-full bg-[#DCF5E9] text-[#234E45] font-bold text-xs flex items-center justify-center shrink-0 border border-[#CCE8DC] group-hover:scale-105 transition-transform">
              {activeProfileInitials}
            </div>
            <div className={`min-w-0 flex-1 ${collapsedDesktop ? "lg:hidden" : ""}`}>
              <p className="text-xs font-bold text-[#143B33] truncate leading-tight">{activeProfileName}</p>
              <p className="text-[10px] text-[#557B74] truncate">Active Profile</p>
            </div>
            <ChevronsUpDown className={`w-4 h-4 text-[#557B74] shrink-0 group-hover:text-[#143B33] ${collapsedDesktop ? "lg:hidden" : ""}`} />
          </Link>
        </div>
      </aside>

      {/* ---------------- Main Viewport with Top Header ---------------- */}
      <div className={`${contentMarginClass} flex-1 min-w-0 flex flex-col min-h-screen bg-[#EAF8F1] relative transition-[margin] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]`}>
        {/* Responsive Interactive Matrix Dot Background */}
        <MatrixDotBackground className={`fixed inset-y-0 right-0 ${matrixLeftClass} z-0 opacity-80 transition-[left] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]`} theme={isDark ? "dark" : "light"} gap={18} baseRadius={1.1} interactiveRadius={140} />

        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 h-16 bg-[#EAF8F1]/90 backdrop-blur-md border-b border-[#CCE6DC] px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-2.5 flex-1 min-w-0">
            {/* Mobile/Tablet Hamburger Button */}
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-xl bg-white hover:bg-[#F2FAF6] border border-[#CCE6DC] text-[#143B33] shadow-2xs active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Desktop Sidebar Collapse Toggle */}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={collapsedDesktop ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsedDesktop ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden lg:inline-flex p-2 rounded-xl bg-white/80 hover:bg-white border border-[#CCE6DC] text-[#335B54] hover:text-[#143B33] shadow-2xs hover:shadow-sm active:scale-95 transition-all cursor-pointer shrink-0"
            >
              {collapsedDesktop ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>

            {/* Search Box */}
            <form onSubmit={handleSearchSubmit} className="flex-1 max-w-xl min-w-0">
              <div className="relative flex items-center group">
                <Search className="w-4 h-4 text-[#557B74] group-focus-within:text-[#087F79] transition-colors absolute left-3 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search appointments, doctors, prescriptions..."
                  className="w-full bg-white/95 hover:bg-white border border-[#CCE6DC] focus:border-[#087F79] focus:ring-2 focus:ring-[#087F79]/15 text-xs text-[#143B33] placeholder-[#6A9088] rounded-xl pl-9 pr-3 sm:pr-12 py-2 outline-none transition-all shadow-2xs"
                />
                <span className="hidden sm:inline-block absolute right-3 text-[10px] font-mono font-semibold text-[#557B74] bg-[#DCF5E9] border border-[#CCE8DC] px-1.5 py-0.5 rounded pointer-events-none">
                  ⌘K
                </span>
              </div>
            </form>
          </div>

          {/* Right Header Action Items */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 lg:gap-3 shrink-0">
            {/* Quick Theme Switcher (Light / Dark) */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? t.themeLight : t.themeDark}
              title={isDark ? t.themeLight : t.themeDark}
              className="p-2 rounded-xl bg-[#FFFFFF] hover:bg-[#F4FBFA] border border-[#D8EBE8] hover:border-[#087F79]/40 text-[#183C3A] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-95 cursor-pointer shadow-sm"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#335B54]" />}
            </button>

            {/* Language Switcher */}
            <LanguageButton />

            {/* SOS Emergency Button */}
            <button
              onClick={openSOS}
              aria-label="Emergency SOS"
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-[#FDE2DF] hover:bg-[#FCD2CD] border border-[#F8B8B1] text-[#C23C37] font-bold text-xs shadow-2xs hover:shadow-md hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer"
            >
              <span className="text-sm leading-none font-bold">✲</span>
              <span className="tracking-wide">SOS</span>
            </button>

            {/* Notification Bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                className="relative p-2 rounded-xl bg-[#FFFFFF] hover:bg-[#F4FBFA] border border-[#D8EBE8] hover:border-[#087F79]/40 text-[#183C3A] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-95 cursor-pointer shadow-sm"
              >
                <Bell className="w-4 h-4 text-[#708B88]" />
                {unreadAlerts && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E36B70] ring-2 ring-white animate-pulse" />
                )}
              </button>

              {notificationsOpen && (
                <div className="pop-in absolute right-0 mt-2 w-72 bg-[#FFFFFF] border border-[#D8EBE8] rounded-2xl shadow-xl p-3 z-50 text-[#183C3A]">
                  <div className="flex items-center justify-between border-b border-[#D8EBE8] pb-2 mb-2">
                    <span className="text-xs font-bold text-[#075E59]">Notifications</span>
                    <button
                      type="button"
                      onClick={() => setUnreadAlerts(false)}
                      className="text-[10px] text-[#087F79] hover:text-[#075E59] font-semibold cursor-pointer hover:underline"
                    >
                      {unreadAlerts ? "Mark read" : "All caught up"}
                    </button>
                  </div>
                  <div className="space-y-2 text-xs">
                    <Link
                      href="/medicines"
                      onClick={() => setNotificationsOpen(false)}
                      className={`block p-2.5 rounded-xl border transition-all hover:-translate-y-0.5 ${
                        unreadAlerts
                          ? "bg-[#FDECEE] border-[#E36B70]/30 hover:border-[#E36B70]/60"
                          : "bg-[#F9FCFB] border-[#D8EBE8]"
                      }`}
                    >
                      <p className={`font-semibold ${unreadAlerts ? "text-[#E36B70]" : "text-[#183C3A]"}`}>Refill Required</p>
                      <p className="text-[#708B88] text-[11px]">Atorvastatin 20mg - 4 doses remaining</p>
                    </Link>
                    <Link
                      href="/records?tab=visits"
                      onClick={() => setNotificationsOpen(false)}
                      className={`block p-2.5 rounded-xl border transition-all hover:-translate-y-0.5 ${
                        unreadAlerts
                          ? "bg-[#E1F5F1] border-[#BDE9E2] hover:border-[#087F79]/50"
                          : "bg-[#F9FCFB] border-[#D8EBE8]"
                      }`}
                    >
                      <p className="font-semibold text-[#087F79]">Upcoming Consultation</p>
                      <p className="text-[#708B88] text-[11px]">Tomorrow at 10:00 AM • Cardiology Specialist</p>
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Pill */}
            <Link
              href="/me"
              className="flex items-center gap-2 sm:gap-2.5 p-1 sm:pl-1.5 sm:pr-3 sm:py-1 rounded-xl bg-[#FFFFFF] hover:bg-[#F4FBFA] border border-[#D8EBE8] hover:border-[#087F79]/40 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-95 cursor-pointer group shadow-sm"
            >
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#087F79] to-[#159D94] text-white font-bold text-xs flex items-center justify-center ring-1 ring-[#BDE9E2] group-hover:scale-105 transition-transform">
                {accountHolderInitials}
              </div>
              <div className="hidden md:flex flex-col text-left">
                <span className="text-xs font-bold text-[#183C3A] group-hover:text-[#087F79] transition-colors leading-tight">{accountHolderName}</span>
                <span className="text-[10px] text-[#708B88] leading-tight">{who?.relation || "Account Holder"}</span>
              </div>
            </Link>
          </div>
        </header>

        {/* Offline Warning Banner if connection drops */}
        {!online && (
          <div role="status" className="relative z-10 bg-[#FEF3E2] border-b border-[#E8A84A]/40 text-[#E8A84A] text-xs px-4 py-2 flex items-center justify-center gap-2 font-medium">
            <WifiOff className="w-3.5 h-3.5" />
            <span>You are currently working offline. Local AI and cached records remain active.</span>
          </div>
        )}

        {/* Main Workspace Canvas */}
        <main id="main" tabIndex={-1} className="relative z-10 flex-1 p-3 sm:p-4 lg:px-6 lg:py-3.5 max-w-[1520px] w-full mx-auto">
          <div key={path} className="tab-page-enter">
            {children}
          </div>
        </main>

        {/* Scroll-to-Top Floating Button */}
        {showScrollTop && (
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            aria-label="Scroll to top"
            className="pop-in fixed bottom-5 right-5 z-30 p-2.5 rounded-full bg-white/90 backdrop-blur-md border border-[#CCE6DC] text-[#087F79] shadow-lg hover:bg-[#087F79] hover:text-white hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
