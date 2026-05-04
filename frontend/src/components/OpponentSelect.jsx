import { OPPONENT_NAMES, sharedCounselProvider } from "../utils/opponent";

export default function OpponentSelect({
  connection,
  provider,
  character,
  onChange,
  customName,
  onNameChange,
  locked = false,
}) {
  const characters = Object.entries(OPPONENT_NAMES).filter(
    ([id]) => !locked || id === character,
  );
  const names = characters.map(([id, name]) => (
    <option key={id} value={id}>
      {name}
    </option>
  ));
  return (
    <>
      <label>
        Opposing counsel
        <select
          aria-label="Opposing counsel"
          value={provider === "openai" ? character : provider}
          onChange={({ target: { value } }) => {
            if (value in OPPONENT_NAMES) onChange("openai", value);
            else onChange(value, character);
          }}
        >
          {names}
          <option value="personal">BYOK setup</option>
          {(provider === "configured" ||
            sharedCounselProvider(connection) === "configured") && (
            <option value="configured">Server counsel</option>
          )}
        </select>
      </label>
      {provider === "personal" && (
        <label>
          Speaker’s name
          <input
            maxLength={30}
            value={customName}
            placeholder="Opposing counsel"
            onChange={(event) => onNameChange(event.target.value)}
          />
        </label>
      )}
      {provider === "personal" && (
        <label>
          Counsel voice
          <select
            value={character}
            onChange={(event) => onChange("personal", event.target.value)}
          >
            <option value="phoenix">Male voice</option>
            <option value="maya">Female voice</option>
          </select>
        </label>
      )}
    </>
  );
}
