import Brand from "../Brand";
import { useEffect, useState } from "react";
import { CRITERIA, ROUND_TITLES, useGameStore } from "../../store/gameStore";
import { useJudge } from "../../hooks/useJudge";
import { useSpokenAudio } from "../../hooks/useSpokenAudio";
import CounselPanel from "./CounselPanel";
import LeadMeter from "./LeadMeter";
import CounselDesk from "./CounselDesk";
import TurnClock from "./TurnClock";
import CaseBrief from "../CaseBrief";
import ConnectionSettings from "../ConnectionSettings";
import CourtStage from "../CourtStage";
import CourtIcon from "../CourtIcon";
import GameDialog from "../GameDialog";
import "./Courtroom.css";

const drawerTitles = {
  brief: "Case file",
  scores: "Score breakdown",
  pause: "Hearing paused",
  settings: "Connection settings",
};

export default function Courtroom() {
  const state = useGameStore();
  const { processArgument, isProcessing, cancelRequest } = useJudge();
  const {
    play,
    stop,
    status,
    error: audioError,
    supported,
  } = useSpokenAudio(
    state.fishAudio,
    state.matchMode === "1VBOT" ? state.character : null,
  );
  const [drawer, setDrawer] = useState(null);
  const [ready, setReady] = useState(false);
  const { readAloud, setReadAloud } = state;
  const [heard, setHeard] = useState(null);
  const pending = state.pendingRuling;
  const side = state.currentSpeaker;
  const solo = state.matchMode === "1VBOT";
  const isBotTurn = solo && side !== state.humanSide;
  const noteSide = solo ? state.humanSide : side;
  const turn = `${state.roundNumber}-${side}-${state.retryCountBySpeaker[side]}`;

  const bot = state.pendingBot;
  const speaker = pending ? "judge" : bot ? "counsel" : null;
  const lineId = pending
    ? state.transcript.at(-1).id
    : bot
      ? `counsel-${turn}`
      : null;
  const lineText = pending ? state.judgeMessage : bot?.text;
  const awaitingVoice = !!lineId && lineId !== heard && readAloud && supported;

  const paused = drawer === "pause" || drawer === "settings";
  useEffect(() => {
    if (!ready || paused || !awaitingVoice) return;
    play(speaker, lineText, bot?.delivery, () => setHeard(lineId));
    return stop;
  }, [
    ready,
    paused,
    awaitingVoice,
    speaker,
    lineText,
    bot?.delivery,
    lineId,
    play,
    stop,
  ]);

  useEffect(() => {
    if (
      !ready ||
      drawer ||
      !isBotTurn ||
      pending ||
      awaitingVoice ||
      status ||
      state.error ||
      isProcessing
    )
      return;
    const timer = setTimeout(() => processArgument("", side, true), 200);
    return () => clearTimeout(timer);
  }, [
    ready,
    drawer,
    isBotTurn,
    pending,
    awaitingVoice,
    status,
    state.error,
    side,
    isProcessing,
    processArgument,
  ]);
  const names = {
    petitioner: state.petitionerName,
    respondent: state.respondentName,
  };
  const followup = pending?.interrupt;
  const continueLabel = followup
    ? "Answer the bench"
    : pending?.side === "petitioner"
      ? "Hear the respondent"
      : state.roundNumber === ROUND_TITLES.length
        ? "See the scorecard"
        : "Begin next round";

  const botName =
    names[state.humanSide === "petitioner" ? "respondent" : "petitioner"];
  const voiceBusy = awaitingVoice || !!status;
  const voiceName =
    (status?.speaker || speaker) === "counsel" ? botName : "Judge";
  const floor = !ready
    ? "Waiting for you to begin"
    : voiceBusy
      ? status?.loading
        ? `Preparing audio · ${voiceName}`
        : `${voiceName} speaking`
      : pending
        ? "A ruling from the bench"
        : state.error
          ? "Turn paused"
          : isBotTurn && !bot
            ? `${botName} is preparing…`
            : isProcessing || bot
              ? "The bench is considering…"
              : `${names[side]} has the floor`;
  const firstTurn =
    state.transcript.length === 1 &&
    !bot &&
    !pending &&
    !state.drafts[side] &&
    !state.error;
  return (
    <main className="court-game">
      <header className="court-header">
        <span className="game-logo">
          <Brand />
        </span>
        <div className="court-case-title">
          <span className="eyebrow">{state.selectedCase.category}</span>
          <h1>{state.selectedCase.title}</h1>
        </div>
        {ready && supported && (
          <button
            className="quiet-button"
            aria-label="Read turns aloud"
            aria-pressed={readAloud}
            onClick={() => {
              stop();
              if (lineId) setHeard(lineId);
              setReadAloud(!readAloud);
            }}
          >
            Sound {readAloud ? "on" : "off"}
          </button>
        )}
        {ready && (
          <a
            className="quiet-button court-notes-link"
            href="#hearing-notes"
            onClick={() => {
              const notes = document.getElementById("hearing-notes");
              notes.open = true;
              notes.querySelector("textarea").focus({ preventScroll: true });
            }}
          >
            Notes
          </a>
        )}
        <button
          className="icon-button"
          aria-label="Pause hearing"
          onClick={() => {
            stop();
            setDrawer("pause");
          }}
        >
          <CourtIcon name="pause" />
        </button>
      </header>

      {state.saveFailed && (
        <p role="alert">
          Browser storage is full or unavailable. Keep this tab open to preserve
          the hearing.
        </p>
      )}
      <div className="hearing-progress">
        <span className="round-chip">
          ROUND {state.roundNumber} / {ROUND_TITLES.length}
        </span>
        <strong>{ROUND_TITLES[state.roundNumber - 1]}</strong>
        <TurnClock
          id={state.transcript[0].id + turn}
          key={turn}
          seconds={state.turnSeconds}
          running={
            ready &&
            !drawer &&
            !voiceBusy &&
            !isBotTurn &&
            !pending &&
            !isProcessing &&
            !state.error
          }
        />
      </div>

      <div
        className={
          ready ? "court-play-area" : "court-play-area court-before-start"
        }
      >
        <div className="court-main-column">
          {!ready && (
            <section className="hearing-welcome">
              <CourtStage />
              <div className="briefing-copy">
                <p className="eyebrow">
                  {firstTurn ? "Before the opening" : "Hearing in progress"}
                </p>
                <h2>
                  {firstTurn
                    ? solo
                      ? `You represent the ${state.humanSide}.`
                      : "Two players, one device."
                    : "Ready to resume?"}
                </h2>
                <p>
                  {pending
                    ? "Your ruling is ready. Read it before handing over the floor."
                    : isBotTurn
                      ? `${botName} goes next. Read their argument and the judge’s ruling, then take your turn.`
                      : `${names[side]} has the floor for the ${side}. ${state.retryCountBySpeaker[side] ? "Answer the judge’s last question." : state.roundNumber === 1 ? "Use a fact from the brief to explain what the court should decide." : state.roundNumber === 2 ? "Respond to the other side’s strongest point." : "Tell the judge what order your side seeks and why."}`}
                </p>
                {state.selectedCase.issues?.[0] && (
                  <div className="briefing-issue">
                    <h3>Question before the court</h3>
                    <p>{state.selectedCase.issues[0]}</p>
                    <button
                      className="text-button"
                      onClick={() => setDrawer("brief")}
                    >
                      Read the case file ↗
                    </button>
                  </div>
                )}
                {supported && (
                  <label className="briefing-audio">
                    <input
                      type="checkbox"
                      checked={readAloud}
                      onChange={(e) => setReadAloud(e.target.checked)}
                    />
                    Read turns aloud
                  </label>
                )}
                <button
                  className="primary-button"
                  onClick={() => setReady(true)}
                >
                  {firstTurn ? "Begin opening arguments" : "Continue hearing"} →
                </button>
              </div>
            </section>
          )}
          {ready && (
            <div className="court-scene-wrap" id="hearing-floor" tabIndex={-1}>
              <CourtStage
                active={
                  pending || (isProcessing && (!isBotTurn || bot))
                    ? "judge"
                    : side
                }
                floor={floor}
              />
              {isProcessing && (
                <div className="thinking-caption">
                  <button className="text-button" onClick={cancelRequest}>
                    Withdraw request
                  </button>
                </div>
              )}
              {(state.judgeMessage || bot) && (
                <section
                  className="bench-dialogue"
                  aria-label={bot ? "Opposing counsel" : "The bench"}
                >
                  {pending?.botArgument && (
                    <section className="opponent-submission">
                      <h2>{state.transcript.at(-2)?.name || botName}’s argument</h2>
                      <p className="preserve-lines">{pending.botArgument}</p>
                    </section>
                  )}
                  <div className="bench-heading">
                    <h2>
                      {bot
                        ? `${botName}’s argument`
                        : pending?.interrupt
                          ? "A question from the bench"
                          : "The bench"}
                    </h2>
                    {pending && supported && (
                      <button
                        className="text-button"
                        onClick={() => {
                          if (voiceBusy) {
                            setHeard(lineId);
                            stop();
                          } else play("judge", state.judgeMessage);
                        }}
                      >
                        {voiceBusy ? "Stop audio" : "Listen to ruling"}
                      </button>
                    )}
                  </div>
                  <p className="preserve-lines">
                    {bot?.text || state.judgeMessage}
                  </p>
                  {audioError && (
                    <p className="inline-error" role="status">
                      {audioError}
                    </p>
                  )}
                  {pending && (
                    <button
                      className="primary-button continue-button"
                      disabled={voiceBusy}
                      onClick={() => {
                        stop();
                        state.acknowledgeRuling();
                        requestAnimationFrame(() => {
                          document
                            .querySelector(".submission-desk textarea")
                            ?.focus();
                        });
                      }}
                    >
                      {voiceBusy ? "Reading ruling…" : continueLabel}{" "}
                      <span aria-hidden="true">→</span>
                    </button>
                  )}
                </section>
              )}
            </div>
          )}
          {ready && !pending && !isBotTurn && (
            <div className="submission-desk">
              <CounselPanel
                key={turn}
                side={side}
                name={names[side]}
                round={state.roundNumber}
                isDisabled={isProcessing || voiceBusy}
                question={
                  state.transcript.at(-1)?.interrupt ? state.judgeMessage : null
                }
                fishAudio={state.fishAudio}
                suspended={!!drawer}
                onMicStart={stop}
                onSubmit={(text) => {
                  stop();
                  return processArgument(text, side);
                }}
              />
            </div>
          )}
          {ready && state.error && (
            <div className="hearing-error" role="alert">
              <strong>A short recess</strong>
              <p>{state.error}</p>
              <p>No points were added or lost.</p>
              <div className="button-row">
                {isBotTurn && (
                  <button
                    className="primary-button"
                    disabled={isProcessing}
                    onClick={() => processArgument("", side, true)}
                  >
                    Retry opposing counsel
                  </button>
                )}
                <button
                  className="quiet-button"
                  onClick={() => setDrawer("settings")}
                >
                  Connection settings
                </button>
              </div>
            </div>
          )}
        </div>

        {ready && (
          <aside className="hearing-sidebar" aria-label="Scoreboard and rounds">
            <div className="scoreboard">
              <header className="score-heading">
                <h2>At the lectern</h2>
                <span>Live score</span>
              </header>
              {Object.keys(names).map((role) => (
                <section className={`mini-player mini-${role}`} key={role}>
                  <div className="mini-portrait">
                    <img src={`/art/${role}.svg`} alt="" />
                  </div>
                  <div>
                    <span className="eyebrow">{role}</span>
                    <h3>{names[role]}</h3>
                  </div>
                  <strong>
                    {state.scores[role].total ?? "—"}
                    <small>/100</small>
                  </strong>
                </section>
              ))}
              <LeadMeter
                scores={state.scores}
                names={names}
                lastSide={state.transcript.at(-1)?.speaker}
              />
              <button
                className="text-button"
                onClick={() => setDrawer("scores")}
              >
                Score breakdown ↗
              </button>
            </div>
            <ol className="hearing-agenda" aria-label="Hearing rounds">
              {ROUND_TITLES.map((title, index) => (
                <li
                  key={title}
                  aria-current={
                    index + 1 === state.roundNumber ? "step" : undefined
                  }
                >
                  <span>{index + 1 < state.roundNumber ? "✓" : index + 1}</span>
                  {title}
                </li>
              ))}
            </ol>
          </aside>
        )}
      </div>

      {ready && (
        <CounselDesk
          side={noteSide}
          solo={solo}
          item={state.selectedCase}
          count={state.transcript.length}
        />
      )}

      {drawer && (
        <GameDialog
          title={drawerTitles[drawer]}
          onClose={() => setDrawer(null)}
        >
          {drawer === "brief" && <CaseBrief item={state.selectedCase} />}
          {drawer === "scores" && (
            <div className="score-drawer">
              <p className="form-note">
                The bench scores each criterion from −3 to +3. The overall score
                converts the average to a 100-point scale.
              </p>
              {Object.keys(names).map((role) => (
                <section key={role}>
                  <h3>
                    {names[role]}{" "}
                    <span>{state.scores[role].total ?? "—"}/100</span>
                  </h3>
                  {Object.entries(CRITERIA).map(([key, label]) => (
                    <div key={key}>
                      <span>{label}</span>
                      <strong>
                        {state.scores[role][key]?.toFixed(1) ?? "—"}
                      </strong>
                    </div>
                  ))}
                </section>
              ))}
              {state.provider && (
                <p className="field-help">
                  Last assessment by {state.provider}
                </p>
              )}
            </div>
          )}
          {drawer === "settings" && <ConnectionSettings expanded />}
          {drawer === "pause" && (
            <div className="pause-menu">
              <h2>Court in recess</h2>
              <div className="button-row">
                <button
                  className="primary-button"
                  onClick={() => setDrawer(null)}
                >
                  Resume hearing →
                </button>
                <button
                  className="quiet-button"
                  onClick={() => setDrawer("settings")}
                >
                  Connection settings
                </button>
                <button
                  className="quiet-button"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Leave this hearing? Your notes, draft and court record will be cleared.",
                      )
                    )
                      state.resetGame();
                  }}
                >
                  Leave hearing
                </button>
              </div>
            </div>
          )}
        </GameDialog>
      )}
    </main>
  );
}
