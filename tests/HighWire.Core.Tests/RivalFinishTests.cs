using HighWire.Core;

namespace HighWire.Core.Tests;

public class RivalFinishTests
{
    [Fact]
    public void Rivals_keep_walking_until_they_finish_an_empty_span()
    {
        var sim = new GameSimulation(3, new RoundSchedule([], []), 1, Difficulty.Normal);
        sim.Start();

        for (var i = 0; i < GameConstants.RoundTicks && sim.Phase == RoundPhase.Running; i++)
        {
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
        }

        foreach (var rival in sim.Walkers.Skip(1))
        {
            Assert.Equal(WalkerMood.Finished, rival.Mood);
            Assert.True(rival.FinishTick > 0);
            Assert.Equal(1f, rival.X);
        }
    }

    [Fact]
    public void A_rival_past_the_old_stop_line_still_reaches_the_finish()
    {
        var sim = new GameSimulation(3, new RoundSchedule([], []), 1, Difficulty.Easy);
        sim.Start();
        var rival = sim.Walkers[1];
        rival.X = 0.985f;
        rival.Mood = WalkerMood.Ready;
        rival.GraceTicksLeft = 0;

        for (var i = 0; i < 180 && rival.Mood != WalkerMood.Finished; i++)
        {
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
        }

        Assert.Equal(WalkerMood.Finished, rival.Mood);
    }

    [Fact]
    public void Timeout_ends_the_round_without_marking_an_unfinished_player_safe()
    {
        var sim = new GameSimulation(1, new RoundSchedule([], []), 1, Difficulty.Easy);
        sim.Start();
        while (sim.Phase == RoundPhase.Running)
        {
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
        }

        var line = sim.Results().Single(r => r.Index == 0);
        Assert.Equal(RoundPhase.Ended, sim.Phase);
        Assert.Equal(0, sim.TicksLeft);
        Assert.False(line.Finished);
        Assert.Equal(0, line.Stars);
    }

    [Fact]
    public void Third_fall_eliminates_the_walker_and_encore_stays_spent()
    {
        var sim = new GameSimulation(5, new RoundSchedule(
        [
            new DaggerCue(4, 1),
            new DaggerCue(220, 1),
            new DaggerCue(440, 1)
        ], []), 1, Difficulty.Normal);
        sim.Start();
        var player = sim.Walkers[0];

        sim.SetPlayerCommand(new PlayerCommand(0, false, false, false, false, true));
        sim.Step();
        Assert.True(player.EncoreUsed);

        for (var i = 0; i < 1600 && player.Mood != WalkerMood.Eliminated; i++)
        {
            player.GraceTicksLeft = 0;
            if (player.Mood is WalkerMood.Ready or WalkerMood.Running)
                player.Lane = 1;
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
        }

        Assert.Equal(WalkerMood.Eliminated, player.Mood);
        Assert.Equal(0, player.Tries);
        Assert.Equal(3, player.Falls);
        Assert.True(player.EncoreUsed);

        sim.SetPlayerCommand(new PlayerCommand(0, false, false, false, false, true));
        sim.Step();
        Assert.DoesNotContain(sim.Events, e => e.Kind == SimEventKind.Encore);
    }

    [Fact]
    public void Spawn_stagger_stays_short_enough_to_keep_the_race_even()
    {
        var spots = Enumerable.Range(0, GameConstants.WalkerCount).Select(GameConstants.SpawnX).ToArray();
        Assert.Equal(spots.Length, spots.Distinct().Count());
        Assert.True(spots.Max() - spots.Min() <= 0.04f);
        Assert.All(spots, x => Assert.InRange(x, 0f, 0.04f));
    }
}
