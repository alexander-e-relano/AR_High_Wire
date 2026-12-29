namespace HighWire.Core;

/// <summary>
/// One tick of player intent. Ability presses are edge-triggered by the caller
/// or consumed as a one-shot press for that tick.
/// </summary>
public readonly record struct PlayerCommand(
    int Move,
    bool JumpUp,
    bool JumpDown,
    bool Shield,
    bool Dash = false,
    bool Encore = false,
    int Lean = 0)
{
    public static PlayerCommand None => new(0, false, false, false);
}
