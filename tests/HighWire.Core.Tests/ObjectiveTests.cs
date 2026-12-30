using HighWire.Core;

namespace HighWire.Core.Tests;

public class ObjectiveTests
{
    [Fact]
    public void Stage_three_objective_needs_the_player_to_collect_every_coin()
    {
        var schedule = new RoundSchedule(
            [],
            [new CoinCue(0, 1, 0.08f, 0f), new CoinCue(0, 0, 0.08f, 0f)]);
        var sim = new GameSimulation(3, schedule, 3, Difficulty.Normal);
        sim.Start();
        foreach (var walker in sim.Walkers)
            walker.GraceTicksLeft = 0;

        for (var i = 0; i < 800 && sim.Walkers[0].Mood != WalkerMood.Finished; i++)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
        }

        var player = sim.Walkers[0];
        Assert.Equal(WalkerMood.Finished, player.Mood);
        Assert.True(player.Coins < schedule.Coins.Count);
        var line = sim.Results().Single(r => r.Index == 0);
        Assert.False(line.ObjectiveMet);
        Assert.True(line.Stars < 3);
    }

    [Fact]
    public void Stage_three_objective_is_met_when_the_player_collects_every_coin()
    {
        var schedule = new RoundSchedule([], [new CoinCue(0, 1, 0.06f, 0f)]);
        var sim = new GameSimulation(3, schedule, 3, Difficulty.Normal);
        sim.Start();
        foreach (var walker in sim.Walkers)
            walker.GraceTicksLeft = 0;

        for (var i = 0; i < 800 && sim.Walkers[0].Mood != WalkerMood.Finished; i++)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
        }

        Assert.Equal(1, sim.Walkers[0].Coins);
        var line = sim.Results().Single(r => r.Index == 0);
        Assert.True(line.Finished);
        Assert.True(line.ObjectiveMet);
    }
}
