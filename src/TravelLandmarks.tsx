/**
 * High-detail flat-vector architectural & cultural landmark icons
 * designed in a unified cel-shaded style (#18181B outlines, authentic colors).
 * Seattle uses the custom-generated retina Space Needle cutout (/travel/icons/seattle.png).
 */

export function TravelLandmarkIcon({ id, size = 34 }: { id: string; size?: number }) {
  if (id === 'seattle') {
    // Aspect ratio of seattle.png is 59x160 (~0.369)
    const h = size * 1.18
    const w = h * (59 / 160)
    return (
      <image
        href="/travel/icons/seattle.png"
        x={-w / 2}
        y={-h - 1}
        width={w}
        height={h}
        preserveAspectRatio="xMidYMax meet"
      />
    )
  }

  const content = (() => {
    switch (id) {
      case 'oregon':
        // Snow-capped Mount Hood + two lush Pacific Northwest Douglas fir pines
        return (
          <g stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            {/* Mount Hood body */}
            <path d="M12 86 L46 20 Q50 13 54 20 L88 86 Z" fill="#64748B" />
            {/* Mountain shaded right slope */}
            <path d="M50 16 L88 86 L55 86 L47 46 Z" fill="#475569" stroke="none" />
            {/* Snow cap */}
            <path
              d="M34 43 L46 20 Q50 13 54 20 L66 43 L59 38 L53 45 L47 38 L41 44 Z"
              fill="#F8FAFC"
            />
            {/* Snow cap cool blue shadow */}
            <path d="M50 16 L66 43 L59 38 L53 45 L50 38 Z" fill="#CBD5E1" stroke="none" />
            {/* Re-stroke mountain outline cleanly */}
            <path d="M12 86 L46 20 Q50 13 54 20 L88 86 Z" fill="none" />

            {/* Left Douglas fir */}
            <rect x="25" y="79" width="6" height="9" rx="1" fill="#78350F" />
            <path d="M28 42 L15 62 L21 62 L12 75 L19 75 L11 84 L45 84 L37 75 L44 75 L35 62 L41 62 Z" fill="#15803D" />
            <path d="M28 42 L41 62 L35 62 L44 75 L37 75 L45 84 L28 84 Z" fill="#166534" stroke="none" />
            <path d="M28 42 L15 62 L21 62 L12 75 L19 75 L11 84 L45 84 L37 75 L44 75 L35 62 L41 62 Z" fill="none" />

            {/* Right Douglas fir */}
            <rect x="69" y="80" width="5.5" height="8" rx="1" fill="#78350F" />
            <path d="M72 48 L60 66 L66 66 L58 77 L64 77 L57 85 L87 85 L80 77 L86 77 L78 66 L84 66 Z" fill="#16A34A" />
            <path d="M72 48 L84 66 L78 66 L86 77 L80 77 L87 85 L72 85 Z" fill="#15803D" stroke="none" />
            <path d="M72 48 L60 66 L66 66 L58 77 L64 77 L57 85 L87 85 L80 77 L86 77 L78 66 L84 66 Z" fill="none" />
          </g>
        )

      case 'california':
        // Golden Gate Bridge in iconic International Orange-Red (#D14124)
        return (
          <g stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            {/* Vertical suspender cables */}
            <g stroke="#991B1B" strokeWidth="1.4">
              <line x1="15" y1="61" x2="15" y2="70" />
              <line x1="21" y1="54" x2="21" y2="70" />
              <line x1="36" y1="45" x2="36" y2="70" />
              <line x1="43" y1="56" x2="43" y2="70" />
              <line x1="50" y1="60" x2="50" y2="70" />
              <line x1="57" y1="56" x2="57" y2="70" />
              <line x1="64" y1="45" x2="64" y2="70" />
              <line x1="79" y1="54" x2="79" y2="70" />
              <line x1="85" y1="61" x2="85" y2="70" />
            </g>

            {/* Sweeping main suspension cables */}
            <path
              d="M6 67 Q18 58 29 24 Q50 72 71 24 Q82 58 94 67"
              fill="none"
              stroke="#18181B"
              strokeWidth="4.6"
            />
            <path
              d="M6 67 Q18 58 29 24 Q50 72 71 24 Q82 58 94 67"
              fill="none"
              stroke="#EA580C"
              strokeWidth="2.2"
            />

            {/* Left Art Deco Tower */}
            <path d="M23 86 L25 22 L33 22 L35 86 Z" fill="#D14124" />
            <rect x="26.5" y="28" width="5" height="9" fill="#0A1F38" />
            <rect x="26.2" y="42" width="5.6" height="10" fill="#0A1F38" />
            <rect x="26" y="57" width="6" height="10" fill="#0A1F38" />
            <rect x="24" y="21" width="10" height="4" rx="1" fill="#EA580C" />
            <rect x="21" y="81" width="16" height="6" rx="1" fill="#991B1B" />

            {/* Right Art Deco Tower */}
            <path d="M65 86 L67 22 L75 22 L77 86 Z" fill="#D14124" />
            <rect x="68.5" y="28" width="5" height="9" fill="#0A1F38" />
            <rect x="68.2" y="42" width="5.6" height="10" fill="#0A1F38" />
            <rect x="68" y="57" width="6" height="10" fill="#0A1F38" />
            <rect x="66" y="21" width="10" height="4" rx="1" fill="#EA580C" />
            <rect x="63" y="81" width="16" height="6" rx="1" fill="#991B1B" />

            {/* Horizontal roadway deck */}
            <rect x="5" y="68" width="90" height="6.5" rx="1.5" fill="#DC2626" />
            <line x1="8" y1="71.2" x2="92" y2="71.2" stroke="#FCA5A5" strokeWidth="1.2" />
          </g>
        )

      case 'florida':
        // Lush tropical Palm Tree with curved segmented trunk, coconuts & vibrant fronds
        return (
          <g stroke="#18181B" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            {/* Curved trunk */}
            <path d="M40 88 C38 66 44 48 53 33 L59 35 C52 50 48 66 51 88 Z" fill="#B45309" />
            <path d="M46 88 C45 66 49 49 56 34 L59 35 C52 50 48 66 51 88 Z" fill="#92400E" stroke="none" />
            <path d="M40 88 C38 66 44 48 53 33 L59 35 C52 50 48 66 51 88 Z" fill="none" />
            {/* Trunk rings */}
            <path d="M41 78 L50 77 M42 68 L50 67 M44 58 L52 58 M47 48 L55 49" stroke="#78350F" strokeWidth="1.6" />

            {/* Back fronds */}
            <path d="M55 34 C44 16 26 12 14 22 C26 22 38 27 52 36 Z" fill="#15803D" />
            <path d="M56 34 C66 15 80 14 90 25 C78 23 68 27 57 36 Z" fill="#15803D" />

            {/* Front vibrant fronds */}
            <path d="M55 34 C38 26 20 34 11 48 C24 41 39 38 54 37 Z" fill="#22C55E" />
            <path d="M56 34 C72 28 85 37 91 52 C79 44 68 39 56 37 Z" fill="#22C55E" />
            <path d="M55 33 C48 16 55 8 68 10 C60 17 58 25 57 34 Z" fill="#4ADE80" />
            <path d="M54 35 C42 42 35 52 34 62 C42 54 49 46 56 38 Z" fill="#16A34A" />
            <path d="M57 35 C67 43 72 53 72 63 C65 54 60 46 55 38 Z" fill="#16A34A" />

            {/* Coconuts */}
            <circle cx="51" cy="39" r="4.5" fill="#78350F" />
            <circle cx="58" cy="40" r="4.5" fill="#92400E" />
            <circle cx="54.5" cy="36" r="4.2" fill="#78350F" />
          </g>
        )

      case 'nyc':
        // Statue of Liberty in oxidized copper mint-green (#5FB39A) with golden torch
        return (
          <g stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            {/* Golden flame & torch */}
            <path d="M32 10 C28 16 29 22 33 23 C37 22 38 16 35 12 C34 14 33 12 32 10 Z" fill="#F59E0B" />
            <path d="M32.5 15 C31 18 31.5 21 33 21.5 C34.5 21 35 18 33.5 15 Z" fill="#FEF08A" stroke="none" />
            <path d="M27 23 L39 23 L36.5 29 L29.5 29 Z" fill="#D97706" />
            {/* Raised right arm */}
            <path d="M31 29 L36 29 L43 49 L36 52 Z" fill="#5FB39A" />

            {/* Crown spikes */}
            <path d="M50 26 L44 17 M53 25 L51 14 M57 25 L59 14 M60 26 L66 17 M47 28 L39 23 M63 28 L71 23" stroke="#5FB39A" strokeWidth="3.8" />
            <path d="M50 26 L44 17 M53 25 L51 14 M57 25 L59 14 M60 26 L66 17 M47 28 L39 23 M63 28 L71 23" stroke="#18181B" strokeWidth="1.6" />

            {/* Head & crown band */}
            <circle cx="55" cy="34" r="8.5" fill="#76C7AE" />
            <path d="M46.5 31 Q55 25 63.5 31" fill="#4B9B84" />

            {/* Draped robe body */}
            <path d="M43 44 L67 44 L73 88 L37 88 Z" fill="#5FB39A" />
            {/* Cel-shaded robe folds */}
            <path d="M55 44 L67 44 L73 88 L56 88 Z" fill="#46967E" stroke="none" />
            <path d="M43 44 L67 44 L73 88 L37 88 Z" fill="none" />
            <path d="M45 45 L62 66 M44 57 L59 77 M49 46 L46 86 M61 52 L64 86" stroke="#2D6A58" strokeWidth="1.6" />

            {/* Tablet held on right side */}
            <path d="M62 50 L74 52 L71 71 L59 69 Z" fill="#8CD4BD" />
            <line x1="64" y1="56" x2="70" y2="57" stroke="#2D6A58" strokeWidth="1.4" />
            <line x1="63" y1="61" x2="69" y2="62" stroke="#2D6A58" strokeWidth="1.4" />

            {/* Pedestal base */}
            <rect x="33" y="84" width="44" height="6" rx="1.5" fill="#94A3B8" />
          </g>
        )

      case 'hawaii':
        // Vibrant tropical 5-petal Hawaiian Hibiscus flower with golden stamen & leaves
        return (
          <g stroke="#18181B" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            {/* Two lush green tropical leaves behind */}
            <path d="M45 64 C22 68 10 56 12 40 C26 42 38 50 48 60 Z" fill="#16A34A" />
            <path d="M56 64 C76 72 88 64 90 48 C76 48 64 54 54 62 Z" fill="#15803D" />

            {/* 5 overlapping coral-pink / magenta hibiscus petals */}
            <path d="M50 52 C34 38 30 14 50 12 C70 14 66 38 50 52 Z" fill="#F43F5E" />
            <path d="M50 52 C64 34 86 30 88 50 C86 68 64 64 50 52 Z" fill="#FB7185" />
            <path d="M50 52 C68 62 74 84 58 88 C42 90 44 68 50 52 Z" fill="#E11D48" />
            <path d="M50 52 C40 70 22 86 16 70 C12 54 32 52 50 52 Z" fill="#FB7185" />
            <path d="M50 52 C30 50 12 36 22 22 C32 10 46 32 50 52 Z" fill="#F43F5E" />

            {/* Deep magenta flower throat */}
            <circle cx="50" cy="52" r="10" fill="#9F1239" stroke="none" />

            {/* Golden-yellow stamen extending out */}
            <path d="M50 52 Q58 40 66 30" fill="none" stroke="#FDE047" strokeWidth="3.6" />
            <path d="M50 52 Q58 40 66 30" fill="none" stroke="#18181B" strokeWidth="1.2" />
            <circle cx="67" cy="29" r="4" fill="#FACC15" />
            <circle cx="62" cy="34" r="2.6" fill="#FEF08A" />
            <circle cx="66" cy="35" r="2.6" fill="#FDE047" />
          </g>
        )

      case 'south-korea':
        // South Korea waving flag on pole (white field, red/blue Taegeuk, 4 black trigrams)
        return (
          <g stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            {/* Flagpole */}
            <line x1="20" y1="16" x2="20" y2="90" stroke="#94A3B8" strokeWidth="4" />
            <line x1="20" y1="16" x2="20" y2="90" stroke="#18181B" strokeWidth="1.6" />
            <circle cx="20" cy="14" r="3.5" fill="#E2E8F0" />

            {/* Waving white flag cloth */}
            <path
              d="M22 20 Q42 14 58 20 Q74 26 90 19 L90 62 Q74 69 58 63 Q42 57 22 63 Z"
              fill="#FFFFFF"
            />
            {/* Red & blue Taegeuk center */}
            <g transform="translate(56 41) rotate(-18)" stroke="none">
              <circle cx="0" cy="0" r="11.5" fill="#0047A0" />
              <path d="M-11.5 0 A11.5 11.5 0 0 1 11.5 0 A5.75 5.75 0 0 1 0 0 A5.75 5.75 0 0 0 -11.5 0 Z" fill="#CD2E3A" />
              <circle cx="-5.75" cy="0" r="5.75" fill="#CD2E3A" />
              <circle cx="5.75" cy="0" r="5.75" fill="#0047A0" />
            </g>
            {/* 4 corner trigrams */}
            <g stroke="#18181B" strokeWidth="2" strokeLinecap="butt">
              {/* Top-left (Geon: 3 solid) */}
              <g transform="translate(35 28) rotate(-35)">
                <line x1="-5" y1="-3" x2="5" y2="-3" />
                <line x1="-5" y1="0" x2="5" y2="0" />
                <line x1="-5" y1="3" x2="5" y2="3" />
              </g>
              {/* Bottom-right (Gon: 3 broken) */}
              <g transform="translate(77 54) rotate(-35)">
                <line x1="-5" y1="-3" x2="-1" y2="-3" /><line x1="1" y1="-3" x2="5" y2="-3" />
                <line x1="-5" y1="0" x2="-1" y2="0" /><line x1="1" y1="0" x2="5" y2="0" />
                <line x1="-5" y1="3" x2="-1" y2="3" /><line x1="1" y1="3" x2="5" y2="3" />
              </g>
              {/* Top-right (Gam) */}
              <g transform="translate(77 29) rotate(35)">
                <line x1="-5" y1="-3" x2="-1" y2="-3" /><line x1="1" y1="-3" x2="5" y2="-3" />
                <line x1="-5" y1="0" x2="5" y2="0" />
                <line x1="-5" y1="3" x2="-1" y2="3" /><line x1="1" y1="3" x2="5" y2="3" />
              </g>
              {/* Bottom-left (Ri) */}
              <g transform="translate(35 53) rotate(35)">
                <line x1="-5" y1="-3" x2="5" y2="-3" />
                <line x1="-5" y1="0" x2="-1" y2="0" /><line x1="1" y1="0" x2="5" y2="0" />
                <line x1="-5" y1="3" x2="5" y2="3" />
              </g>
            </g>
            {/* Subtle wave shade + clean outer border */}
            <path d="M58 20 Q74 26 90 19 L90 62 Q74 69 58 63 Z" fill="rgba(15, 23, 42, 0.08)" stroke="none" />
            <path d="M22 20 Q42 14 58 20 Q74 26 90 19 L90 62 Q74 69 58 63 Q42 57 22 63 Z" fill="none" />
          </g>
        )

      case 'vietnam':
        // Vietnam waving flag on pole (crimson red field + golden 5-point star)
        return (
          <g stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="20" y1="16" x2="20" y2="90" stroke="#94A3B8" strokeWidth="4" />
            <line x1="20" y1="16" x2="20" y2="90" stroke="#18181B" strokeWidth="1.6" />
            <circle cx="20" cy="14" r="3.5" fill="#E2E8F0" />

            <path
              d="M22 20 Q42 14 58 20 Q74 26 90 19 L90 62 Q74 69 58 63 Q42 57 22 63 Z"
              fill="#DA251D"
            />
            <path d="M58 20 Q74 26 90 19 L90 62 Q74 69 58 63 Z" fill="rgba(0, 0, 0, 0.12)" stroke="none" />
            {/* 5-point golden star */}
            <polygon
              points="56,26 59.5,36.5 70.5,36.5 61.5,43 65,53.5 56,47 47,53.5 50.5,43 41.5,36.5 52.5,36.5"
              fill="#FFCD00"
              stroke="none"
            />
            <path d="M22 20 Q42 14 58 20 Q74 26 90 19 L90 62 Q74 69 58 63 Q42 57 22 63 Z" fill="none" />
          </g>
        )

      case 'pakistan':
        // Pakistan waving flag on pole (white hoist band, deep emerald green field, white crescent & star)
        return (
          <g stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="20" y1="16" x2="20" y2="90" stroke="#94A3B8" strokeWidth="4" />
            <line x1="20" y1="16" x2="20" y2="90" stroke="#18181B" strokeWidth="1.6" />
            <circle cx="20" cy="14" r="3.5" fill="#E2E8F0" />

            {/* Deep green field */}
            <path
              d="M22 20 Q42 14 58 20 Q74 26 90 19 L90 62 Q74 69 58 63 Q42 57 22 63 Z"
              fill="#015C28"
            />
            {/* Left white hoist stripe */}
            <path d="M22 20 Q30 17.5 39 17.5 L39 60.5 Q30 60.5 22 63 Z" fill="#FFFFFF" stroke="none" />
            <path d="M58 20 Q74 26 90 19 L90 62 Q74 69 58 63 Z" fill="rgba(0, 0, 0, 0.14)" stroke="none" />

            {/* White crescent & 5-point star */}
            <path
              d="M66 30 A12.5 12.5 0 1 0 74 49.5 A10 10 0 1 1 66 30 Z"
              fill="#FFFFFF"
              stroke="none"
            />
            <polygon
              points="71,32 72.5,36 76.8,36 73.3,38.5 74.6,42.5 71,40 67.4,42.5 68.7,38.5 65.2,36 69.5,36"
              fill="#FFFFFF"
              stroke="none"
            />
            <path d="M22 20 Q42 14 58 20 Q74 26 90 19 L90 62 Q74 69 58 63 Q42 57 22 63 Z" fill="none" />
          </g>
        )

      case 'turkey':
        // Turkey waving flag on pole (crimson red field + white crescent & 5-point star)
        return (
          <g stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="20" y1="16" x2="20" y2="90" stroke="#94A3B8" strokeWidth="4" />
            <line x1="20" y1="16" x2="20" y2="90" stroke="#18181B" strokeWidth="1.6" />
            <circle cx="20" cy="14" r="3.5" fill="#E2E8F0" />

            <path
              d="M22 20 Q42 14 58 20 Q74 26 90 19 L90 62 Q74 69 58 63 Q42 57 22 63 Z"
              fill="#E30A17"
            />
            <path d="M58 20 Q74 26 90 19 L90 62 Q74 69 58 63 Z" fill="rgba(0, 0, 0, 0.12)" stroke="none" />

            {/* White crescent & 5-point star */}
            <path
              d="M55 31 A12 12 0 1 0 55 51 A9.6 9.6 0 1 1 55 31 Z"
              fill="#FFFFFF"
              stroke="none"
            />
            <polygon
              points="64,35 65.8,39.5 70.6,39.5 66.7,42.3 68.2,46.8 64,44 59.8,46.8 61.3,42.3 57.4,39.5 62.2,39.5"
              fill="#FFFFFF"
              stroke="none"
            />
            <path d="M22 20 Q42 14 58 20 Q74 26 90 19 L90 62 Q74 69 58 63 Q42 57 22 63 Z" fill="none" />
          </g>
        )

      default:
        return <circle cx="50" cy="50" r="24" fill="#F8FAFC" stroke="#18181B" strokeWidth="3" />
    }
  })()

  const isFlag =
    id === 'south-korea' || id === 'vietnam' || id === 'pakistan' || id === 'turkey'

  return (
    <svg
      x={isFlag ? -size * 0.2 : -size / 2}
      y={isFlag ? -size * 0.9 : -size - 1}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="globe-pin-art"
      aria-hidden="true"
    >
      {content}
    </svg>
  )
}
