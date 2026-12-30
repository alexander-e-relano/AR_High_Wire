using HighWire.Core;

namespace HighWire.Core.Tests;

public class SimulationTests
{
    [Fact]
    public void Hit_costs_a_try_and_respawns_at_the_start()
    {
        var sim = Started(DaggerOnPlayerLane());
        var player = sim.Walkers[0];
        player.GraceTicksLeft = 0;

        StepUntil(sim, () => player.Mood == WalkerMood.Falling, 400);

        Assert.Equal(2, player.Tries);
        Assert.Equal(WalkerMood.Falling, player.Mood);

        StepUntil(sim, () => player.Mood == WalkerMood.Ready, 120);

        Assert.Equal(GameConstants.SpawnX(player.Index), player.X);
        Assert.Equal(player.HomeLane, player.Lane);
        Assert.Equal(2, player.Tries);
        Assert.Equal(RoundPhase.Running, sim.Phase);
    }

    [Fact]
    public void Shield_blocks_a_hit_and_respects_duration_and_cooldown()
    {
        var sim = Started(DaggerOnPlayerLane());
        var player = sim.Walkers[0];
        player.GraceTicksLeft = 0;

        // Arm the shield shortly before the dagger arrives.
        StepUntil(sim, () => sim.Daggers.Any(d => d.Lane == player.Lane && d.X < 0.35f), 400);
        sim.SetPlayerCommand(new PlayerCommand(0, false, false, true));
        sim.Step();

        Assert.True(player.ShieldActive);
        Assert.Equal(GameConstants.ShieldCooldownTicks - 1, player.ShieldCooldownLeft);

        StepUntil(sim, () => sim.Daggers.All(d => d.Lane != player.Lane || d.X < player.X - 0.05f), 200);
        Assert.Equal(3, player.Tries);
        Assert.NotEqual(WalkerMood.Falling, player.Mood);

        var shieldLeft = player.ShieldTicksLeft;
        Assert.InRange(shieldLeft, 1, GameConstants.ShieldTicks);

        StepTicks(sim, shieldLeft);
        Assert.False(player.ShieldActive);

        sim.SetPlayerCommand(new PlayerCommand(0, false, false, true));
        sim.Step();
        Assert.False(player.ShieldActive);

        StepTicks(sim, player.ShieldCooldownLeft);
        Assert.Equal(0, player.ShieldCooldownLeft);

        sim.SetPlayerCommand(new PlayerCommand(0, false, false, true));
        sim.Step();
        Assert.True(player.ShieldActive);
    }

    [Fact]
    public void Jump_cannot_leave_the_outer_ropes()
    {
        var sim = Started(EmptySchedule());
        var player = sim.Walkers[0];
        foreach (var rival in sim.Walkers.Skip(1))
            rival.X = 0.6f;

        // Player starts on lane 1. Walk the check from the top rope.
        player.Lane = 0;
        sim.SetPlayerCommand(new PlayerCommand(0, true, false, false));
        sim.Step();
        Assert.Equal(0, player.Lane);
        Assert.NotEqual(WalkerMood.Jumping, player.Mood);

        sim.SetPlayerCommand(new PlayerCommand(0, false, true, false));
        sim.Step();
        Assert.Equal(WalkerMood.Jumping, player.Mood);
        StepTicks(sim, GameConstants.JumpTicks);
        Assert.Equal(1, player.Lane);

        player.Lane = GameConstants.LaneCount - 1;
        player.Mood = WalkerMood.Running;
        sim.SetPlayerCommand(new PlayerCommand(0, false, true, false));
        sim.Step();
        Assert.Equal(GameConstants.LaneCount - 1, player.Lane);
        Assert.NotEqual(WalkerMood.Jumping, player.Mood);
    }

    [Fact]
    public void Coin_pickup_awards_one_coin()
    {
        var coins = new[] { new CoinCue(0, 1, 0.05f, 0f) };
        var sim = Started(new RoundSchedule([], coins));
        var player = sim.Walkers[0];
        player.GraceTicksLeft = 0;

        for (var i = 0; i < 120 && player.Coins == 0; i++)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
        }

        Assert.True(player.Coins > 0, "Player never reached the coin.");

        Assert.Equal(1, player.Coins);
        Assert.DoesNotContain(sim.Coins, c => c.Lane == 1 && Math.Abs(c.X - 0.05f) < 0.001f);
    }

    [Fact]
    public void Round_ends_when_the_timer_runs_out()
    {
        var sim = Started(EmptySchedule());
        // Keep the player from finishing so the clock is what ends the round.
        while (sim.Phase == RoundPhase.Running)
        {
            sim.SetPlayerCommand(new PlayerCommand(-1, false, false, false));
            sim.Step();
        }

        Assert.Equal(RoundPhase.Ended, sim.Phase);
        Assert.Equal(0, sim.TicksLeft);
        Assert.True(sim.Tick >= GameConstants.RoundTicks);
    }

    [Fact]
    public void Zero_tries_eliminates_the_walker_for_the_round()
    {
        var daggers = new List<DaggerCue>();
        // Three spaced hits on the player's lane, after each respawn.
        daggers.Add(new DaggerCue(10, 1));
        daggers.Add(new DaggerCue(220, 1));
        daggers.Add(new DaggerCue(430, 1));
        var sim = Started(new RoundSchedule(daggers, []));
        var player = sim.Walkers[0];

        StepUntil(sim, () => player.Mood == WalkerMood.Eliminated, 900);

        Assert.Equal(0, player.Tries);
        Assert.Equal(WalkerMood.Eliminated, player.Mood);

        var x = player.X;
        StepTicks(sim, 30);
        Assert.Equal(WalkerMood.Eliminated, player.Mood);
        Assert.Equal(x, player.X);
    }

    [Fact]
    public void Same_seed_replays_to_the_same_outcome()
    {
        var a = PlayIdle(seed: 2026);
        var b = PlayIdle(seed: 2026);
        var c = PlayIdle(seed: 2027);

        Assert.Equal(a, b);
        Assert.NotEqual(a, c);
    }

    [Fact]
    public void Rivals_never_leave_the_ropes()
    {
        var sim = Started(PatternGenerator.Generate(99));
        for (var i = 0; i < GameConstants.RoundTicks && sim.Phase == RoundPhase.Running; i++)
        {
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
            foreach (var walker in sim.Walkers)
            {
                Assert.InRange(walker.Lane, 0, GameConstants.LaneCount - 1);
                Assert.InRange(walker.X, 0f, 1f);
                if (walker.Mood == WalkerMood.Jumping)
                {
                    Assert.InRange(walker.JumpToLane, 0, GameConstants.LaneCount - 1);
                    Assert.InRange(walker.JumpFromLane, 0, GameConstants.LaneCount - 1);
                }
            }
        }
    }

    private static GameSimulation Started(RoundSchedule schedule)
    {
        var sim = new GameSimulation(1, schedule);
        sim.Start();
        foreach (var walker in sim.Walkers)
            walker.GraceTicksLeft = 0;
        return sim;
    }

    private static RoundSchedule EmptySchedule() => new([], []);

    private static RoundSchedule DaggerOnPlayerLane() =>
        new([new DaggerCue(8, 1)], []);

    private static void StepUntil(GameSimulation sim, Func<bool> done, int limit)
    {
        for (var i = 0; i < limit && !done(); i++)
        {
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
        }

        Assert.True(done(), $"Condition not reached within {limit} ticks. Phase={sim.Phase}, tick={sim.Tick}.");
    }

    private static void StepTicks(GameSimulation sim, int ticks)
    {
        for (var i = 0; i < ticks && sim.Phase == RoundPhase.Running; i++)
        {
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
        }
    }

    private static string PlayIdle(int seed)
    {
        var sim = new GameSimulation(seed);
        sim.Start();
        while (sim.Phase == RoundPhase.Running)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
        }

        return sim.Fingerprint() + "|" + string.Join(",", sim.Results().Select(r => $"{r.Name}:{r.Total}:{r.FinishTick}"));
    }
}
