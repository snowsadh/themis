import { CRITERIA, ROUND_TITLES } from "../../store/gameStore";
import { caseFile } from "../../data/library";

export function hearingRecord({ selectedCase, transcript, scores, names, winner }) {
  const lines = [
    "THEMIS · Practice hearing",
    selectedCase.title,
    winner ? `${names[winner]} finishes ahead.` : "Draw",
    ...Object.keys(names).map((side) => `${names[side]} · ${side} · ${scores[side].total}/100`),
  ];
  let round = 0;
  const counts = { petitioner: 0, respondent: 0 };
  for (const entry of transcript) {
    if (entry.type === "judge") {
      lines.push("", "The bench", entry.text);
      const evaluation = entry.evaluation;
      if (evaluation) {
        for (const [key, label] of Object.entries(CRITERIA)) {
          lines.push(`${label}: ${evaluation.delta_scores[key] ?? "Not assessed"}`);
        }
        if (evaluation.judge_notes && evaluation.judge_notes !== entry.text)
          lines.push(`Bench note: ${evaluation.judge_notes}`);
      }
      continue;
    }
    const side = entry.type;
    // Hearings saved before round numbers were attached to transcript entries
    // carry the same information in each side’s assessment history.
    const history = scores[side].history[counts[side]++];
    const currentRound = entry.round ?? history?.round;
    if (currentRound && currentRound !== round) {
      round = currentRound;
      lines.push("", `Round ${round} · ${ROUND_TITLES[round - 1]}`);
    }
    lines.push("", `${entry.name || names[side]} · ${side}`, entry.text);
  }
  const { outcome } = caseFile(selectedCase);
  if (outcome) lines.push("", "Historical outcome", outcome, selectedCase.source_url);
  return lines.join("\n");
}
