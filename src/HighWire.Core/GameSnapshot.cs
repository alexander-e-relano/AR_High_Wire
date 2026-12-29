using System.Text.Json;
using System.Text.Json.Serialization;

namespace HighWire.Core;

public sealed class GameSnapshot
{
    public int Tick { get; set; }
    public float TimeLeft { get; set; }
    public string Phase { get; set; } = "ready";
    public int Seed { get; set; }
    public WalkerSnap[] Walkers { get; set; } = [];
    public HazardSnap[] Daggers { get; set; } = [];
    public TellSnap[] Telegraphs { get; set; } = [];
    public HazardSnap[] Coins { get; set; } = [];
    public HudSnap Hud { get; set; } = new();
    public EventSnap[] Events { get; set; } = [];

    public static GameSnapshot From(GameSimulation sim)
    {
        var player = sim.Walkers[GameConstants.PlayerIndex];
        return new GameSnapshot
        {
            Tick = sim.Tick,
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
                    : 0f
            }).ToArray(),
            Daggers = sim.Daggers.Select(d => new HazardSnap { Lane = d.Lane, X = d.X }).ToArray(),
            Telegraphs = sim.Telegraphs.Select(t => new TellSnap
            {
                Lane = t.Lane,
                Progress = 1f - t.TicksLeft / (float)GameConstants.TelegraphTicks
            }).ToArray(),
            Coins = sim.Coins.Select(c => new HazardSnap { Lane = c.Lane, X = c.X }).ToArray(),
            Hud = new HudSnap
            {
                Tries = player.Tries,
                Coins = player.Coins,
                Shield = player.ShieldTicksLeft / (float)GameConstants.TickRate,
                Cooldown = player.ShieldCooldownLeft / (float)GameConstants.TickRate,
                CooldownMax = GameConstants.ShieldCooldown,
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

public sealed class HudSnap
{
    public int Tries { get; set; }
    public int Coins { get; set; }
    public float Shield { get; set; }
    public float Cooldown { get; set; }
    public float CooldownMax { get; set; }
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
