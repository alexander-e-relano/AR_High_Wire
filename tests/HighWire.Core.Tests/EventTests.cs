using HighWire.Core;

namespace HighWire.Core.Tests;

public class EventTests
{
    [Fact]
    public void Hit_coin_and_finish_emit_events_the_renderer_can_consume()
    {
        var sim = new GameSimulation(1, new RoundSchedule(
            [new DaggerCue(4, 1)],
            [new CoinCue(0, 1, 0.04f, 0f)]));
        sim.Start();
        foreach (var walker in sim.Walkers)
            walker.GraceTicksLeft = 0;

        var seen = new HashSet<SimEventKind>();
        for (var i = 0; i < 400 && sim.Phase == RoundPhase.Running; i++)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
            foreach (var ev in sim.Events)
                seen.Add(ev.Kind);
            if (seen.Contains(SimEventKind.Coin) && seen.Contains(SimEventKind.Hit))
                break;
        }

        Assert.Contains(SimEventKind.Coin, seen);
        Assert.Contains(SimEventKind.Telegraph, seen);
        Assert.Contains(SimEventKind.Launch, seen);
        Assert.Contains(SimEventKind.Hit, seen);

        var snap = GameSnapshot.From(sim);
        Assert.Contains(snap.Events, e => e.Kind is "coin" or "hit" or "launch" or "telegraph" or "respawn");
    }

    [Fact]
    public void Finish_and_shield_events_are_emitted_once()
    {
        var sim = new GameSimulation(3, new RoundSchedule([], []));
        sim.Start();
        sim.SetPlayerCommand(new PlayerCommand(0, false, false, true));
        sim.Step();
        Assert.Contains(sim.Events, e => e.Kind == SimEventKind.Shield && e.Walker == 0);

        var finishes = 0;
        while (sim.Phase == RoundPhase.Running && sim.Walkers[0].Mood != WalkerMood.Finished)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
            finishes += sim.Events.Count(e => e.Kind == SimEventKind.Finish && e.Walker == 0);
        }

        Assert.Equal(WalkerMood.Finished, sim.Walkers[0].Mood);
        Assert.Equal(1, finishes);
    }

    [Fact]
    public void Same_seed_emits_the_same_event_sequence()
    {
        Assert.Equal(Collect(11), Collect(11));
        Assert.NotEqual(Collect(11), Collect(12));
    }

    private static string Collect(int seed)
    {
        var sim = new GameSimulation(seed);
        sim.Start();
        var parts = new List<string>();
        for (var i = 0; i < 240; i++)
        {
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
            foreach (var ev in sim.Events)
                parts.Add($"{ev.Tick}:{ev.Kind}:{ev.Walker}:{ev.Lane}");
        }
        return string.Join("|", parts);
    }
}
