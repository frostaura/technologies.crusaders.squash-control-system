/**
 * Reads the capture's key list out of `src/frontend/academy-shots/shots.ts` as text. The file is
 * the frontend's (it is compiled by the frontend's toolchain, beside its fixtures), so the academy
 * reads its literal entries rather than importing it across two packages.
 */
import type { Shot } from "../src/content/types.ts";

export function parseShotList(source: string): Shot[] {
  const out: Shot[] = [];
  const objects = source.match(/\{[^{}]*\bkey:\s*["'][^"']+["'][^{}]*\}/g) ?? [];
  for (const obj of objects) {
    const key = /\bkey:\s*["']([^"']+)["']/.exec(obj)?.[1];
    const device = /\bdevice:\s*["'](phone|laptop)["']/.exec(obj)?.[1] as Shot["device"] | undefined;
    const title = /\btitle:\s*(["'])((?:(?!\1).)*)\1/.exec(obj)?.[2] ?? key ?? "";
    if (key && device) out.push({ key, device, title });
  }
  return out;
}
