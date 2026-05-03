import { useState } from "react";

const coverQuestions = {
  "archive-501198": "Who answers for a death in police custody?",
  "archive-1152518": "Who gets to review a tribunal’s decision?",
  "archive-1766147": "Can the state take a passport without reasons?",
  "archive-709776": "Does the right to life protect a livelihood?",
  "archive-1857950": "When can the state detain someone before trial?",
  "archive-1830927": "Who can challenge a criminal investigation?",
  "archive-1353689": "Can the Supreme Court correct its own direction?",
  "archive-1186368": "When is a college part of the state?",
  1: "Who can authorise mass surveillance?",
  2: "Did the pandemic excuse a broken contract?",
  3: "Who gets to know a political donor’s name?",
  4: "When is a surgical error negligence?",
  5: "Can new jobs justify a risk to groundwater?",
};

export default function DocketPick({ cases, onPreview }) {
  const [draw, setDraw] = useState(0);
  const rotation = cases.filter((item) => Object.hasOwn(coverQuestions, item.id));
  if (!rotation.length) return null;
  const index = draw % rotation.length;
  const item = rotation[index];
  function drawAgain() {
    const step = 1 + Math.floor(Math.random() * (rotation.length - 1));
    setDraw(index + step);
  }
  return (
    <section className="docket-pick" aria-label="Draw a case">
      <div className="docket-copy">
        <span className="docket-label">On the docket</span>
        <h2 aria-live="polite">{coverQuestions[item.id]}</h2>
        {rotation.length > 1 && (
          <button className="draw-again" onClick={drawAgain}>
            <span aria-hidden="true">⟳</span> Draw another case
          </button>
        )}
      </div>
      <button
        className="docket-cover"
        key={item.id}
        onClick={(event) => onPreview(item, event.currentTarget)}
      >
        <span className="cover-tab">{item.category}</span>
        <strong>{item.title}</strong>
        <span className="cover-foot">
          <span>{item.year || item.source_label}</span>Open case file ↗
        </span>
      </button>
    </section>
  );
}
