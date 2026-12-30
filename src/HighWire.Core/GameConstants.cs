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

    /// <summary>
    /// Small start-line stagger so the four walkers do not share one silhouette.
    /// Lanes already separate them; the offset stays short so the race stays even.
    /// Finish remains X &gt;= 1, and walk speed is unchanged.
    /// </summary>
    public static float SpawnX(int walkerIndex) => walkerIndex switch
    {
        1 => 0f,
        0 => 0.012f,
        2 => 0.024f,
        3 => 0.036f,
        _ => 0f
    };

    public const int CoinValue = 40;
    public const int TryBonus = 200;
    public const int FirstPlaceBonus = 200;

    public const float WalkSpeed = 0.155f;
    public const float WalkAccel = 1.15f;
    public const float WalkBrake = 1.55f;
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
    public const float RuneRadius = 0.022f;

    public const float DashDistance = 0.11f;
    public const int DashTicks = 8;
    public const float DashCooldown = 6f;
    public const int DashCooldownTicks = 360;

    public const float EncoreSeconds = 1.5f;
    public const int EncoreTicks = 90;
    public const float EncoreSpeed = 1.65f;
    public const float EncoreClearRadius = 0.16f;
    public const int EncoreGraceTicks = 36;

    public const int HasteTicks = 180;
    public const float HasteSpeed = 1.4f;
    public const int WardShieldTicks = 90;
    public const int SteadyTicks = 180;
    public const int InputBufferTicks = 8; // ~133 ms at 60 Hz
    public const int GustWarningTicks = 48;

    public const float BumpRadius = 0.03f;
    public const float BumpPush = 0.024f;
    public const int StaggerTicks = 18;
    public const int BumpImmunityTicks = 72;

    public const int PendulumTelegraphTicks = 48;
    public const int PendulumStrikeTicks = 22;
    public const float PendulumHalfWidth = 0.03f;

    public const int GustTicks = 78;
    public const float GustPushSpeed = 0.12f;

    public const float FraySpeed = 0.55f;

    public const int TelegraphTicks = TickRate; // 1.0s
    public const int JumpTicks = 20;            // 0.333s
    public const int ShieldTicks = 120;         // 2.0s
    public const int ShieldCooldownTicks = 720; // 12.0s
    public const int FallTicks = 51;
    public const int RespawnGraceTicks = 69;
    public const int LauncherFireTicks = 14;
}
