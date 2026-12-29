using HighWire.Core;

namespace HighWire.Core.Tests;

public class FeelTests
{
    [Fact]
    public void Walk_speed_eases_in_and_brakes_instead_of_snapping()
    {
        var sim = Started();
        var player = sim.Walkers[0];

        sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
        sim.Step();
        Assert.True(player.Speed > 0f);
        Assert.True(player.Speed < GameConstants.WalkSpeed);

        for (var i = 0; i < 20; i++)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
        }

        Assert.InRange(player.Speed, GameConstants.WalkSpeed - 0.001f, GameConstants.WalkSpeed + 0.001f);
        var cruising = player.X;

        sim.SetPlayerCommand(PlayerCommand.None);
        sim.Step();
        Assert.True(player.Speed > 0f);
        Assert.True(player.Speed < GameConstants.WalkSpeed);
        Assert.True(player.X > cruising);

        for (var i = 0; i < 20; i++)
        {
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
        }

        Assert.Equal(0f, player.Speed);
    }

    [Fact]
    public void Stage_one_still_finishes_when_the_player_walks_and_never_leans()
    {
        var sim = new GameSimulation(3, new RoundSchedule([], []), 1, Difficulty.Normal);
        sim.Start();
        var player = sim.Walkers[0];
        for (var i = 0; i < 480 && player.Mood != WalkerMood.Finished; i++)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
        }

        Assert.Equal(WalkerMood.Finished, player.Mood);
        Assert.Equal(0, player.Falls);
    }

    [Fact]
    public void Results_award_stars_from_the_stage_rules()
    {
        var sim = new GameSimulation(4, new RoundSchedule([], []), 1, Difficulty.Normal);
        sim.Start();
        while (sim.Phase == RoundPhase.Running && sim.Walkers[0].Mood != WalkerMood.Finished)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
        }

        var line = sim.Results().Single(r => r.Index == 0);
        Assert.True(line.Finished);
        Assert.True(line.ObjectiveMet);
        Assert.Equal(3, line.Stars);
        Assert.Equal(0, line.Falls);
    }

    [Fact]
    public void End_early_closes_a_running_round()
    {
        var sim = Started();
        sim.EndEarly();
        Assert.Equal(RoundPhase.Ended, sim.Phase);
        sim.Step();
        Assert.Equal(RoundPhase.Ended, sim.Phase);
    }

    private static GameSimulation Started()
    {
        var sim = new GameSimulation(2, new RoundSchedule([], []), 1, Difficulty.Normal);
        sim.Start();
        foreach (var walker in sim.Walkers)
            walker.GraceTicksLeft = 0;
        return sim;
    }
}
