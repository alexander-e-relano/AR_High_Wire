using HighWire.Core;

namespace HighWire.Core.Tests;

public class OverhaulTests
{
    [Fact]
    public void Dash_moves_forward_and_respects_cooldown()
    {
        var sim = Started(Empty());
        var player = sim.Walkers[0];

        sim.SetPlayerCommand(new PlayerCommand(0, false, false, false, true));
        sim.Step();
        Assert.True(player.X > 0f);
        Assert.True(player.DashCooldownLeft > 0);

        for (var i = 0; i < GameConstants.DashTicks; i++)
        {
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
        }

        Assert.InRange(player.X, GameConstants.SpawnX(0) + GameConstants.DashDistance - 0.001f, GameConstants.SpawnX(0) + GameConstants.DashDistance + 0.001f);
        var landed = player.X;

        sim.SetPlayerCommand(new PlayerCommand(0, false, false, false, true));
        sim.Step();
        Assert.Equal(landed, player.X);

        StepTicks(sim, player.DashCooldownLeft);
        sim.SetPlayerCommand(new PlayerCommand(0, false, false, false, true));
        sim.Step();
        Assert.True(player.X > landed);
    }

    [Fact]
    public void Shield_deflects_a_dagger_and_keeps_the_try()
    {
        var sim = Started(new RoundSchedule([new DaggerCue(4, 1)], []));
        var player = sim.Walkers[0];
        player.GraceTicksLeft = 0;

        StepUntil(sim, () => sim.Daggers.Any(d => d.Lane == 1 && d.X < 0.28f), 400);
        sim.SetPlayerCommand(new PlayerCommand(0, false, false, true));
        sim.Step();
        Assert.True(player.ShieldActive);

        var deflected = false;
        for (var i = 0; i < 200 && !deflected; i++)
        {
            sim.SetPlayerCommand(PlayerCommand.None);
            sim.Step();
            deflected = sim.Events.Any(e => e.Kind == SimEventKind.Deflect && e.Walker == 0);
        }

        Assert.True(deflected);
        Assert.Equal(3, player.Tries);
        Assert.NotEqual(WalkerMood.Falling, player.Mood);
        Assert.DoesNotContain(sim.Daggers, d => d.Lane == 1);
    }

    [Fact]
    public void Encore_clears_a_nearby_dagger_once_per_round()
    {
        var sim = Started(new RoundSchedule([new DaggerCue(4, 1)], []));
        var player = sim.Walkers[0];
        player.GraceTicksLeft = 0;

        StepUntil(sim, () => sim.Daggers.Any(d => d.Lane == 1 && Math.Abs(d.X - player.X) < 0.12f), 400);
        sim.SetPlayerCommand(new PlayerCommand(0, false, false, false, false, true));
        sim.Step();

        Assert.True(player.EncoreUsed);
        Assert.True(player.EncoreTicksLeft > 0);
        Assert.DoesNotContain(sim.Daggers, d => d.Lane == 1 && Math.Abs(d.X - player.X) <= GameConstants.EncoreClearRadius);
        Assert.Contains(sim.Events, e => e.Kind == SimEventKind.Encore);

        var haste = player.EncoreTicksLeft;
        sim.SetPlayerCommand(new PlayerCommand(0, false, false, false, false, true));
        sim.Step();
        Assert.True(player.EncoreTicksLeft < haste || player.EncoreTicksLeft == 0);
        Assert.DoesNotContain(sim.Events, e => e.Kind == SimEventKind.Encore);
    }

    [Fact]
    public void Bump_staggers_the_rear_walker_and_shield_blocks_the_stagger()
    {
        var sim = Started(Empty());
        var player = sim.Walkers[0];
        var rival = sim.Walkers[1];
        player.Lane = 1;
        player.X = 0.40f;
        player.Mood = WalkerMood.Running;
        rival.Lane = 1;
        rival.X = 0.42f;
        rival.Mood = WalkerMood.Running;
        rival.GraceTicksLeft = 0;

        sim.SetPlayerCommand(PlayerCommand.None);
        sim.Step();

        Assert.Contains(sim.Events, e => e.Kind == SimEventKind.Bump);
        Assert.True(player.StaggerTicksLeft > 0);
        Assert.True(player.X < 0.40f);

        player.StaggerTicksLeft = 0;
        player.BumpImmunityTicksLeft = 0;
        rival.BumpImmunityTicksLeft = 0;
        player.X = 0.40f;
        rival.X = 0.42f;
        player.ShieldTicksLeft = 30;

        sim.Step();
        Assert.Equal(0, player.StaggerTicksLeft);
    }

    [Fact]
    public void Pendulum_strike_costs_a_try()
    {
        var sim = Started(new RoundSchedule([], [], [new PendulumCue(2, 1, 0.08f)]));
        var player = sim.Walkers[0];
        player.X = 0.08f;
        player.Mood = WalkerMood.Running;
        player.GraceTicksLeft = 0;
        foreach (var rival in sim.Walkers.Skip(1))
            rival.X = 0.7f;

        StepUntil(sim, () => player.Mood == WalkerMood.Falling, 200);
        Assert.Equal(2, player.Tries);
    }

    [Fact]
    public void Gust_pushes_backward_without_costing_a_try()
    {
        var sim = Started(new RoundSchedule([], [], null, [new GustCue(1, 1)]));
        var player = sim.Walkers[0];
        player.X = 0.50f;
        player.Mood = WalkerMood.Running;
        player.GraceTicksLeft = 0;

        StepTicks(sim, GameConstants.GustWarningTicks);
        Assert.Equal(0.50f, player.X);
        Assert.Contains(sim.Gusts, g => g.Lane == 1 && g.Pushing);

        StepTicks(sim, 30);

        Assert.True(player.X < 0.50f);
        Assert.Equal(3, player.Tries);
        Assert.NotEqual(WalkerMood.Falling, player.Mood);
    }

    [Fact]
    public void Fray_slows_a_walker_on_that_stretch()
    {
        var clear = Started(Empty());
        var frayed = Started(new RoundSchedule([], [], null, null, [new FrayCue(1, 0f, 1f)]));

        for (var i = 0; i < 40; i++)
        {
            clear.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            clear.Step();
            frayed.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            frayed.Step();
        }

        Assert.True(frayed.Walkers[0].X < clear.Walkers[0].X - 0.02f);
        Assert.True(frayed.OnFray(frayed.Walkers[0]));
    }

    [Fact]
    public void Haste_rune_increases_walk_speed()
    {
        var sim = Started(new RoundSchedule([], [], null, null, null, [new RuneCue(0, 1, 0.02f, RuneKind.Haste)]));
        var player = sim.Walkers[0];

        for (var i = 0; i < 20 && player.HasteTicksLeft == 0; i++)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
        }

        Assert.True(player.HasteTicksLeft > 0);
        Assert.Contains(sim.Events, e => e.Kind == SimEventKind.Rune || player.HasteTicksLeft > 0);

        var start = player.X;
        var control = Started(Empty());
        for (var i = 0; i < 24; i++)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
            control.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            control.Step();
        }

        var controlStart = GameConstants.SpawnX(0);
        Assert.True(player.X - start > control.Walkers[0].X - controlStart + 0.01f);
    }

    [Fact]
    public void Ward_rune_grants_a_shield()
    {
        var sim = Started(new RoundSchedule([], [], null, null, null, [new RuneCue(0, 1, 0.02f, RuneKind.Ward)]));
        var player = sim.Walkers[0];
        player.ShieldCooldownLeft = 100;

        for (var i = 0; i < 20 && !player.ShieldActive; i++)
        {
            sim.SetPlayerCommand(new PlayerCommand(1, false, false, false));
            sim.Step();
        }

        Assert.True(player.ShieldActive);
        Assert.InRange(player.ShieldTicksLeft, 1, GameConstants.WardShieldTicks);
    }

    [Fact]
    public void Launcher_winds_up_before_a_blade_leaves()
    {
        var sim = Started(new RoundSchedule([new DaggerCue(2, 1)], []));
        StepUntil(sim, () => sim.Launchers[1].State == LauncherState.Winding, 10);
        Assert.Empty(sim.Daggers);

        StepUntil(sim, () => sim.Launchers[1].State == LauncherState.Firing, GameConstants.TelegraphTicks + 2);
        Assert.Contains(sim.Daggers, d => d.Lane == 1);

        var snap = GameSnapshot.From(sim);
        Assert.Contains(snap.Launchers, l => l.Lane == 1 && l.State == "firing");
    }

    [Fact]
    public void Generated_schedule_includes_hazards_and_runes()
    {
        var schedule = PatternGenerator.Generate(42);
        Assert.NotEmpty(schedule.Pendulums);
        Assert.NotEmpty(schedule.Gusts);
        Assert.Equal(GameConstants.LaneCount, schedule.Frays.Count);
        Assert.NotEmpty(schedule.Runes);
    }

    private static GameSimulation Started(RoundSchedule schedule)
    {
        var sim = new GameSimulation(1, schedule);
        sim.Start();
        foreach (var walker in sim.Walkers)
            walker.GraceTicksLeft = 0;
        return sim;
    }

    private static RoundSchedule Empty() => new([], []);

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
}
