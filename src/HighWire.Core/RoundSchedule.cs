namespace HighWire.Core;

public readonly record struct DaggerCue(int TelegraphTick, int Lane);

public readonly record struct CoinCue(int SpawnTick, int Lane, float X, float Speed);

public readonly record struct PendulumCue(int TelegraphTick, int Lane, float X);

public readonly record struct GustCue(int StartTick, int Lane);

public readonly record struct FrayCue(int Lane, float X0, float X1);

public enum RuneKind
{
    Haste,
    Ward,
    Steady
}

public readonly record struct RuneCue(int SpawnTick, int Lane, float X, RuneKind Kind);

public sealed class RoundSchedule
{
    public RoundSchedule(
        IReadOnlyList<DaggerCue> daggers,
        IReadOnlyList<CoinCue> coins,
        IReadOnlyList<PendulumCue>? pendulums = null,
        IReadOnlyList<GustCue>? gusts = null,
        IReadOnlyList<FrayCue>? frays = null,
        IReadOnlyList<RuneCue>? runes = null)
    {
        Daggers = daggers;
        Coins = coins;
        Pendulums = pendulums ?? [];
        Gusts = gusts ?? [];
        Frays = frays ?? [];
        Runes = runes ?? [];
    }

    public IReadOnlyList<DaggerCue> Daggers { get; }
    public IReadOnlyList<CoinCue> Coins { get; }
    public IReadOnlyList<PendulumCue> Pendulums { get; }
    public IReadOnlyList<GustCue> Gusts { get; }
    public IReadOnlyList<FrayCue> Frays { get; }
    public IReadOnlyList<RuneCue> Runes { get; }
}
