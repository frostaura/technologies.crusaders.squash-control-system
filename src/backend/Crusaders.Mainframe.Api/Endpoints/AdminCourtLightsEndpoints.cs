using Crusaders.Mainframe.Api.Domain;
using Crusaders.Mainframe.Api.Multitenancy;
using Crusaders.Mainframe.Api.Persistence;
using Crusaders.Mainframe.Api.Services;
using Crusaders.Mainframe.Api.Services.Realtime;
using Microsoft.EntityFrameworkCore;

namespace Crusaders.Mainframe.Api.Endpoints;

/// <summary>
/// Switching a court's lights from the Control board (device-api.md §15, founder 2026-12-09):
/// <c>POST /api/v1/admin/courts/{courtNumber}/lights/on</c> and <c>…/lights/off</c>.
///
/// <para>
/// <b>Neither touches a relay.</b> An on is a free club session the box lights through its own
/// snapshot reconcile; an off is a command the box carries out and answers on its next beat. The
/// console learns what happened from the box, never from this request — which is why the answer
/// carries the court's <c>remote</c> block with <c>state</c> <c>sent</c>, and the live channel
/// carries the rest.
/// </para>
///
/// <para>
/// <b>Every switch says who, when and why</b>: the reason is required, and the switch is on the
/// change record in the same save as the row it describes.
/// </para>
/// </summary>
public static class AdminCourtLightsEndpoints
{
    public static IEndpointRouteBuilder MapAdminCourtLightsEndpoints(this IEndpointRouteBuilder app)
    {
        var lights = app.MapGroup("/api/v1/admin/courts/{courtNumber:int}/lights").RequireAuthorization(p => p.RequireRole("admin"));
        lights.MapPost("/on", OnAsync);
        lights.MapPost("/off", OffAsync);
        return app;
    }

    /// <summary>§15.1: a club session from now, charged to nobody, checked in, labelled with the reason.</summary>
    private static async Task<IResult> OnAsync(
        int courtNumber, LightsOnRequest req, [AsParameters] CourtLightsServices services, HttpContext ctx, CancellationToken ct)
    {
        if (ReasonRefusal(req.Reason) is { } badReason) return badReason;
        var s = await services.Settings.GetAsync(ct);
        var max = DeviceExtendEndpoint.MaxMinutesFor(s);
        if (req.Minutes is not { } minutes || minutes < 1 || minutes > max)
        {
            return Results.BadRequest(new { error = CourtRemote.MinutesOutOfRange, max_minutes = max });
        }

        var now = services.Clock.GetUtcNow().Storable();
        if (await TargetAsync(services.Db, courtNumber, now, ct) is not { } target)
        {
            return Results.NotFound(new { error = CourtRemote.CourtNotFound });
        }

        // A court the box says is lit, or one held now, is "in use" whatever the reason: a session
        // over it would collide with the slot exclusion, or light a court somebody is already on.
        var inUse = CourtRemote.InUse(target.OnCourt, now, BookingCodeWindow.CueMinutes(s))
                    || target.Light?.ConfirmedState == LightState.On;
        var assessed = CourtRemote.Assess(new RemoteFacts(
            target.Box, Lit: false, target.Court.IsActive, BoxSettings.RelayRestoreEnabled(s), inUse));
        if (!assessed.CanSwitchOn) return Results.Conflict(new { error = assessed.CannotReason });

        var fits = MinutesFree(target.OnCourt, now, minutes);
        if (fits < minutes) return Results.Conflict(new { error = CourtRemote.WouldOverlap, max_minutes = fits });

        return await CreateSessionAsync(services, target, new Switch(now, minutes, CourtRemote.ReasonOf(req.Reason)!, ctx.User.Id() ?? Guid.Empty), ct);
    }

    /// <summary>§15.2: an off command for an <c>rc:1</c> box, ending the chained run in play — no refund.</summary>
    private static async Task<IResult> OffAsync(
        int courtNumber, LightsOffRequest req, [AsParameters] CourtLightsServices services, HttpContext ctx, CancellationToken ct)
    {
        if (ReasonRefusal(req.Reason) is { } badReason) return badReason;
        var now = services.Clock.GetUtcNow().Storable();
        if (await TargetAsync(services.Db, courtNumber, now, ct) is not { } target)
        {
            return Results.NotFound(new { error = CourtRemote.CourtNotFound });
        }
        if (target.Box is not { } box) return Results.Conflict(new { error = CourtRemote.CourtNotOnDevice });
        if (!DeviceCaps.Has(box, DeviceCaps.Rc1)) return Results.Conflict(new { error = CourtRemote.BoxCannotSwitchOff });

        // The snapshot's own answer (§3), so the off names exactly the ref the box was told to light —
        // a member's OFF already taken into account. Dark there, the box's last word decides: lit with
        // nothing the server knows of is still a court the admin may switch off, by `-`.
        var s = await services.Settings.GetAsync(ct);
        var relay = box.CourtNumbers.IndexOf(courtNumber);
        var snapshot = await RelayRestorePlan.SnapshotAsync(services.Db, box, now, ct, BookingCodeWindow.CueMinutes(s));
        var inPlay = snapshot.FirstOrDefault(e => e.Relay == relay)?.Item;
        if (inPlay is null && target.Light?.ConfirmedState != LightState.On)
        {
            return Results.Conflict(new { error = CourtRemote.AlreadyOff });
        }

        var command = new CourtLightCommand
        {
            TenantId = target.Court.TenantId,
            CourtId = target.Court.Id,
            CourtNumber = courtNumber,
            DeviceId = box.Id,
            Relay = relay,
            Kind = CourtLightCommandKind.Off,
            Ref = inPlay?.Reference ?? "-",
            BookingId = inPlay?.BookingId,
            Reason = CourtRemote.ReasonOf(req.Reason)!,
            IssuedAt = now,
            IssuedByUserId = ctx.User.Id() ?? Guid.Empty,
        };
        services.Db.CourtLightCommands.Add(command);
        await services.Changes.StageAsync(ChangeOf(target, command, CourtLightCommandKind.Off), ct);
        await services.Db.SaveChangesAsync(ct);

        return Results.Ok(await AnswerAsync(services, target.Court, command, ct));
    }

    /// <summary>The reason refusal both switches share: required, and no longer than the column.</summary>
    private static IResult? ReasonRefusal(string? raw)
    {
        var reason = CourtRemote.ReasonOf(raw);
        if (reason is null) return Results.BadRequest(new { error = CourtRemote.ReasonRequired });
        return reason.Length > CourtLightCommand.ReasonMaxLength
            ? Results.BadRequest(new { error = CourtRemote.ReasonTooLong, max = CourtLightCommand.ReasonMaxLength })
            : null;
    }

    /// <summary>The whole minutes from <paramref name="now"/> before the next booking on the court, up to <paramref name="wanted"/>.</summary>
    private static int MinutesFree(List<Booking> onCourt, DateTimeOffset now, int wanted)
    {
        var end = now.AddMinutes(wanted);
        var next = onCourt
            .Where(b => b.Status != BookingStatus.Cancelled && b.StartsAt > now && b.StartsAt < end)
            .Select(b => (DateTimeOffset?)b.StartsAt)
            .Min();
        return next is { } at ? (int)Math.Floor((at - now).TotalMinutes) : wanted;
    }

    /// <summary>One switch's inputs, for the session it creates.</summary>
    private sealed record Switch(DateTimeOffset Now, int Minutes, string Reason, Guid Actor);

    private static async Task<IResult> CreateSessionAsync(CourtLightsServices services, Target target, Switch on, CancellationToken ct)
    {
        var box = target.Box!;
        var bookingId = Guid.NewGuid();
        var command = new CourtLightCommand
        {
            TenantId = target.Court.TenantId,
            CourtId = target.Court.Id,
            CourtNumber = target.Court.CourtNumber,
            DeviceId = box.Id,
            Relay = box.CourtNumbers.IndexOf(target.Court.CourtNumber),
            Kind = CourtLightCommandKind.On,
            Ref = RelayRestorePlan.ReferenceOf(bookingId),
            BookingId = bookingId,
            Minutes = on.Minutes,
            Reason = on.Reason,
            IssuedAt = on.Now,
            IssuedByUserId = on.Actor,
        };

        // Staged on the context the block service saves, so the session, its switch row, the audit
        // row and the change record commit together — and a lost slot race detaches all of them.
        services.Db.CourtLightCommands.Add(command);
        var created = await services.Blocks.CreateClubSessionAsync(
            new ClubSession(target.Court, on.Now, on.Minutes, on.Reason, bookingId),
            ChangeOf(target, command, CourtLightCommandKind.On), ct);
        if (created is not BookingResult.Ok) return Results.Conflict(new { error = CourtRemote.CourtInUse });

        return Results.Ok(await AnswerAsync(services, target.Court, command, ct));
    }

    /// <summary>The change-record row: who (the recorder resolves the actor), which court, why, and what was sent.</summary>
    private static AdminChange ChangeOf(Target target, CourtLightCommand command, CourtLightCommandKind kind)
    {
        return new AdminChange(
            Action: kind == CourtLightCommandKind.On ? AdminChangeActions.CourtLightsSwitchedOn : AdminChangeActions.CourtLightsSwitchedOff,
            ActorUserId: command.IssuedByUserId,
            SubjectKind: AdminChangeSubjects.Court,
            SubjectId: target.Court.Id,
            SubjectLabel: target.Court.Name,
            Reason: command.Reason,
            After: new Dictionary<string, object?>
            {
                ["court_number"] = command.CourtNumber,
                ["minutes"] = command.Minutes,
                ["booking_id"] = command.BookingId,
                ["device_code"] = target.Box?.DeviceCode,
                ["command"] = command.Cmd,
            });
    }

    /// <summary>Pushes the court's fresh <c>remote</c> block onto the live channel and answers with it.</summary>
    private static async Task<object> AnswerAsync(CourtLightsServices services, Court court, CourtLightCommand command, CancellationToken ct)
    {
        var blocks = await CourtRemote.PublishAsync(services.Board, services.Bus, services.Tenant.TenantId, [court.Id], ct);
        return new Dictionary<string, object?>
        {
            ["court_id"] = court.Id,
            ["court_number"] = court.CourtNumber,
            ["command"] = command.Cmd,
            ["booking_id"] = command.BookingId,
            ["remote"] = blocks.GetValueOrDefault(court.Id),
        };
    }

    /// <summary>The court, its box, the bookings that could hold it from now, and the box's last word on it.</summary>
    private sealed record Target(Court Court, Device? Box, List<Booking> OnCourt, CourtLightState? Light);

    private static async Task<Target?> TargetAsync(MainframeDbContext db, int courtNumber, DateTimeOffset now, CancellationToken ct)
    {
        var court = await db.Courts.FirstOrDefaultAsync(c => c.CourtNumber == courtNumber, ct);
        if (court is null) return null;

        var boxes = await db.Devices.AsNoTracking().Where(d => d.Kind == DeviceKind.CourtBox).ToListAsync(ct);
        var horizon = now.AddDays(1);
        var onCourt = await db.Bookings.AsNoTracking()
            .Where(b => b.CourtId == court.Id && b.Status != BookingStatus.Cancelled && b.EndsAt > now && b.StartsAt < horizon)
            .ToListAsync(ct);
        var light = await db.CourtLightStates.AsNoTracking().FirstOrDefaultAsync(l => l.CourtId == court.Id, ct);
        return new Target(court, CourtRemote.BoxFor(boxes, courtNumber), onCourt, light);
    }
}

/// <summary>What a switch resolves from the container — positional for <c>[AsParameters]</c>, as <see cref="ExtendServices"/>.</summary>
public sealed record CourtLightsServices(
    MainframeDbContext Db,
    TenantSettingsAccessor Settings,
    AdminBlockService Blocks,
    AdminChangeRecorder Changes,
    ControlBoardReader Board,
    IRealtimeBus Bus,
    ITenantContext Tenant,
    TimeProvider Clock);

/// <summary>§15.1's body: how long, and why — the why becomes the session's label on the grid.</summary>
public sealed record LightsOnRequest(int? Minutes, string? Reason);

/// <summary>§15.2's body: why.</summary>
public sealed record LightsOffRequest(string? Reason);
