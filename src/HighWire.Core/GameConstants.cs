namespace HighWire.Core;

public static class GameConstants
{
    public const int TickRate = 60;
    public const float TickDuration = 1f / TickRate;
    public const float RoundSeconds = 60f;
    public const int RoundTicks = TickRate * 60;

    public const int LaneCount = 4;
    public const int WalkerCount = 4;
    public const int PlayerIndex = 0;
    public const int StartingTries = 3;

    public const int CoinValue = 40;
    public const int TryBonus = 200;
    public const int FirstPlaceBonus = 200;

    public const float WalkSpeed = 0.155f;
    public const float JumpDuration = 0.34f;
    public const float ShieldDuration = 2f;
    public const float ShieldCooldown = 12f;
    public const float TelegraphSeconds = 1f;
    public const float DaggerSpeed = 0.70f;
    public const float FallSeconds = 0.85f;
    public const float RespawnGraceSeconds = 1.15f;

    public const float WalkerHalfWidth = 0.016f;
    public const float DaggerHalfWidth = 0.026f;
    public const float CoinRadius = 0.018f;

    public const int TelegraphTicks = TickRate; // 1.0s
    public const int JumpTicks = 20;            // 0.333s
    public const int ShieldTicks = 120;         // 2.0s
    public const int ShieldCooldownTicks = 720; // 12.0s
    public const int FallTicks = 51;
    public const int RespawnGraceTicks = 69;
}
