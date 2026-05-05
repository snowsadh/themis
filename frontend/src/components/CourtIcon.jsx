const drawings = {
  brief: (
    <>
      <path d="M3 7V4h6l2 3h9v3M2 10h20l-3 10H4z" />
      <path d="M7 14h7" />
    </>
  ),
  record: (
    <>
      <path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM4 17h15M8 3v14" />
      <path d="M11 7h5m-5 3h4" />
    </>
  ),
  microphone: (
    <>
      <rect x="9" y="2.5" width="6" height="12" rx="3" />
      <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v3m-4 0h8" />
    </>
  ),
  stop: <rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor" />,
  pause: <path d="M8 5v14m8-14v14" strokeWidth="3" />,
};

export default function CourtIcon({ name }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {drawings[name]}
    </svg>
  );
}
