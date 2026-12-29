namespace HighWire.Core;

/// <summary>
/// Deterministic lean. The same torque, lean input, and tuning always produce
/// the same angle on the next tick.
/// </summary>
public static class BalanceModel
{
    public static void Step(Walker walker, BalanceTuning tuning, float torque, int leanInput)
    {
        if (walker.SteadyBuffTicks > 0)
        {
            torque *= 0.55f;
            walker.LeanVel *= 0.92f;
        }

        walker.LeanVel += (-walker.Lean * tuning.Stiffness + torque) * GameConstants.TickDuration;
        walker.LeanVel *= tuning.Damping;
        walker.LeanVel += Math.Clamp(leanInput, -1, 1) * tuning.Counter * GameConstants.TickDuration;
        walker.LeanVel = Math.Clamp(walker.LeanVel, -4.5f, 4.5f);
        walker.Lean += walker.LeanVel;
        walker.Lean = Math.Clamp(walker.Lean, -1.6f, 1.6f);
    }

    public static bool PastLimit(Walker walker, BalanceTuning tuning) =>
        Math.Abs(walker.Lean) >= tuning.FallAt;

    public static bool Warning(Walker walker, BalanceTuning tuning) =>
        Math.Abs(walker.Lean) >= tuning.WobbleAt;
}
