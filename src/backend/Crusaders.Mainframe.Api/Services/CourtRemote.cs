using System.Text.Json;
using Crusaders.Mainframe.Api.Domain;
using Crusaders.Mainframe.Api.Persistence;
using Crusaders.Mainframe.Api.Services.Realtime;
using Microsoft.EntityFrameworkCore;

namespace Crusaders.Mainframe.Api.Services;

/// <summary>
/// Switching a court from the console (device-api.md §15): the rules both the endpoints and the
/// Control board read, the <c>lights_off</c> wire, and what the box's heartbeat says back.
///
/// <para>
/// <b>One rule set, read in two places.</b> The board shows <c>can_switch_on</c> /
/// <c>can_switch_off</c> and the endpoints refuse with the same codes, from <see cref="Assess"/>,
/// so a button the board offers is a request the server accepts — the rule the settings bounds
/// already follow (FA-2/BA-05 were a client range that drifted from the server's).
/// </para>
/// </summary>
public static class CourtRemote
{
    /// <summary>An off is re-sent on every beat until the box answers it, for at most this long; an unconfirmed switch then reads <c>not_confirmed</c>.</summary>
    public const int ExpirySeconds = 120;

    /// <summary>The most <c>lights_off</c> elements one answer carries — one per relay of a four-relay box.</summary>
    public const int MaxLightsOff = 4;

    /// <summary>How far back a box's unanswered commands are read on each beat. Wider than any expiry; a bound on the read, not a rule.</summary>
    private static readonly TimeSpan PendingWindow = TimeSpan.FromDays(1);

    public const string CourtNotFound = "court_not_found";
    public const string CourtInactive = "court_inactive";
    public const string CourtNotOnDevice = "court_not_on_device";
    public const string RestoreDisabled = "restore_disabled";
    public const string CourtInUse = "court_in_use";
    public const string WouldOverlap = "would_overlap";
    public const string BoxCannotSwitchOff = "box_cannot_switch_off";
    public const string AlreadyOff = "already_off";
    public const string ReasonRequired = "reason_required";
    public const string ReasonTooLong = "reason_too_long";
    public const string MinutesOutOfRange = "minutes_out_of_range";

    /// <summary>The three answers a box gives an off in <c>lights_off_done</c> (§15.2).</summary>
    public const string ResultOff = "off";
    public const string ResultDark = "dark";
    public const string ResultStale = "stale";

    /// <summary>
    /// The box a court is switched through: the freshest ACKNOWLEDGED, enabled, in-service court
    /// box claiming it. An auto-registered board's court map is a guess until an admin confirms it
    /// (BR-13) — it is not sent the snapshot, so it could never light a club session, and an off
    /// sent to it would be an off to a court it may not drive.
    /// </summary>
    public static Device? BoxFor(IEnumerable<Device> devices, int courtNumber)
    {
        return devices
            .Where(d => d.Kind == DeviceKind.CourtBox && d.Enabled && d.OutOfServiceSince is null
                        && Endpoints.MemberCodeHeartbeat.Acknowledged(d) && d.CourtNumbers.Contains(courtNumber))
            .OrderByDescending(d => d.LastSeenAt ?? DateTimeOffset.MinValue)
            .ThenBy(d => d.DeviceCode, StringComparer.Ordinal)
            .FirstOrDefault();
    }

    /// <summary>
    /// Anything holding the court now: a booking or block spanning the instant, or a checked-in
    /// booking already lit inside its cue window — the snapshot's own "in play" (§3). A club
    /// session over either would collide with the slot exclusion, or light a court a member is on.
    /// </summary>
    public static bool InUse(IEnumerable<Booking> onCourt, DateTimeOffset now, int cueMinutes)
    {
        var cued = now.AddMinutes(Math.Max(0, cueMinutes));
        return onCourt.Any(b => b.Status != BookingStatus.Cancelled && b.EndsAt > now
                                && (b.StartsAt <= now || (b.CheckedInAt is not null && b.StartsAt <= cued)));
    }

    /// <summary>
    /// What the console may do to one court, and — when the switch that applies cannot be made —
    /// why, as the endpoint's own refusal code. "The switch that applies" is off for a lit court
    /// and on for a dark one; <c>CannotReason</c> is null when that one is available.
    /// </summary>
    public static RemoteAssessment Assess(RemoteFacts f)
    {
        if (f.Box is null) return new(false, false, CourtNotOnDevice);
        var canOff = f.Lit && DeviceCaps.Has(f.Box, DeviceCaps.Rc1);
        if (f.Lit) return new(false, canOff, canOff ? null : BoxCannotSwitchOff);
        if (!f.CourtActive) return new(false, false, CourtInactive);
        if (!f.RestoreEnabled) return new(false, false, RestoreDisabled);
        if (f.InUse) return new(false, false, CourtInUse);
        return new(true, false, null);
    }

    /// <summary>
    /// Where a switch stands (§15): <c>confirmed</c> once the box said so, <c>stale</c> for an off
    /// the box found lit for a different game, <c>not_confirmed</c> past <see cref="ExpirySeconds"/>
    /// with no word, <c>sent</c> until then. An answer that arrives after the expiry still wins: the
    /// console says what the box last said, never what the clock guessed.
    /// </summary>
    public static string StateOf(CourtLightCommand c, DateTimeOffset now)
    {
        if (c.Kind == CourtLightCommandKind.On && c.ConfirmedAt is not null) return "confirmed";
        if (c.Kind == CourtLightCommandKind.Off && c.Result is ResultOff or ResultDark) return "confirmed";
        if (c.Kind == CourtLightCommandKind.Off && c.Result == ResultStale) return "stale";
        return (now - c.IssuedAt).TotalSeconds > ExpirySeconds ? "not_confirmed" : "sent";
    }

    /// <summary>
    /// When the box confirmed a switch: an on, the beat whose <c>relay_state</c> had the relay closed;
    /// an off, the beat that answered it <c>off</c> or <c>dark</c>. A <c>stale</c> answer confirmed
    /// nothing, so it has no time here (its state says so).
    /// </summary>
    public static DateTimeOffset? ConfirmedAtOf(CourtLightCommand c)
    {
        if (c.Kind == CourtLightCommandKind.On) return c.ConfirmedAt;
        return c.Result is ResultOff or ResultDark ? c.AckedAt : null;
    }

    /// <summary>
    /// The <c>remote</c> block on a Control board tile — the shape the console builds against.
    /// <c>max_minutes</c> is the longest on the endpoint accepts (<paramref name="maxMinutes"/>), so the
    /// console never offers a length the server refuses.
    /// </summary>
    public static Dictionary<string, object?> Block(RemoteAssessment a, CourtLightCommand? last, string? issuedByName, int maxMinutes, DateTimeOffset now)
    {
        return new Dictionary<string, object?>
        {
            ["can_switch_on"] = a.CanSwitchOn,
            ["can_switch_off"] = a.CanSwitchOff,
            ["cannot_reason"] = a.CannotReason,
            ["max_minutes"] = maxMinutes,
            ["last"] = last is null ? null : new Dictionary<string, object?>
            {
                ["kind"] = last.Kind == CourtLightCommandKind.On ? "on" : "off",
                ["issued_at"] = last.IssuedAt,
                ["issued_by_name"] = issuedByName,
                ["reason"] = last.Reason,
                ["state"] = StateOf(last, now),
                ["confirmed_at"] = ConfirmedAtOf(last),
            },
        };
    }

    /// <summary>A reason as kept: trimmed, null when there is none. Its length is the endpoint's to refuse.</summary>
    public static string? ReasonOf(string? raw)
    {
        var text = raw?.Trim();
        return string.IsNullOrEmpty(text) ? null : text;
    }

    /// <summary>
    /// The heartbeat's half (§15.2): the box's <c>lights_off_done</c> answers recorded, any on it
    /// has now lit confirmed from <c>relay_state</c>, and the offs still owed — for an <c>rc:1</c>
    /// box — as this beat's <c>lights_off</c>. One read of the box's open commands serves all three.
    /// Answers are applied FIRST, so an off the box has just answered is never sent again.
    /// </summary>
    /// <returns>The offs to send (null: none, or not <c>rc:1</c>), and the courts whose switch changed state.</returns>
    public static async Task<(IReadOnlyList<string>? LightsOff, HashSet<Guid> Changed)> NoteBeatAsync(
        MainframeDbContext db, Device device, BeatReport report, DateTimeOffset now, CancellationToken ct)
    {
        var since = now - PendingWindow;
        var open = await db.CourtLightCommands
            .Where(c => c.DeviceId == device.Id && c.IssuedAt > since
                        && ((c.Kind == CourtLightCommandKind.Off && c.AckedAt == null)
                            || (c.Kind == CourtLightCommandKind.On && c.ConfirmedAt == null)))
            .OrderBy(c => c.IssuedAt)
            .ToListAsync(ct);
        if (open.Count == 0) return (null, []);

        var changed = new HashSet<Guid>();
        var answers = Answers(report.LightsOffDone);
        foreach (var off in open.Where(c => c.Kind == CourtLightCommandKind.Off))
        {
            if (!answers.TryGetValue(off.Cmd, out var result)) continue;
            off.AckedAt = now;
            off.Result = result;
            changed.Add(off.CourtId);
        }

        // "Lit after issued_at": this beat's report was made after the switch, so a closed relay is
        // the box having lit it. An absent relay_state is no report, never "dark" (BR-12).
        if (report.Closed is { } closed)
        {
            foreach (var on in open.Where(c => c.Kind == CourtLightCommandKind.On && c.IssuedAt < now && closed.Contains(c.Relay)))
            {
                on.ConfirmedAt = now;
                changed.Add(on.CourtId);
            }
        }

        return (LightsOffWire(device, open, now), changed);
    }

    /// <summary>What the box said this beat: its <c>lights_off_done</c>, and the relays its <c>relay_state</c> has closed (null: no report).</summary>
    public sealed record BeatReport(IReadOnlyList<string?>? LightsOffDone, HashSet<int>? Closed);

    /// <summary>The <c>lights_off</c> elements still owed: unanswered, inside the expiry, newest four, written oldest first.</summary>
    private static List<string>? LightsOffWire(Device device, List<CourtLightCommand> open, DateTimeOffset now)
    {
        if (!DeviceCaps.Has(device, DeviceCaps.Rc1)) return null;
        var owed = open
            .Where(c => c.Kind == CourtLightCommandKind.Off && c.AckedAt is null
                        && c.IssuedAt <= now && (now - c.IssuedAt).TotalSeconds <= ExpirySeconds)
            .TakeLast(MaxLightsOff)
            .Select(c => $"{c.Cmd}|{c.Relay}|{c.Ref}")
            .ToList();
        return owed.Count == 0 ? null : owed;
    }

    /// <summary>
    /// <c>"&lt;cmd&gt;|&lt;result&gt;"</c> elements, by command. One unreadable element costs only itself —
    /// the roster parser's rule — and a result outside the three the contract names is not an answer.
    /// </summary>
    private static Dictionary<string, string> Answers(IReadOnlyList<string?>? done)
    {
        var answers = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var element in done ?? [])
        {
            var parts = element?.Split('|');
            if (parts is not { Length: >= 2 }) continue;
            var cmd = parts[0].ToLowerInvariant();
            if (cmd.Length != 8 || parts[1] is not (ResultOff or ResultDark or ResultStale)) continue;
            answers.TryAdd(cmd, parts[1]);
        }
        return answers;
    }

    /// <summary>
    /// Pushes each court's fresh <c>remote</c> block onto the Control board's live channel, AFTER the
    /// caller's commit — the same "court" delta the light state publishes, which the console merges
    /// into the tile it already holds. Returns the blocks, so an endpoint can answer with the one it
    /// pushed.
    /// </summary>
    public static async Task<Dictionary<Guid, Dictionary<string, object?>>> PublishAsync(
        ControlBoardReader board, IRealtimeBus bus, Guid tenantId, IReadOnlyCollection<Guid> courtIds, CancellationToken ct)
    {
        if (courtIds.Count == 0) return [];
        var blocks = await board.RemoteBlocksAsync(courtIds, ct);
        foreach (var (courtId, (number, remote)) in blocks)
        {
            var payload = JsonSerializer.Serialize(new Dictionary<string, object?>
            {
                ["court_id"] = courtId,
                ["court_number"] = number,
                ["remote"] = remote,
            });
            bus.Publish(RealtimeTopic.ControlBoard(tenantId), new RealtimeMessage("court", payload));
        }
        return blocks.ToDictionary(b => b.Key, b => b.Value.Remote);
    }
}

/// <summary>What <see cref="CourtRemote.Assess"/> decides from.</summary>
/// <param name="Box">The court's box (<see cref="CourtRemote.BoxFor"/>), or null.</param>
/// <param name="Lit">The server has the court in play, or the box last said it was lit.</param>
/// <param name="CourtActive">The court is on the grid.</param>
/// <param name="RestoreEnabled"><c>relay_restore_enabled</c>: without it the box never lights a snapshot entry.</param>
/// <param name="InUse"><see cref="CourtRemote.InUse"/>.</param>
public sealed record RemoteFacts(Device? Box, bool Lit, bool CourtActive, bool RestoreEnabled, bool InUse);

/// <summary>What the console may do to one court, and the refusal code when the switch that applies is unavailable.</summary>
public sealed record RemoteAssessment(bool CanSwitchOn, bool CanSwitchOff, string? CannotReason);
