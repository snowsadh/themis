import { useCallback, useEffect, useRef, useState } from "react";
import { GAME_PHASES, useGameStore } from "../store/gameStore";
import { caseFile } from "../data/library";
import { api } from "../utils/api";

function historyFor(entries) {
  return entries.map((entry) => ({
    role: entry.type[0].toUpperCase() + entry.type.slice(1),
    argument: entry.text,
    speaker: entry.speaker || null,
    interrupt: !!entry.interrupt,
  }));
}

function judgeHistory(transcript, side) {
  const opposingSide = side === "petitioner" ? "respondent" : "petitioner";
  const opponent = transcript.findLast((entry) => entry.type === opposingSide);
  const last = transcript.at(-1);
  return historyFor([...new Set([opponent, last].filter(Boolean))]);
}

export function useJudge() {
  const [isProcessing, setIsProcessing] = useState(false);
  const busy = useRef(false);
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const cancelRequest = useCallback(() => {
    controller.current?.abort();
    const state = useGameStore.getState();
    state.setError(
      "Request withdrawn. Your draft is unchanged. Submit again when you’re ready.",
    );
    setIsProcessing(false);
  }, []);
  const processArgument = useCallback(async (text, side, isBot = false) => {
    if (busy.current) return false;
    const initial = useGameStore.getState();
    if (
      initial.phase !== GAME_PHASES.COURTROOM ||
      initial.pendingRuling ||
      side !== initial.currentSpeaker
    )
      return false;
    if (!isBot && !text.trim()) return false;
    busy.current = true;
    setIsProcessing(true);
    const abort = new AbortController();
    controller.current = abort;
    const signal = abort.signal;
    const active = () =>
      !signal.aborted &&
      useGameStore.getState().sessionId === initial.sessionId;
    try {
      initial.setError("");
      let turnText = text;
      if (isBot) {
        if (!initial.pendingBot) {
          const reply = await api(
            "/counsel",
            {
              role: side === "petitioner" ? "Petitioner" : "Respondent",
              speaker_name: initial[side + "Name"],
              selectedCase: {
                ...initial.selectedCase,
                facts: caseFile(initial.selectedCase).brief,
              },
              history: historyFor(initial.transcript.slice(-60)),
              options: initial.options,
              provider: initial.counselProvider,
            },
            signal,
          );
          if (active())
            useGameStore.setState({
              pendingBot: { side, text: reply.text, delivery: reply.delivery },
            });
          return true;
        }
        turnText = initial.pendingBot.text;
      }
      const { response } = await api(
        "/argue",
        {
          role: side === "petitioner" ? "Petitioner" : "Respondent",
          text: turnText,
          history: judgeHistory(initial.transcript, side),
          selectedCase: initial.selectedCase,
          options: initial.options,
        },
        signal,
      );
      if (!active()) return false;
      if (
        !response?.delta_scores ||
        typeof response.judge_response !== "string"
      )
        throw new Error(
          "The bench returned an incomplete ruling. Please retry; no score has been recorded.",
        );
      useGameStore.getState().acceptRuling(side, turnText, isBot, response);
      return true;
    } catch (error) {
      if (active()) {
        const state = useGameStore.getState();
        state.setError(error.message);
      }
      return false;
    } finally {
      busy.current = false;
      if (active()) setIsProcessing(false);
    }
  }, []);
  return { processArgument, isProcessing, cancelRequest };
}
