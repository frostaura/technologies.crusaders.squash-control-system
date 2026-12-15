import { useEffect, useState } from "react";

/**
 * Hash routing, so the site works under GitHub Pages' sub-path and from disk.
 *
 *   #/                         home
 *   #/path/players             a learning path
 *   #/flow/PLY-03              a flow, at its first step
 *   #/flow/PLY-03/step/2       a flow, at step 2 (1-based) — the step is the address
 *   #/search?q=…               search
 *   #/about                    about this academy
 *   #/alternatives             alternative interfaces (proposals, not the product)
 *   #/alternatives/ask         one alternative, with its working prototype
 */
export type Route =
  | { name: "home" }
  | { name: "path"; id: string }
  | { name: "flow"; id: string; step: number }
  | { name: "search"; q: string }
  | { name: "about" }
  | { name: "alternatives" }
  | { name: "alternative"; id: string }
  | { name: "missing"; hash: string };

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, "") || "/";
  const [pathname, query = ""] = raw.split("?");
  const parts = pathname.split("/").filter(Boolean).map(decodeURIComponent);
  if (parts.length === 0) return { name: "home" };
  if (parts[0] === "path" && parts[1] && parts.length === 2) return { name: "path", id: parts[1] };
  if (parts[0] === "flow" && parts[1]) {
    if (parts.length === 2) return { name: "flow", id: parts[1], step: 1 };
    if (parts.length === 4 && parts[2] === "step" && /^\d+$/.test(parts[3])) {
      return { name: "flow", id: parts[1], step: Math.max(1, Number(parts[3])) };
    }
  }
  if (parts[0] === "search" && parts.length === 1) return { name: "search", q: new URLSearchParams(query).get("q") ?? "" };
  if (parts[0] === "about" && parts.length === 1) return { name: "about" };
  if (parts[0] === "alternatives" && parts.length === 1) return { name: "alternatives" };
  if (parts[0] === "alternatives" && parts.length === 2) return { name: "alternative", id: parts[1] };
  return { name: "missing", hash: raw };
}

export const href = {
  home: () => "#/",
  path: (id: string) => `#/path/${id}`,
  flow: (id: string, step?: number) => (step && step > 1 ? `#/flow/${id}/step/${step}` : `#/flow/${id}`),
  search: (q = "") => (q ? `#/search?q=${encodeURIComponent(q)}` : "#/search"),
  about: () => "#/about",
  alternatives: () => "#/alternatives",
  alternative: (id: string) => `#/alternatives/${id}`,
};

export function go(to: string, replace = false) {
  if (replace) history.replaceState(null, "", to);
  else history.pushState(null, "", to);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", on);
    window.addEventListener("popstate", on);
    return () => {
      window.removeEventListener("hashchange", on);
      window.removeEventListener("popstate", on);
    };
  }, []);
  return route;
}
