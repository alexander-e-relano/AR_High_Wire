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
    private readonly List<Pendulum> _pendulums = new();
    private readonly List<Gust> _gusts = new();
    private readonly List<Fray> _frays = new();
    private readonly List<Rune> _runes = new();
    private readonly Launcher[] _launchers;
    private int _daggerCursor;
    private int _coinCursor;
    private int _pendulumCursor;
    private int _gustCursor;
    private int _runeCursor;
    private PlayerCommand _player;
    private readonly List<SimEvent> _events = new();
    private int _bufUp;
    private int _bufDown;
    private int _bufShield;
    private int _bufDash;
    private int _bufEncore;

    public GameSimulation(int seed, RoundSchedule? schedule = null, int stage = 1, Difficulty difficulty = Difficulty.Normal)
    {
        Seed = seed;
        Stage = Math.Clamp(stage, 1, StageCatalog.StageCount);
        Difficulty = difficulty;
        StageInfo = StageCatalog.Get(Stage, Difficulty);
        _schedule = schedule ?? PatternGenerator.Generate(seed, Stage);
        Walkers = CreateWalkers();
        _brains = new RivalBrain[GameConstants.WalkerCount];
        for (var i = 1; i < GameConstants.WalkerCount; i++)
            _brains[i] = new RivalBrain(seed * 31 + i * 17, Walkers[i].Skill);
        _launchers = new Launcher[GameConstants.LaneCount];
        for (var lane = 0; lane < GameConstants.LaneCount; lane++)
            _launchers[lane] = new Launcher { Lane = lane };
        foreach (var fray in _schedule.Frays)
        {
            if (fray.Lane < 0 || fray.Lane >= GameConstants.LaneCount)
                continue;
            _frays.Add(new Fray { Lane = fray.Lane, X0 = Math.Min(fray.X0, fray.X1), X1 = Math.Max(fray.X0, fray.X1) });
        }
        Phase = RoundPhase.Ready;
        TicksLeft = GameConstants.RoundTicks;
    }

    public int Seed { get; }
    public int Stage { get; }
    public Difficulty Difficulty { get; }
    public StageInfo StageInfo { get; }
    public int Tick { get; private set; }
    public int TicksLeft { get; private set; }
    public RoundPhase Phase { get; private set; }
    public IReadOnlyList<Walker> Walkers { get; }
    public IReadOnlyList<Dagger> Daggers => _daggers;
    public IReadOnlyList<Telegraph> Telegraphs => _telegraphs;
    public IReadOnlyList<Coin> Coins => _coins;
    public IReadOnlyList<Pendulum> Pendulums => _pendulums;
    public IReadOnlyList<Gust> Gusts => _gusts;
    public IReadOnlyList<Fray> Frays => _frays;
    public IReadOnlyList<Rune> Runes => _runes;
    public IReadOnlyList<Launcher> Launchers => _launchers;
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
        {
            Phase = RoundPhase.Paused;
            ClearBuffers();
        }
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

        ArmBuffers(_player);
        ApplyCommand(Walkers[GameConstants.PlayerIndex], Buffered(_player));
        ConsumeFiredBuffers(Walkers[GameConstants.PlayerIndex]);
        TickBuffers();
        _player = new PlayerCommand(_player.Move, false, false, false, false, false, _player.Lean);

        for (var i = 1; i < Walkers.Count; i++)
        {
            var command = _brains[i].Decide(Walkers[i], this);
            ApplyCommand(Walkers[i], command);
        }

        foreach (var walker in Walkers)
            AdvanceWalker(walker);

        ApplyGusts();
        ResolveBumps();

        SpawnFromSchedule();
        AdvanceHazards();
        ResolveHits();
        ResolvePendulumHits();
        ApplyBalance();
        ResolveCoins();
        ResolveRunes();
        ResolveFinishes();

        if (TicksLeft <= 0 || EveryoneSettled())
            EndRound();
    }

    public void EndEarly()
    {
        if (Phase is RoundPhase.Running or RoundPhase.Paused)
            EndRound();
    }

    public IReadOnlyList<ScoreLine> Results()
    {
        var coinsLeft = _coins.Count;
        var rows = Walkers.Select(w =>
        {
            var finished = w.Mood == WalkerMood.Finished;
            var objective = w.IsPlayer && ProgressRules.ObjectiveMet(StageInfo, w, coinsLeft, finished, _schedule.Coins.Count);
            var stars = w.IsPlayer ? ProgressRules.Stars(finished, w.Falls, objective) : 0;
            var clear = w.IsPlayer && finished ? ProgressRules.ClearBonus(Stage, Difficulty) : 0;
            return new WalkerResult(
                w.Index, w.Name, w.Tries, w.Coins,
                finished,
                w.Mood == WalkerMood.Eliminated,
                w.FinishTick,
                w.SteadyTicks / 6,
                w.BestCombo * 15,
                w.Saves * 25,
                clear,
                w.Falls,
                stars,
                objective);
        }).ToList();
        return Scoring.Rank(rows);
    }

    public string Fingerprint()
    {
        var parts = new List<string> { Tick.ToString(), TicksLeft.ToString(), Phase.ToString() };
        foreach (var w in Walkers)
            parts.Add($"{w.Index}:{w.X:F4}:{w.Lane}:{w.Tries}:{w.Coins}:{w.Mood}:{w.FinishTick}:{w.ShieldTicksLeft}:{w.DashCooldownLeft}:{w.EncoreUsed}:{w.HasteTicksLeft}:{w.StaggerTicksLeft}:{w.Lean:F3}:{w.Combo}:{w.Speed:F4}");
        foreach (var d in _daggers)
            parts.Add($"d:{d.Lane}:{d.X:F4}");
        foreach (var c in _coins)
            parts.Add($"c:{c.Lane}:{c.X:F4}");
        foreach (var p in _pendulums)
            parts.Add($"p:{p.Lane}:{p.X:F4}:{p.TelegraphTicksLeft}:{p.StrikeTicksLeft}");
        foreach (var g in _gusts)
            parts.Add($"g:{g.Lane}:{g.TicksLeft}");
        foreach (var r in _runes)
            parts.Add($"r:{r.Lane}:{r.X:F4}:{r.Kind}");
        return string.Join("|", parts);
    }

    public bool OnFray(Walker walker)
    {
        if (!walker.IsGrounded)
            return false;
        foreach (var fray in _frays)
        {
            if (fray.Lane == walker.Lane && walker.X >= fray.X0 && walker.X <= fray.X1)
                return true;
        }
        return false;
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

        if (walker.Dashing)
        {
            walker.PendingMove = 0;
            return;
        }

        if (walker.Mood == WalkerMood.Jumping)
        {
            walker.Facing = command.Move == 0 ? walker.Facing : Math.Sign(command.Move);
            walker.PendingMove = Math.Clamp(command.Move, -1, 1);
            TryShield(walker, command.Shield);
            return;
        }

        walker.PendingMove = Math.Clamp(command.Move, -1, 1);
        walker.LeanInput = Math.Clamp(command.Lean, -1, 1);
        if (command.Move != 0)
            walker.Facing = Math.Sign(command.Move);

        TryShield(walker, command.Shield);

        if (walker.StaggerTicksLeft > 0)
            return;

        if (command.Encore)
            TryEncore(walker);
        if (command.Dash)
            TryDash(walker);

        if (walker.Dashing)
            return;

        if (command.JumpUp)
            TryJump(walker, -1);
        else if (command.JumpDown)
            TryJump(walker, 1);

    }

    private void ArmBuffers(PlayerCommand command)
    {
        if (command.JumpUp)
        {
            _bufUp = GameConstants.InputBufferTicks;
            _bufDown = 0;
        }
        if (command.JumpDown)
        {
            _bufDown = GameConstants.InputBufferTicks;
            _bufUp = 0;
        }
        if (command.Shield) _bufShield = GameConstants.InputBufferTicks;
        if (command.Dash) _bufDash = GameConstants.InputBufferTicks;
        if (command.Encore) _bufEncore = GameConstants.InputBufferTicks;
    }

    private PlayerCommand Buffered(PlayerCommand command) => new(
        command.Move,
        command.JumpUp || _bufUp > 0,
        command.JumpDown || _bufDown > 0,
        command.Shield || _bufShield > 0,
        command.Dash || _bufDash > 0,
        command.Encore || _bufEncore > 0,
        command.Lean);

    private void TickBuffers()
    {
        if (_bufUp > 0) _bufUp--;
        if (_bufDown > 0) _bufDown--;
        if (_bufShield > 0) _bufShield--;
        if (_bufDash > 0) _bufDash--;
        if (_bufEncore > 0) _bufEncore--;
    }

    private void ConsumeFiredBuffers(Walker walker)
    {
        if (walker.Mood == WalkerMood.Jumping && walker.JumpTicksLeft == GameConstants.JumpTicks)
        {
            _bufUp = 0;
            _bufDown = 0;
        }
        if (walker.ShieldTicksLeft == GameConstants.ShieldTicks)
            _bufShield = 0;
        if (walker.DashTicksLeft == GameConstants.DashTicks)
            _bufDash = 0;
        if (walker.EncoreTicksLeft == GameConstants.EncoreTicks)
            _bufEncore = 0;
    }

    private void ClearBuffers()
    {
        _bufUp = _bufDown = _bufShield = _bufDash = _bufEncore = 0;
    }

    private void TryShield(Walker walker, bool pressed)
    {
        if (!pressed || walker.ShieldCooldownLeft != 0 || walker.ShieldTicksLeft != 0)
            return;
        walker.ShieldTicksLeft = GameConstants.ShieldTicks;
        walker.ShieldCooldownLeft = GameConstants.ShieldCooldownTicks;
        walker.UsedShield = true;
        Emit(SimEventKind.Shield, walker);
    }

    private void TryDash(Walker walker)
    {
        if (!walker.IsGrounded || walker.DashCooldownLeft > 0 || walker.Dashing)
            return;
        walker.DashTicksLeft = GameConstants.DashTicks;
        walker.DashedThisTick = true;
        walker.DashCooldownLeft = GameConstants.DashCooldownTicks;
        walker.PendingMove = 0;
        walker.Facing = 1;
        Emit(SimEventKind.Dash, walker);
    }

    private void TryEncore(Walker walker)
    {
        if (!walker.IsGrounded || walker.EncoreUsed)
            return;
        walker.EncoreUsed = true;
        walker.EncoreTicksLeft = GameConstants.EncoreTicks;
        walker.GraceTicksLeft = Math.Max(walker.GraceTicksLeft, GameConstants.EncoreGraceTicks);
        for (var i = _daggers.Count - 1; i >= 0; i--)
        {
            var dagger = _daggers[i];
            if (dagger.Lane == walker.Lane && Math.Abs(dagger.X - walker.X) <= GameConstants.EncoreClearRadius)
                _daggers.RemoveAt(i);
        }
        Emit(SimEventKind.Encore, walker);
    }

    private void TryJump(Walker walker, int delta)
    {
        if (!walker.IsGrounded || walker.StaggerTicksLeft > 0)
            return;
        var target = walker.Lane + delta;
        if (target < 0 || target >= GameConstants.LaneCount)
        {
            if (walker.IsPlayer)
            {
                if (delta < 0) _bufUp = 0;
                else _bufDown = 0;
            }
            return;
        }
        walker.JumpFromLane = walker.Lane;
        walker.JumpToLane = target;
        walker.JumpTicksLeft = GameConstants.JumpTicks;
        walker.Mood = WalkerMood.Jumping;
        Emit(SimEventKind.Jump, walker);
    }

    private void AdvanceWalker(Walker walker)
    {
        TickDown(walker);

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
            if (walker.IsPlayer)
                ClearBuffers();
            Emit(SimEventKind.Respawn, walker);
            return;
        }

        if (walker.Mood is WalkerMood.Finished or WalkerMood.Eliminated)
            return;

        if (walker.Dashing)
        {
            var step = GameConstants.DashDistance / GameConstants.DashTicks;
            walker.X = ClampRope(walker.X + step);
            walker.Speed = step / GameConstants.TickDuration;
            walker.DashTicksLeft--;
            if (walker.DashTicksLeft <= 0)
                walker.Speed = 0;
            walker.Mood = WalkerMood.Running;
            return;
        }

        var top = CurrentSpeed(walker);
        var target = walker.PendingMove * top;
        var rate = Math.Abs(target) < Math.Abs(walker.Speed) || Math.Sign(target) != Math.Sign(walker.Speed) && walker.Speed != 0
            ? GameConstants.WalkBrake
            : GameConstants.WalkAccel;
        walker.Speed = Approach(walker.Speed, target, rate * GameConstants.TickDuration);

        if (walker.Mood == WalkerMood.Jumping)
        {
            walker.X = ClampRope(walker.X + walker.Speed * GameConstants.TickDuration);
            walker.JumpTicksLeft--;
            if (walker.JumpTicksLeft <= 0)
            {
                walker.Lane = walker.JumpToLane;
                walker.Mood = WalkerMood.Running;
                walker.LandedThisTick = true;
                Emit(SimEventKind.Land, walker);
            }
            return;
        }

        if (walker.Speed != 0f)
        {
            walker.X = ClampRope(walker.X + walker.Speed * GameConstants.TickDuration);
            walker.Mood = WalkerMood.Running;
        }
        else if (walker.Mood == WalkerMood.Running && walker.PendingMove == 0)
        {
            walker.Mood = WalkerMood.Ready;
        }

        NoteStep(walker);
    }

    private void NoteStep(Walker walker)
    {
        var speed = Math.Abs(walker.Speed);
        if (!walker.IsGrounded || speed < 0.02f)
            return;
        walker.StepTravel += speed * GameConstants.TickDuration;
        var stride = Math.Clamp(0.036f - speed * 0.05f, 0.014f, 0.036f);
        if (walker.StepTravel < stride)
            return;
        walker.StepTravel = 0f;
        Emit(SimEventKind.Step, walker);
    }

    private static float Approach(float current, float target, float maxDelta)
    {
        if (current < target)
            return Math.Min(target, current + maxDelta);
        return Math.Max(target, current - maxDelta);
    }

    private static void TickDown(Walker walker)
    {
        if (walker.ShieldTicksLeft > 0)
            walker.ShieldTicksLeft--;
        if (walker.ShieldCooldownLeft > 0)
            walker.ShieldCooldownLeft--;
        if (walker.GraceTicksLeft > 0)
            walker.GraceTicksLeft--;
        if (walker.DashCooldownLeft > 0)
            walker.DashCooldownLeft--;
        if (walker.EncoreTicksLeft > 0)
            walker.EncoreTicksLeft--;
        if (walker.HasteTicksLeft > 0)
            walker.HasteTicksLeft--;
        if (walker.StaggerTicksLeft > 0)
            walker.StaggerTicksLeft--;
        if (walker.BumpImmunityTicksLeft > 0)
            walker.BumpImmunityTicksLeft--;
        if (walker.HitFlashTicksLeft > 0)
            walker.HitFlashTicksLeft--;
        if (walker.SteadyBuffTicks > 0)
            walker.SteadyBuffTicks--;
    }

    private float CurrentSpeed(Walker walker)
    {
        var speed = GameConstants.WalkSpeed;
        if (walker.HasteTicksLeft > 0)
            speed *= GameConstants.HasteSpeed;
        if (walker.EncoreTicksLeft > 0)
            speed *= GameConstants.EncoreSpeed;
        if (OnFray(walker))
            speed *= GameConstants.FraySpeed;
        if (walker.StaggerTicksLeft > 0)
            speed *= 0.35f;
        return speed;
    }

    private void ApplyBalance()
    {
        var tuning = StageInfo.Tuning;
        foreach (var walker in Walkers)
        {
            walker.LandedThisTick = walker.LandedThisTick;
            if (walker.IsSafe || walker.Mood == WalkerMood.Finished)
            {
                walker.LandedThisTick = false;
                walker.DashedThisTick = false;
                walker.BumpedThisTick = false;
                continue;
            }

            var accel = walker.Speed - walker.LastSpeed;
            walker.LastSpeed = walker.Speed;

            var torque = accel * tuning.WalkTorque * 8f;
            if (walker.LandedThisTick)
                torque += tuning.LandTorque * (walker.JumpToLane >= walker.JumpFromLane ? 1f : -1f);
            if (walker.DashedThisTick)
                torque += tuning.DashTorque;
            if (walker.BumpedThisTick)
                torque += tuning.BumpTorque * (walker.Index % 2 == 0 ? 1f : -1f);
            if (tuning.SwayTorque > 0f)
                torque += MathF.Sin((Tick + walker.Lane * 17) * 0.11f) * tuning.SwayTorque;
            if (OnFray(walker))
                torque += tuning.FrayTorque * MathF.Sin(Tick * 0.2f + walker.Lane);
            foreach (var gust in _gusts)
            {
                if (gust.Lane == walker.Lane && gust.Pushing)
                    torque -= tuning.GustTorque;
            }
            foreach (var dagger in _daggers)
            {
                if (dagger.Lane != walker.Lane)
                    continue;
                var gap = dagger.X - walker.X;
                if (gap > 0f && gap < 0.08f)
                    torque += tuning.WindTorque;
            }

            var lean = walker.IsPlayer ? walker.LeanInput : AutoLean(walker);
            BalanceModel.Step(walker, tuning, torque, lean);

            var warning = BalanceModel.Warning(walker, tuning);
            if (warning && !walker.Wobbling)
            {
                walker.Wobbling = true;
                walker.Combo = 0;
                Emit(SimEventKind.Wobble, walker);
            }
            else if (!warning && walker.Wobbling)
            {
                walker.Wobbling = false;
                walker.Saves++;
                walker.Combo++;
                walker.BestCombo = Math.Max(walker.BestCombo, walker.Combo);
                Emit(SimEventKind.Save, walker);
            }

            if (!walker.Wobbling && walker.IsGrounded)
                walker.SteadyTicks++;

            if (walker.LandedThisTick && !walker.Wobbling)
                NoteClean(walker);

            walker.LandedThisTick = false;
            walker.DashedThisTick = false;
            walker.BumpedThisTick = false;

            if (BalanceModel.PastLimit(walker, tuning) && walker.GraceTicksLeft == 0)
            {
                Hit(walker);
                Emit(SimEventKind.BalanceFall, walker);
            }
        }
    }

    private static int AutoLean(Walker walker)
    {
        if (walker.Lean > 0.12f) return -1;
        if (walker.Lean < -0.12f) return 1;
        return 0;
    }

    private void NoteClean(Walker walker)
    {
        walker.Combo++;
        walker.BestCombo = Math.Max(walker.BestCombo, walker.Combo);
        if (walker.Combo > 0 && walker.Combo % 3 == 0)
            Emit(SimEventKind.Combo, walker);
    }

    private void ApplyGusts()
    {
        foreach (var gust in _gusts)
        {
            foreach (var walker in Walkers)
            {
                if (walker.IsSafe || walker.Dashing)
                    continue;
                if (!gust.Pushing || !OccupiesLane(walker, gust.Lane))
                    continue;
                walker.X = ClampRope(walker.X - GameConstants.GustPushSpeed * GameConstants.TickDuration);
            }
        }
    }

    private void ResolveBumps()
    {
        for (var i = 0; i < Walkers.Count; i++)
        {
            var a = Walkers[i];
            if (!a.IsGrounded || a.Dashing)
                continue;
            for (var j = i + 1; j < Walkers.Count; j++)
            {
                var b = Walkers[j];
                if (!b.IsGrounded || b.Dashing)
                    continue;
                if (a.Lane != b.Lane)
                    continue;
                if (Math.Abs(a.X - b.X) > GameConstants.BumpRadius)
                    continue;
                if (a.BumpImmunityTicksLeft > 0 || b.BumpImmunityTicksLeft > 0)
                    continue;

                var rear = a.X <= b.X ? a : b;
                var front = rear == a ? b : a;
                rear.X = ClampRope(rear.X - GameConstants.BumpPush);
                front.X = ClampRope(front.X + GameConstants.BumpPush);
                if (!rear.ShieldActive)
                    rear.StaggerTicksLeft = GameConstants.StaggerTicks;
                a.BumpImmunityTicksLeft = GameConstants.BumpImmunityTicks;
                b.BumpImmunityTicksLeft = GameConstants.BumpImmunityTicks;
                a.BumpedThisTick = true;
                b.BumpedThisTick = true;
                _events.Add(new SimEvent(SimEventKind.Bump, rear.Index, rear.Lane, rear.X, Tick));
            }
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
            var launcher = _launchers[cue.Lane];
            launcher.State = LauncherState.Winding;
            launcher.TicksLeft = GameConstants.TelegraphTicks;
            launcher.WindTicks = GameConstants.TelegraphTicks;
            _events.Add(new SimEvent(SimEventKind.Telegraph, -1, cue.Lane, 1f, Tick));
        }

        for (var i = _telegraphs.Count - 1; i >= 0; i--)
        {
            var tell = _telegraphs[i];
            tell.TicksLeft--;
            var launcher = _launchers[tell.Lane];
            if (launcher.State == LauncherState.Winding)
                launcher.TicksLeft = Math.Max(0, tell.TicksLeft);
            if (tell.TicksLeft > 0)
                continue;
            _daggers.Add(new Dagger { Lane = tell.Lane, X = 1.04f });
            launcher.State = LauncherState.Firing;
            launcher.TicksLeft = GameConstants.LauncherFireTicks;
            _events.Add(new SimEvent(SimEventKind.Launch, -1, tell.Lane, 1.04f, Tick));
            _telegraphs.RemoveAt(i);
        }

        foreach (var launcher in _launchers)
        {
            if (launcher.State != LauncherState.Firing)
                continue;
            launcher.TicksLeft--;
            if (launcher.TicksLeft <= 0)
            {
                launcher.State = LauncherState.Idle;
                launcher.TicksLeft = 0;
            }
        }

        while (_coinCursor < _schedule.Coins.Count && _schedule.Coins[_coinCursor].SpawnTick <= Tick)
        {
            var cue = _schedule.Coins[_coinCursor++];
            if (cue.Lane < 0 || cue.Lane >= GameConstants.LaneCount)
                continue;
            _coins.Add(new Coin { Lane = cue.Lane, X = cue.X, Speed = cue.Speed });
        }

        while (_pendulumCursor < _schedule.Pendulums.Count && _schedule.Pendulums[_pendulumCursor].TelegraphTick <= Tick)
        {
            var cue = _schedule.Pendulums[_pendulumCursor++];
            if (cue.Lane < 0 || cue.Lane >= GameConstants.LaneCount)
                continue;
            _pendulums.Add(new Pendulum
            {
                Lane = cue.Lane,
                X = Math.Clamp(cue.X, 0.05f, 0.95f),
                TelegraphTicksLeft = GameConstants.PendulumTelegraphTicks,
                StrikeTicksLeft = GameConstants.PendulumStrikeTicks
            });
            _events.Add(new SimEvent(SimEventKind.Pendulum, -1, cue.Lane, cue.X, Tick));
        }

        while (_gustCursor < _schedule.Gusts.Count && _schedule.Gusts[_gustCursor].StartTick <= Tick)
        {
            var cue = _schedule.Gusts[_gustCursor++];
            if (cue.Lane < 0 || cue.Lane >= GameConstants.LaneCount)
                continue;
            _gusts.Add(new Gust { Lane = cue.Lane, WarningTicksLeft = GameConstants.GustWarningTicks, TicksLeft = GameConstants.GustTicks });
            _events.Add(new SimEvent(SimEventKind.Gust, -1, cue.Lane, 0.5f, Tick));
        }

        while (_runeCursor < _schedule.Runes.Count && _schedule.Runes[_runeCursor].SpawnTick <= Tick)
        {
            var cue = _schedule.Runes[_runeCursor++];
            if (cue.Lane < 0 || cue.Lane >= GameConstants.LaneCount)
                continue;
            _runes.Add(new Rune { Lane = cue.Lane, X = cue.X, Kind = cue.Kind });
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

        for (var i = _pendulums.Count - 1; i >= 0; i--)
        {
            var pendulum = _pendulums[i];
            if (pendulum.TelegraphTicksLeft > 0)
                pendulum.TelegraphTicksLeft--;
            else if (pendulum.StrikeTicksLeft > 0)
                pendulum.StrikeTicksLeft--;
            if (pendulum.TelegraphTicksLeft <= 0 && pendulum.StrikeTicksLeft <= 0)
                _pendulums.RemoveAt(i);
        }

        for (var i = _gusts.Count - 1; i >= 0; i--)
        {
            if (_gusts[i].WarningTicksLeft > 0)
                _gusts[i].WarningTicksLeft--;
            else
                _gusts[i].TicksLeft--;
            if (_gusts[i].WarningTicksLeft <= 0 && _gusts[i].TicksLeft <= 0)
                _gusts.RemoveAt(i);
        }
    }

    private void ResolveHits()
    {
        foreach (var walker in Walkers)
        {
            if (walker.IsSafe || walker.GraceTicksLeft > 0 || walker.Dashing)
                continue;

            for (var i = _daggers.Count - 1; i >= 0; i--)
            {
                var dagger = _daggers[i];
                if (!OccupiesLane(walker, dagger.Lane))
                    continue;
                if (Math.Abs(dagger.X - walker.X) > GameConstants.WalkerHalfWidth + GameConstants.DaggerHalfWidth)
                    continue;
                if (walker.ShieldActive)
                {
                    _daggers.RemoveAt(i);
                    _events.Add(new SimEvent(SimEventKind.Deflect, walker.Index, walker.Lane, walker.X, Tick));
                    NoteClean(walker);
                    continue;
                }
                Hit(walker);
                break;
            }
        }
    }

    private void ResolvePendulumHits()
    {
        foreach (var pendulum in _pendulums)
        {
            if (!pendulum.Striking)
                continue;
            foreach (var walker in Walkers)
            {
                if (walker.IsSafe || walker.Protected)
                    continue;
                if (!OccupiesLane(walker, pendulum.Lane))
                    continue;
                if (Math.Abs(pendulum.X - walker.X) > GameConstants.WalkerHalfWidth + GameConstants.PendulumHalfWidth)
                    continue;
                Hit(walker);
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
        walker.Falls++;
        walker.Combo = 0;
        walker.Mood = WalkerMood.Falling;
        if (walker.IsPlayer)
            ClearBuffers();
        walker.FallTicksLeft = GameConstants.FallTicks;
        walker.JumpTicksLeft = 0;
        walker.ShieldTicksLeft = 0;
        walker.DashTicksLeft = 0;
        walker.PendingMove = 0;
        walker.Speed = 0;
        walker.LastSpeed = 0;
        walker.HitFlashTicksLeft = 12;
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

    private void ResolveRunes()
    {
        foreach (var walker in Walkers)
        {
            if (walker.IsSafe)
                continue;
            for (var i = _runes.Count - 1; i >= 0; i--)
            {
                var rune = _runes[i];
                if (!OccupiesLane(walker, rune.Lane))
                    continue;
                if (Math.Abs(rune.X - walker.X) > GameConstants.WalkerHalfWidth + GameConstants.RuneRadius)
                    continue;
                if (rune.Kind == RuneKind.Haste)
                    walker.HasteTicksLeft = GameConstants.HasteTicks;
                else if (rune.Kind == RuneKind.Steady)
                    walker.SteadyBuffTicks = GameConstants.SteadyTicks;
                else
                    walker.ShieldTicksLeft = Math.Max(walker.ShieldTicksLeft, GameConstants.WardShieldTicks);
                _events.Add(new SimEvent(SimEventKind.Rune, walker.Index, rune.Lane, rune.X, Tick));
                _runes.RemoveAt(i);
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
            walker.DashTicksLeft = 0;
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
