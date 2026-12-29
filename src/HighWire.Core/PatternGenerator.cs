namespace HighWire.Core;

/// <summary>
/// Builds the dagger, coin, hazard, and rune timeline for a round.
/// The same seed always produces the same schedule.
/// </summary>
public static class PatternGenerator
{
    public static RoundSchedule Generate(int seed) => Generate(seed, 5);

    public static RoundSchedule Generate(int seed, int stage)
    {
        var full = Build(seed);
        stage = Math.Clamp(stage, 1, StageCatalog.StageCount);
        if (stage >= 5)
            return full;

        var pendulums = stage >= 4 ? full.Pendulums : Array.Empty<PendulumCue>();
        var gusts = stage >= 2 ? full.Gusts : Array.Empty<GustCue>();
        var frays = stage >= 2 ? full.Frays : Array.Empty<FrayCue>();
        var runes = full.Runes.ToList();
        if (stage >= 1)
            runes.Add(new RuneCue(120, 1, 0.33f, RuneKind.Steady));
        return new RoundSchedule(full.Daggers, full.Coins, pendulums, gusts, frays, runes);
    }

    private static RoundSchedule Build(int seed)
    {
        var rng = new Random(seed);
        var daggers = new List<DaggerCue>();
        var coins = new List<CoinCue>();
        var pendulums = new List<PendulumCue>();
        var gusts = new List<GustCue>();
        var frays = new List<FrayCue>();
        var runes = new List<RuneCue>();

        // Opening coin on the player's rope so the first steps can score.
        coins.Add(new CoinCue(0, 1, 0.14f, 0f));

        var tick = 90; // 1.5s of quiet start
        while (tick < GameConstants.RoundTicks - 90)
        {
            var phase = tick / (float)GameConstants.RoundTicks;
            if (phase < 0.22f)
            {
                AddSingle(daggers, rng, tick);
                tick += 130 + rng.Next(40);
            }
            else if (phase < 0.48f)
            {
                if (rng.NextDouble() < 0.55)
                    tick = AddBurst(daggers, rng, tick, 2 + rng.Next(2));
                else
                    AddSingle(daggers, rng, tick);
                tick += 100 + rng.Next(36);
            }
            else if (phase < 0.75f)
            {
                if (rng.NextDouble() < 0.45)
                    AddMultiLane(daggers, rng, tick, 2);
                else
                    tick = AddBurst(daggers, rng, tick, 3);
                tick += 84 + rng.Next(28);
            }
            else
            {
                if (rng.NextDouble() < 0.5)
                    AddMultiLane(daggers, rng, tick, 2 + rng.Next(2));
                else
                    tick = AddBurst(daggers, rng, tick, 3 + rng.Next(2));
                tick += 70 + rng.Next(24);
            }

            if (rng.NextDouble() < 0.62)
            {
                var lane = rng.Next(GameConstants.LaneCount);
                var x = 0.22f + (float)rng.NextDouble() * 0.62f;
                var drift = rng.NextDouble() < 0.35 ? 0.035f + (float)rng.NextDouble() * 0.03f : 0f;
                coins.Add(new CoinCue(Math.Max(0, tick - 40), lane, x, drift));
            }
        }

        // Guarantee an early dagger on every lane, including the player's,
        // so a motionless walker is eventually hit.
        for (var lane = 0; lane < GameConstants.LaneCount; lane++)
        {
            var telegraph = 150 + lane * 36;
            if (!daggers.Any(d => d.Lane == lane && d.TelegraphTick < 360))
                daggers.Add(new DaggerCue(telegraph, lane));
        }

        // Pendulums begin after the opening blades so the first seconds stay readable.
        var pendulumTick = 240;
        while (pendulumTick < GameConstants.RoundTicks - 120)
        {
            var lane = rng.Next(GameConstants.LaneCount);
            var x = 0.28f + (float)rng.NextDouble() * 0.46f;
            pendulums.Add(new PendulumCue(pendulumTick, lane, x));
            pendulumTick += 150 + rng.Next(50);
        }

        var gustTick = 320;
        while (gustTick < GameConstants.RoundTicks - 140)
        {
            gusts.Add(new GustCue(gustTick, rng.Next(GameConstants.LaneCount)));
            gustTick += 210 + rng.Next(70);
        }

        // One frayed stretch per rope, staggered so a hop can find a clearer line.
        for (var lane = 0; lane < GameConstants.LaneCount; lane++)
        {
            var x0 = 0.30f + lane * 0.08f + (float)rng.NextDouble() * 0.04f;
            frays.Add(new FrayCue(lane, x0, Math.Min(0.92f, x0 + 0.12f)));
        }

        runes.Add(new RuneCue(80, 1, 0.24f, RuneKind.Haste));
        runes.Add(new RuneCue(200, 0, 0.40f, RuneKind.Ward));
        runes.Add(new RuneCue(360, 2, 0.52f, RuneKind.Haste));
        runes.Add(new RuneCue(520, 3, 0.46f, RuneKind.Ward));
        runes.Add(new RuneCue(700, rng.Next(GameConstants.LaneCount), 0.62f, RuneKind.Haste));

        daggers.Sort((a, b) => a.TelegraphTick != b.TelegraphTick
            ? a.TelegraphTick.CompareTo(b.TelegraphTick)
            : a.Lane.CompareTo(b.Lane));
        coins.Sort((a, b) => a.SpawnTick != b.SpawnTick
            ? a.SpawnTick.CompareTo(b.SpawnTick)
            : a.Lane.CompareTo(b.Lane));
        pendulums.Sort((a, b) => a.TelegraphTick.CompareTo(b.TelegraphTick));
        gusts.Sort((a, b) => a.StartTick.CompareTo(b.StartTick));

        return new RoundSchedule(daggers, coins, pendulums, gusts, frays, runes);
    }

    private static void AddSingle(List<DaggerCue> daggers, Random rng, int tick)
    {
        daggers.Add(new DaggerCue(tick, rng.Next(GameConstants.LaneCount)));
    }

    private static int AddBurst(List<DaggerCue> daggers, Random rng, int tick, int count)
    {
        var lane = rng.Next(GameConstants.LaneCount);
        for (var i = 0; i < count; i++)
        {
            daggers.Add(new DaggerCue(tick, lane));
            tick += 28;
        }
        return tick;
    }

    private static void AddMultiLane(List<DaggerCue> daggers, Random rng, int tick, int lanes)
    {
        var chosen = new HashSet<int>();
        while (chosen.Count < lanes && chosen.Count < GameConstants.LaneCount)
            chosen.Add(rng.Next(GameConstants.LaneCount));
        foreach (var lane in chosen)
            daggers.Add(new DaggerCue(tick, lane));
    }
}
