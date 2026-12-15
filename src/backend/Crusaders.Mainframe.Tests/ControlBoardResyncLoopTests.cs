using Crusaders.Mainframe.Api.Endpoints;
using Microsoft.Extensions.Logging.Abstractions;

namespace Crusaders.Mainframe.Tests;

/// <summary>
/// The Control board stream's periodic snapshot loop: a build that throws is logged and tried
/// again at the next interval. It used to catch cancellation only, so one failure ended resyncs
/// for that stream for good while the connection stayed open and looked live.
/// </summary>
public sealed class ControlBoardResyncLoopTests
{
    [Fact]
    public async Task A_failed_build_is_retried_at_the_next_interval_and_the_loop_ends_only_on_cancellation()
    {
        using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        var builds = 0;
        var published = new List<Dictionary<string, object?>>();

        Task<Dictionary<string, object?>> Build(CancellationToken _)
        {
            builds++;
            if (builds <= 2) throw new InvalidOperationException("the database blinked");
            return Task.FromResult(new Dictionary<string, object?> { ["build"] = builds });
        }

        void Publish(Dictionary<string, object?> payload)
        {
            published.Add(payload);
            if (published.Count == 2) cts.Cancel();
        }

        await ControlBoardResyncLoopAsync(Build, Publish, cts.Token);

        Assert.Equal(4, builds);
        Assert.Equal([3, 4], published.Select(p => (int)p["build"]!));
    }

    [Fact]
    public async Task Cancellation_during_a_build_ends_the_loop_quietly()
    {
        using var cts = new CancellationTokenSource();
        var builds = 0;
        await ControlBoardResyncLoopAsync(
            async token => { builds++; await cts.CancelAsync(); token.ThrowIfCancellationRequested(); return []; },
            _ => throw new InvalidOperationException("nothing may be published"),
            cts.Token);
        Assert.Equal(1, builds);
    }

    private static Task ControlBoardResyncLoopAsync(
        Func<CancellationToken, Task<Dictionary<string, object?>>> build, Action<Dictionary<string, object?>> publish, CancellationToken ct) =>
        AdminControlBoardEndpoints.ResyncLoopAsync(build, publish, TimeSpan.FromMilliseconds(5), NullLogger.Instance, ct);
}
