using HighWire.Core;

namespace HighWire.Core.Tests;

public class BalanceTests
{
    [Fact]
    public void Stage_one_walk_without_lean_input_stays_up()
    {
        var sim = new GameSimulation(3, new RoundSchedule([], []), 1, Difficulty.Normal);
        sim.Start();
        var player = sim.Walkers[0];
        for (var i = 0; i < 360; i++)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
        }

        Assert.NotEqual(WalkerMood.Falling, player.Mood);
        Assert.Equal(0, player.Falls);
        Assert.True(player.X > 0.8f);
    }

    [Fact]
    public void Past_the_limit_falls_and_costs_a_try()
    {
        var sim = new GameSimulation(3, new RoundSchedule([], []), 1, Difficulty.Normal);
        sim.Start();
        var player = sim.Walkers[0];
        player.Lean = 1.4f;
        player.LeanVel = 2f;
        player.GraceTicksLeft = 0;

        sim.SetPlayerCommand(PlayerCommand.None);
        sim.Step();

        Assert.Equal(WalkerMood.Falling, player.Mood);
        Assert.Equal(2, player.Tries);
        Assert.Equal(1, player.Falls);
    }

    [Fact]
    public void Counter_lean_recovers_a_wobble()
    {
        var sim = new GameSimulation(3, new RoundSchedule([], []), 1, Difficulty.Normal);
        sim.Start();
        var player = sim.Walkers[0];
        player.Lean = 0.7f;
        player.GraceTicksLeft = 0;

        var saved = false;
        for (var i = 0; i < 80; i++)
        {
            var lean = player.Lean > 0.08f ? -1 : player.Lean < -0.08f ? 1 : 0;
            sim.SetPlayerCommand(new PlayerCommand(0, false, false, false, false, false, lean));
            sim.Step();
            if (sim.Events.Any(e => e.Kind == SimEventKind.Save))
                saved = true;
            if (saved && Math.Abs(player.Lean) < sim.StageInfo.Tuning.WobbleAt)
                break;
        }

        Assert.True(saved);
        Assert.Equal(1, player.Saves);
        Assert.NotEqual(WalkerMood.Falling, player.Mood);
        Assert.True(Math.Abs(player.Lean) < sim.StageInfo.Tuning.WobbleAt);
    }

    [Fact]
    public void Wobble_resets_the_combo()
    {
        var sim = new GameSimulation(3, new RoundSchedule([], []), 1, Difficulty.Normal);
        sim.Start();
        var player = sim.Walkers[0];
        player.Combo = 4;
        player.Lean = 0.7f;
        player.GraceTicksLeft = 0;
        sim.Step();

        Assert.True(player.Wobbling);
        Assert.Equal(0, player.Combo);
    }

    [Fact]
    public void Same_seed_and_inputs_replay_the_same_lean()
    {
        Assert.Equal(Play(11), Play(11));
        Assert.NotEqual(Play(11), Play(12));
    }

    [Fact]
    public void Stars_and_unlocks_follow_the_stage_rules()
    {
        Assert.Equal(0, ProgressRules.Stars(false, 0, false));
        Assert.Equal(1, ProgressRules.Stars(true, 1, false));
        Assert.Equal(2, ProgressRules.Stars(true, 0, false));
        Assert.Equal(3, ProgressRules.Stars(true, 0, true));
        Assert.Equal(1, ProgressRules.UnlockThrough(1, 1, false));
        Assert.Equal(2, ProgressRules.UnlockThrough(1, 1, true));
        Assert.Equal(5, ProgressRules.UnlockThrough(5, 5, true));
    }

    [Fact]
    public void Stage_schedule_adds_hazards_only_when_the_stage_calls_for_them()
    {
        var calm = PatternGenerator.Generate(42, 1);
        var finale = PatternGenerator.Generate(42, 5);
        Assert.Empty(calm.Pendulums);
        Assert.Empty(calm.Gusts);
        Assert.NotEmpty(finale.Pendulums);
        Assert.NotEmpty(finale.Gusts);
        Assert.Contains(calm.Runes, r => r.Kind == RuneKind.Steady);
    }

    [Fact]
    public void Clear_bonus_is_included_once_in_the_stage_score()
    {
        var sim = new GameSimulation(4, new RoundSchedule([], []), 2, Difficulty.Normal);
        sim.Start();
        while (sim.Phase == RoundPhase.Running && sim.Walkers[0].Mood != WalkerMood.Finished)
        {
            var lean = sim.Walkers[0].Lean > 0.05f ? -1 : sim.Walkers[0].Lean < -0.05f ? 1 : 0;
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false, false, false, lean));
            sim.Step();
        }

        var line = sim.Results().Single(r => r.Index == 0);
        Assert.True(line.Finished);
        Assert.Equal(ProgressRules.ClearBonus(2, Difficulty.Normal), line.ClearBonus);
        Assert.Equal(line.TryScore + line.CoinScore + line.FirstPlaceScore + line.BalanceBonus + line.ComboBonus + line.SaveBonus + line.ClearBonus, line.Total);
    }

    private static string Play(int seed)
    {
        var sim = new GameSimulation(seed, null, 3, Difficulty.Normal);
        sim.Start();
        for (var i = 0; i < 240; i++)
        {
            var lean = sim.Walkers[0].Lean > 0.05f ? -1 : 0;
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false, false, false, lean));
            sim.Step();
        }
        return sim.Fingerprint();
    }
}
