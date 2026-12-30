/** An original, compact campus panorama shared by the welcome and overview screens. */
export function Campus() {
  return (
    <svg viewBox="0 0 400 232" className="campus" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0.12" y2="1">
          <stop stopColor="#12265e" />
          <stop offset=".47" stopColor="#275bd1" />
          <stop offset=".89" stopColor="#66c5fb" />
        </linearGradient>
        <linearGradient id="wall" x2="0.1" y2="1">
          <stop stopColor="#e5faff" />
          <stop offset="1" stopColor="#70a8e7" />
        </linearGradient>
        <linearGradient id="edge" x2="0" y2="1">
          <stop stopColor="#2468cd" />
          <stop offset="1" stopColor="#0f326f" />
        </linearGradient>
        <pattern id="windows" width="13" height="17" patternUnits="userSpaceOnUse">
          <rect width="13" height="17" fill="#b5deff" />
          <path d="M0 1h10v12H0z" fill="#2052ae" />
          <path d="M1 1v11m5-11v11" stroke="#5486d9" strokeWidth="1.5" />
          <path d="M0 14h13" stroke="white" />
        </pattern>
        <g id="palm" fill="#0e306c">
          <path d="M0 0q-1-30 3-61h2Q3-20 4 0Z" />
          <path d="M4-60q-12-4-20 10 0-13 15-14-10-4-21 1 8-11 24-3-4-10-13-11 12-3 15 9 4-12 17-12-9 4-13 14 11-9 22-3-13 0-20 6 13-1 17 10-10-8-18-7 7 3 7 15-5-10-12-15Z" />
        </g>
      </defs>
      <path fill="url(#sky)" d="M0 0h400v232H0z" />
      <circle cx="299" cy="98" r="70" fill="#cff9ff" opacity=".09" />
      <circle cx="299" cy="98" r="54" fill="#cff9ff" opacity=".13" />
      <circle cx="299" cy="98" r="41" fill="#fff2c2" />
      <g stroke="#fff" fill="none" opacity=".78" strokeLinecap="round">
        <path d="M16 92h125m-82-8h38m239 10h55m-70-7h36M149 39h81M179 33h31" opacity=".45" />
        <path d="M198 73q6 0 9 4 3-6 8-7m-38-8q5 0 7 4 3-5 7-6m29-6q5 0 7 3 2-4 6-5" strokeWidth="2" />
      </g>
      {[3, 20, 50, 155, 180, 275, 350, 381, 397].map((x, i) => (
        <circle key={x} cx={x} cy={12 + ((i * 31) % 60)} r="1" fill="#cdfaff" />
      ))}
      <path fill="#4188db" d="M0 162q70-46 112-20t62 0q76-44 141-6l85-25v115H0z" />
      <path fill="#1a459a" d="M0 150l116-11 125 12 90-18 69 3v96H0z" />
      <path fill="url(#wall)" d="M-2 136l119-28v94H-2z" />
      <path fill="url(#windows)" d="M-2 142l110-23v77H-2z" />
      <path fill="#3471c2" d="M109 108l66 17v78h-66z" />
      <path fill="url(#wall)" d="M178 142l146-34v95H178z" />
      <path fill="url(#windows)" d="M190 146l129-29v80H190z" />
      <path fill="url(#edge)" d="M324 108l76 28v74h-76z" />
      {[330, 344, 358, 372, 386].map((x, i) => (
        <path key={x} d={'M' + x + ' ' + (114 + i * 5) + 'v87'} stroke="#92bbff" strokeWidth="2" />
      ))}
      <path
        fill="url(#wall)"
        fillRule="evenodd"
        d="M87 91l62-15 62 15v115H87zm28 101h68v-45a34 34 0 0 0-68 0Z"
      />
      <path fill="url(#edge)" d="M211 91l35 16v96h-35z" />
      <path
        fill="none"
        stroke="#ebf9ff"
        strokeWidth="3"
        d="M87 90l62-15 63 15m-113 109v-52a50 50 0 0 1 100 0v52"
      />
      <path fill="none" stroke="#4f8fdb" strokeWidth="3" d="M107 192v-45a42 42 0 0 1 84 0v45" />
      <path d="M148 76V46" stroke="#fff" strokeWidth="2" />
      <path fill="#8df3e2" d="M149 46h23l-7 6 7 6h-23z" />
      <path fill="#153875" d="M0 189q20-16 52-5 15-8 41 8h89q43-16 63-5 26-14 38-3 60-18 117-1v49H0z" />
      <use href="#palm" transform="translate(28 200) scale(1.13)" />
      <use href="#palm" transform="translate(65 197) scale(.76)" />
      <use href="#palm" transform="translate(357 203) scale(1.34)" />
      <use href="#palm" transform="translate(313 204) scale(.85)" />
      <path fill="#0a2558" d="M0 202q91 1 165-1 145-5 235-1v32H0z" />
      <path fill="#416fc1" d="M115 192h68l68 40H18z" />
      <path d="M102 198h91M87 205h118M63 215h158m-181 9h198" stroke="#a7d7ff" strokeWidth="2" />
    </svg>
  );
}
