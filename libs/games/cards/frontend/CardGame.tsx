import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleHelp, Wallet, X } from 'lucide-react';
import type { BlackjackSeatWager, SandboxAccount } from '@wagerweave/client-common/sandbox';
import { GameMode } from '@wagerweave/contracts';
import { Result, type Action, type Snapshot } from '@wagerweave/contracts/cards';
import { RoundStatus, type Round } from '@wagerweave/contracts/rgs';
import { ChipRack } from './betting/ChipRack';
import { chipWagers } from './betting/chipWagers';
import type { TableChip } from './betting/TableChip';
import { BlackjackActions } from './blackjack/BlackjackActions';
import { blackjackPlayerHands, blackjackSeats, centerSeat } from './blackjack/blackjackDeal';
import { BlackjackHands } from './blackjack/BlackjackHands';
import { BlackjackRules } from './blackjack/BlackjackRules';
import { useBlackjackPresentation } from './blackjack/useBlackjackPresentation';
import { demoCards, demoStakes } from './demo';
import { HiLoActions } from './hilo/HiLoActions';
import { HiLoRules } from './hilo/HiLoRules';
import { HiLoTable } from './hilo/HiLoTable';
import { money } from './money';
import './card/table-surface.css';
import './table.css';
import './card/playing-card.css';
import './betting/betting-chips.css';
import './blackjack/blackjack.css';
import './hilo/hilo.css';

type Game = 'blackjack' | 'hilo';
type Update = { round?: Snapshot; balance?: bigint; check: boolean; note?: string };

const resultLabels: Partial<Record<Result, string>> = {
  [Result.BLACKJACK]: 'Blackjack!',
  [Result.WIN]: 'You win',
  [Result.PUSH]: 'Push',
  [Result.BUST]: 'BUST',
  [Result.LOSS]: 'Dealer wins',
  [Result.CASHED_OUT]: 'Cashed out',
  [Result.TIE]: 'Tie',
};

function sandboxUpdate(round: Round, game: Game, balance = round.balanceAfterMinor): Update {
  if (round.summary?.game !== game) {
    throw new Error('Open the original game from your operator to finish your pending round.');
  }
  const pending = round.summary.status === RoundStatus.PENDING;
  return {
    round: round.cards,
    balance,
    check: pending && round.cards?.result !== Result.ACTIVE,
    note:
      round.summary.status === RoundStatus.REJECTED
        ? 'The wager was declined by the wallet.'
        : undefined,
  };
}

export function CardGame({ game, sandbox }: { game: Game; sandbox: SandboxAccount | null }) {
  const blackjack = game === 'blackjack';
  const title = blackjack ? 'Blackjack' : 'HiLo';
  useEffect(() => {
    document.title = `${title} | Wagerweave ${sandbox ? 'Sandbox' : 'Demo'}`;
  }, [sandbox, title]);

  const [demo] = useState(() => (sandbox ? null : demoCards(game)));
  const stakes = useMemo(
    () => (sandbox ? sandbox.bets.map((bet) => Math.round(bet * 100)) : demoStakes),
    [sandbox],
  );
  const [chips, setChips] = useState<TableChip[]>([]);
  const [cashOutFrom, setCashOutFrom] = useState<bigint>();
  const [selectedSeat, selectSeat] = useState<number>(centerSeat);
  const [balance, setBalance] = useState(() => sandbox?.session.balanceMinor ?? demo!.balance());
  const [round, setRound] = useState<Snapshot>();
  const { display, showDeal, clearDeal } = useBlackjackPresentation(round);
  const [check, setCheck] = useState(() => sandbox?.hasPending() ?? demo!.hasPending());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const rules = useRef<HTMLDialogElement>(null);
  const chipId = useRef(0);
  const active = round?.result === Result.ACTIVE;
  const done = Boolean(round && !active);
  const ladder = round?.hilo;
  const current = round?.cards.at(-1);
  const seatWagers: BlackjackSeatWager[] = blackjack
    ? blackjackSeats
        .map((seat) => ({
          seat,
          betMinor: chips.reduce((sum, chip) => sum + (chip.seat === seat ? chip.amount : 0), 0),
        }))
        .filter(({ betMinor }) => betMinor > 0)
    : [];
  const wager = chips.reduce((total, chip) => total + chip.amount, 0);
  const selectedWager = blackjack
    ? (seatWagers.find(({ seat }) => seat === selectedSeat)?.betMinor ?? 0)
    : wager;
  const betSeat = blackjack ? selectedSeat : undefined;
  const availableForBet = balance - BigInt(wager - selectedWager);
  const targets = useMemo(() => chipWagers(stakes, availableForBet), [stakes, availableForBet]);
  const incomplete = seatWagers.find(({ betMinor }) => !stakes.includes(betMinor));
  const nextBet = targets.get(selectedWager);
  const insufficient = balance < BigInt(wager);
  const validWager =
    !insufficient &&
    wager > 0 &&
    (blackjack ? !incomplete : stakes.includes(wager)) &&
    !chips.some((chip) => chip.origin);

  const landChip = useCallback((id: number) => {
    setChips((current) =>
      current.map((chip) => (chip.id === id ? { ...chip, origin: undefined } : chip)),
    );
  }, []);

  function placeChip(amount: number, tone: number, button: HTMLButtonElement) {
    if (running.current || check || active || !targets.has(selectedWager + amount)) return;
    const rect = button.getBoundingClientRect();
    const chip = {
      id: ++chipId.current,
      seat: betSeat,
      amount,
      tone,
      origin: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? undefined
        : {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          },
    };
    if (done) setRound(undefined);
    setChips((current) => {
      const total = current.reduce(
        (sum, item) => sum + (item.seat === chip.seat ? item.amount : 0),
        amount,
      );
      return targets.has(total) ? [...current, chip] : current;
    });
  }

  function removeChips(clear: boolean) {
    if (done) setRound(undefined);
    setChips((current) => {
      const last = current.findLast((chip) => chip.seat === betSeat);
      return current.filter((chip) => (clear ? chip.seat !== betSeat : chip !== last));
    });
  }

  async function run(load: () => Promise<Update>, animateDeal = true) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setNote('');
    try {
      const update = await load();
      const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (update.round) {
        const accepted = blackjack
          ? blackjackPlayerHands(update.round)
          : [{ seat: undefined, betMinor: update.round.betMinor }];
        const staged = blackjack ? seatWagers : [{ seat: undefined, betMinor: wager }];
        if (
          accepted.length !== staged.length ||
          accepted.some(
            ({ seat, betMinor }, index) =>
              seat !== staged[index]?.seat || betMinor !== BigInt(staged[index].betMinor),
          )
        ) {
          setChips(
            accepted.map(({ seat, betMinor }) => {
              const amount = Number(betMinor);
              return {
                id: ++chipId.current,
                seat,
                amount,
                tone: Math.max(0, stakes.indexOf(amount)) % 6,
              };
            }),
          );
        }
        if (blackjack && motion && animateDeal) await showDeal(update.round);
      }
      if (!blackjack) {
        const next = update.round;
        const earnedPayout =
          motion &&
          next?.roundId === round?.roundId &&
          next?.result === Result.ACTIVE &&
          (next.hilo?.streak ?? 0) > (ladder?.streak ?? 0);
        setCashOutFrom(earnedPayout ? ladder?.cashOutMinor : undefined);
      }
      setRound(update.round);
      if (update.balance !== undefined) setBalance(update.balance);
      setCheck(update.check);
      setNote(update.note ?? '');
      if (
        !blackjack &&
        motion &&
        (update.round?.version !== round?.version || update.round?.roundId !== round?.roundId)
      ) {
        await new Promise<void>((resolve) => setTimeout(resolve, 680));
      }
    } catch (error) {
      setCheck(sandbox?.hasPending() ?? demo!.hasPending());
      if (demo) setBalance(demo.balance());
      setNote(error instanceof Error ? error.message : 'The hand could not be updated.');
    } finally {
      clearDeal();
      running.current = false;
      setBusy(false);
    }
  }

  function deal() {
    if (!validWager) return;
    const blackjackWagers = blackjack ? seatWagers : undefined;
    const baseBet = blackjackWagers?.[0]?.betMinor ?? wager;
    void run(async () =>
      sandbox
        ? sandboxUpdate(
            await sandbox.spin({ mode: GameMode.NORMAL, bet: baseBet / 100, blackjackWagers }),
            game,
          )
        : demo!.deal(wager, blackjackWagers),
    );
  }

  function move(action: Action) {
    if (!active || !round) return;
    void run(async () =>
      sandbox
        ? sandboxUpdate(
            await sandbox.moveCards({ roundId: round.roundId, version: round.version, action }),
            game,
          )
        : demo!.move(round, action),
    );
  }

  function resume() {
    void run(async () => {
      if (!sandbox) return demo!.resume();
      const { round, balanceMinor } = await sandbox.resume();
      return sandboxUpdate(round, game, balanceMinor);
    }, false);
  }

  const status = check
    ? 'Resume your hand'
    : display
      ? 'Dealing cards'
      : active
        ? blackjack
          ? `Your move · Seat ${round.blackjack?.activeSeat || centerSeat}`
          : 'Pick higher or lower'
        : done && round
          ? blackjack && (round.blackjack?.hands.length ?? 0) > 1
            ? 'Round settled'
            : !blackjack && round.result === Result.LOSS
              ? 'Wrong guess'
              : resultLabels[round.result]
          : blackjack
            ? 'Choose a seat and place your bets'
            : 'Place your bet';
  const payout = done && round && round.payoutMinor > 0n && !check && !display;
  const choosingBets = blackjack && !round && !check && !display;
  const betNotice = insufficient
    ? 'Choose a smaller stake to keep playing.'
    : wager === 0 && targets.size === 0
      ? 'Your balance is below the minimum bet.'
      : selectedWager > 0 && !stakes.includes(selectedWager) && nextBet !== undefined
        ? `Next allowed bet${blackjack ? ` at seat ${selectedSeat}` : ''} is ${money(nextBet)}. Undo or clear to bet less.`
        : incomplete
          ? `Finish or clear the bet at seat ${incomplete.seat}.`
          : '';

  const roundStatus = (
    <div
      className="card-game-status"
      role="status"
      data-win={payout || undefined}
      data-bust={(blackjack && !check && !display && round?.result === Result.BUST) || undefined}
    >
      <strong>{status}</strong>
      {payout && <span>{money(round!.payoutMinor)} returned</span>}
      {round?.result === Result.TIE && <span>Matching ranks lose.</span>}
    </div>
  );

  const dealButton = (
    <button
      className="card-action card-action-main"
      type="button"
      disabled={busy || !validWager}
      onClick={deal}
    >
      {busy ? 'Dealing…' : done ? 'Deal again' : 'Deal'} <span>{money(wager)}</span>
    </button>
  );

  const controls = (
    <div className="card-game-controls" role="group" aria-label="Game controls" aria-busy={busy}>
      {check ? (
        <button
          className="card-action card-action-main"
          type="button"
          disabled={busy}
          onClick={resume}
        >
          Check hand
        </button>
      ) : active && blackjack ? (
        <BlackjackActions busy={busy} move={move} />
      ) : active && ladder && current ? (
        <HiLoActions
          ladder={ladder}
          current={current}
          cashOutFrom={cashOutFrom}
          disabled={busy}
          onMove={move}
        />
      ) : (
        <ChipRack
          stakes={stakes}
          targets={targets}
          total={selectedWager}
          disabled={busy}
          onPlace={placeChip}
          onUndo={() => removeChips(false)}
          onClear={() => removeChips(true)}
        >
          {dealButton}
        </ChipRack>
      )}
      {(note || (!active && !check && !busy && betNotice)) && (
        <p className="card-game-notice" role="status">
          {note || betNotice}
        </p>
      )}
    </div>
  );

  return (
    <main className={`card-game card-game-${game}`} aria-label={title}>
      <header className="card-game-header">
        <div className="card-game-title">
          <span aria-hidden="true">{blackjack ? '♠' : '♦'}</span>
          <h1>{title}</h1>
        </div>
        <div className="card-game-tools">
          <div className="card-game-balance" aria-label="Balance">
            <Wallet size={17} aria-hidden="true" />
            <span>{money(balance)}</span>
          </div>
          <button
            className="card-rules-button"
            type="button"
            title="Rules"
            aria-label={`${title} rules`}
            onClick={() => rules.current?.showModal()}
          >
            <CircleHelp size={20} aria-hidden="true" />
          </button>
        </div>
      </header>

      <section
        className="card-game-felt"
        data-card-table={game}
        data-choosing-bets={choosingBets || undefined}
        aria-label="Card table"
      >
        {choosingBets && roundStatus}
        {blackjack ? (
          <BlackjackHands
            round={round}
            display={display}
            chips={chips}
            stakes={stakes}
            selected={selectedSeat}
            locked={Boolean(active || busy || check)}
            onSelect={selectSeat}
            onLand={landChip}
          />
        ) : (
          <HiLoTable round={round} chips={chips} stakes={stakes} onLand={landChip} />
        )}
        <footer className="card-table-footer">
          {!choosingBets && roundStatus}
          {controls}
        </footer>
      </section>

      <dialog className="card-rules" ref={rules} aria-labelledby="card-rules-title">
        <div className="card-rules-header">
          <h2 id="card-rules-title">How to play {title}</h2>
          <button
            className="card-rules-button"
            type="button"
            aria-label="Close rules"
            onClick={() => rules.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {blackjack ? <BlackjackRules /> : <HiLoRules />}
      </dialog>
    </main>
  );
}
