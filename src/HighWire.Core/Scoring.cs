namespace HighWire.Core;

public readonly record struct WalkerResult(
    int Index,
    string Name,
    int TriesLeft,
    int Coins,
    bool Finished,
    bool Eliminated,
    int FinishTick,
    int BalanceBonus = 0,
    int ComboBonus = 0,
    int SaveBonus = 0,
    int ClearBonus = 0,
    int Falls = 0,
    int Stars = 0,
    bool ObjectiveMet = false);

public sealed class ScoreLine
{
    public required int Index { get; init; }
    public required string Name { get; init; }
    public required int Rank { get; init; }
    public required int TriesLeft { get; init; }
    public required int Coins { get; init; }
    public required int TryScore { get; init; }
    public required int CoinScore { get; init; }
    public required int FirstPlaceScore { get; init; }
    public required int Total { get; init; }
    public required bool Finished { get; init; }
    public required bool Eliminated { get; init; }
    public required int FinishTick { get; init; }
    public int BalanceBonus { get; init; }
    public int ComboBonus { get; init; }
    public int SaveBonus { get; init; }
    public int ClearBonus { get; init; }
    public int Falls { get; init; }
    public int Stars { get; init; }
    public bool ObjectiveMet { get; init; }
    public float? FinishSeconds => Finished ? FinishTick / (float)GameConstants.TickRate : null;
}

public static class Scoring
{
    public static IReadOnlyList<ScoreLine> Rank(IReadOnlyList<WalkerResult> walkers)
    {
        var firstTick = walkers.Where(w => w.Finished).Select(w => w.FinishTick).DefaultIfEmpty(-1).Min();
        var winners = firstTick < 0
            ? Array.Empty<WalkerResult>()
            : walkers.Where(w => w.Finished && w.FinishTick == firstTick).OrderBy(w => w.Index).ToArray();

        var share = winners.Length == 0 ? 0 : GameConstants.FirstPlaceBonus / winners.Length;
        var remainder = winners.Length == 0 ? 0 : GameConstants.FirstPlaceBonus % winners.Length;

        var lines = new List<ScoreLine>(walkers.Count);
        foreach (var walker in walkers)
        {
            var first = 0;
            if (winners.Length > 0 && walker.Finished && walker.FinishTick == firstTick)
            {
                var place = Array.FindIndex(winners, w => w.Index == walker.Index);
                first = share + (place < remainder ? 1 : 0);
            }

            var tryScore = Math.Max(0, walker.TriesLeft) * GameConstants.TryBonus;
            var coinScore = walker.Coins * GameConstants.CoinValue;
            var extra = walker.BalanceBonus + walker.ComboBonus + walker.SaveBonus + walker.ClearBonus;
            lines.Add(new ScoreLine
            {
                Index = walker.Index,
                Name = walker.Name,
                Rank = 0,
                TriesLeft = walker.TriesLeft,
                Coins = walker.Coins,
                TryScore = tryScore,
                CoinScore = coinScore,
                FirstPlaceScore = first,
                Total = tryScore + coinScore + first + extra,
                BalanceBonus = walker.BalanceBonus,
                ComboBonus = walker.ComboBonus,
                SaveBonus = walker.SaveBonus,
                ClearBonus = walker.ClearBonus,
                Falls = walker.Falls,
                Stars = walker.Stars,
                ObjectiveMet = walker.ObjectiveMet,
                Finished = walker.Finished,
                Eliminated = walker.Eliminated,
                FinishTick = walker.FinishTick
            });
        }

        var ordered = lines
            .OrderBy(l => l.Finished ? 0 : 1)
            .ThenBy(l => l.Finished ? l.FinishTick : int.MaxValue)
            .ThenByDescending(l => l.Total)
            .ThenBy(l => l.Index)
            .ToList();

        for (var i = 0; i < ordered.Count; i++)
        {
            var line = ordered[i];
            ordered[i] = new ScoreLine
            {
                Index = line.Index,
                Name = line.Name,
                Rank = i + 1,
                TriesLeft = line.TriesLeft,
                Coins = line.Coins,
                TryScore = line.TryScore,
                CoinScore = line.CoinScore,
                FirstPlaceScore = line.FirstPlaceScore,
                Total = line.Total,
                Finished = line.Finished,
                Eliminated = line.Eliminated,
                FinishTick = line.FinishTick,
                BalanceBonus = line.BalanceBonus,
                ComboBonus = line.ComboBonus,
                SaveBonus = line.SaveBonus,
                ClearBonus = line.ClearBonus,
                Falls = line.Falls,
                Stars = line.Stars,
                ObjectiveMet = line.ObjectiveMet
            };
        }

        return ordered;
    }

    public static int LiveScore(int triesLeft, int coins) =>
        Math.Max(0, triesLeft) * GameConstants.TryBonus + coins * GameConstants.CoinValue;
}
