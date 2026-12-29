namespace HighWire.Core;

public readonly record struct DaggerCue(int TelegraphTick, int Lane);

public readonly record struct CoinCue(int SpawnTick, int Lane, float X, float Speed);

public sealed class RoundSchedule
{
    public RoundSchedule(IReadOnlyList<DaggerCue> daggers, IReadOnlyList<CoinCue> coins)
    {
        Daggers = daggers;
        Coins = coins;
    }

    public IReadOnlyList<DaggerCue> Daggers { get; }
    public IReadOnlyList<CoinCue> Coins { get; }
}
