import { useEffect, useState, type ReactNode } from "react";
import { href, type Route } from "../lib/router";

const THEME_KEY = "crusaders.academy.theme";

function useTheme(): [boolean, () => void] {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  const toggle = () => {
    setDark((d) => {
      try { localStorage.setItem(THEME_KEY, d ? "light" : "dark"); } catch { /* this visit only */ }
      return !d;
    });
  };
  return [dark, toggle];
}

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const [dark, toggleTheme] = useTheme();
  const here = (name: string, id?: string) =>
    route.name === name && (id === undefined || ("id" in route && route.id === id)) ? "page" : undefined;
  const flowPath = route.name === "flow" ? (route.id.startsWith("ADM") ? "admins" : "players") : undefined;
  const nav = (to: string, label: string, current: boolean) => (
    <a href={to} aria-current={current ? "page" : undefined}
      className={`inline-flex min-h-[44px] items-center rounded-md px-3 text-sm font-semibold ${current ? "bg-brand-ink/15 text-brand-ink" : "text-brand-ink/85 hover:bg-brand-ink/10 hover:text-brand-ink"}`}>
      {label}
    </a>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded focus:bg-bg-surface focus:px-3 focus:py-2"
        onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>
        Skip to the content
      </a>
      <header className="sticky top-0 z-30 bg-brand-strong text-brand-ink shadow-sm print:hidden">
        <div className="mx-auto flex max-w-wide flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <a href={href.home()} className="mr-auto flex min-h-[44px] items-center gap-2.5" aria-label="Crusaders Academy, home">
            <img src="./favicon.svg" alt="" className="h-8 w-8 rounded-md bg-white/95 p-0.5" />
            <span className="font-display text-lg font-heading leading-tight">
              Crusaders <span className="font-sans font-normal text-brand-ink/80">Academy</span>
            </span>
          </a>
          <nav aria-label="Learning paths" className="order-last -mx-3 flex w-full flex-wrap items-center gap-1 sm:order-none sm:mx-0 sm:w-auto">
            {nav(href.path("players"), "Players", here("path", "players") === "page" || flowPath === "players")}
            {nav(href.path("admins"), "Administrators", here("path", "admins") === "page" || flowPath === "admins")}
            {nav(href.alternatives(), "Alternatives", route.name === "alternatives" || route.name === "alternative")}
            {nav(href.search(), "Search", route.name === "search")}
            {nav(href.about(), "About", route.name === "about")}
          </nav>
          <button type="button" onClick={toggleTheme} aria-pressed={dark}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-brand-ink hover:bg-brand-ink/10"
            aria-label="Dark theme">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {dark
                ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
                : <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />}
            </svg>
          </button>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-wide flex-1 px-4 pb-16 pt-6 outline-none sm:pt-10">
        {children}
      </main>
      <footer className="border-t border-border bg-bg-surface print:hidden">
        <div className="mx-auto flex max-w-wide flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-text-muted">
          <span>Crusaders Squash Control System · Academy</span>
          <span>Your progress stays on this device.</span>
        </div>
      </footer>
    </div>
  );
}
