using System.Text.Json;
using Crusaders.Mainframe.Api.Multitenancy;
using Crusaders.Mainframe.Api.Security;
using Crusaders.Mainframe.Api.Services;
using Crusaders.Mainframe.Api.Services.Realtime;

namespace Crusaders.Mainframe.Api.Endpoints;

/// <summary>
/// The control board — GOAL item 10. One read, one ticket, one stream.
///
/// <para>
/// <b>It is a mirror, not a control panel.</b> Nothing on these routes actuates anything: the
/// relay is driven by the box, and a read model that switched courts is how a wall screen
/// becomes a way to switch off a court somebody is playing on. The console's switches
/// (device-api.md §15, founder 2026-12-09) are their own POSTs in
/// <see cref="AdminCourtLightsEndpoints"/>, each taking a reason and leaving a change-record row;
/// this read only says, per court, whether they are available (<c>remote</c>).
/// </para>
/// </summary>
public static class AdminControlBoardEndpoints
{
    public static IEndpointRouteBuilder MapAdminControlBoardEndpoints(this IEndpointRouteBuilder app)
    {
        // Full paths on the root builder rather than a group with a "/" child: a group's
        // root child maps the TRAILING-SLASH form only, and the console asks for
        // `/api/v1/admin/control-board`.
        app.MapGet("/api/v1/admin/control-board", async (ControlBoardReader reader, CancellationToken ct) =>
                Results.Ok(await reader.BuildAsync(ct)))
            .RequireAuthorization(p => p.RequireRole("admin"));

        app.MapPost("/api/v1/admin/control-board/stream-ticket", MintTicket)
            .RequireAuthorization(p => p.RequireRole("admin"));

        // The stream is on the ROOT group rather than the admin one: its credential is the
        // purpose-scoped ticket in the query string, which EventSource cannot send as a header
        // — so the role policy cannot be what admits it. The purpose itself is the
        // authorisation, and Program.cs accepts that purpose on this path and no other.
        app.MapGet("/api/v1/admin/control-board/stream", StreamAsync)
            .RequireAuthorization();

        return app;
    }

    /// <summary>
    /// Mints the one-minute, purpose-scoped credential the stream is opened with.
    ///
    /// <para>
    /// Minted by a POST so it never reaches an access log: nginx records <c>$request</c> —
    /// query string included — on every connect and every reconnect, and a full access token
    /// there meant a log file held working sessions. This one lives about a minute and opens
    /// one read-only stream.
    /// </para>
    /// </summary>
    private static IResult MintTicket(HttpContext ctx, IJwtIssuer jwt, ITenantContext tenant)
    {
        var userId = ctx.User.Id();
        if (userId is null) return Results.Unauthorized();

        // THE ROLES TRAVEL WITH THE TICKET, and without them this route was 403 for
        // everybody — including the admin who had just minted the ticket one request earlier.
        // The base IssueOneTime carries no role claims, so the handler's own IsInRole("admin")
        // check could never pass. The check is right and stays: the purpose alone says which
        // PATH a ticket opens, not who may open it, and a member who came by one must not be
        // able to read the club's whole evening with it.
        var ticket = jwt.IssueOneTime(
            userId.Value, tenant.TenantId, tenant.TenantSlug,
            new TicketScope(TokenPurposes.ControlBoardStream, TokenPurposes.WalletStreamTicketTtl), ["admin"], SessionEpochs.EpochOf(ctx.User));
        ticket = RefreshSessions.BindTicket(jwt, ctx.User, ticket);

        return Results.Ok(new
        {
            ticket,
            expires_in_seconds = (int)TokenPurposes.WalletStreamTicketTtl.TotalSeconds,
        });
    }

    /// <summary>
    /// The live board: a full snapshot on connect, court deltas as they are published, and a
    /// fresh snapshot every <c>control_board_resync_seconds</c>.
    ///
    /// <para>
    /// <b>The periodic snapshot is how a client that missed a delta heals itself.</b> Deltas
    /// alone are a state machine the browser has to get right for hours on an unattended
    /// screen; a resync makes a dropped frame cost at most one resync interval of staleness
    /// rather than a permanently wrong court. Every snapshot carries <c>generated_at</c>, and
    /// the page shows it — a screen that cannot say when it was last right is a screen nobody
    /// can trust.
    /// </para>
    /// </summary>
    private static async Task StreamAsync(
        HttpContext ctx, [AsParameters] ControlBoardStreamServices services, CancellationToken ct)
    {
        // The ticket proves its purpose, and the purpose is accepted only on this path — but
        // the ROLE still has to hold. A member who somehow obtained a control-board ticket
        // must not be able to read the club's whole evening with it.
        if (!ctx.User.IsInRole("admin")) { ctx.Response.StatusCode = 403; return; }

        var (reader, bus, tenant, settings, scopes, _) = services;
        var s = await settings.GetAsync(ct);
        var topic = RealtimeTopic.ControlBoard(tenant.TenantId);

        using var resync = new CancellationTokenSource();
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(ct, resync.Token);

        // A publisher on its own loop rather than a branch inside the pump. The pump's shape
        // is load-bearing — nothing abandoned, one waiter — and threading a second timer
        // through it is how the two defects its doc comment records came back.
        var resyncSeconds = RealtimeSettings.ResyncSeconds(s);
        var logger = services.Logs.CreateLogger(typeof(AdminControlBoardEndpoints));
        var snapshots = Task.Run(() => ResyncLoopAsync(
            async token =>
            {
                using var scope = scopes.CreateScope();
                scope.ServiceProvider.GetRequiredService<ITenantContext>().Set(tenant.TenantId, tenant.TenantSlug);
                return await scope.ServiceProvider.GetRequiredService<ControlBoardReader>().BuildAsync(token);
            },
            payload => bus.Publish(topic, Snapshot(payload)),
            TimeSpan.FromSeconds(resyncSeconds), logger, linked.Token), linked.Token);

        // The role is re-asked before every frame, not only here: a demoted admin's open board
        // must stop, not run until the connection drops. See SseStream.RunAsync's guard.
        await SseStream.RunAsync(
            ctx, bus, topic, AdminStreamGuard.For(ctx, RealtimeSettings.KeepAlive(s)),
            async () => await SseStream.WriteEventAsync(ctx, Snapshot(await reader.BuildAsync(ct)), ct),
            ct);

        await resync.CancelAsync();
        try { await snapshots; } catch (OperationCanceledException) { /* expected */ }
    }

    /// <summary>
    /// The periodic snapshot loop: wait an interval, build, publish — until the stream closes.
    ///
    /// <para>
    /// <b>A failed build is logged and tried again at the next interval, never the end of the
    /// loop.</b> It used to catch cancellation only, so one transient failure — a database blip, a
    /// connection pool exhausted for a moment — ended resyncs for that stream for good, and a wall
    /// screen that had missed a delta stayed wrong for the rest of the evening with its connection
    /// still open and looking live (a likely cause of the frozen board seen on the Pi).
    /// </para>
    /// </summary>
    internal static async Task ResyncLoopAsync(
        Func<CancellationToken, Task<Dictionary<string, object?>>> build, Action<Dictionary<string, object?>> publish,
        TimeSpan interval, ILogger logger, CancellationToken ct)
    {
        try
        {
            while (!ct.IsCancellationRequested)
            {
                await Task.Delay(interval, ct);
                try
                {
                    publish(await build(ct));
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    logger.LogWarning(ex, "Control board resync failed; trying again in {Interval}", interval);
                }
            }
        }
        catch (OperationCanceledException) { /* the stream closed */ }
    }

    private static RealtimeMessage Snapshot(Dictionary<string, object?> payload)
    {
        return new RealtimeMessage("snapshot", JsonSerializer.Serialize(payload));
    }
}

/// <summary>
/// What the stream handler needs, bundled — the same reason as <c>HeartbeatServices</c>: a
/// minimal-API handler's parameter list is its injection point, and listing these individually
/// puts the method past the complexity gate's parameter bound on a count that says nothing
/// about how hard it is to reason about.
/// </summary>
public sealed record ControlBoardStreamServices(
    ControlBoardReader Reader,
    IRealtimeBus Bus,
    ITenantContext Tenant,
    TenantSettingsAccessor Settings,
    /// <summary>
    /// For the resync loop. It outlives the request's own scope by design — the response
    /// stays open for hours — so a snapshot built on the request's <c>DbContext</c> would be
    /// built on a context that was disposed at the first await.
    /// </summary>
    IServiceScopeFactory Scopes,
    /// <summary>Where a failed resync is reported before the loop tries again.</summary>
    ILoggerFactory Logs);
