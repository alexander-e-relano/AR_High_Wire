namespace HighWire.Core;

/// <summary>
/// Builds the dagger and coin timeline for a round. The same seed always
/// produces the same schedule.
/// </summary>
public static class PatternGenerator
{
    public static RoundSchedule Generate(int seed)
    {
        var rng = new Random(seed);
        var daggers = new List<DaggerCue>();
        var coins = new List<CoinCue>();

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

        daggers.Sort((a, b) => a.TelegraphTick != b.TelegraphTick
            ? a.TelegraphTick.CompareTo(b.TelegraphTick)
            : a.Lane.CompareTo(b.Lane));
        coins.Sort((a, b) => a.SpawnTick != b.SpawnTick
            ? a.SpawnTick.CompareTo(b.SpawnTick)
            : a.Lane.CompareTo(b.Lane));

        return new RoundSchedule(daggers, coins);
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
