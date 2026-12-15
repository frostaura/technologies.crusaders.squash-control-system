import { useCallback, useRef, useState } from "react";
import { act, seed, type Action, type Club, type Outcome } from "./club";

export interface ClubApi {
  club: Club;
  run: (a: Action) => Outcome;
  reset: () => void;
}

/** One pretend club per open prototype. `run` answers synchronously, so a view can say the outcome at once. */
export function useClub(): ClubApi {
  const [club, setClub] = useState<Club>(() => seed());
  const latest = useRef<Club>(club);
  const run = useCallback((a: Action) => {
    const out = act(latest.current, a);
    latest.current = out.club;
    setClub(out.club);
    return out;
  }, []);
  const reset = useCallback(() => {
    const c = seed();
    latest.current = c;
    setClub(c);
  }, []);
  return { club, run, reset };
}
