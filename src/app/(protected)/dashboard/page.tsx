"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, MapPin } from "lucide-react";
import { useStudentData } from "@/context/StudentContext";
import { toTitleCase } from "@/shared/utils/functions";
import { TIME_SLOTS, parseSubject, formatCountdown } from "@/shared/utils/timetable";
import { campusArt } from "@/shared/campus/art";
import { attendanceSummary, homeDay } from "@/shared/campus/home";
import { clock } from "@/shared/campus/time";
import { holidayForDate } from "@/features/dashboard/holidays";
import { MessPreview } from "@/features/mess/components/MessMenu";
import { SubjectDialog } from "@/features/timetable/components/SubjectDialog";
import { useSubjectMaps } from "@/features/timetable/hooks/useSubjectMaps";
import { useSubjectDialog } from "@/features/timetable/hooks/useSubjectDialog";
import StudentEmailCard from "@/features/dashboard/components/StudentEmailCard";
import {
  CustomizeDashboardModal,
  type DashboardWidgetsConfig,
  DEFAULT_WIDGETS_CONFIG,
} from "@/features/dashboard/components/CustomizeDashboardModal";

const settingsKey = "srmap_dashboard_widgets_v3";
const campusImage = `url("data:image/svg+xml,${encodeURIComponent(campusArt)}")`;
type Today = ReturnType<typeof homeDay>;
type Period = Today["periods"][number];

function Countdown({ minutes }: { minutes: number }) {
  const [seconds, setSeconds] = useState(() => new Date().getSeconds());
  useEffect(() => {
    const timer = setInterval(() => setSeconds(new Date().getSeconds()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="text-emerald-100 tabular-nums">{formatCountdown(minutes * 60 - seconds)} left</span>;
}

function DayCard({ today, title }: { today: Today; title: string }) {
  const { next, holiday, label, detail } = today;
  return (
    <Link href={holiday ? "/calender" : "/timetable"}
      className="group relative flex min-h-[178px] items-center overflow-hidden rounded-[24px] bg-gradient-to-tr from-[#142967] via-[#244bc3] to-[#4587f6] text-white focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 sm:min-h-[202px]">
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-[48%] max-w-[305px] bg-contain bg-right-bottom bg-no-repeat" style={{ backgroundImage: campusImage }} />
      <div className="relative w-[65%] py-5 pl-5 sm:py-6 sm:pl-7">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
          <span className="flex items-center gap-2 uppercase tracking-[0.13em] text-blue-100">
            <span className={`size-2 rounded-full ${next?.live ? "bg-emerald-300" : "bg-sky-200"}`} />{label}
          </span>
          {next?.live && <Countdown minutes={next.end - today.minutes} />}
        </div>
        <h2 className="mt-2 text-xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-[27px]">{title}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-blue-50 sm:text-sm">
          <span>{next?.time ?? detail}</span>
          {next?.venue && <span className="flex min-w-0 items-center gap-1 break-words"><MapPin className="size-4 shrink-0" />{next.venue}</span>}
        </div>
        <span className="mt-5 flex items-center gap-2 text-xs font-semibold sm:text-sm">
          {holiday ? "View calendar" : "Full timetable"}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  );
}

function Schedule({ today, names, onSelect }: {
  today: Today;
  names: Record<string, string>;
  onSelect: (period: Period) => void;
}) {
  return (
    <section className="min-w-0 rounded-[20px] border border-border bg-card p-4 sm:p-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="font-semibold tracking-tight">Today’s classes</h2>
        <Link href="/timetable" className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400">Full week</Link>
      </div>
      {today.periods.length ? (
        <ol>
          {today.periods.map(item => {
            const active = item === today.next;
            return (
              <li className="relative" key={item.slot}>
                <button type="button" onClick={() => onSelect(item)}
                  className="group flex w-full items-start gap-3 rounded-lg py-3 text-left transition-colors hover:bg-muted/60 focus-visible:ring-2 sm:gap-4">
                  <span className={`w-16 shrink-0 text-right text-xs font-medium leading-5 tabular-nums ${active ? "text-blue-600 dark:text-blue-400" : "text-muted-foreground"}`}>
                    {clock(item.start)}
                  </span>
                  <span className="relative mt-1 block w-3 shrink-0 self-stretch" aria-hidden>
                    {item !== today.periods.at(-1) && <span className="absolute left-1/2 -bottom-7 top-2 w-px bg-border" />}
                    <span className={`relative grid size-3 place-items-center rounded-full ${item.done ? "bg-teal-600" : active ? "bg-blue-600 ring-4 ring-blue-500/15" : "bg-muted-foreground/40"}`}>
                      {item.done && <Check className="size-2.5 text-white" strokeWidth={3} />}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm font-semibold leading-5 [overflow-wrap:anywhere] ${item.done ? "text-muted-foreground" : ""}`}>{names[item.code] || item.code}</span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{[item.code, item.venue, `Ends ${clock(item.end)}`].filter(Boolean).join(" · ")}</span>
                  </span>
                  {active && <span className="text-[10px] font-bold uppercase leading-5 tracking-wider text-blue-600 dark:text-blue-400">{item.live ? "Now" : "Next"}</span>}
                </button>
              </li>
            );
          })}
        </ol>
      ) : <p className="mt-3 text-sm text-muted-foreground">{today.title}</p>}
    </section>
  );
}

function AttendanceWatch({ watch }: Pick<ReturnType<typeof attendanceSummary>, "watch">) {
  return (
    <section className="rounded-[20px] border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold tracking-tight">Attendance watch</h2>
        <Link href="/attendance" className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400">View all</Link>
      </div>
      {watch.length ? watch.map(({ code, name, percent }) => (
        <Link key={code} href="/attendance" className="mt-4 block text-[13px] font-medium">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate" title={name}>{name}</span>
            <span className={`font-semibold tabular-nums ${percent < 75 ? "text-rose-600 dark:text-rose-400" : "text-blue-600 dark:text-blue-400"}`}>{Number(percent.toFixed(1))}%</span>
          </span>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
            <span className={`block h-full rounded-full ${percent < 75 ? "bg-[#F47960]" : "bg-[#4A82EF]"}`} style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
          </span>
        </Link>
      )) : <p className="mt-4 text-sm text-muted-foreground">No attendance records yet.</p>}
    </section>
  );
}

export default function Dashboard() {
  const { profile, attendance, timetable, subjects, cgpa } = useStudentData();
  const { subjectCodeToName, subjectCodeToAttendance } = useSubjectMaps(subjects ?? [], attendance);
  const { dialogOpen, setDialogOpen, selectedSubject, selectedSubjectAttendance, handleSubjectClick } =
    useSubjectDialog(subjectCodeToName, subjectCodeToAttendance);
  const [widgets, setWidgets] = useState(DEFAULT_WIDGETS_CONFIG);
  const [now, setNow] = useState<number | null>(null);
  const { average, watch } = useMemo(() => attendanceSummary(attendance), [attendance]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(settingsKey);
      if (saved) setWidgets({ ...DEFAULT_WIDGETS_CONFIG, ...JSON.parse(saved) });
    } catch { /* Storage is optional in private browsing. */ }
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      if (document.hidden) return;
      const time = Date.now();
      setNow(time);
      timer = setTimeout(refresh, 60_000 - time % 60_000);
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);

  function saveWidgets(config: DashboardWidgetsConfig) {
    setWidgets(config);
    try {
      localStorage.setItem(settingsKey, JSON.stringify(config));
    } catch { /* The current session can still use these preferences. */ }
  }

  if (now === null) return <div aria-label="Loading dashboard" aria-busy className="mx-auto h-48 w-full max-w-5xl rounded-3xl bg-muted" />;

  const today = homeDay(now, timetable, TIME_SLOTS, parseSubject, holidayForDate);
  const { next } = today;
  const firstName = toTitleCase(profile?.studentName?.trim().split(/\s+/)[0] || "Student");
  const studentInfo = [profile?.program || profile?.institution, profile?.semester && `Sem ${profile.semester}`, profile?.registerNo].filter(Boolean);
  const metrics = [
    { label: "Attendance", value: average, href: "/attendance", show: widgets.attendanceRing },
    { label: "CGPA", value: (typeof cgpa === "string" ? cgpa : cgpa?.cgpa) || "—", href: "/cgpa", show: widgets.cgpaCard },
    { label: "Classes today", value: today.available ? today.periods.length : "—", href: "/timetable", show: widgets.timetable },
  ].filter(item => item.show);
  const showSchedule = widgets.timetable && (today.periods.length > 0 || !widgets.upcomingClass);
  const twoColumns = (widgets.upcomingClass || showSchedule) && !!(metrics.length || widgets.mess || widgets.attendanceRing);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 pb-28">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:text-xs">{today.day} · {today.date}</p>
          <h1 className="text-[23px] font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-[32px]">
            {today.greeting}, {firstName}<span className="text-blue-600 dark:text-blue-400">.</span>
          </h1>
          {widgets.studentCard && studentInfo.length > 0 &&
            <Link href="/profile" className="mt-1 block truncate text-xs text-muted-foreground hover:underline sm:text-sm">{studentInfo.join(" · ")}</Link>}
        </div>
        <CustomizeDashboardModal config={widgets} onChange={saveWidgets} />
      </header>

      <div className={`grid items-start gap-4 ${twoColumns ? "lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]" : ""}`}>
        {widgets.upcomingClass && (
          <DayCard today={today} title={next ? (subjectCodeToName[next.code] || next.code) : today.title} />
        )}
        {(metrics.length > 0 || widgets.mess) && (
          <div className={`flex min-w-0 flex-col gap-4 ${twoColumns && widgets.upcomingClass ? "lg:col-start-2 lg:row-start-1 lg:h-full" : ""}`}>
            {metrics.length > 0 && (
              <div className="flex flex-1 items-center divide-x divide-border rounded-[20px] border border-border bg-card py-3.5">
                {metrics.map(({ label, value, href }) => (
                  <Link key={label} href={href} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center transition-colors hover:text-blue-600 dark:hover:text-blue-400">
                    <span className="text-xl font-bold leading-tight tracking-tight tabular-nums sm:text-2xl">{value}</span>
                    <span className="text-[11px] font-medium text-muted-foreground sm:text-xs">{label}</span>
                  </Link>
                ))}
              </div>
            )}
            {widgets.mess && <MessPreview />}
          </div>
        )}
        {showSchedule && <Schedule today={today} names={subjectCodeToName}
          onSelect={item => handleSubjectClick(item.code, item.venue, today.day, item.slot)} />}
        {widgets.attendanceRing && <AttendanceWatch watch={watch} />}
        {widgets.studentEmails && (
          <div className={`min-w-0 ${twoColumns && (showSchedule === widgets.attendanceRing) ? "lg:col-span-2" : ""}`}>
            <StudentEmailCard />
          </div>
        )}
      </div>
      {!Object.values(widgets).some(Boolean) && (
        <p className="text-sm text-muted-foreground">Choose Customize to show your dashboard widgets.</p>
      )}
      <SubjectDialog open={dialogOpen} onOpenChange={setDialogOpen} subject={selectedSubject} attendance={selectedSubjectAttendance} />
    </div>
  );
}
