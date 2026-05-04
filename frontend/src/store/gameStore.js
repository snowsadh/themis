import { create } from "zustand";
import { counselName, OPPONENT_NAMES } from "../utils/opponent";

export const GAME_PHASES = {
  LOBBY: "LOBBY",
  COURTROOM: "COURTROOM",
  VERDICT: "VERDICT",
};
export const ROUND_TITLES = [
  "Opening arguments",
  "Rebuttals",
  "Closing submissions",
];
export const CRITERIA = {
  legal_application: "Legal application",
  issue_relevance: "Issue relevance",
  argument_flow: "Argument flow",
  bench_handling: "Bench handling",
};
const emptyScore = () => ({
  total: null,
  history: [],
  ...Object.fromEntries(Object.keys(CRITERIA).map((k) => [k, null])),
});
const session = () => ({
  phase: GAME_PHASES.LOBBY,
  selectedCase: null,
  currentSpeaker: "petitioner",
  scores: { petitioner: emptyScore(), respondent: emptyScore() },
  transcript: [],
  judgeMessage: null,
  roundNumber: 1,
  retryCountBySpeaker: { petitioner: 0, respondent: 0 },
  verdict: null,
  error: "",
  provider: "",
  drafts: { petitioner: "", respondent: "" },
  notes: { petitioner: "", respondent: "" },
  turnSeconds: 0,
  fishAudio: false,
  counselProvider: "configured",
  character: "phoenix",
  customCounselName: "",
  readAloud: true,
  sessionId: 0,
  pendingBot: null,
  pendingRuling: null,
});

const hearingKey = "themis.hearing.v1";
const hearingFields = [
  ...Object.keys(session()),
  "matchMode",
  "humanSide",
  "petitionerName",
  "respondentName",
];

function restoredHearing() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(hearingKey));
    if (
      !saved?.selectedCase ||
      ![GAME_PHASES.COURTROOM, GAME_PHASES.VERDICT].includes(saved.phase)
    )
      return {};
    const hearing = Object.fromEntries(
      hearingFields
        .filter((key) => key in saved)
        .map((key) => [key, saved[key]]),
    );
    if (hearing.matchMode === "1VBOT") {
      const botName =
        hearing.humanSide === "respondent"
          ? "petitionerName"
          : "respondentName";
      hearing.character = Object.hasOwn(OPPONENT_NAMES, hearing.character)
        ? hearing.character
        : "phoenix";
      hearing[botName] = counselName(hearing.counselProvider, hearing.character, hearing.customCounselName);
    }
    hearing.options = {
      openai_key: "",
      openai_model: saved.openaiModel || "",
      allow_fallback: saved.allowFallback === true,
    };
    return hearing;
  } catch {
    return {};
  }
}

export const useGameStore = create((set, get) => ({
  ...session(),
  matchMode: "1V1",
  humanSide: "petitioner",
  petitionerName: "Counsel A",
  respondentName: "Counsel B",
  saveFailed: false,
  options: { openai_key: "", openai_model: "", allow_fallback: false },
  ...restoredHearing(),
  setOptions: (options) =>
    set((state) => ({ options: { ...state.options, ...options } })),
  setCounsel: (provider, character, customName) =>
    set((state) => ({
      counselProvider: provider,
      character,
      customCounselName: customName,
      [state.humanSide === "respondent" ? "petitionerName" : "respondentName"]:
        counselName(provider, character, customName),
    })),
  setReadAloud: (readAloud) => set({ readAloud }),
  setDraft: (side, text) =>
    set((state) => ({ drafts: { ...state.drafts, [side]: text } })),
  setNotes: (side, text) =>
    set((state) => ({ notes: { ...state.notes, [side]: text } })),
  setError: (error) => set({ error }),
  startGame: (config) =>
    set((state) => ({
      ...session(),
      ...config,
      sessionId: state.sessionId + 1,
      phase: GAME_PHASES.COURTROOM,
      judgeMessage: `The Court takes up ${config.selectedCase.title}. Petitioner, present your opening argument.`,
      transcript: [
        {
          id: crypto.randomUUID(),
          type: "judge",
          text: `The Court takes up ${config.selectedCase.title}. Petitioner, present your opening argument.`,
        },
      ],
    })),
  acceptRuling: (side, text, bot, evaluation) =>
    set((state) => {
      const history = [
        ...state.scores[side].history,
        {
          ...evaluation.delta_scores,
          previousTotal: state.scores[side].total,
          feedback: evaluation.judge_response,
          notes: evaluation.judge_notes,
          round: state.roundNumber,
        },
      ];
      const averages = Object.fromEntries(
        Object.keys(CRITERIA).map((key) => {
          const values = history.map((h) => h[key]).filter((v) => v !== null);
          return [
            key,
            values.length
              ? values.reduce((a, b) => a + b, 0) / values.length
              : null,
          ];
        }),
      );
      const values = Object.values(averages).filter((v) => v !== null);
      const total = Math.round(
        ((values.reduce((a, b) => a + b, 0) / values.length + 3) / 6) * 100,
      );
      const timestamp = new Date().toLocaleTimeString();
      const interrupt = !evaluation.speaker_switch;
      return {
        transcript: [
          ...state.transcript,
          { id: crypto.randomUUID(), timestamp, type: side, text, bot, name: state[side + "Name"], round: state.roundNumber },
          {
            id: crypto.randomUUID(),
            timestamp,
            type: "judge",
            text: evaluation.judge_response,
            speaker: side,
            interrupt,
            evaluation,
          },
        ],
        drafts: bot ? state.drafts : { ...state.drafts, [side]: "" },
        judgeMessage: evaluation.judge_response,
        pendingBot: null,
        pendingRuling: { side, interrupt, botArgument: bot ? text : null },
        scores: { ...state.scores, [side]: { ...averages, total, history } },
        provider: evaluation.provider,
      };
    }),
  finishTurn: (side, interrupt) => {
    const state = get();
    if (interrupt) {
      set({
        retryCountBySpeaker: {
          ...state.retryCountBySpeaker,
          [side]: state.retryCountBySpeaker[side] + 1,
        },
      });
      return;
    }
    if (side === "respondent" && state.roundNumber === ROUND_TITLES.length) {
      get().generateVerdict();
      return;
    }
    const next = side === "petitioner" ? "respondent" : "petitioner";
    set({
      currentSpeaker: next,
      roundNumber: state.roundNumber + (side === "respondent" ? 1 : 0),
      retryCountBySpeaker: { ...state.retryCountBySpeaker, [side]: 0 },
    });
  },
  acknowledgeRuling: () => {
    const pending = get().pendingRuling;
    if (!pending) return;
    set({ pendingRuling: null });
    get().finishTurn(pending.side, pending.interrupt);
  },
  generateVerdict: () => {
    const { scores } = get();
    if (!scores.petitioner.history.length || !scores.respondent.history.length)
      return;
    const margin = Math.abs(scores.petitioner.total - scores.respondent.total);
    const winnerSide =
      margin === 0
        ? null
        : scores.petitioner.total > scores.respondent.total
          ? "petitioner"
          : "respondent";
    set({
      verdict: { winnerSide, margin },
      phase: GAME_PHASES.VERDICT,
    });
  },
  resetGame: () =>
    set((state) => ({ ...session(), sessionId: state.sessionId + 1 })),
}));

let saving = false;
useGameStore.subscribe(() => {
  if (saving) return;
  saving = true;
  queueMicrotask(() => {
    const state = useGameStore.getState();
    let failed = false;
    try {
      if (state.phase === GAME_PHASES.LOBBY)
        sessionStorage.removeItem(hearingKey);
      else
        sessionStorage.setItem(
          hearingKey,
          JSON.stringify({
            ...Object.fromEntries(
              hearingFields.map((key) => [key, state[key]]),
            ),
            openaiModel: state.options.openai_model,
            allowFallback: state.options.allow_fallback,
          }),
        );
    } catch {
      failed = true;
    }
    if (state.saveFailed !== failed)
      useGameStore.setState({ saveFailed: failed });
    saving = false;
  });
});
