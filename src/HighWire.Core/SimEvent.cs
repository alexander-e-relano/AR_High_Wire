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
    Launch,
    Dash,
    Deflect,
    Encore,
    Bump,
    Pendulum,
    Gust,
    Rune,
    Fray,
    Wobble,
    Save,
    BalanceFall,
    Combo,
    Land,
    Step
}

public readonly record struct SimEvent(
    SimEventKind Kind,
    int Walker,
    int Lane,
    float X,
    int Tick);
