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

    public bool IsSafe => Mood is WalkerMood.Finished or WalkerMood.Eliminated or WalkerMood.Falling;
    public bool IsGrounded => Mood is WalkerMood.Ready or WalkerMood.Running;
    public bool ShieldActive => ShieldTicksLeft > 0;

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

    public void ResetToStart()
    {
        X = 0f;
        Lane = HomeLane;
        JumpTicksLeft = 0;
        ShieldTicksLeft = 0;
        FallTicksLeft = 0;
        GraceTicksLeft = GameConstants.RespawnGraceTicks;
        Mood = WalkerMood.Ready;
        Facing = 1;
    }
}
