using System.Text.Json;
using HighWire.Core;
using Microsoft.JSInterop;

namespace HighWire.App;

public static class GameSession
{
    private static GameSimulation? _sim;

    [JSInvokable]
    public static void Begin(int seed, int stage, int difficulty)
    {
        var level = difficulty switch
        {
            0 => Difficulty.Easy,
            2 => Difficulty.Hard,
            _ => Difficulty.Normal
        };
        _sim = new GameSimulation(seed, null, stage <= 0 ? 1 : stage, level);
        _sim.Start();
    }

    [JSInvokable]
    public static string Step(int mask)
    {
        if (_sim is null)
            return "{}";

        var move = 0;
        if ((mask & 1) != 0) move -= 1;
        if ((mask & 2) != 0) move += 1;
        _sim.SetPlayerCommand(new PlayerCommand(
            move,
            (mask & 4) != 0,
            (mask & 8) != 0,
            (mask & 16) != 0,
            (mask & 32) != 0,
            (mask & 64) != 0,
            ((mask & 128) != 0 ? -1 : 0) + ((mask & 256) != 0 ? 1 : 0)));
        _sim.Step();
        return GameSnapshot.From(_sim).ToJson();
    }

    [JSInvokable]
    public static void SetPaused(bool paused) => _sim?.SetPaused(paused);

    [JSInvokable]
    public static void EndEarly() => _sim?.EndEarly();

    [JSInvokable]
    public static string ResultsJson()
    {
        if (_sim is null)
            return "[]";
        return JsonSerializer.Serialize(_sim.Results().Select(line => new ResultDto
        {
            Name = line.Name,
            Rank = line.Rank,
            TriesLeft = line.TriesLeft,
            Coins = line.Coins,
            TryScore = line.TryScore,
            CoinScore = line.CoinScore,
            FirstPlaceScore = line.FirstPlaceScore,
            Total = line.Total,
            Finished = line.Finished,
            Eliminated = line.Eliminated,
            FinishSeconds = line.FinishSeconds,
            BalanceBonus = line.BalanceBonus,
            ComboBonus = line.ComboBonus,
            SaveBonus = line.SaveBonus,
            ClearBonus = line.ClearBonus,
            Falls = line.Falls,
            Stars = line.Stars,
            ObjectiveMet = line.ObjectiveMet,
            Player = line.Index == GameConstants.PlayerIndex
        }), new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase });
    }

    private sealed class ResultDto
    {
        public string Name { get; set; } = "";
        public int Rank { get; set; }
        public int TriesLeft { get; set; }
        public int Coins { get; set; }
        public int TryScore { get; set; }
        public int CoinScore { get; set; }
        public int FirstPlaceScore { get; set; }
        public int Total { get; set; }
        public bool Finished { get; set; }
        public bool Eliminated { get; set; }
        public float? FinishSeconds { get; set; }
        public int BalanceBonus { get; set; }
        public int ComboBonus { get; set; }
        public int SaveBonus { get; set; }
        public int ClearBonus { get; set; }
        public int Falls { get; set; }
        public int Stars { get; set; }
        public bool ObjectiveMet { get; set; }
        public bool Player { get; set; }
    }
}
