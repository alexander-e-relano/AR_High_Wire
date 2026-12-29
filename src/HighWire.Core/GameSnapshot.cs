using System.Text.Json;
using System.Text.Json.Serialization;

namespace HighWire.Core;

public sealed class GameSnapshot
{
    public int Tick { get; set; }
    public float TimeLeft { get; set; }
    public string Phase { get; set; } = "ready";
    public int Seed { get; set; }
    public int Stage { get; set; }
    public string StageName { get; set; } = "";
    public string Twist { get; set; } = "";
    public string Difficulty { get; set; } = "normal";
    public float WobbleAt { get; set; }
    public float FallAt { get; set; }
    public WalkerSnap[] Walkers { get; set; } = [];
    public HazardSnap[] Daggers { get; set; } = [];
    public TellSnap[] Telegraphs { get; set; } = [];
    public HazardSnap[] Coins { get; set; } = [];
    public LauncherSnap[] Launchers { get; set; } = [];
    public PendulumSnap[] Pendulums { get; set; } = [];
    public GustSnap[] Gusts { get; set; } = [];
    public FraySnap[] Frays { get; set; } = [];
    public RuneSnap[] Runes { get; set; } = [];
    public HudSnap Hud { get; set; } = new();
    public EventSnap[] Events { get; set; } = [];

    public static GameSnapshot From(GameSimulation sim)
    {
        var player = sim.Walkers[GameConstants.PlayerIndex];
        return new GameSnapshot
        {
            Tick = sim.Tick,
            Stage = sim.Stage,
            StageName = sim.StageInfo.Name,
            Twist = sim.StageInfo.Twist,
            Difficulty = sim.Difficulty.ToString().ToLowerInvariant(),
            WobbleAt = sim.StageInfo.Tuning.WobbleAt,
            FallAt = sim.StageInfo.Tuning.FallAt,
            TimeLeft = sim.TimeLeftSeconds,
            Phase = sim.Phase.ToString().ToLowerInvariant(),
            Seed = sim.Seed,
            Walkers = sim.Walkers.Select(w => new WalkerSnap
            {
                Id = w.Index,
                Name = w.Name,
                X = w.X,
                Lane = w.LanePosition,
                Mood = w.Mood.ToString().ToLowerInvariant(),
                Tries = w.Tries,
                Coins = w.Coins,
                Shield = w.ShieldTicksLeft / (float)GameConstants.TickRate,
                Cooldown = w.ShieldCooldownLeft / (float)GameConstants.TickRate,
                Grace = w.GraceTicksLeft > 0,
                Facing = w.Facing,
                Player = w.IsPlayer,
                Air = w.Mood == WalkerMood.Jumping
                    ? 1f - w.JumpTicksLeft / (float)GameConstants.JumpTicks
                    : 0f,
                Fall = w.Mood == WalkerMood.Falling
                    ? 1f - w.FallTicksLeft / (float)GameConstants.FallTicks
                    : 0f,
                Dash = w.DashTicksLeft / (float)Math.Max(1, GameConstants.DashTicks),
                Dashing = w.Dashing,
                DashCooldown = w.DashCooldownLeft / (float)GameConstants.TickRate,
                DashTarget = w.IsGrounded && !w.Dashing && w.DashCooldownLeft == 0 && w.StaggerTicksLeft == 0
                    ? w.DashTargetX
                    : -1f,
                Encore = w.EncoreTicksLeft / (float)GameConstants.TickRate,
                EncoreReady = !w.EncoreUsed,
                Haste = w.HasteTicksLeft / (float)GameConstants.TickRate,
                Stagger = w.StaggerTicksLeft / (float)GameConstants.TickRate,
                Flash = w.HitFlashTicksLeft > 0,
                Frayed = sim.OnFray(w),
                Lean = w.Lean,
                LeanInput = w.LeanInput,
                Speed = w.Speed,
                Wobbling = w.Wobbling,
                Combo = w.Combo,
                Steady = w.SteadyBuffTicks / (float)GameConstants.TickRate
            }).ToArray(),
            Daggers = sim.Daggers.Select(d => new HazardSnap { Lane = d.Lane, X = d.X }).ToArray(),
            Telegraphs = sim.Telegraphs.Select(t => new TellSnap
            {
                Lane = t.Lane,
                Progress = 1f - t.TicksLeft / (float)GameConstants.TelegraphTicks
            }).ToArray(),
            Coins = sim.Coins.Select(c => new HazardSnap { Lane = c.Lane, X = c.X }).ToArray(),
            Launchers = sim.Launchers.Select(l => new LauncherSnap
            {
                Lane = l.Lane,
                State = l.State.ToString().ToLowerInvariant(),
                Progress = l.State == LauncherState.Winding && l.WindTicks > 0
                    ? 1f - l.TicksLeft / (float)l.WindTicks
                    : l.State == LauncherState.Firing ? 1f : 0f
            }).ToArray(),
            Pendulums = sim.Pendulums.Select(p => new PendulumSnap
            {
                Lane = p.Lane,
                X = p.X,
                Striking = p.Striking,
                Progress = p.TelegraphTicksLeft > 0
                    ? 1f - p.TelegraphTicksLeft / (float)GameConstants.PendulumTelegraphTicks
                    : 1f
            }).ToArray(),
            Gusts = sim.Gusts.Select(g => new GustSnap
            {
                Lane = g.Lane,
                Left = g.TicksLeft / (float)GameConstants.TickRate,
                Warning = g.WarningTicksLeft > 0,
                WarningLeft = g.WarningTicksLeft / (float)GameConstants.TickRate
            }).ToArray(),
            Frays = sim.Frays.Select(f => new FraySnap { Lane = f.Lane, X0 = f.X0, X1 = f.X1 }).ToArray(),
            Runes = sim.Runes.Select(r => new RuneSnap
            {
                Lane = r.Lane,
                X = r.X,
                Kind = r.Kind.ToString().ToLowerInvariant()
            }).ToArray(),
            Hud = new HudSnap
            {
                Tries = player.Tries,
                Coins = player.Coins,
                Shield = player.ShieldTicksLeft / (float)GameConstants.TickRate,
                Cooldown = player.ShieldCooldownLeft / (float)GameConstants.TickRate,
                CooldownMax = GameConstants.ShieldCooldown,
                DashCooldown = player.DashCooldownLeft / (float)GameConstants.TickRate,
                DashCooldownMax = GameConstants.DashCooldown,
                EncoreReady = !player.EncoreUsed,
                Encore = player.EncoreTicksLeft / (float)GameConstants.TickRate,
                Haste = player.HasteTicksLeft / (float)GameConstants.TickRate,
                DashTarget = player.DashTargetX,
                LiveScore = Scoring.LiveScore(player.Tries, player.Coins),
                Board = sim.Walkers.Select(w => new BoardSnap
                {
                    Name = w.Name,
                    Tries = w.Tries,
                    Coins = w.Coins,
                    Score = Scoring.LiveScore(w.Tries, w.Coins),
                    Finished = w.Mood == WalkerMood.Finished,
                    Eliminated = w.Mood == WalkerMood.Eliminated,
                    Player = w.IsPlayer
                }).ToArray()
            },
            Events = sim.Events.Select(e => new EventSnap
            {
                Kind = e.Kind.ToString().ToLowerInvariant(),
                Walker = e.Walker,
                Lane = e.Lane,
                X = e.X
            }).ToArray()
        };
    }

    public string ToJson() => JsonSerializer.Serialize(this, SnapshotJsonContext.Default.GameSnapshot);
}

public sealed class WalkerSnap
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public float X { get; set; }
    public float Lane { get; set; }
    public string Mood { get; set; } = "";
    public int Tries { get; set; }
    public int Coins { get; set; }
    public float Shield { get; set; }
    public float Cooldown { get; set; }
    public bool Grace { get; set; }
    public int Facing { get; set; }
    public bool Player { get; set; }
    public float Air { get; set; }
    public float Fall { get; set; }
    public float Dash { get; set; }
    public bool Dashing { get; set; }
    public float DashCooldown { get; set; }
    public float DashTarget { get; set; }
    public float Encore { get; set; }
    public bool EncoreReady { get; set; }
    public float Haste { get; set; }
    public float Stagger { get; set; }
    public bool Flash { get; set; }
    public bool Frayed { get; set; }
    public float Lean { get; set; }
    public int LeanInput { get; set; }
    public float Speed { get; set; }
    public bool Wobbling { get; set; }
    public int Combo { get; set; }
    public float Steady { get; set; }
}

public sealed class EventSnap
{
    public string Kind { get; set; } = "";
    public int Walker { get; set; }
    public int Lane { get; set; }
    public float X { get; set; }
}

public sealed class HazardSnap
{
    public int Lane { get; set; }
    public float X { get; set; }
}

public sealed class TellSnap
{
    public int Lane { get; set; }
    public float Progress { get; set; }
}

public sealed class LauncherSnap
{
    public int Lane { get; set; }
    public string State { get; set; } = "idle";
    public float Progress { get; set; }
}

public sealed class PendulumSnap
{
    public int Lane { get; set; }
    public float X { get; set; }
    public bool Striking { get; set; }
    public float Progress { get; set; }
}

public sealed class GustSnap
{
    public int Lane { get; set; }
    public float Left { get; set; }
    public bool Warning { get; set; }
    public float WarningLeft { get; set; }
}

public sealed class FraySnap
{
    public int Lane { get; set; }
    public float X0 { get; set; }
    public float X1 { get; set; }
}

public sealed class RuneSnap
{
    public int Lane { get; set; }
    public float X { get; set; }
    public string Kind { get; set; } = "";
}

public sealed class HudSnap
{
    public int Tries { get; set; }
    public int Coins { get; set; }
    public float Shield { get; set; }
    public float Cooldown { get; set; }
    public float CooldownMax { get; set; }
    public float DashCooldown { get; set; }
    public float DashCooldownMax { get; set; }
    public bool EncoreReady { get; set; }
    public float Encore { get; set; }
    public float Haste { get; set; }
    public float DashTarget { get; set; }
    public int LiveScore { get; set; }
    public BoardSnap[] Board { get; set; } = [];
}

public sealed class BoardSnap
{
    public string Name { get; set; } = "";
    public int Tries { get; set; }
    public int Coins { get; set; }
    public int Score { get; set; }
    public bool Finished { get; set; }
    public bool Eliminated { get; set; }
    public bool Player { get; set; }
}

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(GameSnapshot))]
internal partial class SnapshotJsonContext : JsonSerializerContext;
