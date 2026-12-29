using HighWire.Core;

namespace HighWire.Core.Tests;

public class ScoringTests
{
    [Fact]
    public void Score_adds_tries_coins_and_first_place()
    {
        var lines = Scoring.Rank(
        [
            new WalkerResult(0, "You", 2, 3, true, false, 400),
            new WalkerResult(1, "Wren", 3, 0, true, false, 520),
            new WalkerResult(2, "Holt", 1, 1, false, false, -1),
            new WalkerResult(3, "Sable", 0, 0, false, true, -1)
        ]);

        var you = lines.Single(l => l.Name == "You");
        Assert.Equal(2 * 200 + 3 * 40 + 200, you.Total);
        Assert.Equal(1, you.Rank);

        var wren = lines.Single(l => l.Name == "Wren");
        Assert.Equal(3 * 200, wren.Total);
        Assert.Equal(0, wren.FirstPlaceScore);

        var sable = lines.Single(l => l.Name == "Sable");
        Assert.Equal(0, sable.Total);
        Assert.True(sable.Eliminated);
    }

    [Fact]
    public void First_place_bonus_splits_on_a_tie()
    {
        var lines = Scoring.Rank(
        [
            new WalkerResult(0, "You", 3, 0, true, false, 300),
            new WalkerResult(1, "Wren", 3, 0, true, false, 300),
            new WalkerResult(2, "Holt", 3, 1, true, false, 480),
            new WalkerResult(3, "Sable", 2, 0, false, false, -1)
        ]);

        var tied = lines.Where(l => l.FinishTick == 300).ToList();
        Assert.Equal(2, tied.Count);
        Assert.All(tied, line => Assert.Equal(100, line.FirstPlaceScore));
        Assert.Equal(200, tied.Sum(l => l.FirstPlaceScore));
        Assert.Equal(0, lines.Single(l => l.Name == "Holt").FirstPlaceScore);
    }
}
