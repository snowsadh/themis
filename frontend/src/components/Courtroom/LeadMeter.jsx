export default function LeadMeter({ scores, names, lastSide }) {
  const petitioner = scores.petitioner.total;
  const respondent = scores.respondent.total;
  const comparable = petitioner !== null && respondent !== null;
  const difference = comparable ? petitioner - respondent : 0;
  const lead = difference > 0 ? "petitioner" : "respondent";
  const previous = scores[lastSide]?.history.at(-1)?.previousTotal;
  const change = previous == null ? null : scores[lastSide].total - previous;
  return (
    <div className="lead-meter" aria-live="polite">
      <div className="lead-track" aria-hidden="true">
        <div
          className={`lead-fill lead-${lead}`}
          style={{
            width: `${Math.abs(difference) / 2}%`,
            left: difference > 0 ? `${50 - difference / 2}%` : "50%",
          }}
        />
        <i />
        {comparable && (
          <i className="lead-pin" style={{ left: `${50 - difference / 2}%` }} />
        )}
      </div>
      <p>
        {!comparable
          ? "Lead appears after both sides score"
          : difference === 0
            ? "Scores are tied"
            : `${names[lead]} leads by ${Math.abs(difference)} ${Math.abs(difference) === 1 ? "point" : "points"}`}
      </p>
      {change != null && (
        <p className="score-change">
          {names[lastSide]} · {change > 0 ? "+" : ""}
          {change} since the previous ruling
        </p>
      )}
    </div>
  );
}
