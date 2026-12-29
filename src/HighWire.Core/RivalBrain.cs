namespace HighWire.Core;

/// <summary>
/// Reads telegraphs, blades, pendulums, gusts, and nearby pickups, then chooses
/// a move, hop, shield, dash, or encore. Skill changes reaction delay and mistakes.
/// </summary>
public sealed class RivalBrain
{
    private readonly Random _rng;
    private readonly int _reactionTicks;
    private readonly float _mistakeChance;
    private int _seenThreatTick = -1;
    private int _threatLane = -1;
    private bool _committed;

    public RivalBrain(int seed, RivalSkill skill)
    {
        _rng = new Random(seed);
        (_reactionTicks, _mistakeChance) = skill switch
        {
            RivalSkill.Cautious => (28, 0.12f),
            RivalSkill.Average => (18, 0.22f),
            _ => (10, 0.34f)
        };
    }

    public PlayerCommand Decide(Walker self, GameSimulation sim)
    {
        if (self.IsSafe || self.Mood == WalkerMood.Jumping || self.Dashing)
            return PlayerCommand.None;

        var threat = FindThreat(self, sim);
        if (threat is null)
        {
            _seenThreatTick = -1;
            _threatLane = -1;
            _committed = false;
            if (GustOnLane(self, sim) && self.StaggerTicksLeft == 0)
            {
                if (LaneSafe(self.Lane - 1, self, sim) && self.Lane > 0)
                    return new PlayerCommand(1, true, false, false);
                if (LaneSafe(self.Lane + 1, self, sim) && self.Lane < GameConstants.LaneCount - 1)
                    return new PlayerCommand(1, false, true, false);
            }
            var hunt = PickupPull(self, sim);
            return new PlayerCommand(hunt, false, false, false);
        }

        if (_threatLane != threat.Value.Lane || _seenThreatTick < 0)
        {
            _seenThreatTick = sim.Tick;
            _threatLane = threat.Value.Lane;
            _committed = false;
        }

        var move = self.X < 0.92f ? 1 : 0;
        if (sim.Tick - _seenThreatTick < _reactionTicks)
            return new PlayerCommand(move, false, false, false);

        if (_committed)
            return new PlayerCommand(threat.Value.TimeToHit < 0.35f ? -1 : move, false, false, false);

        _committed = true;
        var mistake = _rng.NextDouble() < _mistakeChance;
        var upSafe = LaneSafe(self.Lane - 1, self, sim);
        var downSafe = LaneSafe(self.Lane + 1, self, sim);

        if (!mistake)
        {
            if (threat.Value.TimeToHit < 0.32f && self.DashCooldownLeft == 0 && self.StaggerTicksLeft == 0)
                return new PlayerCommand(move, false, false, false, true);
            if (upSafe && self.Lane > 0 && self.StaggerTicksLeft == 0)
                return new PlayerCommand(move, true, false, false);
            if (downSafe && self.Lane < GameConstants.LaneCount - 1 && self.StaggerTicksLeft == 0)
                return new PlayerCommand(move, false, true, false);
            if (self.ShieldCooldownLeft == 0 && !self.ShieldActive)
                return new PlayerCommand(move, false, false, true);
            if (!self.EncoreUsed && self.Tries <= 1 && self.StaggerTicksLeft == 0)
                return new PlayerCommand(move, false, false, false, false, true);
            return new PlayerCommand(-1, false, false, false);
        }

        if (self.Lane > 0 && _rng.Next(2) == 0)
            return new PlayerCommand(move, true, false, false);
        if (self.Lane < GameConstants.LaneCount - 1)
            return new PlayerCommand(move, false, true, false);
        if (self.ShieldCooldownLeft == 0)
            return new PlayerCommand(0, false, false, true);
        return new PlayerCommand(-1, false, false, false);
    }

    private static int PickupPull(Walker self, GameSimulation sim)
    {
        var bestDist = 0.18f;
        var found = false;
        foreach (var coin in sim.Coins)
        {
            if (coin.Lane != self.Lane)
                continue;
            var dist = coin.X - self.X;
            if (dist > 0f && dist < bestDist)
            {
                found = true;
                bestDist = dist;
            }
        }

        foreach (var rune in sim.Runes)
        {
            if (rune.Lane != self.Lane)
                continue;
            var dist = rune.X - self.X;
            if (dist > 0f && dist < bestDist)
            {
                found = true;
                bestDist = dist;
            }
        }

        if (found)
            return 1;
        if (sim.OnFray(self) && self.X < 0.98f)
            return 1;
        return self.X < 0.98f ? 1 : 0;
    }

    private static (int Lane, float TimeToHit)? FindThreat(Walker self, GameSimulation sim)
    {
        (int Lane, float TimeToHit)? best = null;

        foreach (var tell in sim.Telegraphs)
        {
            if (tell.Lane != self.Lane)
                continue;
            var time = tell.TicksLeft / (float)GameConstants.TickRate + (1.02f - self.X) / GameConstants.DaggerSpeed;
            if (best is null || time < best.Value.TimeToHit)
                best = (tell.Lane, time);
        }

        foreach (var dagger in sim.Daggers)
        {
            if (dagger.Lane != self.Lane || dagger.X < self.X - 0.02f)
                continue;
            var time = (dagger.X - self.X) / GameConstants.DaggerSpeed;
            if (time < 1.35f && (best is null || time < best.Value.TimeToHit))
                best = (dagger.Lane, time);
        }

        foreach (var pendulum in sim.Pendulums)
        {
            if (pendulum.Lane != self.Lane)
                continue;
            if (Math.Abs(pendulum.X - self.X) > 0.16f)
                continue;
            var time = pendulum.TelegraphTicksLeft / (float)GameConstants.TickRate;
            if (best is null || time < best.Value.TimeToHit)
                best = (pendulum.Lane, time);
        }

        return best;
    }

    private static bool GustOnLane(Walker self, GameSimulation sim)
    {
        foreach (var gust in sim.Gusts)
        {
            if (gust.Lane == self.Lane)
                return true;
        }
        return false;
    }

    private static bool LaneSafe(int lane, Walker self, GameSimulation sim)
    {
        if (lane < 0 || lane >= GameConstants.LaneCount)
            return false;

        foreach (var tell in sim.Telegraphs)
        {
            if (tell.Lane == lane)
                return false;
        }

        foreach (var dagger in sim.Daggers)
        {
            if (dagger.Lane != lane)
                continue;
            if (Math.Abs(dagger.X - self.X) < 0.28f)
                return false;
        }

        foreach (var pendulum in sim.Pendulums)
        {
            if (pendulum.Lane == lane && Math.Abs(pendulum.X - self.X) < 0.2f)
                return false;
        }

        foreach (var gust in sim.Gusts)
        {
            if (gust.Lane == lane)
                return false;
        }

        return true;
    }
}
