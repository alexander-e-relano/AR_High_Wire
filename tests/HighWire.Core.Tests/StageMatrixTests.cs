using HighWire.Core;

namespace HighWire.Core.Tests;

public class StageMatrixTests
{
    [Theory]
    [InlineData(1, Difficulty.Easy)]
    [InlineData(1, Difficulty.Normal)]
    [InlineData(1, Difficulty.Hard)]
    [InlineData(2, Difficulty.Easy)]
    [InlineData(2, Difficulty.Normal)]
    [InlineData(2, Difficulty.Hard)]
    [InlineData(3, Difficulty.Easy)]
    [InlineData(3, Difficulty.Normal)]
    [InlineData(3, Difficulty.Hard)]
    [InlineData(4, Difficulty.Easy)]
    [InlineData(4, Difficulty.Normal)]
    [InlineData(4, Difficulty.Hard)]
    [InlineData(5, Difficulty.Easy)]
    [InlineData(5, Difficulty.Normal)]
    [InlineData(5, Difficulty.Hard)]
    public void Every_stage_and_difficulty_runs_to_a_finished_round(int stage, Difficulty difficulty)
    {
        var sim = new GameSimulation(7, null, stage, difficulty);
        sim.Start();

        for (var i = 0; i < GameConstants.RoundTicks + 2 && sim.Phase == RoundPhase.Running; i++)
        {
            var player = sim.Walkers[0];
            var lean = player.Lean > 0.12f ? -1 : player.Lean < -0.12f ? 1 : 0;
            var threatened = sim.Telegraphs.Any(t => t.Lane == player.Lane)
                || sim.Daggers.Any(d => d.Lane == player.Lane && d.X > player.X && d.X - player.X < 0.2f);
            var hopDown = threatened && player.Lane < GameConstants.LaneCount - 1;
            var hopUp = threatened && !hopDown && player.Lane > 0;
            sim.SetPlayerCommand(new PlayerCommand(1, hopUp, hopDown, false, false, false, lean));
            sim.Step();
        }

        Assert.Equal(RoundPhase.Ended, sim.Phase);
        Assert.All(sim.Walkers, walker => Assert.InRange(walker.X, 0f, 1f));
        Assert.All(sim.Results(), line => Assert.True(line.Total >= 0));
    }

    [Fact]
    public void The_same_seed_replays_the_same_stage_five_hard_round()
    {
        Assert.Equal(Fingerprint(21), Fingerprint(21));
        Assert.NotEqual(Fingerprint(21), Fingerprint(22));
    }

    private static string Fingerprint(int seed)
    {
        var sim = new GameSimulation(seed, null, 5, Difficulty.Hard);
        sim.Start();
        for (var i = 0; i < 480; i++)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
        }
        return sim.Fingerprint();
    }
}
