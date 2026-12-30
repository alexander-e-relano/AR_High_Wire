using HighWire.Core;

namespace HighWire.Core.Tests;

public class BufferTests
{
    [Fact]
    public void Hop_pressed_during_a_hop_fires_once_after_landing_if_still_in_the_window()
    {
        var sim = Started();
        var player = sim.Walkers[0];
        player.Lane = 1;
        foreach (var rival in sim.Walkers.Skip(1))
            rival.X = 0.7f;

        sim.SetPlayerCommand(new PlayerCommand(0, true, false, false));
        sim.Step();
        Assert.Equal(WalkerMood.Jumping, player.Mood);

        // Land in JumpTicks. Press again two ticks before landing so the buffer is still alive.
        StepTicks(sim, GameConstants.JumpTicks - 3);
        sim.SetPlayerCommand(new PlayerCommand(0, false, true, false));
        sim.Step();

        StepUntil(sim, () => player.Mood != WalkerMood.Jumping, GameConstants.JumpTicks);
        var laneAfterFirst = player.Lane;
        StepTicks(sim, 2);

        Assert.Equal(WalkerMood.Jumping, player.Mood);
        Assert.Equal(laneAfterFirst + 1, player.JumpToLane);

        StepTicks(sim, GameConstants.JumpTicks + 2);
        Assert.Equal(laneAfterFirst + 1, player.Lane);
        Assert.NotEqual(WalkerMood.Jumping, player.Mood);
    }

    [Fact]
    public void Buffered_hop_expires_and_does_not_fire_late()
    {
        var sim = Started();
        var player = sim.Walkers[0];
        player.Lane = 0;
        foreach (var rival in sim.Walkers.Skip(1))
            rival.X = 0.7f;

        sim.SetPlayerCommand(new PlayerCommand(0, true, false, false));
        sim.Step();
        StepTicks(sim, GameConstants.InputBufferTicks + 2);
        Assert.NotEqual(WalkerMood.Jumping, player.Mood);
        Assert.Equal(0, player.Lane);
    }

    [Fact]
    public void One_buffered_press_does_not_fire_twice()
    {
        var sim = Started();
        var player = sim.Walkers[0];
        foreach (var rival in sim.Walkers.Skip(1))
            rival.X = 0.7f;

        sim.SetPlayerCommand(new PlayerCommand(0, false, false, false, true));
        sim.Step();
        var afterDash = player.X;
        Assert.True(player.DashCooldownLeft > 0);

        StepTicks(sim, GameConstants.DashTicks + GameConstants.InputBufferTicks + 2);
        Assert.InRange(player.X, afterDash - 0.001f, GameConstants.SpawnX(0) + GameConstants.DashDistance + 0.02f);
    }

    [Fact]
    public void Fall_and_pause_clear_a_buffered_press()
    {
        var sim = Started();
        var player = sim.Walkers[0];
        foreach (var rival in sim.Walkers.Skip(1))
            rival.X = 0.7f;

        sim.SetPlayerCommand(new PlayerCommand(0, true, false, false));
        sim.Step();
        player.Lean = 1.5f;
        player.LeanVel = 2f;
        player.GraceTicksLeft = 0;
        sim.SetPlayerCommand(PlayerCommand.None);
        sim.Step();
        Assert.Equal(WalkerMood.Falling, player.Mood);

        StepUntil(sim, () => player.Mood != WalkerMood.Falling, GameConstants.FallTicks + 2);
        StepTicks(sim, 4);
        Assert.NotEqual(WalkerMood.Jumping, player.Mood);

        sim.SetPlayerCommand(new PlayerCommand(0, true, false, false));
        sim.Step();
        Assert.Equal(WalkerMood.Jumping, player.Mood);
        sim.SetPaused(true);
        sim.SetPaused(false);
        player.Mood = WalkerMood.Running;
        player.JumpTicksLeft = 0;
        player.Lane = 1;
        StepTicks(sim, GameConstants.InputBufferTicks + 1);
        Assert.Equal(1, player.Lane);
        Assert.NotEqual(WalkerMood.Jumping, player.Mood);
    }

    private static GameSimulation Started()
    {
        var sim = new GameSimulation(2, new RoundSchedule([], []), 1, Difficulty.Normal);
        sim.Start();
        foreach (var walker in sim.Walkers)
            walker.GraceTicksLeft = 0;
        return sim;
    }

    private static void StepTicks(GameSimulation sim, int ticks)
    {
        for (var i = 0; i < ticks && sim.Phase == RoundPhase.Running; i++)
        {
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
        }
    }

    private static void StepUntil(GameSimulation sim, Func<bool> done, int limit)
    {
        for (var i = 0; i < limit && !done(); i++)
        {
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
        }
        Assert.True(done());
    }
}
