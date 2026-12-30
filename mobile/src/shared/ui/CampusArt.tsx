import Svg, { Circle, Defs, G, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';

interface CampusArtProps {
  width?: number | string;
  height?: number | string;
  aspectRatio?: number;
  preserveAspectRatio?: string;
}

const STARS = [3, 20, 50, 155, 180, 275, 350, 381, 397];
const PILLARS = [330, 344, 358, 372, 386];

function Palm({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${scale})`} fill="#0E306C">
      <Path d="M0 0q-1-30 3-61h2Q3-20 4 0Z" />
      <Path d="M4-60q-12-4-20 10 0-13 15-14-10-4-21 1 8-11 24-3-4-10-13-11 12-3 15 9 4-12 17-12-9 4-13 14 11-9 22-3-13 0-20 6 13-1 17 10-10-8-18-7 7 3 7 15-5-10-12-15Z" />
    </G>
  );
}

/** Campus panorama artwork ported from StudentPortal-Direct. */
export function CampusArt({ width = '100%', height, aspectRatio = 400 / 232, preserveAspectRatio = 'xMidYMax slice' }: CampusArtProps) {
  return (
    <Svg pointerEvents="none" width={width} height={height} viewBox="0 0 400 232" preserveAspectRatio={preserveAspectRatio} style={height === undefined ? { aspectRatio } : undefined}>
      <Defs>
        <LinearGradient id="campusSky" x1="0" y1="0" x2="0.12" y2="1">
          <Stop offset="0" stopColor="#12265E" />
          <Stop offset="0.47" stopColor="#275BD1" />
          <Stop offset="0.89" stopColor="#66C5FB" />
        </LinearGradient>
        <LinearGradient id="campusWall" x1="0" y1="0" x2="0.1" y2="1">
          <Stop offset="0" stopColor="#E5FAFF" />
          <Stop offset="1" stopColor="#70A8E7" />
        </LinearGradient>
        <LinearGradient id="campusEdge" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#2468CD" />
          <Stop offset="1" stopColor="#0F326F" />
        </LinearGradient>
        <Pattern id="campusWindows" width="13" height="17" patternUnits="userSpaceOnUse">
          <Rect width="13" height="17" fill="#B5DEFF" />
          <Path d="M0 1h10v12H0z" fill="#2052AE" />
          <Path d="M1 1v11m5-11v11" stroke="#5486D9" strokeWidth="1.5" />
          <Path d="M0 14h13" stroke="#FFFFFF" />
        </Pattern>
      </Defs>
      <Path fill="url(#campusSky)" d="M0 0h400v232H0z" />
      <Circle cx="299" cy="98" r="70" fill="#CFF9FF" opacity="0.09" />
      <Circle cx="299" cy="98" r="54" fill="#CFF9FF" opacity="0.13" />
      <Circle cx="299" cy="98" r="41" fill="#FFF2C2" />
      <G stroke="#FFFFFF" fill="none" opacity="0.78" strokeLinecap="round">
        <Path d="M16 92h125m-82-8h38m239 10h55m-70-7h36M149 39h81M179 33h31" opacity="0.45" />
        <Path d="M198 73q6 0 9 4 3-6 8-7m-38-8q5 0 7 4 3-5 7-6m29-6q5 0 7 3 2-4 6-5" strokeWidth="2" />
      </G>
      {STARS.map((x, i) => (
        <Circle key={x} cx={x} cy={12 + ((i * 31) % 60)} r="1" fill="#CDFAFF" />
      ))}
      <Path fill="#4188DB" d="M0 162q70-46 112-20t62 0q76-44 141-6l85-25v115H0z" />
      <Path fill="#1A459A" d="M0 150l116-11 125 12 90-18 69 3v96H0z" />
      <Path fill="url(#campusWall)" d="M-2 136l119-28v94H-2z" />
      <Path fill="url(#campusWindows)" d="M-2 142l110-23v77H-2z" />
      <Path fill="#3471C2" d="M109 108l66 17v78h-66z" />
      <Path fill="url(#campusWall)" d="M178 142l146-34v95H178z" />
      <Path fill="url(#campusWindows)" d="M190 146l129-29v80H190z" />
      <Path fill="url(#campusEdge)" d="M324 108l76 28v74h-76z" />
      {PILLARS.map((x, i) => (
        <Path key={x} d={`M${x} ${114 + i * 5}v87`} stroke="#92BBFF" strokeWidth="2" />
      ))}
      <Path fill="url(#campusWall)" fillRule="evenodd" d="M87 91l62-15 62 15v115H87zm28 101h68v-45a34 34 0 0 0-68 0Z" />
      <Path fill="url(#campusEdge)" d="M211 91l35 16v96h-35z" />
      <Path fill="none" stroke="#EBF9FF" strokeWidth="3" d="M87 90l62-15 63 15m-113 109v-52a50 50 0 0 1 100 0v52" />
      <Path fill="none" stroke="#4F8FDB" strokeWidth="3" d="M107 192v-45a42 42 0 0 1 84 0v45" />
      <Path d="M148 76V46" stroke="#FFFFFF" strokeWidth="2" />
      <Path fill="#8DF3E2" d="M149 46h23l-7 6 7 6h-23z" />
      <Path fill="#153875" d="M0 189q20-16 52-5 15-8 41 8h89q43-16 63-5 26-14 38-3 60-18 117-1v49H0z" />
      <Palm x={28} y={200} scale={1.13} />
      <Palm x={65} y={197} scale={0.76} />
      <Palm x={357} y={203} scale={1.34} />
      <Palm x={313} y={204} scale={0.85} />
      <Path fill="#0A2558" d="M0 202q91 1 165-1 145-5 235-1v32H0z" />
      <Path fill="#416FC1" d="M115 192h68l68 40H18z" />
      <Path d="M102 198h91M87 205h118M63 215h158m-181 9h198" stroke="#A7D7FF" strokeWidth="2" />
    </Svg>
  );
}
