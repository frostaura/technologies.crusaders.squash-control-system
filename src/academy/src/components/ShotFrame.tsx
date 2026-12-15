import type { Shot } from "../content/types";

/**
 * A captured screen in the frame of the device it was captured on: a phone for the member's app,
 * a laptop browser for the admin console. The picture is a real capture of the app's build with
 * demo data (src/frontend/academy-shots), never a drawing.
 */
export function ShotFrame({ shot, address }: { shot: Shot; address?: string }) {
  if (!shot.src) return null;
  const alt = `${shot.title} — the screen as the app shows it, with demo data.`;
  if (shot.device === "phone") {
    return (
      <figure className="mx-auto w-full max-w-[20rem]">
        <div className="rounded-[2.25rem] border border-border bg-text-primary p-2.5 shadow-lg">
          <div className="overflow-hidden rounded-[1.75rem] bg-bg-surface">
            <img src={shot.src} alt={alt} className="block h-auto w-full" loading="lazy" decoding="async" />
          </div>
        </div>
        <Caption shot={shot} />
      </figure>
    );
  }
  return (
    <figure className="w-full">
      <div className="overflow-hidden rounded-xl border border-border bg-bg-surface shadow-lg">
        <div className="flex items-center gap-2 border-b border-border bg-bg-muted px-3 py-2" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-danger-strong/60" />
          <span className="h-2.5 w-2.5 rounded-full bg-warning-strong/60" />
          <span className="h-2.5 w-2.5 rounded-full bg-success-strong/60" />
          <span className="ml-2 min-w-0 flex-1 truncate rounded bg-bg-surface px-2 py-0.5 font-mono text-xs text-text-muted">
            crusaders.frostaura.net{address ?? ""}
          </span>
        </div>
        <img src={shot.src} alt={alt} className="block h-auto w-full" loading="lazy" decoding="async" />
      </div>
      <Caption shot={shot} />
    </figure>
  );
}

function Caption({ shot }: { shot: Shot }) {
  return (
    <figcaption className="mt-2 text-center text-xs text-text-muted">
      {shot.title} · <a href={shot.src} target="_blank" rel="noreferrer" className="underline underline-offset-2">open full size</a>
    </figcaption>
  );
}

/** The first app address a "Starts at" line names, e.g. "Bookings (`/bookings`)" → "/bookings". */
export function addressIn(startsAt: string): string | undefined {
  return /`(\/[^`\s]*)`/.exec(startsAt)?.[1];
}
