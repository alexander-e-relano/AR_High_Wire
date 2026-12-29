namespace HighWire.Core;

public sealed class Dagger
{
    public required int Lane { get; init; }
    public float X { get; set; }
}

public sealed class Telegraph
{
    public required int Lane { get; init; }
    public int TicksLeft { get; set; }
}

public sealed class Coin
{
    public required int Lane { get; init; }
    public float X { get; set; }
    public float Speed { get; init; }
}

public enum LauncherState
{
    Idle,
    Winding,
    Firing
}

public sealed class Launcher
{
    public required int Lane { get; init; }
    public LauncherState State { get; set; }
    public int TicksLeft { get; set; }
    public int WindTicks { get; set; }
}

public sealed class Pendulum
{
    public required int Lane { get; init; }
    public required float X { get; init; }
    public int TelegraphTicksLeft { get; set; }
    public int StrikeTicksLeft { get; set; }
    public bool Striking => TelegraphTicksLeft <= 0 && StrikeTicksLeft > 0;
}

public sealed class Gust
{
    public required int Lane { get; init; }
    public int WarningTicksLeft { get; set; }
    public int TicksLeft { get; set; }
    public bool Pushing => WarningTicksLeft <= 0 && TicksLeft > 0;
}

public sealed class Fray
{
    public required int Lane { get; init; }
    public required float X0 { get; init; }
    public required float X1 { get; init; }
}

public sealed class Rune
{
    public required int Lane { get; init; }
    public float X { get; set; }
    public required RuneKind Kind { get; init; }
}
