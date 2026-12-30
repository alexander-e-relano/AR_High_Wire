namespace HighWire.Core;

public enum WalkerMood
{
    Ready,
    Running,
    Jumping,
    Falling,
    Finished,
    Eliminated
}

public enum RivalSkill
{
    Cautious,
    Average,
    Reckless
}

public sealed class Walker
{
    public Walker(int index, string name, int homeLane, bool isPlayer, RivalSkill skill)
    {
        Index = index;
        Name = name;
        HomeLane = homeLane;
        Lane = homeLane;
        IsPlayer = isPlayer;
        Skill = skill;
        Tries = GameConstants.StartingTries;
        Mood = WalkerMood.Ready;
        X = GameConstants.SpawnX(index);
    }

    public int Index { get; }
    public string Name { get; }
    public int HomeLane { get; }
    public bool IsPlayer { get; }
    public RivalSkill Skill { get; }

    public float X { get; set; }
    public int Lane { get; set; }
    public int JumpFromLane { get; set; }
    public int JumpToLane { get; set; }
    public int JumpTicksLeft { get; set; }
    public int Tries { get; set; }
    public int Coins { get; set; }
    public int ShieldTicksLeft { get; set; }
    public int ShieldCooldownLeft { get; set; }
    public int FallTicksLeft { get; set; }
    public int GraceTicksLeft { get; set; }
    public int FinishTick { get; set; } = -1;
    public WalkerMood Mood { get; set; }
    public int Facing { get; set; } = 1;
    public int PendingMove { get; set; }

    public int DashTicksLeft { get; set; }
    public int DashCooldownLeft { get; set; }
    public int EncoreTicksLeft { get; set; }
    public bool EncoreUsed { get; set; }
    public int HasteTicksLeft { get; set; }
    public int StaggerTicksLeft { get; set; }
    public int BumpImmunityTicksLeft { get; set; }
    public int HitFlashTicksLeft { get; set; }
    public float Lean { get; set; }
    public float LeanVel { get; set; }
    public bool Wobbling { get; set; }
    public int Combo { get; set; }
    public int BestCombo { get; set; }
    public int Saves { get; set; }
    public int Falls { get; set; }
    public int SteadyTicks { get; set; }
    public int SteadyBuffTicks { get; set; }
    public bool UsedShield { get; set; }
    public float LastSpeed { get; set; }
    public float Speed { get; set; }
    public int LeanInput { get; set; }
    public int DodgeArmed { get; set; }
    public bool LandedThisTick { get; set; }
    public bool DashedThisTick { get; set; }
    public bool BumpedThisTick { get; set; }
    public float StepTravel { get; set; }

    public bool IsSafe => Mood is WalkerMood.Finished or WalkerMood.Eliminated or WalkerMood.Falling;
    public bool IsGrounded => Mood is WalkerMood.Ready or WalkerMood.Running;
    public bool ShieldActive => ShieldTicksLeft > 0;
    public bool Dashing => DashTicksLeft > 0;
    public bool Protected => ShieldActive || GraceTicksLeft > 0 || Dashing;

    public float LanePosition
    {
        get
        {
            if (Mood != WalkerMood.Jumping || GameConstants.JumpTicks == 0)
                return Lane;
            var t = 1f - JumpTicksLeft / (float)GameConstants.JumpTicks;
            return JumpFromLane + (JumpToLane - JumpFromLane) * t;
        }
    }

    public float DashTargetX => Math.Clamp(X + GameConstants.DashDistance, 0f, 1f);

    public void ResetToStart()
    {
        X = GameConstants.SpawnX(Index);
        Lane = HomeLane;
        JumpTicksLeft = 0;
        ShieldTicksLeft = 0;
        FallTicksLeft = 0;
        GraceTicksLeft = GameConstants.RespawnGraceTicks;
        DashTicksLeft = 0;
        EncoreTicksLeft = 0;
        HasteTicksLeft = 0;
        StaggerTicksLeft = 0;
        BumpImmunityTicksLeft = 0;
        HitFlashTicksLeft = 0;
        Lean = 0f;
        LeanVel = 0f;
        Wobbling = false;
        Combo = 0;
        SteadyBuffTicks = 0;
        LeanInput = 0;
        LastSpeed = 0;
        Speed = 0;
        StepTravel = 0;
        Mood = WalkerMood.Ready;
        Facing = 1;
        PendingMove = 0;
    }
}
