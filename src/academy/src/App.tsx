import { useEffect } from "react";
import { Shell } from "./components/Shell";
import { content } from "./lib/content";
import { useRoute } from "./lib/router";
import { conceptById } from "./alternatives/catalog";
import { AboutPage } from "./pages/AboutPage";
import { AlternativePage, AlternativesPage } from "./pages/AlternativesPage";
import { FlowPage } from "./pages/FlowPage";
import { HomePage } from "./pages/HomePage";
import { MissingPage } from "./pages/MissingPage";
import { PathPage } from "./pages/PathPage";
import { SearchPage } from "./pages/SearchPage";

export function App() {
  const route = useRoute();

  // A new page starts at its top, and its title names it. A step change inside a flow is not a
  // new page: the flow page keeps its own scroll.
  const pageKey = route.name === "flow" ? `flow:${route.id}` : JSON.stringify(route);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pageKey]);

  let page;
  let title = "Crusaders Academy";
  switch (route.name) {
    case "home":
      page = <HomePage />;
      break;
    case "path": {
      const p = content.paths.find((x) => x.id === route.id);
      page = p ? <PathPage path={p} /> : <MissingPage what={`a path called "${route.id}"`} />;
      if (p) title = `${p.title} · Crusaders Academy`;
      break;
    }
    case "flow": {
      const f = content.flows[route.id];
      page = f ? <FlowPage key={f.id} flow={f} step={route.step} /> : <MissingPage what={`a flow called "${route.id}"`} />;
      if (f) title = `${f.id} ${f.title} · Crusaders Academy`;
      break;
    }
    case "search":
      page = <SearchPage q={route.q} />;
      title = "Search · Crusaders Academy";
      break;
    case "about":
      page = <AboutPage />;
      title = "About · Crusaders Academy";
      break;
    case "alternatives":
      page = <AlternativesPage />;
      title = "Alternative interfaces · Crusaders Academy";
      break;
    case "alternative": {
      const c = conceptById(route.id);
      page = c ? <AlternativePage key={c.id} concept={c} /> : <MissingPage what={`an alternative called "${route.id}"`} />;
      if (c) title = `${c.name} · Alternative interfaces · Crusaders Academy`;
      break;
    }
    default:
      page = <MissingPage what="that page" />;
  }

  useEffect(() => {
    document.title = title;
  }, [title]);

  return <Shell route={route}>{page}</Shell>;
}
