import { caseFile } from "../../data/library";
import { hearingRecord } from "./hearingRecord";
import Brand from "../Brand";
import { useGameStore, CRITERIA, ROUND_TITLES } from "../../store/gameStore";
import PersonalNotes from "../Courtroom/PersonalNotes";
import TranscriptFeed from "../Courtroom/TranscriptFeed";
import "./Verdict.css";

export default function Verdict() {
  const {
    verdict,
    scores,
    petitionerName,
    respondentName,
    resetGame,
    selectedCase,
    transcript,
    matchMode,
    humanSide,
  } = useGameStore();
  if (!verdict) return null;
  const names = { petitioner: petitionerName, respondent: respondentName };
  const { outcome } = caseFile(selectedCase);
  const winner = verdict.winnerSide;

  // Each accepted submission adds one history item and one argument to the record.
  const submissions = Object.fromEntries(
    Object.keys(names).map((side) => [
      side,
      transcript.filter((entry) => entry.type === side),
    ]),
  );

  const reviewedRuling = transcript.findLast((entry) =>
    entry.evaluation && (matchMode !== "1VBOT" || entry.speaker === humanSide)
  );
  const reviewedArgument = reviewedRuling && transcript[transcript.indexOf(reviewedRuling) - 1];

  function download() {
    const text = hearingRecord({ selectedCase, transcript, scores, names, winner });
    const url = URL.createObjectURL(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "themis-hearing.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main className="verdict-container">
      <header className="result-header">
        <span className="game-logo">
          <Brand />
        </span>
        <div className="button-row">
          <button className="quiet-button" onClick={download}>
            Download hearing
          </button>
          <button className="primary-button" onClick={resetGame}>
            Try another matter <span aria-hidden="true">→</span>
          </button>
        </div>
      </header>
      <section className="result-intro">
        <div>
          <p className="eyebrow">HEARING COMPLETE · THREE ROUNDS</p>
          <h1>
            {winner ? (
              <>
                {names[winner]} <em>finishes ahead.</em>
              </>
            ) : (
              <>
                An <em>even match.</em>
              </>
            )}
          </h1>
          <p className="review-case-title">{selectedCase.title}</p>
          <p>
            {winner
              ? `${verdict.margin} ${verdict.margin === 1 ? "point separates" : "points separate"} the two sides on the practice scorecard.`
              : "Both sides finished on the same overall score. Neither side is declared the winner."}
          </p>
        </div>
        <div className="final-tally" aria-label="Final scores">
          {Object.keys(names).map((side) => (
            <div key={side} className={"tally-" + side}>
              <img src={"/art/" + side + ".svg"} alt="" />
              <div>
                <span>{names[side]}</span>
                <strong className="result-total">
                  {scores[side].total}
                  <small>/100</small>
                </strong>
              </div>
            </div>
          ))}
        </div>
      </section>
      {reviewedArgument && (
        <section className="review-rounds" aria-labelledby="coaching-title">
          <h2 id="coaching-title">Your last exchange with the bench</h2>
          <div className="round-review-sides">
            <div className={`review-exchange coaching-${reviewedArgument.type}`}>
              <h3>{reviewedArgument.name || names[reviewedArgument.type]} · {reviewedArgument.type}</h3>
              <blockquote>{reviewedArgument.text}</blockquote>
            </div>
            <div className="review-exchange">
              <h3>The bench</h3>
              <p>{reviewedRuling.evaluation.judge_notes || reviewedRuling.text}</p>
            </div>
          </div>
        </section>
      )}
      <section className="review-scores" aria-labelledby="review-score-title">
        <div className="review-section-heading">
          <h2 id="review-score-title">Scorecard</h2>
          <button className="text-button" onClick={() => window.print()}>
            Print scorecard ↗
          </button>
        </div>
        <div className="result-scores">
          {Object.keys(names).map((side) => (
            <article
              className={`result-card result-${side} ${winner === side ? "result-lead" : ""}`}
              key={side}
            >
              <header>
                <div className="mini-portrait">
                  <img src={`/art/${side}.svg`} alt="" />
                </div>
                <div>
                  <p className="eyebrow">{side}</p>
                  <h3>{names[side]}</h3>
                </div>
              </header>
              {Object.entries(CRITERIA).map(([key, label]) => {
                const value = scores[side][key];
                return (
                  <div className="result-metric" key={key}>
                    <div>
                      <span>{label}</span>
                      <strong>
                        {value == null
                          ? "Not assessed"
                          : `${value.toFixed(1)} / +3`}
                      </strong>
                    </div>
                    {value != null && (
                      <meter
                        aria-label={`${label} for ${side}`}
                        min={-3}
                        max={3}
                        value={value}
                      />
                    )}
                  </div>
                );
              })}
              <section className="result-feedback">
                <h4>Last note from the bench</h4>
                <p>
                  {scores[side].history.at(-1)?.notes ||
                    scores[side].history.at(-1)?.feedback}
                </p>
              </section>
            </article>
          ))}
        </div>
        <p className="score-explainer">
          The bench scores each submission from −3 to +3 on each criterion. The
          overall score averages the assessed criteria and converts the result
          to a 100-point scale.
        </p>
      </section>
      {outcome && (
        <section className="historical-outcome" aria-labelledby="historical-title">
          <h2 id="historical-title">What the court decided</h2>
          <p>{outcome}</p>
          <a className="source-link" href={selectedCase.source_url} target="_blank" rel="noreferrer">
            Read the judgment on Indian Kanoon ↗
          </a>
        </section>
      )}
      <section className="review-rounds" aria-labelledby="review-round-title">
        <h2 id="review-round-title">Review by round</h2>
        {ROUND_TITLES.map((title, index) => (
          <details className="round-review" key={title}>
            <summary>
              <span>Round {index + 1}</span> {title}
            </summary>
            <div className="round-review-sides">
              {Object.keys(names).map((side) => (
                <section key={side}>
                  <h3>
                    {names[side]} <small>{side}</small>
                  </h3>
                  {scores[side].history.map(
                    (entry, i) =>
                      entry.round === index + 1 && (
                        <div key={i} className="review-exchange">
                          <blockquote>{submissions[side][i]?.text}</blockquote>
                          <h4>The bench</h4>
                          <p>{entry.feedback}</p>
                          <dl className="exchange-scores">
                            {Object.entries(CRITERIA).map(([key, label]) => (
                              <div key={key}><dt>{label}</dt><dd>{entry[key] ?? "Not assessed"}</dd></div>
                            ))}
                          </dl>
                          {entry.notes && entry.notes !== entry.feedback && (
                            <p className="review-coaching">{entry.notes}</p>
                          )}
                        </div>
                      ),
                  )}
                </section>
              ))}
            </div>
          </details>
        ))}
      </section>
      <div className="review-record">
        <TranscriptFeed />
      </div>
      <section className="review-notes" aria-label="Personal notes">
        {(matchMode === "1VBOT" ? [humanSide] : Object.keys(names)).map(
          (side) => (
            <PersonalNotes key={side} side={side} />
          ),
        )}
      </section>
    </main>
  );
}
