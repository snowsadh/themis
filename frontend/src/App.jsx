import { useEffect } from "react";
import { useGameStore, GAME_PHASES } from "./store/gameStore";
import Lobby from "./components/Lobby/Lobby";
import Courtroom from "./components/Courtroom/Courtroom";
import Verdict from "./components/Verdict/Verdict";

export default function App() {
  const phase = useGameStore((state) => state.phase);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase]);

  if (phase === GAME_PHASES.COURTROOM) return <Courtroom />;
  if (phase === GAME_PHASES.VERDICT) return <Verdict />;
  return <Lobby />;
}
