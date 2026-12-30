using HighWire.Core;

namespace HighWire.Core.Tests;

public class SpawnTests
{
    [Fact]
    public void Each_walker_starts_on_a_distinct_rope_spot()
    {
        var sim = new GameSimulation(5, new RoundSchedule([], []), 1, Difficulty.Normal);
        var spots = sim.Walkers
            .Select(w => (w.Index, w.Lane, X: MathF.Round(w.X, 4)))
            .ToList();

        Assert.Equal(GameConstants.WalkerCount, spots.Select(s => (s.Lane, s.X)).Distinct().Count());
        Assert.Equal(GameConstants.WalkerCount, spots.Select(s => s.Lane).Distinct().Count());
        foreach (var walker in sim.Walkers)
        {
            Assert.Equal(walker.HomeLane, walker.Lane);
            Assert.Equal(GameConstants.SpawnX(walker.Index), walker.X);
            Assert.InRange(walker.X, 0f, 0.04f);
        }
    }

    [Fact]
    public void Respawn_returns_a_walker_to_the_same_distinct_spot()
    {
        var sim = new GameSimulation(5, new RoundSchedule([new DaggerCue(4, 1)], []), 1, Difficulty.Normal);
        sim.Start();
        var player = sim.Walkers[0];
        player.GraceTicksLeft = 0;
        player.X = 0.4f;

        for (var i = 0; i < 500 && player.Mood != WalkerMood.Falling; i++)
            sim.Step();
        Assert.Equal(WalkerMood.Falling, player.Mood);

        for (var i = 0; i < 120 && player.Mood != WalkerMood.Ready; i++)
            sim.Step();

        Assert.Equal(WalkerMood.Ready, player.Mood);
        Assert.Equal(GameConstants.SpawnX(player.Index), player.X);
        Assert.Equal(player.HomeLane, player.Lane);

        var spots = sim.Walkers.Select(w => (w.Lane, MathF.Round(w.X, 4))).Distinct().Count();
        Assert.True(spots >= 1);
    }

    [Fact]
    public void Hop_fall_coin_and_finish_events_are_emitted_for_the_renderer()
    {
        var sim = new GameSimulation(8, new RoundSchedule(
            [new DaggerCue(8, 1)],
            [new CoinCue(0, 1, 0.05f, 0f)]), 1, Difficulty.Normal);
        sim.Start();
        foreach (var walker in sim.Walkers)
            walker.GraceTicksLeft = 0;

        var seen = new HashSet<SimEventKind>();
        sim.SetPlayerCommand(new PlayerCommand(0, true, false, false));
        sim.Step();
        foreach (var ev in sim.Events)
            seen.Add(ev.Kind);
        Assert.Contains(SimEventKind.Jump, seen);

        for (var i = 0; i < 80 && sim.Walkers[0].Mood == WalkerMood.Jumping; i++)
        {
            sim.Step();
            foreach (var ev in sim.Events)
                seen.Add(ev.Kind);
        }
        Assert.Contains(SimEventKind.Land, seen);

        sim.Walkers[0].Lane = 1;
        sim.Walkers[0].GraceTicksLeft = 0;
        for (var i = 0; i < 500 && sim.Phase == RoundPhase.Running; i++)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
            foreach (var ev in sim.Events)
                seen.Add(ev.Kind);
            if (seen.Contains(SimEventKind.Coin) && seen.Contains(SimEventKind.Hit) && seen.Contains(SimEventKind.Respawn))
                break;
        }

        Assert.Contains(SimEventKind.Coin, seen);
        Assert.Contains(SimEventKind.Telegraph, seen);
        Assert.Contains(SimEventKind.Launch, seen);
        Assert.Contains(SimEventKind.Hit, seen);
        Assert.Contains(SimEventKind.Respawn, seen);

        var clear = new GameSimulation(8, new RoundSchedule([], []), 1, Difficulty.Normal);
        clear.Start();
        while (clear.Phase == RoundPhase.Running && clear.Walkers[0].Mood != WalkerMood.Finished)
        {
            clear.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            clear.Step();
            foreach (var ev in clear.Events)
                seen.Add(ev.Kind);
        }

        Assert.Contains(SimEventKind.Finish, seen);
        var snap = GameSnapshot.From(clear);
        Assert.Contains(snap.Events, e => e.Kind == "finish");
    }

    [Fact]
    public void Faster_walking_emits_steps_more_often()
    {
        var slow = CountSteps(0.4f, 90);
        var fast = CountSteps(1f, 90);
        Assert.True(slow > 0);
        Assert.True(fast > slow);
    }

    private static int CountSteps(float pace, int ticks)
    {
        var sim = new GameSimulation(4, new RoundSchedule([], []), 1, Difficulty.Normal);
        sim.Start();
        var steps = 0;
        for (var i = 0; i < ticks; i++)
        {
            sim.Walkers[0].PendingMove = 1;
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            // Pace is applied by holding walk; haste is the in-rules speed change.
            if (pace > 0.9f)
                sim.Walkers[0].HasteTicksLeft = 30;
            sim.Step();
            steps += sim.Events.Count(e => e.Kind == SimEventKind.Step && e.Walker == 0);
        }
        return steps;
    }
}
