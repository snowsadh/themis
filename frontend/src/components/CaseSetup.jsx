import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../store/gameStore";
import { counselName, sharedCounselProvider } from "../utils/opponent";
import { saveSetupDraft } from "../data/library";
import OpponentSelect from "./OpponentSelect";
import CaseBrief from "./CaseBrief";
import ConnectionSettings from "./ConnectionSettings";
import GameDialog from "./GameDialog";
import { api } from "../utils/api";

export default function CaseSetup({ selectedCase, onClose, saveError, draft }) {
  const [mode, setMode] = useState(draft?.mode ?? "1V1");
  const [side, setSide] = useState(draft?.side ?? "petitioner");
  const [character, setCharacter] = useState(draft?.character ?? "phoenix");
  const [provider, setProvider] = useState(draft?.provider ?? "");
  const [turnSeconds, setTurnSeconds] = useState(draft?.turnSeconds ?? 120);
  const [name, setName] = useState(draft?.name ?? "");
  const [customCounselName, setCustomCounselName] = useState(draft?.customCounselName ?? "");
  const [opponent, setOpponent] = useState(draft?.opponent ?? "");
  const [connection, setConnection] = useState(null);
  const [showConnection, setShowConnection] = useState(false);
  const options = useGameStore((state) => state.options);
  const setOptions = useGameStore((state) => state.setOptions);
  const startGame = useGameStore((state) => state.startGame);
  const heading = useRef(null);

  useEffect(() => {
    saveSetupDraft({ caseId: selectedCase.id, mode, side, character, provider, turnSeconds, name, customCounselName, opponent });
  }, [selectedCase.id, mode, side, character, provider, turnSeconds, name, customCounselName, opponent]);

  useEffect(() => {
    heading.current.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    if (showConnection) return;
    const controller = new AbortController();
    api("/health", undefined, controller.signal)
      .then(setConnection)
      .catch(() => {
        if (!controller.signal.aborted) setConnection({ offline: true });
      });
    return () => controller.abort();
  }, [showConnection]);

  const solo = mode === "1VBOT";
  const hasOpenAI = !!(options.openai_key || connection?.openai_configured);
  const hasFallback = options.allow_fallback && hasOpenAI;
  const counselProvider =
    provider ||
    (options.openai_key ? "personal" : sharedCounselProvider(connection));
  const hasJudge = connection?.primary_judge_configured || hasFallback;
  const hasCounsel =
    counselProvider === "personal"
      ? !!options.openai_key
      : counselProvider === "openai"
        ? connection?.openai_configured
        : connection?.primary_counsel_configured || hasFallback;
  const connectionNeeded =
    connection && (connection.offline || !hasJudge || (solo && !hasCounsel));

  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState("");
  const [opponentError, setOpponentError] = useState("");
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  async function start(event) {
    event.preventDefault();
    if (!connection || connectionNeeded || checking) return;
    setCheckError("");
    setOpponentError("");
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    try {
      if (connection.fine_tuned_configured) {
        try {
          await api("/judge/check", selectedCase, controller.signal);
        } catch (err) {
          if (!hasFallback || err.status !== 503) throw err;
        }
      }
      if (solo) {
        try {
          await api(
            "/counsel/check",
            { provider: counselProvider, options },
            controller.signal,
          );
        } catch (err) {
          if (!controller.signal.aborted) setOpponentError(err.message);
          return;
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) setCheckError(err.message);
      return;
    } finally {
      if (!controller.signal.aborted) setChecking(false);
    }
    if (controller.signal.aborted) return;
    saveSetupDraft(null);
    startGame({
      selectedCase,
      matchMode: mode,
      humanSide: solo ? side : "petitioner",
      counselProvider,
      character,
      customCounselName,
      turnSeconds,
      fishAudio: !!connection?.fish_audio_configured,
      petitionerName:
        solo && side === "respondent"
          ? counselName(counselProvider, character, customCounselName)
          : name.trim() || "Counsel A",
      respondentName: solo
        ? side === "respondent"
          ? name.trim() || "Counsel B"
          : counselName(counselProvider, character, customCounselName)
        : opponent.trim() || "Counsel B",
    });
  }

  function changeOpponent(nextMode, nextProvider = provider) {
    setMode(nextMode);
    setProvider(nextProvider);
    setOpponentError("");
    setCheckError("");
  }

  return (
    <main className="case-page">
      <button className="text-button back-link" onClick={onClose}>
        <span aria-hidden="true">← </span>Case library
      </button>
      {saveError && <p className="form-note" role="status">{saveError}</p>}
      <header className="case-page-header">
        <span className="case-category">{selectedCase.category}</span>
        <h1 ref={heading} tabIndex={-1}>
          {selectedCase.title}
        </h1>
        <p>
          {[
            selectedCase.source_label || "Practice proposition",
            selectedCase.year,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <a className="hero-link setup-jump" href="#hearing-setup">
          Set up the hearing <span aria-hidden="true">↓</span>
        </a>
      </header>
      <div className="case-page-grid">
        <article className="case-page-brief">
          <nav className="brief-index" aria-label="In this case file">
            <a href="#brief-facts">Facts</a>
            <a href="#brief-issues">Questions</a>
            {(selectedCase.petitioner_stand ||
              selectedCase.respondent_stand) && (
              <a href="#brief-positions">Positions</a>
            )}
            {selectedCase.precedents.length > 0 && (
              <a
                href="#brief-authorities"
                onClick={() => {
                  document.getElementById("brief-authorities").open = true;
                }}
              >
                Authorities
              </a>
            )}
          </nav>
          <CaseBrief item={selectedCase} indexed />
        </article>
        <form id="hearing-setup" className="player-setup" onSubmit={start}>
          <fieldset className="setup-controls" disabled={checking}>
            <h2>Set up the hearing</h2>
            <fieldset disabled={checking}>
              <legend>Opponent</legend>
              <div className="mode-options">
                <button
                  type="button"
                  aria-pressed={!solo}
                  onClick={() => changeOpponent("1V1")}
                >
                  <span>Two players</span>
                  <small>Same device</small>
                </button>
                <button
                  type="button"
                  aria-pressed={solo}
                  onClick={() => changeOpponent("1VBOT")}
                >
                  <span>Solo practice</span>
                  <small>AI opponent</small>
                </button>
              </div>
            </fieldset>
            {solo && (
              <>
                <OpponentSelect
                  connection={connection}
                  provider={counselProvider}
                  character={character}
                  customName={customCounselName}
                  onNameChange={setCustomCounselName}
                  onChange={(choice, id) => {
                    setCharacter(id);
                    changeOpponent(mode, choice);
                  }}
                />
                {counselProvider === "personal" && (
                  <label>
                    Your API key
                    <input
                      type="password"
                      autoComplete="off"
                      maxLength={512}
                      disabled={checking}
                      value={options.openai_key}
                      onChange={(event) => {
                        setOptions({ openai_key: event.target.value.trim() });
                        setOpponentError("");
                      }}
                    />
                    <small>
                      Bring your own key for OpenAI. Reloading clears it.
                    </small>
                  </label>
                )}
                <label>
                  Your side
                  <select
                    value={side}
                    onChange={(event) => setSide(event.target.value)}
                  >
                    <option value="petitioner">
                      Petitioner · bring the challenge
                    </option>
                    <option value="respondent">
                      Respondent · answer the challenge
                    </option>
                  </select>
                </label>
              </>
            )}
            <label>
              {solo ? "Your name" : "Petitioner’s name"}
              <input
                autoComplete="off"
                maxLength={30}
                placeholder={
                  solo && side === "respondent" ? "Counsel B" : "Counsel A"
                }
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            {!solo && (
              <label>
                Respondent’s name
                <input
                  autoComplete="off"
                  maxLength={30}
                  placeholder="Counsel B"
                  value={opponent}
                  onChange={(event) => setOpponent(event.target.value)}
                />
              </label>
            )}
            <label>
              Time per speaking turn
              <select
                value={turnSeconds}
                onChange={(event) => setTurnSeconds(Number(event.target.value))}
              >
                <option value="0">Untimed</option>
                <option value="60">1 minute</option>
                <option value="120">2 minutes</option>
                <option value="180">3 minutes</option>
                <option value="300">5 minutes</option>
              </select>
            </label>
            <p className="form-note">
              Opening, rebuttal, and closing. The timer gives you a pace to aim
              for. It leaves your draft ready to submit when time is up.
            </p>
            {connectionNeeded && (
              <div className="setup-connection-note" role="status">
                <p>
                  {connection.offline
                    ? "Start the backend to hear arguments."
                    : !hasJudge
                      ? "Connect a judge model before submitting an argument."
                      : "Enter your API key in BYOK setup or play with a friend on this device."}
                </p>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => setShowConnection(true)}
                >
                  Connection settings ↗
                </button>
              </div>
            )}
            {solo &&
              (opponentError ||
                (connection &&
                  !hasCounsel &&
                  counselProvider !== "personal")) && (
                <div className="setup-connection-note">
                  {opponentError && <p role="alert">{opponentError}</p>}
                  {counselProvider !== "personal" && (
                    <button
                      type="button"
                      className="quiet-button"
                      onClick={() => changeOpponent(mode, "personal")}
                    >
                      BYOK setup
                    </button>
                  )}
                  <button
                    type="button"
                    className="quiet-button"
                    onClick={() => changeOpponent("1V1")}
                  >
                    Play with a friend
                  </button>
                </div>
              )}
            {checkError && (
              <p role="alert" className="form-error">
                {checkError}
              </p>
            )}
            <button
              className="primary-button play-button"
              type="submit"
              disabled={!connection || connectionNeeded || checking}
            >
              {checking
                ? solo
                  ? "Checking judge and opponent…"
                  : "Checking judge…"
                : "Enter the courtroom"}{" "}
              <span aria-hidden="true">→</span>
            </button>
          </fieldset>
        </form>
      </div>
      {showConnection && (
        <GameDialog
          title="Connection settings"
          onClose={() => setShowConnection(false)}
        >
          <ConnectionSettings expanded />
        </GameDialog>
      )}
    </main>
  );
}
