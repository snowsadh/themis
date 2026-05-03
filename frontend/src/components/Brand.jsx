export default function Brand({ subtitle = false }) {
  return (
    <>
      <img className="logo-mark" src="/themis.svg" alt="" />
      <span className="brand-type">
        <span className="sr-only">Themis</span>
        <span className="brand-name" aria-hidden="true">
          TH<svg className="brand-e" viewBox="0 0 80 100" focusable="false">
            <path fill="currentColor" d="M14 0h58v7.5H22v85h51v7.5H14Z" />
            <rect x="33" y="46" width="34" height="7.5" fill="#ae2361" />
          </svg>MIS
        </span>
        {subtitle && <span className="logo-subtitle">MOOT COURT SIM</span>}
      </span>
    </>
  );
}
