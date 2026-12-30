namespace HighWire.Core;

public static class ProgressRules
{
    public static int Stars(bool finished, int falls, bool objectiveMet)
    {
        if (!finished)
            return 0;
        var stars = 1;
        if (falls == 0)
            stars++;
        if (objectiveMet)
            stars++;
        return stars;
    }

    public static int UnlockThrough(int currentUnlock, int stageCleared, bool finished)
    {
        if (!finished)
            return Math.Clamp(currentUnlock, 1, StageCatalog.StageCount);
        return Math.Clamp(Math.Max(currentUnlock, stageCleared + 1), 1, StageCatalog.StageCount);
    }

    public static bool ObjectiveMet(StageInfo stage, Walker player, int coinsAvailable, bool finished, int coinsInStage = 0)
    {
        if (!finished)
            return false;
        return stage.Index switch
        {
            2 => !player.UsedShield,
            3 => coinsInStage > 0 && player.Coins >= coinsInStage && coinsAvailable == 0,
            _ => player.Falls == 0
        };
    }

    public static int ClearBonus(int stage, Difficulty difficulty)
    {
        var diff = difficulty switch
        {
            Difficulty.Easy => 40,
            Difficulty.Hard => 120,
            _ => 80
        };
        return stage * 30 + diff;
    }
}
