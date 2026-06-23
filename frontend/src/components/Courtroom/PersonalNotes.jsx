import { useGameStore } from "../../store/gameStore";

export default function PersonalNotes({ id, side, open = false }) {
  const notes = useGameStore((state) => state.notes[side]);
  const setNotes = useGameStore((state) => state.setNotes);

  return (
    <details id={id} className="personal-notes" open={open}>
      <summary>
        <span>Personal notes</span>
        <small>{side === "petitioner" ? "Petitioner" : "Respondent"}</small>
      </summary>
      <p className="field-help">Your notes stay in this tab for the hearing.</p>
      <textarea
        aria-label={`Personal notes for the ${side}`}
        value={notes}
        maxLength={12000}
        onChange={(event) => setNotes(side, event.target.value)}
        placeholder="Key facts, questions, or points to come back to…"
      />
    </details>
  );
}
