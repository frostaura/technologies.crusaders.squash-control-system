namespace Crusaders.Mainframe.Api.Domain;

/// <summary>Which way an admin switched a court from the console (device-api.md §15).</summary>
public enum CourtLightCommandKind
{
    /// <summary>§15.1: a free club session the snapshot lights. No firmware change — the reconcile does it.</summary>
    On = 0,

    /// <summary>§15.2: an explicit off, carried to an <c>rc:1</c> box in the heartbeat's <c>lights_off</c>.</summary>
    Off = 1,
}

/// <summary>
/// One switch an admin made from the Control board — who, when, why, which court — and what the
/// box has said about it since.
///
/// <para>
/// <b>Both directions in one table, because the console asks one question of them:</b> "what was
/// the last thing anybody did to this court from here, and did the box do it?" An on and an off
/// are read back the same way, so two tables would be one union on every board read.
/// </para>
///
/// <para>
/// <b>An off is a command the box acknowledges; an on is not.</b> The off rides the heartbeat
/// until the box answers it in <c>lights_off_done</c> (<see cref="Result"/>, <see cref="AckedAt"/>)
/// or it expires. The on is a booking the snapshot already lights, so its only evidence is the
/// box's own <c>relay_state</c> reporting the relay closed after <see cref="IssuedAt"/>
/// (<see cref="ConfirmedAt"/>). Neither is ever re-issued: a switch that did not land is shown as
/// not confirmed, and the admin decides what to do next.
/// </para>
/// </summary>
public sealed class CourtLightCommand : ITenantScoped
{
    /// <summary>The widest reason kept — the booking label it becomes for an on (<c>bookings.BlockLabel</c>).</summary>
    public const int ReasonMaxLength = 128;

    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid CourtId { get; set; }

    /// <summary>The court's number when it was switched, for the change record and the wire.</summary>
    public int CourtNumber { get; set; }

    /// <summary>The box the command is for — the one driving the court when it was issued.</summary>
    public Guid DeviceId { get; set; }

    /// <summary>That box's relay for the court: the index into its court list, never a court number.</summary>
    public int Relay { get; set; }

    public CourtLightCommandKind Kind { get; set; }

    /// <summary>
    /// The snapshot <c>ref</c> the command is about: the booking in play (an off) or the club
    /// session created (an on), first eight hex; <c>-</c> for an off sent while the server believed
    /// the court dark and the box last said it was lit.
    /// </summary>
    public string Ref { get; set; } = "-";

    /// <summary>The club session an on created, or the booking in play an off ended; null for an off with <c>ref</c> <c>-</c>.</summary>
    public Guid? BookingId { get; set; }

    /// <summary>How long an on was for. Null for an off.</summary>
    public int? Minutes { get; set; }

    public string Reason { get; set; } = "";
    public DateTimeOffset IssuedAt { get; set; }
    public Guid IssuedByUserId { get; set; }

    /// <summary>An off: when the box answered it in <c>lights_off_done</c>. Null while unanswered.</summary>
    public DateTimeOffset? AckedAt { get; set; }

    /// <summary>An off: the box's answer — <c>off</c>, <c>dark</c> or <c>stale</c> (§15.2).</summary>
    public string? Result { get; set; }

    /// <summary>An on: the first heartbeat after <see cref="IssuedAt"/> whose <c>relay_state</c> had the relay closed.</summary>
    public DateTimeOffset? ConfirmedAt { get; set; }

    /// <summary>
    /// The eight lowercase hex the wire names the command by (<c>&lt;cmd&gt;|&lt;relay&gt;|&lt;ref&gt;</c>):
    /// the first eight of the id, as a booking's ref is the first eight of its id.
    /// </summary>
    public string Cmd => CmdOf(Id);

    /// <summary>The wire's command id for <paramref name="id"/>.</summary>
    public static string CmdOf(Guid id) => id.ToString("N")[..8];
}
