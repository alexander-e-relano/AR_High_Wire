namespace HighWire.Core;

public enum RoundPhase
{
    Ready,
    Running,
    Paused,
    Ended
}

public sealed class GameSimulation
{
    private readonly RoundSchedule _schedule;
    private readonly RivalBrain[] _brains;
    private readonly List<Dagger> _daggers = new();
    private readonly List<Telegraph> _telegraphs = new();
    private readonly List<Coin> _coins = new();
    private int _daggerCursor;
    private int _coinCursor;
    private PlayerCommand _player;
    private readonly List<SimEvent> _events = new();

    public GameSimulation(int seed, RoundSchedule? schedule = null)
    {
        Seed = seed;
        _schedule = schedule ?? PatternGenerator.Generate(seed);
        Walkers = CreateWalkers();
        _brains = new RivalBrain[GameConstants.WalkerCount];
        for (var i = 1; i < GameConstants.WalkerCount; i++)
            _brains[i] = new RivalBrain(seed * 31 + i * 17, Walkers[i].Skill);
        Phase = RoundPhase.Ready;
        TicksLeft = GameConstants.RoundTicks;
    }

    public int Seed { get; }
    public int Tick { get; private set; }
    public int TicksLeft { get; private set; }
    public RoundPhase Phase { get; private set; }
    public IReadOnlyList<Walker> Walkers { get; }
    public IReadOnlyList<Dagger> Daggers => _daggers;
    public IReadOnlyList<Telegraph> Telegraphs => _telegraphs;
    public IReadOnlyList<Coin> Coins => _coins;
    public IReadOnlyList<SimEvent> Events => _events;

    public float TimeLeftSeconds => TicksLeft / (float)GameConstants.TickRate;

    public void Start()
    {
        if (Phase == RoundPhase.Ready)
            Phase = RoundPhase.Running;
    }

    public void SetPaused(bool paused)
    {
        if (Phase == RoundPhase.Running && paused)
            Phase = RoundPhase.Paused;
        else if (Phase == RoundPhase.Paused && !paused)
            Phase = RoundPhase.Running;
    }

    public void SetPlayerCommand(PlayerCommand command) => _player = command;

    public void Step()
    {
        if (Phase != RoundPhase.Running)
            return;

        Tick++;
        TicksLeft--;
        _events.Clear();

        ApplyCommand(Walkers[GameConstants.PlayerIndex], _player);
        _player = new PlayerCommand(_player.Move, false, false, false);

        for (var i = 1; i < Walkers.Count; i++)
        {
            var command = _brains[i].Decide(Walkers[i], this);
            ApplyCommand(Walkers[i], command);
        }

        foreach (var walker in Walkers)
            AdvanceWalker(walker);

        SpawnFromSchedule();
        AdvanceHazards();
        ResolveHits();
        ResolveCoins();
        ResolveFinishes();

        if (TicksLeft <= 0 || EveryoneSettled())
            EndRound();
    }

    public IReadOnlyList<ScoreLine> Results()
    {
        var rows = Walkers.Select(w => new WalkerResult(
            w.Index, w.Name, w.Tries, w.Coins,
            w.Mood == WalkerMood.Finished,
            w.Mood == WalkerMood.Eliminated,
            w.FinishTick)).ToList();
        return Scoring.Rank(rows);
    }

    public string Fingerprint()
    {
        var parts = new List<string> { Tick.ToString(), TicksLeft.ToString(), Phase.ToString() };
        foreach (var w in Walkers)
            parts.Add($"{w.Index}:{w.X:F4}:{w.Lane}:{w.Tries}:{w.Coins}:{w.Mood}:{w.FinishTick}:{w.ShieldTicksLeft}");
        foreach (var d in _daggers)
            parts.Add($"d:{d.Lane}:{d.X:F4}");
        foreach (var c in _coins)
            parts.Add($"c:{c.Lane}:{c.X:F4}");
        return string.Join("|", parts);
    }

    private static Walker[] CreateWalkers()
    {
        return
        [
            new Walker(0, "You", 1, true, RivalSkill.Average),
            new Walker(1, "Wren", 0, false, RivalSkill.Cautious),
            new Walker(2, "Holt", 2, false, RivalSkill.Average),
            new Walker(3, "Sable", 3, false, RivalSkill.Reckless)
        ];
    }

    private void ApplyCommand(Walker walker, PlayerCommand command)
    {
        if (walker.IsSafe)
        {
            walker.PendingMove = 0;
            return;
        }

        if (walker.Mood == WalkerMood.Jumping)
        {
            walker.Facing = command.Move == 0 ? walker.Facing : Math.Sign(command.Move);
            walker.PendingMove = Math.Clamp(command.Move, -1, 1);
            if (command.Shield && walker.ShieldCooldownLeft == 0 && walker.ShieldTicksLeft == 0)
            {
                walker.ShieldTicksLeft = GameConstants.ShieldTicks;
                walker.ShieldCooldownLeft = GameConstants.ShieldCooldownTicks;
                Emit(SimEventKind.Shield, walker);
            }
            return;
        }

        walker.PendingMove = Math.Clamp(command.Move, -1, 1);
        if (command.Move != 0)
            walker.Facing = Math.Sign(command.Move);

        if (command.Shield && walker.ShieldCooldownLeft == 0 && walker.ShieldTicksLeft == 0)
        {
            walker.ShieldTicksLeft = GameConstants.ShieldTicks;
            walker.ShieldCooldownLeft = GameConstants.ShieldCooldownTicks;
            Emit(SimEventKind.Shield, walker);
        }

        if (command.JumpUp)
            TryJump(walker, -1);
        else if (command.JumpDown)
            TryJump(walker, 1);
    }

    private void TryJump(Walker walker, int delta)
    {
        if (!walker.IsGrounded)
            return;
        var target = walker.Lane + delta;
        if (target < 0 || target >= GameConstants.LaneCount)
            return;
        walker.JumpFromLane = walker.Lane;
        walker.JumpToLane = target;
        walker.JumpTicksLeft = GameConstants.JumpTicks;
        walker.Mood = WalkerMood.Jumping;
        Emit(SimEventKind.Jump, walker);
    }

    private void AdvanceWalker(Walker walker)
    {
        if (walker.ShieldTicksLeft > 0)
            walker.ShieldTicksLeft--;
        if (walker.ShieldCooldownLeft > 0)
            walker.ShieldCooldownLeft--;
        if (walker.GraceTicksLeft > 0)
            walker.GraceTicksLeft--;

        if (walker.Mood == WalkerMood.Falling)
        {
            walker.FallTicksLeft--;
            if (walker.FallTicksLeft > 0)
                return;
            if (walker.Tries <= 0)
            {
                walker.Mood = WalkerMood.Eliminated;
                Emit(SimEventKind.Eliminate, walker);
                return;
            }
            walker.ResetToStart();
            Emit(SimEventKind.Respawn, walker);
            return;
        }

        if (walker.Mood is WalkerMood.Finished or WalkerMood.Eliminated)
            return;

        if (walker.Mood == WalkerMood.Jumping)
        {
            walker.X = ClampRope(walker.X + walker.PendingMove * GameConstants.WalkSpeed * GameConstants.TickDuration);
            walker.JumpTicksLeft--;
            if (walker.JumpTicksLeft <= 0)
            {
                walker.Lane = walker.JumpToLane;
                walker.Mood = WalkerMood.Running;
            }
            return;
        }

        if (walker.PendingMove != 0)
        {
            walker.X = ClampRope(walker.X + walker.PendingMove * GameConstants.WalkSpeed * GameConstants.TickDuration);
            walker.Mood = WalkerMood.Running;
        }
    }

    private void SpawnFromSchedule()
    {
        while (_daggerCursor < _schedule.Daggers.Count && _schedule.Daggers[_daggerCursor].TelegraphTick <= Tick)
        {
            var cue = _schedule.Daggers[_daggerCursor++];
            if (cue.Lane < 0 || cue.Lane >= GameConstants.LaneCount)
                continue;
            _telegraphs.Add(new Telegraph { Lane = cue.Lane, TicksLeft = GameConstants.TelegraphTicks });
            _events.Add(new SimEvent(SimEventKind.Telegraph, -1, cue.Lane, 1f, Tick));
        }

        for (var i = _telegraphs.Count - 1; i >= 0; i--)
        {
            var tell = _telegraphs[i];
            tell.TicksLeft--;
            if (tell.TicksLeft > 0)
                continue;
            _daggers.Add(new Dagger { Lane = tell.Lane, X = 1.04f });
            _events.Add(new SimEvent(SimEventKind.Launch, -1, tell.Lane, 1.04f, Tick));
            _telegraphs.RemoveAt(i);
        }

        while (_coinCursor < _schedule.Coins.Count && _schedule.Coins[_coinCursor].SpawnTick <= Tick)
        {
            var cue = _schedule.Coins[_coinCursor++];
            if (cue.Lane < 0 || cue.Lane >= GameConstants.LaneCount)
                continue;
            _coins.Add(new Coin { Lane = cue.Lane, X = cue.X, Speed = cue.Speed });
        }
    }

    private void AdvanceHazards()
    {
        for (var i = _daggers.Count - 1; i >= 0; i--)
        {
            _daggers[i].X -= GameConstants.DaggerSpeed * GameConstants.TickDuration;
            if (_daggers[i].X < -0.08f)
                _daggers.RemoveAt(i);
        }

        for (var i = _coins.Count - 1; i >= 0; i--)
        {
            _coins[i].X -= _coins[i].Speed * GameConstants.TickDuration;
            if (_coins[i].X < -0.05f)
                _coins.RemoveAt(i);
        }
    }

    private void ResolveHits()
    {
        foreach (var walker in Walkers)
        {
            if (walker.IsSafe || walker.ShieldActive || walker.GraceTicksLeft > 0)
                continue;

            foreach (var dagger in _daggers)
            {
                if (!OccupiesLane(walker, dagger.Lane))
                    continue;
                if (Math.Abs(dagger.X - walker.X) > GameConstants.WalkerHalfWidth + GameConstants.DaggerHalfWidth)
                    continue;
                Hit(walker);
                break;
            }
        }
    }

    private static bool OccupiesLane(Walker walker, int lane)
    {
        if (walker.Mood != WalkerMood.Jumping)
            return walker.Lane == lane;
        return lane == walker.JumpFromLane || lane == walker.JumpToLane;
    }

    private void Hit(Walker walker)
    {
        walker.Tries--;
        walker.Mood = WalkerMood.Falling;
        walker.FallTicksLeft = GameConstants.FallTicks;
        walker.JumpTicksLeft = 0;
        walker.ShieldTicksLeft = 0;
        walker.PendingMove = 0;
        Emit(SimEventKind.Hit, walker);
    }

    private void ResolveCoins()
    {
        foreach (var walker in Walkers)
        {
            if (walker.IsSafe)
                continue;
            for (var i = _coins.Count - 1; i >= 0; i--)
            {
                var coin = _coins[i];
                if (!OccupiesLane(walker, coin.Lane))
                    continue;
                if (Math.Abs(coin.X - walker.X) > GameConstants.WalkerHalfWidth + GameConstants.CoinRadius)
                    continue;
                walker.Coins++;
                _events.Add(new SimEvent(SimEventKind.Coin, walker.Index, coin.Lane, coin.X, Tick));
                _coins.RemoveAt(i);
            }
        }
    }

    private void ResolveFinishes()
    {
        foreach (var walker in Walkers)
        {
            if (walker.Mood is WalkerMood.Finished or WalkerMood.Eliminated or WalkerMood.Falling or WalkerMood.Jumping)
                continue;
            if (walker.X < 1f)
                continue;
            walker.X = 1f;
            walker.Mood = WalkerMood.Finished;
            walker.FinishTick = Tick;
            walker.PendingMove = 0;
            Emit(SimEventKind.Finish, walker);
        }
    }

    private bool EveryoneSettled()
    {
        foreach (var walker in Walkers)
        {
            if (walker.Mood is not (WalkerMood.Finished or WalkerMood.Eliminated))
                return false;
        }
        return true;
    }

    private void EndRound()
    {
        TicksLeft = Math.Max(0, TicksLeft);
        Phase = RoundPhase.Ended;
    }

    private void Emit(SimEventKind kind, Walker walker) =>
        _events.Add(new SimEvent(kind, walker.Index, walker.Lane, walker.X, Tick));

    private static float ClampRope(float x) => Math.Clamp(x, 0f, 1f);
}
