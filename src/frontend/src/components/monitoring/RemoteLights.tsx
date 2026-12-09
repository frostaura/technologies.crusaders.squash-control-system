import { useId, useState } from "react";
import { ConfirmDialog } from "../admin/ConfirmDialog";
import { Button } from "../ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { TextLink } from "../ui/text-link";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { ApiError } from "../../lib/api";
import { REQUIRED_MARK } from "../../lib/confirmDialogCopy";
import { unsureSentence } from "../../lib/lostReply";
import { lightsSecondsLeft } from "../../lib/monitoringCopy";
import {
  REMOTE_COPY, REMOTE_REFUSALS, SWITCH_ON_DEFAULT_MINUTES, SWITCH_ON_MIN_MINUTES, SWITCH_ON_PRESETS,
  cannotSwitchLine, offDescription, remoteStateLine, remoteUnsure, remoteWhoLine, switchOnMaxMinutes, wouldOverlap,
} from "../../lib/remoteLightsCopy";
import { cn } from "../../lib/utils";
import type { ControlBoardCourt, ControlBoardRemote, ControlBoardRemoteCommand } from "../../lib/adminApi";

/**
 * A court's remote switch on its Control board tile (`device-api.md` §15): the last command's
 * state, and — off the wall — the switch the API will take now, or why neither.
 *
 * <p>
 * <b>No dead controls.</b> A switch is rendered only when the API says it will take it
 * (`can_switch_on` / `can_switch_off`); otherwise the court says why in a short line. An API with
 * no `remote` block at all gets nothing — not a disabled button, not a guess.
 * </p>
 */
export function RemoteLights(props: {
  court: ControlBoardCourt;
  /** The court's remote block as shown — the server's, or this tab's press over it. */
  remote: ControlBoardRemote | null | undefined;
  wall: boolean;
  now: number;
  timezone: string | undefined;
  generatedAt: string | null | undefined;
  onSwitchOn: (minutes: number, reason: string) => Promise<void>;
  onSwitchOff: (reason: string) => Promise<void>;
}) {
  const { court, remote, wall, timezone } = props;
  if (!remote) return null;
  // Named rather than spread: lizard's .tsx parser loses every function after a `{...props}`
  // attribute, and `make complexity` then scored the rest of this file as one function.
  const controls = wall ? null : <RemoteControls base={props} remote={remote} />;
  if (!remote.last && !controls) return null;
  return (
    <div data-remote-lights="" className="flex flex-col gap-2">
      {remote.last ? <RemoteState last={remote.last} confirmedAt={confirmedAfter(court, remote.last)} timezone={timezone} /> : null}
      {controls}
    </div>
  );
}

/**
 * When the box confirmed the switch: the command's own `confirmed_at` (§15 — the beat that confirmed
 * it). Only an API older than that field falls back to the light's confirmation time, and then only
 * when it is at or after the command.
 */
function confirmedAfter(court: ControlBoardCourt, last: ControlBoardRemoteCommand): string | null {
  if (last.state !== "confirmed") return null;
  if (last.confirmed_at !== undefined) return last.confirmed_at;
  const at = court.lights?.confirmed_at;
  if (!at) return null;
  return Date.parse(at) >= Date.parse(last.issued_at) ? at : null;
}

const STATE_TONE: Record<ControlBoardRemoteCommand["state"], string> = {
  sent: "bg-info-soft text-info-strong",
  confirmed: "bg-success-soft text-success-strong",
  not_confirmed: "bg-warning-soft text-warning-strong",
  stale: "bg-warning-soft text-warning-strong",
};

function RemoteState({ last, confirmedAt, timezone }: {
  last: ControlBoardRemoteCommand; confirmedAt: string | null; timezone: string | undefined;
}) {
  return (
    <div
      role="status"
      data-remote-state={last.state}
      className={cn("flex flex-col gap-0.5 rounded-lg px-2 py-1 text-[calc(0.8125rem*var(--board-scale,1))]", STATE_TONE[last.state])}
    >
      <span className="font-semibold">{remoteStateLine(last, confirmedAt, timezone)}</span>
      <span className="min-w-0 break-words text-[calc(0.75rem*var(--board-scale,1))]">{remoteWhoLine(last, timezone)}</span>
    </div>
  );
}

function RemoteControls({ base: props, remote }: { base: Parameters<typeof RemoteLights>[0]; remote: ControlBoardRemote }) {
  const { court } = props;
  if (!remote.can_switch_on && !remote.can_switch_off) {
    const why = cannotSwitchLine(remote.cannot_reason);
    return why
      ? <p data-remote-cannot="" className="text-[calc(0.75rem*var(--board-scale,1))] text-text-muted">{why}</p>
      : null;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {remote.can_switch_on ? (
        <SwitchOnDialog court={court} max={switchOnMaxMinutes(remote.max_minutes)} onSwitchOn={props.onSwitchOn} />
      ) : null}
      {remote.can_switch_off ? (
        <SwitchOffDialog
          court={court}
          minutesLeft={minutesLeft(court, props.now, props.generatedAt)}
          onSwitchOff={props.onSwitchOff}
        />
      ) : null}
    </div>
  );
}

/** The game's minutes left: the lights' own time where there is one, else the booking's. */
function minutesLeft(court: ControlBoardCourt, now: number, generatedAt: string | null | undefined): number | null {
  const seconds = lightsSecondsLeft(court.lights, now, generatedAt);
  if (seconds !== null) return Math.ceil(seconds / 60);
  return court.current?.minutes_remaining ?? null;
}

/** A refusal's words: `would_overlap` carries the minutes that fit; a lost reply was read back. */
function describeRemote(kind: "on" | "off", court: string) {
  return (error: unknown): string | null => {
    const unsure = unsureSentence(error, remoteUnsure(kind, court));
    if (unsure) return unsure;
    if (error instanceof ApiError && error.code === "would_overlap") {
      const fits = error.detail("fits_minutes");
      return wouldOverlap(typeof fits === "number" ? fits : null);
    }
    return null;
  };
}

function parseMinutes(text: string, max: number): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const value = Number(text.trim());
  return value >= SWITCH_ON_MIN_MINUTES && value <= max ? value : null;
}

function SwitchOnDialog({ court, max, onSwitchOn }: {
  court: ControlBoardCourt; max: number; onSwitchOn: (minutes: number, reason: string) => Promise<void>;
}) {
  const defaultMinutes = Math.min(SWITCH_ON_DEFAULT_MINUTES, max);
  const presets = SWITCH_ON_PRESETS.filter((p) => p <= max);
  const [minutesText, setMinutesText] = useState(String(defaultMinutes));
  const [reason, setReason] = useState("");
  const presetsLabel = useId();
  const minutes = parseMinutes(minutesText, max);
  const preset = presets.find((p) => p === minutes);
  return (
    <ConfirmDialog
      trigger={<Button variant="outline" size="sm">{REMOTE_COPY.switchOn}</Button>}
      tone="primary"
      title={REMOTE_COPY.onTitle(court.name)}
      description={REMOTE_COPY.onDescription}
      confirmLabel={REMOTE_COPY.onConfirm}
      action={REMOTE_COPY.onAction}
      codes={REMOTE_REFUSALS}
      describe={describeRemote("on", court.name)}
      notReady={reason.trim() === "" || minutes === null}
      notReadyMessage={reason.trim() === "" ? REMOTE_COPY.reasonMissing : REMOTE_COPY.minutesMissing(max)}
      onConfirm={async () => {
        await onSwitchOn(minutes!, reason.trim());
        setReason("");
        setMinutesText(String(defaultMinutes));
      }}
    >
      <ReasonField value={reason} onChange={setReason} placeholder={REMOTE_COPY.onPlaceholder} />
      <div className="flex flex-col gap-2">
        <p id={presetsLabel} className="text-sm font-semibold text-text-primary">{REMOTE_COPY.minutesLabel}</p>
        <ToggleGroup
          type="single" variant="outline" value={preset === undefined ? "" : String(preset)}
          onValueChange={(value) => { if (value) setMinutesText(value); }}
          role="radiogroup" aria-labelledby={presetsLabel}
          className="grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,6.5rem),1fr))]"
        >
          {presets.map((p) => (
            <ToggleGroupItem key={p} value={String(p)}>{`${p} minutes`}</ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Field invalid={minutes === null}>
          <FieldLabel>{REMOTE_COPY.minutesField(max)}</FieldLabel>
          <Input
            type="number" inputMode="numeric" min={SWITCH_ON_MIN_MINUTES} max={max} step={1}
            value={minutesText} onChange={(e) => setMinutesText(e.target.value)}
          />
          <FieldError>{minutes === null ? REMOTE_COPY.minutesMissing(max) : null}</FieldError>
          <FieldDescription>{REMOTE_COPY.minutesHelp(max)}</FieldDescription>
        </Field>
      </div>
    </ConfirmDialog>
  );
}

function SwitchOffDialog({ court, minutesLeft: left, onSwitchOff }: {
  court: ControlBoardCourt; minutesLeft: number | null; onSwitchOff: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const member = court.current?.booked_by ?? null;
  const who = member?.name ?? court.current?.label ?? null;
  return (
    <ConfirmDialog
      trigger={<Button variant="danger-soft" size="sm">{REMOTE_COPY.switchOff}</Button>}
      tone="danger"
      title={REMOTE_COPY.offTitle(court.name)}
      description={offDescription(who, left)}
      confirmLabel={REMOTE_COPY.offConfirm}
      cancelLabel={REMOTE_COPY.offCancel}
      action={REMOTE_COPY.offAction}
      codes={REMOTE_REFUSALS}
      describe={describeRemote("off", court.name)}
      notReady={reason.trim() === ""}
      notReadyMessage={REMOTE_COPY.reasonMissing}
      onConfirm={async () => {
        await onSwitchOff(reason.trim());
        setReason("");
      }}
    >
      <ReasonField value={reason} onChange={setReason} placeholder={REMOTE_COPY.offPlaceholder} />
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-text-primary" data-no-refund="">
        <span>{REMOTE_COPY.noRefund}</span>
        {member?.user_id ? (
          <TextLink to={`/admin/members/${member.user_id}/wallet`}>{REMOTE_COPY.memberRecord(member.name)}</TextLink>
        ) : null}
      </p>
    </ConfirmDialog>
  );
}

/** The required reason, the house way: "(required)" beside the label, `aria-required`. */
function ReasonField({ value, onChange, placeholder }: { value: string; onChange: (next: string) => void; placeholder: string }) {
  return (
    <Field>
      <span className="flex flex-wrap items-baseline gap-x-1.5">
        <FieldLabel>{REMOTE_COPY.reasonLabel}</FieldLabel>
        <span aria-hidden="true" className="text-sm text-text-secondary">{REQUIRED_MARK}</span>
      </span>
      <Textarea
        rows={2}
        value={value}
        required
        aria-required="true"
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      <FieldDescription>{REMOTE_COPY.reasonHelp}</FieldDescription>
    </Field>
  );
}
