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
