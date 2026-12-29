namespace HighWire.Core;

public enum Difficulty
{
    Easy,
    Normal,
    Hard
}

public sealed class StageInfo
{
    public required int Index { get; init; }
    public required string Name { get; init; }
    public required string Twist { get; init; }
    public required string Objective { get; init; }
    public required BalanceTuning Tuning { get; init; }
}

public readonly record struct BalanceTuning(
    float Stiffness,
    float Damping,
    float Counter,
    float WalkTorque,
    float LandTorque,
    float DashTorque,
    float SwayTorque,
    float GustTorque,
    float FrayTorque,
    float BumpTorque,
    float WindTorque,
    float WobbleAt,
    float FallAt);

public static class StageCatalog
{
    public const int StageCount = 5;

    public static StageInfo Get(int stage, Difficulty difficulty)
    {
        stage = Math.Clamp(stage, 1, StageCount);
        var scale = difficulty switch
        {
            Difficulty.Easy => 0.72f,
            Difficulty.Hard => 1.28f,
            _ => 1f
        };
        var damp = difficulty switch
        {
            Difficulty.Easy => 0.90f,
            Difficulty.Hard => 0.965f,
            _ => 0.935f
        };

        var (name, twist, objective, sway, gust, fray, land) = stage switch
        {
            1 => ("Calm span", "Blades and a gentle lean. Correct the gauge when it warns.", "Finish without falling", 0.35f, 0f, 0f, 1.4f),
            2 => ("Gust line", "Flags rise before a gust shoves the rope.", "Finish without using shield", 0.45f, 2.4f, 0.6f, 1.6f),
            3 => ("Swaying ropes", "The ropes bounce on a fixed rhythm.", "Finish with every coin collected", 2.2f, 0.8f, 0.7f, 1.8f),
            4 => ("Pendulum run", "Pendulums mark a rope, then strike.", "Finish without falling", 1.1f, 1.0f, 0.8f, 2.0f),
            _ => ("Finale", "Gusts, sway, pendulums, and dense blades together.", "Finish without falling", 1.8f, 2.2f, 0.9f, 2.2f)
        };

        return new StageInfo
        {
            Index = stage,
            Name = name,
            Twist = twist,
            Objective = objective,
            Tuning = new BalanceTuning(
                Stiffness: 7.5f,
                Damping: damp,
                Counter: 3.4f,
                WalkTorque: 1.4f * scale,
                LandTorque: land * scale,
                DashTorque: 0.85f * scale,
                SwayTorque: sway * scale,
                GustTorque: gust * scale,
                FrayTorque: fray * scale,
                BumpTorque: 1.1f * scale,
                WindTorque: 0.7f * scale,
                WobbleAt: difficulty == Difficulty.Easy ? 0.52f : difficulty == Difficulty.Hard ? 0.38f : 0.45f,
                FallAt: difficulty == Difficulty.Easy ? 1.15f : difficulty == Difficulty.Hard ? 0.88f : 1.0f)
        };
    }
}
