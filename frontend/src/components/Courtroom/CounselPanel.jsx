import { useGameStore } from "../../store/gameStore";
import { useDictation } from "../../hooks/useDictation";
import CourtIcon from "../CourtIcon";

export default function CounselPanel({
  side,
  name,
  isDisabled,
  question,
  round,
  fishAudio,
  suspended,
  onMicStart,
  onSubmit,
}) {
  const text = useGameStore((state) => state.drafts[side]);
  const setDraft = useGameStore((state) => state.setDraft);
  const mic = useDictation(side, fishAudio, suspended);

  const characterCount = Array.from(text).length;
  const tooLong = characterCount > 6000;
  return (
    <form
      className={`counsel-panel counsel-${side}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (!isDisabled && !mic.busy && !tooLong && text.trim()) onSubmit(text);
      }}
    >
      <div className="counsel-header">
        <div className="counsel-avatar" aria-hidden="true">
          {side === "petitioner" ? "P" : "R"}
        </div>
        <div>
          <p className="eyebrow">
            {side} · {name}
          </p>
          <h2 className="counsel-name">
            {question
              ? "Reply to the bench"
              : round === 1
                ? "Write your opening argument"
                : round === 2
                  ? "Write your rebuttal"
                  : "Make your closing submission"}
          </h2>
        </div>
      </div>
      <label className="sr-only" htmlFor={`argument-${side}`}>
        Your argument
      </label>
      <textarea
        id={`argument-${side}`}
        value={text}
        onChange={(event) => setDraft(side, event.target.value)}
        placeholder="State your point, apply it to the facts, then tell the bench what you’re asking for."
        disabled={isDisabled}
        readOnly={mic.busy}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.form.requestSubmit();
          }
        }}
      />
      <div className="composer-meta">
        <span>{characterCount.toLocaleString()} / 6,000</span>
        <span>Ctrl / ⌘ + Enter</span>
      </div>
      {tooLong && (
        <p role="status">
          Shorten the argument to 6,000 characters before submitting.
        </p>
      )}
      <div className="composer-actions">
        <div className="button-row">
          {mic.supported && (
            <button
              type="button"
              className="quiet-button mic-button"
              disabled={isDisabled || (mic.busy && !mic.canStop)}
              onClick={() => {
                onMicStart();
                mic.dictate();
              }}
              title={mic.provider}
            >
              <CourtIcon name={mic.canStop ? "stop" : "microphone"} />
              {mic.canStop ? "Stop dictation" : mic.status || "Use microphone"}
            </button>
          )}
          {mic.retry && (
            <button type="button" className="text-button" onClick={mic.retry}>
              Retry transcription
            </button>
          )}
        </div>
        <button
          className="primary-button"
          disabled={isDisabled || mic.busy || tooLong || !text.trim()}
        >
          {isDisabled ? "Before the bench…" : "Submit argument"}{" "}
          <span aria-hidden="true">→</span>
        </button>
      </div>
      {mic.status && (
        <p className="composer-status" role="status">
          {mic.status} {mic.canStop ? `with ${mic.provider}` : ""}
        </p>
      )}
      {mic.error && (
        <p className="inline-error" role="status">
          {mic.error}
        </p>
      )}
    </form>
  );
}
