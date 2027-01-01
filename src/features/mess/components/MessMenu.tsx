"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Clock3, Coffee, Moon, Soup, Sunrise, Utensils } from "lucide-react";
import { watchMenu, type TodayMenu } from "@/shared/mess/menu";

const artwork = {
  Breakfast: { Icon: Sunrise, color: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300" },
  Lunch: { Icon: Soup, color: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300" },
  Snacks: { Icon: Coffee, color: "bg-orange-100 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300" },
  Dinner: { Icon: Moon, color: "bg-indigo-100 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-300" },
};

function useTodaysMenu() {
  // Hydrate with the actual campus time even when Next.js prerenders this route.
  const [menu, setMenu] = useState<TodayMenu | null>(null);
  useEffect(() => {
    const { refresh, stop } = watchMenu(setMenu);
    const onVisibility = () => document.hidden ? stop() : refresh();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", refresh);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", refresh);
      stop();
    };
  }, []);
  return menu;
}

export function MessPreview() {
  const featured = useTodaysMenu()?.featured;
  return (
    <Link href="/mess" className="group flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 transition-colors hover:border-blue-400 focus-visible:ring-2 focus-visible:ring-blue-500">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
        <Utensils className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">South Mess{featured && ` · ${featured.name}`}</span>
        <span className="block text-xs text-muted-foreground">{featured ? `${featured.status} · ${featured.time}` : "View today’s menu"}</span>
        {featured && <span className="mt-1 block truncate text-xs text-foreground/80">{featured.dishes.join(" · ")}</span>}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-blue-600" aria-hidden />
    </Link>
  );
}

function MealCard({ meal }: { meal: TodayMenu["entries"][number] }) {
  const { Icon, color } = artwork[meal.name];
  const serving = meal.status === "Serving now";
  const border = serving ? "border-emerald-500/70" : meal.status ? "border-blue-500/50" : "border-border";
  return (
    <section aria-labelledby={meal.name} className={`rounded-2xl border bg-card p-4 shadow-sm sm:p-5 ${border}`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className={`grid size-11 place-items-center rounded-2xl ${color}`}><Icon aria-hidden className="size-6" /></div>
        <div className="flex-1">
          <h2 id={meal.name} className="text-base font-semibold tracking-tight">{meal.name}</h2>
          <p className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
            <Clock3 aria-hidden className="size-3.5" />{meal.time}
          </p>
        </div>
        {meal.status && (
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${serving
            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
            : "bg-blue-100 text-blue-800 dark:bg-blue-400/15 dark:text-blue-300"}`}>
            {meal.status}
          </span>
        )}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-border/80 pt-4 text-sm leading-relaxed text-foreground/90">
        {meal.dishes.map(dish => (
          <li key={dish} className="flex items-baseline gap-2">
            <span className="relative -top-0.5 size-1 shrink-0 rounded-full bg-muted-foreground/60" aria-hidden />{dish}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function MessMenu() {
  const menu = useTodaysMenu();
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 pb-28">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            <Utensils aria-hidden className="size-4" /> Today’s menu
          </p>
          <h1 className="text-2xl font-bold tracking-tight">South Mess</h1>
        </div>
        <p className="text-sm font-medium text-muted-foreground" aria-live="polite">
          {menu ? `${menu.day}, ${menu.date} · IST` : "Loading menu…"}
        </p>
      </header>
      <div className="grid items-start gap-4 md:grid-cols-2">
        {menu?.entries.map(meal => <MealCard key={meal.name} meal={meal} />)}
      </div>
    </div>
  );
}
