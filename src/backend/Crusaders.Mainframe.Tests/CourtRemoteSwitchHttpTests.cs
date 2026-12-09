using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Crusaders.Mainframe.Api.Domain;
using Crusaders.Mainframe.Api.Services;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;

namespace Crusaders.Mainframe.Tests;

/// <summary>
/// Switching a court from the console (device-api.md §15) over real HTTP: the club session an on
/// creates and the snapshot lights, every refusal, the off command carried to an <c>rc:1</c> box
/// until it answers or expires, the run the off ends, the <c>admin</c> release cause, the Control
/// board's <c>remote</c> block, and who may switch at all. Each test changes the one fixture field
/// its rule is about.
/// </summary>
public sealed class CourtRemoteSwitchHttpTests(PostgresFixture pg) : IClassFixture<PostgresFixture>
{
    private const string Hb = "/api/v1/device/heartbeat";
    private const string Board = "/api/v1/admin/control-board";
    private static readonly string[] Rc1Caps = ["codes:m1", "hb:3", "key:1", "net:1", "lcd:2", "rc:1"];
    private static readonly string[] NoRcCaps = ["codes:m1", "hb:3", "key:1", "net:1", "lcd:2"];

    private WebApplicationFactory<Program> App() => MemberCodeClub.Wired(pg.SharedHost, new StubEmailService());

    private static string On(int court) => $"/api/v1/admin/courts/{court}/lights/on";
    private static string Off(int court) => $"/api/v1/admin/courts/{court}/lights/off";

    private static HttpClient Admin(WebApplicationFactory<Program> app, MemberCodeClub club) => club.Member(app, club.AdminId, "admin");

    /// <summary>One v3 beat from the club's box; <paramref name="extra"/> adds fields, <c>caps</c> always last.</summary>
    private static async Task<JsonElement> BeatAsync(
        WebApplicationFactory<Program> app, MemberCodeClub club, string[]? caps = null, object? extra = null)
    {
        var body = new JsonObject { ["mac"] = club.BoxMac, ["firmware_version"] = "3.1.0", ["uptime_ms"] = 86_400_000 };
        if (extra is not null)
        {
            foreach (var (k, v) in JsonSerializer.SerializeToNode(extra)!.AsObject()) body[k] = v?.DeepClone();
        }
        body["caps"] = new JsonArray([.. (caps ?? Rc1Caps).Select(c => (JsonNode)c!)]);
        var response = await app.CreateClient().SendAsync(club.Device(Hb, body));
        var text = await response.Content.ReadAsStringAsync();
        Assert.True(response.StatusCode == HttpStatusCode.OK, $"{(int)response.StatusCode} {text}");
        return JsonDocument.Parse(text).RootElement.Clone();
    }

    private static string[] Courts(JsonElement body) => [.. body.GetProperty("courts").EnumerateArray().Select(e => e.GetString()!)];

    private static string[]? LightsOff(JsonElement body) =>
        body.TryGetProperty("lights_off", out var a) ? [.. a.EnumerateArray().Select(e => e.GetString()!)] : null;

    private static async Task<(HttpStatusCode Status, JsonElement Body)> PostAsync(HttpClient client, string path, object body)
    {
        var response = await client.PostAsJsonAsync(path, body);
        var text = await response.Content.ReadAsStringAsync();
        return (response.StatusCode, text.Length == 0 ? default : JsonDocument.Parse(text).RootElement.Clone());
    }

    private static async Task<JsonElement> RemoteAsync(HttpClient admin, int courtNumber)
    {
        var board = JsonDocument.Parse(await admin.GetStringAsync(Board)).RootElement;
        return board.GetProperty("courts").EnumerateArray()
            .Single(c => c.GetProperty("court_number").GetInt32() == courtNumber).GetProperty("remote").Clone();
    }

    private static string StateOf(JsonElement remote) => remote.GetProperty("last").GetProperty("state").GetString()!;

    // ---- §15.1: on -----------------------------------------------------------------------------

    /// <summary>
    /// An on is a club session from now — a block charged to nobody, checked in, labelled with the
    /// reason — which the very next snapshot lights; the change record names who and why; and the
    /// box's relay_state reporting the relay closed is what turns "sent" into "confirmed".
    /// </summary>
    [SkippableFact]
    public async Task On_creates_a_checked_in_club_session_the_snapshot_lights()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcon");
        var admin = Admin(app, club);
        await BeatAsync(app, club);

        var (status, answer) = await PostAsync(admin, On(2), new { minutes = 30, reason = "Coaching clinic" });
        Assert.True(status == HttpStatusCode.OK, answer.ToString());
        Assert.Equal("on", answer.GetProperty("remote").GetProperty("last").GetProperty("kind").GetString());
        Assert.Equal("sent", StateOf(answer.GetProperty("remote")));
        Assert.False(answer.GetProperty("remote").GetProperty("can_switch_on").GetBoolean());

        var session = await club.ReadAsync(app, db => db.Bookings.IgnoreQueryFilters()
            .SingleAsync(b => b.TenantId == club.TenantId && b.CourtId == club.Courts[1]));
        Assert.Equal(BookingStatus.AdminBlock, session.Status);
        Assert.Equal("Coaching clinic", session.BlockLabel);
        Assert.Equal(0, session.AmountChargedMinutes);
        Assert.Null(session.UserId);
        Assert.NotNull(session.CheckedInAt);
        Assert.Equal(30, (int)(session.EndsAt - session.StartsAt).TotalMinutes);
        Assert.Equal(answer.GetProperty("booking_id").GetGuid(), session.Id);

        var element = Courts(await BeatAsync(app, club))[1].Split('|');
        Assert.Equal(["1", "1"], element[..2]);
        Assert.InRange(int.Parse(element[2]), (30 * 60) - 30, 30 * 60);
        Assert.Equal(session.Id.ToString("N")[..8], element[4]);

        var change = await club.ReadAsync(app, db => db.AdminChangeLogs.IgnoreQueryFilters()
            .SingleAsync(c => c.TenantId == club.TenantId && c.Action == AdminChangeActions.CourtLightsSwitchedOn));
        Assert.Equal("Coaching clinic", change.Reason);
        Assert.Equal(club.AdminId, change.ActorUserId);
        Assert.Equal(club.Courts[1], change.SubjectId);

        var sent = await RemoteAsync(admin, 2);
        Assert.Equal("sent", StateOf(sent));
        Assert.Equal(JsonValueKind.Null, sent.GetProperty("last").GetProperty("confirmed_at").ValueKind);
        Assert.InRange(sent.GetProperty("max_minutes").GetInt32(), 30, RelayHardCap.Minutes);
        await BeatAsync(app, club, extra: new { relay_state = new[] { "1|1790" } });
        var remote = await RemoteAsync(admin, 2);
        Assert.Equal("confirmed", StateOf(remote));
        var confirmedAt = remote.GetProperty("last").GetProperty("confirmed_at").GetDateTimeOffset();
        Assert.True(confirmedAt > change.OccurredAt.AddSeconds(-1), $"confirmed_at {confirmedAt} is not after the switch");
        Assert.Equal("Ada Admin", remote.GetProperty("last").GetProperty("issued_by_name").GetString());
        Assert.Equal("Coaching clinic", remote.GetProperty("last").GetProperty("reason").GetString());
    }

    /// <summary>An on the box never reports lit reads <c>not_confirmed</c> past 120 s.</summary>
    [SkippableFact]
    public async Task An_on_the_box_never_confirms_reads_not_confirmed_after_the_expiry()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rconexp");
        var admin = Admin(app, club);
        await BeatAsync(app, club);
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(admin, On(1), new { minutes = 15, reason = "Test" })).Status);
        await club.WriteAsync(app, async db =>
            (await db.CourtLightCommands.IgnoreQueryFilters().SingleAsync(c => c.TenantId == club.TenantId)).IssuedAt =
                DateTimeOffset.UtcNow.AddSeconds(-(CourtRemote.ExpirySeconds + 1)).Storable());

        await BeatAsync(app, club, extra: new { relay_state = Array.Empty<string>() });
        Assert.Equal("not_confirmed", StateOf(await RemoteAsync(admin, 1)));
    }

    [SkippableFact]
    public async Task On_is_refused_while_anything_is_in_play_on_the_court()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcinuse");
        await BeatAsync(app, club);
        await club.BookAsync(app, club.Olga, courtIndex: 0, startsInMinutes: -10, minutes: 60, checkedIn: true);

        var (status, body) = await PostAsync(Admin(app, club), On(1), new { minutes = 30, reason = "Test" });
        Assert.Equal(HttpStatusCode.Conflict, status);
        Assert.Equal(CourtRemote.CourtInUse, body.GetProperty("error").GetString());
        Assert.Equal(0, await club.ReadAsync(app, db => db.CourtLightCommands.IgnoreQueryFilters().CountAsync(c => c.TenantId == club.TenantId)));
    }

    /// <summary>A booking starting inside the window refuses it, naming the minutes that would fit.</summary>
    [SkippableFact]
    public async Task On_over_a_later_booking_is_refused_with_the_minutes_that_fit()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcoverlap");
        await BeatAsync(app, club);
        await club.BookAsync(app, club.Olga, courtIndex: 0, startsInMinutes: 21, minutes: 30);

        var (status, body) = await PostAsync(Admin(app, club), On(1), new { minutes = 45, reason = "Test" });
        Assert.Equal(HttpStatusCode.Conflict, status);
        Assert.Equal(CourtRemote.WouldOverlap, body.GetProperty("error").GetString());
        Assert.Equal(20, body.GetProperty("max_minutes").GetInt32());

        // Exactly what fits is accepted.
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(Admin(app, club), On(1), new { minutes = 20, reason = "Test" })).Status);
    }

    [SkippableFact]
    public async Task On_is_refused_for_a_court_no_acknowledged_box_drives()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcunack");
        await club.WriteAsync(app, async db => (await db.Devices.IgnoreQueryFilters().SingleAsync(d => d.MacAddress == club.BoxMac)).AutoRegistered = true);

        var (status, body) = await PostAsync(Admin(app, club), On(1), new { minutes = 30, reason = "Test" });
        Assert.Equal(HttpStatusCode.Conflict, status);
        Assert.Equal(CourtRemote.CourtNotOnDevice, body.GetProperty("error").GetString());
        Assert.Equal(CourtRemote.CourtNotOnDevice, (await RemoteAsync(Admin(app, club), 1)).GetProperty("cannot_reason").GetString());
    }

    /// <summary>With restore off the box never lights a snapshot entry, so an on would be a lie.</summary>
    [SkippableFact]
    public async Task On_is_refused_when_the_club_has_switched_restore_off()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcnorestore");
        await club.SetAsync(app, "relay_restore_enabled", false);

        var (status, body) = await PostAsync(Admin(app, club), On(1), new { minutes = 30, reason = "Test" });
        Assert.Equal(HttpStatusCode.Conflict, status);
        Assert.Equal(CourtRemote.RestoreDisabled, body.GetProperty("error").GetString());
        var remote = await RemoteAsync(Admin(app, club), 1);
        Assert.False(remote.GetProperty("can_switch_on").GetBoolean());
        Assert.Equal(CourtRemote.RestoreDisabled, remote.GetProperty("cannot_reason").GetString());
    }

    /// <summary>The board's max_minutes is the bound the endpoint enforces: walk_up_max_minutes under the relay cap.</summary>
    [SkippableFact]
    public async Task The_board_offers_exactly_the_minutes_the_endpoint_accepts()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcmax");
        await club.SetAsync(app, "walk_up_max_minutes", 45);
        var admin = Admin(app, club);

        Assert.Equal(45, (await RemoteAsync(admin, 1)).GetProperty("max_minutes").GetInt32());
        Assert.Equal(HttpStatusCode.BadRequest, (await PostAsync(admin, On(1), new { minutes = 46, reason = "x" })).Status);
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(admin, On(1), new { minutes = 45, reason = "x" })).Status);
    }

    /// <summary>1..walk_up_max_minutes (60 in the seed's defaults, under the relay cap), a reason, and a real court.</summary>
    [SkippableTheory]
    [InlineData(0, "Test", 1, HttpStatusCode.BadRequest, CourtRemote.MinutesOutOfRange)]
    [InlineData(61, "Test", 1, HttpStatusCode.BadRequest, CourtRemote.MinutesOutOfRange)]
    [InlineData(30, "  ", 1, HttpStatusCode.BadRequest, CourtRemote.ReasonRequired)]
    [InlineData(30, "Test", 99, HttpStatusCode.NotFound, CourtRemote.CourtNotFound)]
    public async Task On_refuses_a_bad_request(int minutes, string reason, int court, HttpStatusCode expected, string error)
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcbad");
        await club.SetAsync(app, "walk_up_max_minutes", 60);

        var (status, body) = await PostAsync(Admin(app, club), On(court), new { minutes, reason });
        Assert.Equal(expected, status);
        Assert.Equal(error, body.GetProperty("error").GetString());
        if (error == CourtRemote.MinutesOutOfRange) Assert.Equal(60, body.GetProperty("max_minutes").GetInt32());
    }

    // ---- §15.2: off ----------------------------------------------------------------------------

    /// <summary>
    /// An off ends the run in play at once (out of the snapshot, so the box cannot re-light it), is
    /// sent as lights_off on every beat until the box answers, stops the moment it does, refunds
    /// nothing, and the board says "confirmed" once the box said "off".
    /// </summary>
    [SkippableFact]
    public async Task Off_is_sent_until_answered_and_ends_the_run_without_a_refund()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcoff");
        var admin = Admin(app, club);
        var booking = await club.BookAsync(app, club.Olga, courtIndex: 1, startsInMinutes: -10, minutes: 60, checkedIn: true);
        var reference = booking.Id.ToString("N")[..8];
        Assert.StartsWith("1|1|", Courts(await BeatAsync(app, club))[1]);
        var balance = await club.BalanceAsync(app, club.Olga);
        Assert.True((await RemoteAsync(admin, 2)).GetProperty("can_switch_off").GetBoolean());

        var (status, answer) = await PostAsync(admin, Off(2), new { reason = "Players left, lights still on" });
        Assert.True(status == HttpStatusCode.OK, answer.ToString());
        var cmd = answer.GetProperty("command").GetString()!;
        Assert.Matches("^[0-9a-f]{8}$", cmd);

        var first = await BeatAsync(app, club);
        Assert.Equal([$"{cmd}|1|{reference}"], LightsOff(first)!);
        Assert.Equal("1|0|0|-|-", Courts(first)[1]);
        Assert.Equal("lights_off", first.EnumerateObject().Last().Name);

        // Unanswered: sent again.
        Assert.Equal([$"{cmd}|1|{reference}"], LightsOff(await BeatAsync(app, club))!);

        var answered = await BeatAsync(app, club, extra: new { lights_off_done = new[] { $"{cmd}|off" } });
        Assert.Null(LightsOff(answered));
        Assert.Null(LightsOff(await BeatAsync(app, club)));
        var answeredRemote = await RemoteAsync(admin, 2);
        Assert.Equal("confirmed", StateOf(answeredRemote));
        Assert.NotEqual(JsonValueKind.Null, answeredRemote.GetProperty("last").GetProperty("confirmed_at").ValueKind);

        Assert.Equal(balance, await club.BalanceAsync(app, club.Olga));
        var change = await club.ReadAsync(app, db => db.AdminChangeLogs.IgnoreQueryFilters()
            .SingleAsync(c => c.TenantId == club.TenantId && c.Action == AdminChangeActions.CourtLightsSwitchedOff));
        Assert.Equal("Players left, lights still on", change.Reason);
    }

    /// <summary>A box that does not name rc:1 is never sent lights_off, and the switch is refused up front.</summary>
    [SkippableFact]
    public async Task Lights_off_goes_only_to_an_rc1_box()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcnorc");
        var admin = Admin(app, club);
        await club.BookAsync(app, club.Olga, courtIndex: 0, startsInMinutes: -10, minutes: 60, checkedIn: true);
        await BeatAsync(app, club, NoRcCaps);

        var (status, body) = await PostAsync(admin, Off(1), new { reason = "Test" });
        Assert.Equal(HttpStatusCode.Conflict, status);
        Assert.Equal(CourtRemote.BoxCannotSwitchOff, body.GetProperty("error").GetString());
        var remote = await RemoteAsync(admin, 1);
        Assert.False(remote.GetProperty("can_switch_off").GetBoolean());
        Assert.Equal(CourtRemote.BoxCannotSwitchOff, remote.GetProperty("cannot_reason").GetString());

        // Issued while the box named rc:1, then the box stops naming it: nothing more is sent.
        await BeatAsync(app, club);
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(admin, Off(1), new { reason = "Test" })).Status);
        Assert.Null(LightsOff(await BeatAsync(app, club, NoRcCaps)));
        Assert.NotNull(LightsOff(await BeatAsync(app, club)));
    }

    /// <summary>An off nobody answers stops being sent after 120 s and reads not_confirmed.</summary>
    [SkippableFact]
    public async Task An_unanswered_off_expires()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcexpire");
        var admin = Admin(app, club);
        await club.BookAsync(app, club.Olga, courtIndex: 0, startsInMinutes: -10, minutes: 60, checkedIn: true);
        await BeatAsync(app, club);
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(admin, Off(1), new { reason = "Test" })).Status);
        await club.WriteAsync(app, async db =>
            (await db.CourtLightCommands.IgnoreQueryFilters().SingleAsync(c => c.TenantId == club.TenantId)).IssuedAt =
                DateTimeOffset.UtcNow.AddSeconds(-(CourtRemote.ExpirySeconds + 1)).Storable());

        Assert.Null(LightsOff(await BeatAsync(app, club)));
        Assert.Equal("not_confirmed", StateOf(await RemoteAsync(admin, 1)));
    }

    /// <summary>
    /// A box that found the relay lit for a different game answers <c>stale</c> and leaves it; the
    /// board says so. An unknown result or a malformed element is not an answer.
    /// </summary>
    [SkippableFact]
    public async Task A_stale_answer_is_recorded_and_a_malformed_one_is_not()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcstale");
        var admin = Admin(app, club);
        await club.BookAsync(app, club.Olga, courtIndex: 0, startsInMinutes: -10, minutes: 60, checkedIn: true);
        await BeatAsync(app, club);
        var cmd = (await PostAsync(admin, Off(1), new { reason = "Test" })).Body.GetProperty("command").GetString()!;

        Assert.NotNull(LightsOff(await BeatAsync(app, club, extra: new { lights_off_done = new[] { $"{cmd}|maybe", cmd, "|off" } })));
        Assert.Equal("sent", StateOf(await RemoteAsync(admin, 1)));

        Assert.Null(LightsOff(await BeatAsync(app, club, extra: new { lights_off_done = new[] { $"{cmd.ToUpperInvariant()}|stale" } })));
        var stale = await RemoteAsync(admin, 1);
        Assert.Equal("stale", StateOf(stale));
        Assert.Equal(JsonValueKind.Null, stale.GetProperty("last").GetProperty("confirmed_at").ValueKind);
    }

    /// <summary>
    /// The box's own last word is enough: lit with nothing the server has in play is switched off
    /// by ref <c>-</c>; dark on both is <c>already_off</c>.
    /// </summary>
    [SkippableFact]
    public async Task Off_names_ref_dash_for_a_court_only_the_box_says_is_lit_and_refuses_a_dark_one()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcdash");
        var admin = Admin(app, club);
        await BeatAsync(app, club, extra: new { relay_state = new[] { "3|600" } });

        var (dark, darkBody) = await PostAsync(admin, Off(1), new { reason = "Test" });
        Assert.Equal(HttpStatusCode.Conflict, dark);
        Assert.Equal(CourtRemote.AlreadyOff, darkBody.GetProperty("error").GetString());

        var cmd = (await PostAsync(admin, Off(4), new { reason = "Left on" })).Body.GetProperty("command").GetString()!;
        Assert.Equal([$"{cmd}|3|-"], LightsOff(await BeatAsync(app, club))!);
    }

    // ---- the admin release cause ---------------------------------------------------------------

    /// <summary>
    /// The release a box queues after carrying out an off has cause <c>admin</c>: kept as given,
    /// out of the snapshot like a member's, and never settled — no minutes move.
    /// </summary>
    [SkippableFact]
    public async Task An_admin_release_leaves_the_snapshot_and_moves_no_minutes()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcadmin");
        var booking = await club.BookAsync(app, club.Olga, courtIndex: 0, startsInMinutes: -15, minutes: 60);
        var balance = await club.BalanceAsync(app, club.Olga);

        var events = new JsonObject
        {
            ["mac"] = club.BoxMac,
            ["boot_id"] = 9,
            ["uptime_ms"] = 100_000_000,
            ["events"] = new JsonArray(
                new JsonObject
                {
                    ["seq"] = 1,
                    ["uptime_ms"] = 99_390_000,
                    ["kind"] = "activation",
                    ["court"] = 0,
                    ["method"] = "qr",
                    ["subject"] = club.Code(club.Olga, DateTimeOffset.UtcNow.AddMilliseconds(-610_000)),
                    ["duration_ms"] = 0,
                },
                new JsonObject
                {
                    ["seq"] = 2,
                    ["uptime_ms"] = 99_990_000,
                    ["kind"] = "release",
                    ["court"] = 0,
                    ["method"] = null,
                    ["subject"] = "",
                    ["duration_ms"] = 600_000,
                    ["cause"] = RelayRestorePlan.AdminCause,
                }),
        };
        var response = await app.CreateClient().SendAsync(club.Device("/api/v1/device/events", events));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var receipt = await club.ReadAsync(app, db => db.DeviceEventReceipts.IgnoreQueryFilters()
            .SingleAsync(r => r.TenantId == club.TenantId && r.Kind == "release"));
        Assert.Equal(RelayRestorePlan.AdminCause, receipt.Cause);
        Assert.Equal(booking.Id, receipt.BookingId);
        Assert.Equal("0|0|0|-|-", Courts(await BeatAsync(app, club))[0]);
        Assert.Equal(balance, await club.BalanceAsync(app, club.Olga));
    }

    // ---- who may switch ------------------------------------------------------------------------

    /// <summary>Admins only, as every admin route: a member is 403, nobody is 401, and nothing is recorded.</summary>
    [SkippableFact]
    public async Task Only_an_admin_may_switch_a_court()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var club = await MemberCodeClub.SeedAsync(app, "rcauth");
        await BeatAsync(app, club);

        var member = club.Member(app, club.Olga);
        Assert.Equal(HttpStatusCode.Forbidden, (await PostAsync(member, On(1), new { minutes = 15, reason = "x" })).Status);
        Assert.Equal(HttpStatusCode.Forbidden, (await PostAsync(member, Off(1), new { reason = "x" })).Status);
        var anonymous = app.CreateClient();
        anonymous.DefaultRequestHeaders.Host = $"{club.Slug}.crusaders.test";
        Assert.Equal(HttpStatusCode.Unauthorized, (await PostAsync(anonymous, On(1), new { minutes = 15, reason = "x" })).Status);
        Assert.Equal(0, await club.ReadAsync(app, db => db.CourtLightCommands.IgnoreQueryFilters().CountAsync(c => c.TenantId == club.TenantId)));
    }

    /// <summary>
    /// Tenant isolation: one club's admin switching "court 1" switches their own court 1, never
    /// another club's; the other club's board, box and commands never see it.
    /// </summary>
    [SkippableFact]
    public async Task A_switch_never_reaches_another_club()
    {
        Skip.IfNot(pg.Available, MemberCodeHttpTests.Skipped);
        await using var app = App();
        var ours = await MemberCodeClub.SeedAsync(app, "rcours");
        var theirs = await MemberCodeClub.SeedAsync(app, "rctheirs");
        await BeatAsync(app, ours);
        await BeatAsync(app, theirs);
        await theirs.BookAsync(app, theirs.Olga, courtIndex: 0, startsInMinutes: -10, minutes: 60, checkedIn: true);

        Assert.Equal(HttpStatusCode.OK, (await PostAsync(Admin(app, ours), On(1), new { minutes = 15, reason = "Ours" })).Status);
        var cmd = await ours.ReadAsync(app, db => db.CourtLightCommands.IgnoreQueryFilters().SingleAsync(c => c.TenantId != theirs.TenantId && c.TenantId == ours.TenantId));
        Assert.Equal(0, await theirs.ReadAsync(app, db => db.CourtLightCommands.IgnoreQueryFilters().CountAsync(c => c.TenantId == theirs.TenantId)));
        Assert.Equal(ours.TenantId, cmd.TenantId);
        Assert.Equal(ours.Courts[0], cmd.CourtId);

        // Their court 1 is in play and untouched; their box is sent no off, and their board shows no switch.
        Assert.StartsWith("0|1|", Courts(await BeatAsync(app, theirs))[0]);
        var theirRemote = await RemoteAsync(Admin(app, theirs), 1);
        Assert.Equal(JsonValueKind.Null, theirRemote.GetProperty("last").ValueKind);
        // Our off of our own lit court 1 goes to our box alone.
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(Admin(app, ours), Off(1), new { reason = "x" })).Status);
        Assert.Null(LightsOff(await BeatAsync(app, theirs)));
        Assert.StartsWith("0|1|", Courts(await BeatAsync(app, theirs))[0]);
        Assert.NotNull(LightsOff(await BeatAsync(app, ours)));
    }
}
