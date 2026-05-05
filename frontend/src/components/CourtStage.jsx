export default function CourtStage({ active, floor }) {
  return (
    <div className="court-stage" data-active={active}>
      <svg
        className="panorama"
        viewBox="0 0 960 305"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="wood"
            x2=".9"
            y2="1"
            gradientUnits="objectBoundingBox"
          >
            <stop stopColor="#fc716e" />
            <stop offset=".48" stopColor="#ea5069" />
            <stop offset="1" stopColor="#a43067" />
          </linearGradient>
          <pattern
            id="panels"
            width="68"
            height="165"
            patternUnits="userSpaceOnUse"
          >
            <rect
              x="3"
              y="5"
              width="61"
              height="144"
              rx="1"
              fill="none"
              stroke="#9a5fa7"
              opacity=".62"
            />
            <path d="M1 0v165" stroke="#4e2869" strokeWidth="2" />
          </pattern>
          <pattern
            id="raster"
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1" cy="1" r=".8" fill="#eae5ff" opacity=".5" />
          </pattern>
          <g
            id="scaleMark"
            fill="none"
            stroke="currentColor"
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeWidth="2.4"
          >
            <path d="M0-18v35m-9 2H9M-19-9l19-4 19 4M-17-8l-7 14h14zm34 0L10 6h14z" />
            <path d="M-24 6q7 9 14 0m20 0q7 9 14 0" />
          </g>
          <g id="glassWindow">
            <path
              d="M0 155V8Q35-32 70 8v147Z"
              fill="#39e9ed"
              stroke="#39234d"
              strokeWidth="6"
            />
            <path
              d="M3 105 67 15v26L3 129zm0 31 64-87v7l-64 86z"
              fill="#adfff0"
            />
            <path d="M0 157v-27l15-13 9 6 25-27 21 13v48Z" fill="#16bbb8" />
            <path
              d="M35-6v162M0 54h70M0 112h70"
              fill="none"
              stroke="#3f2851"
              strokeWidth="4"
            />
          </g>
          <g id="sconce">
            <path d="M0 11v11H7" fill="none" stroke="#311e45" strokeWidth="4" />
            <path d="M-8 10-6-1Q0-7 6-1l2 11Z" fill="#ffe2af" />
            <path d="M-8 10H8" stroke="#ea9c8c" strokeWidth="3" />
          </g>
          <g id="books">
            <rect width="27" height="4" fill="#291d44" />
            <rect x="3" y="-4" width="26" height="4" fill="#ff9bae" />
            <rect x="1" y="-7" width="25" height="3" fill="#fcf3da" />
            <rect x="3" y="-9" width="24" height="2" fill="#39648a" />
          </g>
          <g id="micStand">
            <path
              d="M0 0h18m-8-1v-13q0-6-11-9"
              fill="none"
              stroke="#30203e"
              strokeWidth="2.4"
            />
            <path
              d="m-5-26 7 3"
              stroke="#271832"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </g>
        </defs>
        <rect width="960" height="305" fill="#73428f" />
        <path d="M0 0h213v222H0zm747 0h213v222H747z" fill="#865294" />
        <path d="M0 0h960v180H0z" fill="url(#panels)" />
        <path d="M0 0h72L18 186H0z" fill="#504175" />
        <use
          href="#glassWindow"
          transform="translate(28 -9) scale(1.48 1.35)"
        />
        <use
          href="#glassWindow"
          transform="translate(838 -9) scale(1.48 1.35)"
        />
        <g fill="#f66a77" stroke="#5c305d" strokeWidth="3">
          <path d="M153 0h26l17 190h-33z" />
          <path d="M781 0h26l-10 190h-33z" />
        </g>
        <g fill="#ce3b6a">
          <path d="M157 0h9l20 187h-12z" />
          <path d="M789 0h11l-13 187h-10z" />
        </g>
        <path d="M308 0h344l-9 153H317z" fill="#553475" />
        <path
          d="M324 0h312l-8 143H332z"
          fill="#72428e"
          stroke="#a760a1"
          strokeWidth="2"
        />
        <path d="M339 0v137m285-137v137" stroke="#995896" />
        <path d="m183 0 151 148H227L160 0z" fill="#ab77b4" opacity=".26" />
        <path d="m643 0 59 118h24L694 0z" fill="url(#raster)" opacity=".48" />
        <use href="#sconce" transform="translate(262 49)" />
        <use href="#sconce" transform="translate(698 49)" />
        <circle
          cx="480"
          cy="41"
          r="30"
          fill="#593375"
          stroke="#ef7f87"
          strokeWidth="3"
        />
        <circle cx="480" cy="41" r="24" fill="none" stroke="#ae668c" />
        <use
          href="#scaleMark"
          transform="translate(480 41) scale(.83)"
          color="#fc9890"
        />
        <path d="M0 162h960v79H0z" fill="#48294f" />
        <path d="M0 171h960v52H0z" fill="url(#panels)" />
        <path d="M0 162h960v7H0z" fill="#ba5a87" />
        <path d="M0 228h960v77H0z" fill="#886386" />
        <path d="M237 305 405 220h150l168 85z" fill="#b87c94" />
        <path
          d="M193 305 381 225m381 80-188-80M320 305l109-80m209 80-108-80M0 257h960m-960 30h960"
          stroke="#603e64"
          fill="none"
          opacity=".75"
        />
        <path
          d="M399 140V97q0-22 21-22h121q20 0 20 22v43"
          fill="#422643"
          stroke="#e27581"
          strokeWidth="6"
        />
        <image href="/art/judge.svg" x="424" y="65" width="112" height="108" />
        <path
          d="M283 151h394l-17 82H299z"
          fill="url(#wood)"
          stroke="#542349"
          strokeWidth="3"
        />
        <path
          d="M279 147h402v9H279z"
          fill="#ff9186"
          stroke="#64314f"
          strokeWidth="2"
        />
        <g fill="none" stroke="#ab3f68" strokeWidth="3">
          <path d="M307 166h94v54h-91zm108 0h130v54H415zm146 0h94l-3 54h-91z" />
        </g>
        <use
          href="#scaleMark"
          transform="translate(480 193) scale(.8)"
          color="#612c58"
        />
        <use href="#books" transform="translate(332 143) scale(1.25)" />
        <use href="#books" transform="translate(582 143)" />
        <path d="m448 146 46-3 17 2-47 3z" fill="#fff1d7" />
        <path d="M303 232h354l20 8H283z" fill="#a54d75" />
        <path d="M283 240h394v7H283z" fill="#814365" />
        <image
          href="/art/petitioner.svg"
          x="88"
          y="79"
          width="191"
          height="197"
        />
        <image
          href="/art/respondent.svg"
          x="678"
          y="78"
          width="190"
          height="200"
        />
        <path
          d="m-12 236 293-19 74 14-289 29z"
          fill="#ff9285"
          stroke="#68294d"
          strokeWidth="3"
        />
        <path
          d="m66 260 289-29-7 74H65z"
          fill="url(#wood)"
          stroke="#70294f"
          strokeWidth="3"
        />
        <path d="m-12 237 78 23v45H0z" fill="#973d69" />
        <path
          d="m90 269 234-24-3 48-231 23z"
          fill="none"
          stroke="#c04270"
          strokeWidth="3"
        />
        <path
          d="m972 236-292-19-74 14 288 29z"
          fill="#ff9186"
          stroke="#68294d"
          strokeWidth="3"
        />
        <path
          d="m894 260-288-29 7 74h282z"
          fill="url(#wood)"
          stroke="#70294f"
          strokeWidth="3"
        />
        <path d="m972 237-78 23v45h66z" fill="#973d69" />
        <path
          d="m871 269-234-24 3 48 231 23z"
          fill="none"
          stroke="#c04270"
          strokeWidth="3"
        />
        <use href="#micStand" transform="translate(274 220)" />
        <use href="#micStand" transform="translate(679 219) scale(-1 1)" />
        <path d="m124 234 56-6 28 5-55 8z" fill="#fff3dc" stroke="#ab728c" />
        <path d="m755 225 48 4 17 7-53-5z" fill="#ffeedc" />
        <path
          className="petLight"
          d="m73 260 280-28"
          stroke="#78fff3"
          strokeWidth="5"
        />
        <path
          className="oppLight"
          d="m608 232 285 28"
          stroke="#ff97c7"
          strokeWidth="5"
        />
      </svg>
      {floor && (
        <span className="floor-status" role="status">
          {floor}
        </span>
      )}
    </div>
  );
}
