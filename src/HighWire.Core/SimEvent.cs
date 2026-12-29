namespace HighWire.Core;

public enum SimEventKind
{
    Jump,
    Shield,
    Hit,
    Coin,
    Finish,
    Respawn,
    Eliminate,
    Telegraph,
    Launch
}

public readonly record struct SimEvent(
    SimEventKind Kind,
    int Walker,
    int Lane,
    float X,
    int Tick);
