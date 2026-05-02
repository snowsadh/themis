import { caseFile } from "../data/library";

export default function CaseBrief({ item, indexed = false }) {
  const { brief, outcome } = caseFile(item);
  return (
    <div className="brief-content">
      <section id={indexed ? "brief-facts" : undefined}>
        <h2>Facts of the matter</h2>
        <p className="preserve-lines">{brief}</p>
      </section>
      <section id={indexed ? "brief-issues" : undefined}>
        <h2>Questions for the bench</h2>
        <ol>
          {item.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ol>
      </section>
      {(item.petitioner_stand || item.respondent_stand) && (
        <div
          className="positions-grid"
          id={indexed ? "brief-positions" : undefined}
        >
          {item.petitioner_stand && (
            <section>
              <h3>Petitioner’s position</h3>
              <p>{item.petitioner_stand}</p>
            </section>
          )}
          {item.respondent_stand && (
            <section>
              <h3>Respondent’s position</h3>
              <p>{item.respondent_stand}</p>
            </section>
          )}
        </div>
      )}
      {item.precedents.length > 0 && (
        <details
          className="case-authorities"
          id={indexed ? "brief-authorities" : undefined}
        >
          <summary>
            Applicable law & authorities · {item.precedents.length}
          </summary>
          <ul>
            {item.precedents.map((law) => (
              <li key={law}>{law}</li>
            ))}
          </ul>
        </details>
      )}
      {outcome ? (
        <p className="form-note">The positions are reconstructed for practice. The original judgment is available after the hearing.</p>
      ) : item.brief_note && <p className="form-note">{item.brief_note}</p>}
    </div>
  );
}
