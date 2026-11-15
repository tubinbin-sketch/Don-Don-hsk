import React, { useId } from 'react';
import { PANDA_MOOD_LABEL, type PandaMood } from './pandaMood';

export type { PandaMood } from './pandaMood';

/* -------------------------------------------------------------------------- */
/* Các bộ phận đổi theo tâm trạng                                              */
/* -------------------------------------------------------------------------- */

/** Mắt mở, có đốm sáng và chớp mắt định kỳ tự nhiên — dùng cho trạng thái tỉnh táo. */
function OpenEyes() {
  return (
    <g className="panda-eyes-blink">
      <circle cx="79" cy="92" r="7" fill="#FFFFFF" />
      <circle cx="121" cy="92" r="7" fill="#FFFFFF" />
      <circle cx="80" cy="93" r="3.4" fill="#1B1B29" />
      <circle cx="122" cy="93" r="3.4" fill="#1B1B29" />
      <circle cx="77.6" cy="90" r="1.6" fill="#FFFFFF" />
      <circle cx="119.6" cy="90" r="1.6" fill="#FFFFFF" />
    </g>
  );
}

/** Mắt nhắm cong lên — nụ cười bằng mắt, dùng khi vui hoặc ăn mừng. */
function SmilingEyes() {
  return (
    <>
      <path
        d="M72 94c3-6 11-6 14 0"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M114 94c3-6 11-6 14 0"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  );
}

/** Mắt lim dim — dùng khi nghỉ ngơi. */
function SleepyEyes() {
  return (
    <>
      <path d="M72 93h14" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
      <path d="M114 93h14" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
    </>
  );
}

/** Miệng cười hình ω. */
function SmileMouth() {
  return (
    <path
      d="M90 116c1.5 6 8.5 6 10 0c1.5 6 8.5 6 10 0"
      fill="none"
      stroke="#2B2B38"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/** Miệng mở tròn — reo mừng hoặc ngáp. */
function OpenMouth({ wide = false }: { wide?: boolean }) {
  return (
    <ellipse
      cx="100"
      cy="120"
      rx={wide ? 9 : 7}
      ry={wide ? 8 : 6}
      fill="#8C3A48"
      stroke="#2B2B38"
      strokeWidth="2.5"
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Linh vật                                                                    */
/* -------------------------------------------------------------------------- */

export interface PandaMascotProps {
  /** Tâm trạng quyết định mắt, miệng, tay và đạo cụ. */
  mood?: PandaMood;
  className?: string;
  /** Ghi đè nhãn cho screen reader; mặc định lấy theo tâm trạng. */
  title?: string;
  /**
   * Bật chuyển động nhẹ (nhún, lắc, nảy). Luôn tự tắt khi người dùng bật
   * "giảm chuyển động" trong hệ điều hành — xem `.panda-anim` trong index.css.
   */
  animated?: boolean;
  /** Khi người dùng rê chuột hoặc bấm vào Đôn Đôn, gấu trúc giơ tay vẫy chào. */
  waving?: boolean;
}

/**
 * Linh vật Đôn Đôn: một SVG gốc duy nhất, đổi bộ phận theo tâm trạng.
 *
 * Đổi tâm trạng **không tải thêm byte nào** — không có ảnh bitmap, không có
 * sprite sheet, không request mạng. Nhờ vậy linh vật đổi biểu cảm liên tục
 * theo ngữ cảnh mà không đụng tới Core Web Vitals.
 */
export function PandaMascot({
  mood = 'studying',
  className,
  title,
  animated = false,
  waving = false,
}: PandaMascotProps) {
  // id phải duy nhất: nhiều linh vật cùng trang sẽ dùng chung gradient nếu không.
  const gradientId = `panda-cheek-${useId().replace(/:/g, '')}`;
  const label = title ?? PANDA_MOOD_LABEL[mood];

  const showBook = mood === 'studying' || mood === 'thinking';
  const showTrophy = mood === 'winning';
  const showBlanket = mood === 'resting';
  const showThoughtBubble = mood === 'thinking';
  const raiseArms = mood === 'cheering' || mood === 'winning';

  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label={label}
      data-mood={mood}
      className={`${animated ? 'panda-anim' : ''} ${className ?? ''}`.trim()}
    >
      <defs>
        <radialGradient id={gradientId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF9FB4" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#FF9FB4" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Confetti chỉ xuất hiện lúc chiến thắng */}
      {showTrophy && (
        <g className="panda-confetti">
          <rect x="34" y="26" width="7" height="11" rx="2" fill="#F97362" transform="rotate(-18 37 31)" />
          <rect x="158" y="34" width="7" height="11" rx="2" fill="#58C9A5" transform="rotate(22 161 39)" />
          <circle cx="24" cy="70" r="4.5" fill="#FBD46D" />
          <circle cx="176" cy="78" r="4" fill="#F9A8D4" />
          <rect x="166" y="104" width="6" height="10" rx="2" fill="#F97362" transform="rotate(-28 169 109)" />
        </g>
      )}

      {/* Tai */}
      <circle cx="62" cy="52" r="20" fill="#2B2B38" />
      <circle cx="138" cy="52" r="20" fill="#2B2B38" />
      <circle cx="62" cy="52" r="10" fill="#4A4A5C" />
      <circle cx="138" cy="52" r="10" fill="#4A4A5C" />

      {/* Thân */}
      <path d="M58 150c0-20 19-32 42-32s42 12 42 32v18H58z" fill="#2B2B38" />
      <ellipse cx="100" cy="155" rx="27" ry="19" fill="#FFFFFF" />

      {/* Chăn quấn khi nghỉ ngơi */}
      {showBlanket && (
        <g>
          <path d="M56 142c14-9 30-13 44-13s30 4 44 13v30H56z" fill="#DCE6F7" />
          <path d="M56 152h88" stroke="#C3D2EC" strokeWidth="3" />
          <path d="M70 142v30M100 140v32M130 142v30" stroke="#C3D2EC" strokeWidth="2.5" />
        </g>
      )}

      {/* Đầu */}
      <ellipse cx="100" cy="92" rx="52" ry="47" fill="#FFFFFF" />

      {/* Quầng mắt */}
      <ellipse cx="78" cy="92" rx="16" ry="19" fill="#2B2B38" transform="rotate(-12 78 92)" />
      <ellipse cx="122" cy="92" rx="16" ry="19" fill="#2B2B38" transform="rotate(12 122 92)" />

      {/* Mắt theo tâm trạng */}
      {mood === 'resting' ? (
        <SleepyEyes />
      ) : mood === 'happy' || mood === 'cheering' || mood === 'winning' || waving ? (
        <SmilingEyes />
      ) : (
        <OpenEyes />
      )}

      {/* Má hồng */}
      <circle cx="64" cy="111" r="11" fill={`url(#${gradientId})`} />
      <circle cx="136" cy="111" r="11" fill={`url(#${gradientId})`} />

      {/* Mũi */}
      <ellipse cx="100" cy="108" rx="7" ry="5" fill="#2B2B38" />
      <path d="M100 113v3" stroke="#2B2B38" strokeWidth="3" strokeLinecap="round" />

      {/* Miệng theo tâm trạng */}
      {mood === 'cheering' || mood === 'winning' ? (
        <OpenMouth />
      ) : mood === 'resting' ? (
        <OpenMouth wide />
      ) : (
        <SmileMouth />
      )}

      {/* Băng đô HSK */}
      <path
        d="M48 66c16-11 36-16 52-16s36 5 52 16l-5 13c-15-10-31-14-47-14s-32 4-47 14z"
        fill="#E0484F"
      />
      <path d="M152 66l16-7 2 13-13 7z" fill="#C73940" />
      <path d="M168 59l12 3-6 10-8-3z" fill="#E0484F" />
      <text
        x="100"
        y="68"
        textAnchor="middle"
        fontSize="13"
        fontWeight="800"
        fill="#FFFFFF"
        fontFamily="system-ui, sans-serif"
      >
        HSK
      </text>

      {/* Sách khi học hoặc suy nghĩ */}
      {showBook && (
        <g>
          <path d="M62 150h76v30H62z" fill="#F3F0FF" />
          <path d="M62 150h76l-6 30H68z" fill="#FFFFFF" />
          <path d="M58 146h84v8H58z" fill="#6D4DE6" />
          <path d="M100 150v30" stroke="#D9D2FB" strokeWidth="2" />
          <text x="100" y="172" textAnchor="middle" fontSize="14" fontWeight="700" fill="#6D4DE6">
            中文
          </text>
        </g>
      )}

      {/* Tay: giơ cao khi cổ vũ, vẫy chào khi tương tác, hoặc ôm đạo cụ */}
      {raiseArms ? (
        <>
          {/* Cúp vàng nằm gọn trong tay giơ lên, không đè lên băng đô */}
          {showTrophy && (
            <g>
              <path d="M22 44h26v10a13 13 0 0 1-26 0z" fill="#F5B82E" />
              <path d="M22 46h-7a7 7 0 0 0 7 7zM48 46h7a7 7 0 0 1-7 7z" fill="#F5B82E" />
              <rect x="31" y="66" width="8" height="10" fill="#DFA021" />
              <rect x="24" y="76" width="22" height="6" rx="2" fill="#DFA021" />
            </g>
          )}
          <ellipse cx="40" cy="104" rx="12" ry="22" fill="#2B2B38" transform="rotate(26 40 104)" />
          <g className="panda-wave-arm">
            <ellipse cx="160" cy="104" rx="12" ry="22" fill="#2B2B38" transform="rotate(-26 160 104)" />
            <ellipse cx="166" cy="86" rx="10" ry="9" fill="#2B2B38" />
            <circle cx="166" cy="86" r="4.5" fill="#FF9FB4" opacity="0.75" />
          </g>
          <ellipse cx="34" cy="86" rx="10" ry="9" fill="#2B2B38" />
        </>
      ) : waving ? (
        <>
          <ellipse cx="62" cy="152" rx="11" ry="9" fill="#2B2B38" transform="rotate(-18 62 152)" />
          <g className="panda-wave-arm">
            <ellipse cx="158" cy="112" rx="11" ry="20" fill="#2B2B38" transform="rotate(-32 158 112)" />
            <ellipse cx="167" cy="95" rx="9.5" ry="8.5" fill="#2B2B38" />
            <circle cx="167" cy="95" r="4.2" fill="#FF9FB4" opacity="0.8" />
          </g>
        </>
      ) : (
        <>
          <ellipse cx="62" cy="152" rx="11" ry="9" fill="#2B2B38" transform="rotate(-18 62 152)" />
          <g className="panda-wave-arm">
            <ellipse cx="138" cy="152" rx="11" ry="9" fill="#2B2B38" transform="rotate(18 138 152)" />
          </g>
        </>
      )}

      {/* Bong bóng suy nghĩ */}
      {showThoughtBubble && (
        <g className="panda-think">
          <circle cx="170" cy="36" r="16" fill="#FFFFFF" stroke="#D6D6E6" strokeWidth="2" />
          <circle cx="150" cy="58" r="5.5" fill="#FFFFFF" stroke="#D6D6E6" strokeWidth="2" />
          <text
            x="170"
            y="42"
            textAnchor="middle"
            fontSize="16"
            fontWeight="800"
            fill="#6D4DE6"
            fontFamily="system-ui, sans-serif"
          >
            ?
          </text>
        </g>
      )}

      {/* Hơi thở khi ngủ */}
      {showBlanket && (
        <g className="panda-sleep" fill="#B9C7E0">
          <circle cx="160" cy="84" r="4" />
          <circle cx="172" cy="72" r="3" />
          <circle cx="180" cy="62" r="2" />
        </g>
      )}
    </svg>
  );
}

export type WelcomeBannerPeriod = 'morning' | 'afternoon' | 'evening';

/**
 * Cảnh nền đa lớp (Layered Scenery) cho Welcome Banner:
 * - Bầu trời chuyển sắc theo khung giờ (Sáng: hồng cam bình minh pastel; Chiều: tím xanh trong trẻo; Tối: tím chàm lấp lánh sao)
 * - Đám mây trôi nhẹ (float animation)
 * - Đồi trúc nhiều lớp + khóm trúc đung đưa
 * - Mái đình cổ điển và hoa đào rơi nhẹ
 */
export function WelcomeBannerArt({
  className,
  period = 'afternoon',
}: {
  className?: string;
  period?: WelcomeBannerPeriod;
}) {
  const uid = useId().replace(/:/g, '');
  const skyGradId = `banner-sky-${uid}`;
  const sunGlowId = `banner-sun-${uid}`;

  const palette =
    period === 'morning'
      ? {
          skyTop: '#FFE4E6',
          skyMid: '#FEF3C7',
          skyBottom: '#EDE9FE',
          sunColor: '#FDBA74',
          hillFar: '#D8F3DC',
          hillMid: '#B7E4C7',
          hillNear: '#95D5B2',
          bambooStalk: '#52B788',
          bambooLeaf: '#40916C',
          cloudFill: '#FFFFFF',
          cloudOpacity: 0.82,
          pavilionRoof: '#6C5CE7',
          pavilionRoofDark: '#5243C2',
          pavilionWall: '#FFFBEB',
        }
      : period === 'evening'
        ? {
            skyTop: '#1E1B4B',
            skyMid: '#312E81',
            skyBottom: '#4C1D95',
            sunColor: '#FDE68A',
            hillFar: '#263859',
            hillMid: '#1F3A52',
            hillNear: '#172A3A',
            bambooStalk: '#2D6A4F',
            bambooLeaf: '#40916C',
            cloudFill: '#C4B5FD',
            cloudOpacity: 0.22,
            pavilionRoof: '#4338CA',
            pavilionRoofDark: '#312E81',
            pavilionWall: '#EDE9FE',
          }
        : {
            skyTop: '#D7E7FF',
            skyMid: '#E6E4FF',
            skyBottom: '#F3E8FF',
            sunColor: '#FDE047',
            hillFar: '#D8F3DC',
            hillMid: '#BCE4CC',
            hillNear: '#95D5B2',
            bambooStalk: '#52B788',
            bambooLeaf: '#2D6A4F',
            cloudFill: '#FFFFFF',
            cloudOpacity: 0.78,
            pavilionRoof: '#5468C8',
            pavilionRoofDark: '#4454AB',
            pavilionWall: '#F3F0FF',
          };

  return (
    <svg
      viewBox="0 0 1200 280"
      aria-hidden="true"
      data-period={period}
      className={className}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={skyGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.skyTop} />
          <stop offset="52%" stopColor={palette.skyMid} />
          <stop offset="100%" stopColor={palette.skyBottom} />
        </linearGradient>
        <radialGradient id={sunGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={palette.sunColor} stopOpacity="0.65" />
          <stop offset="100%" stopColor={palette.sunColor} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Lớp 1: Bầu trời chuyển sắc theo khung giờ */}
      <rect width="1200" height="280" fill={`url(#${skyGradId})`} />

      {/* Mặt trời buổi sáng/chiều hoặc Trăng sao buổi tối */}
      {period === 'evening' ? (
        <g>
          {/* Sao lấp lánh */}
          {[
            { cx: 180, cy: 38, r: 2.2, dur: '2.8s', delay: '0s' },
            { cx: 340, cy: 26, r: 1.8, dur: '3.5s', delay: '0.6s' },
            { cx: 520, cy: 48, r: 2.5, dur: '3.1s', delay: '1.1s' },
            { cx: 690, cy: 30, r: 2.0, dur: '2.6s', delay: '0.3s' },
            { cx: 830, cy: 52, r: 2.4, dur: '3.8s', delay: '0.9s' },
            { cx: 940, cy: 28, r: 1.9, dur: '2.9s', delay: '1.4s' },
            { cx: 1120, cy: 44, r: 2.3, dur: '3.4s', delay: '0.4s' },
          ].map((s, idx) => (
            <circle
              key={idx}
              cx={s.cx}
              cy={s.cy}
              r={s.r}
              fill="#FEF08A"
              className="banner-star-twinkle"
              style={
                {
                  '--star-dur': s.dur,
                  '--star-delay': s.delay,
                } as React.CSSProperties
              }
            />
          ))}
          {/* Mặt trăng lưỡi liềm tỏa hào quang */}
          <circle cx="880" cy="58" r="46" fill={`url(#${sunGlowId})`} />
          <path
            d="M890 36a22 22 0 1 0 18 36 18 18 0 1 1-18-36z"
            fill="#FDE68A"
          />
        </g>
      ) : (
        <g>
          <circle
            cx={period === 'morning' ? 860 : 900}
            cy={period === 'morning' ? 76 : 56}
            r="68"
            fill={`url(#${sunGlowId})`}
            className="ambient-sun-pulse"
          />
          <circle
            cx={period === 'morning' ? 860 : 900}
            cy={period === 'morning' ? 76 : 56}
            r="24"
            fill={palette.sunColor}
            opacity="0.75"
          />
        </g>
      )}

      {/* Lớp 2: Đám mây trôi nhẹ đa tầng */}
      <g fill={palette.cloudFill} opacity={palette.cloudOpacity} className="banner-cloud-slow">
        <ellipse cx="560" cy="52" rx="46" ry="17" />
        <ellipse cx="596" cy="46" rx="34" ry="14" />
        <ellipse cx="528" cy="56" rx="26" ry="12" />
      </g>
      <g fill={palette.cloudFill} opacity={palette.cloudOpacity * 0.9} className="banner-cloud-fast">
        <ellipse cx="990" cy="42" rx="50" ry="18" />
        <ellipse cx="1032" cy="48" rx="34" ry="14" />
        <ellipse cx="750" cy="74" rx="36" ry="12" />
        <ellipse cx="778" cy="70" rx="24" ry="10" />
      </g>

      {/* Lớp 3: Đồi trúc nhiều lớp (Far, Mid, Near) */}
      <path
        d="M0 198c190-42 380-36 590-4s380 28 610-16v102H0z"
        fill={palette.hillFar}
        opacity="0.85"
      />
      <path
        d="M0 218c180-32 360-28 540 4s360 32 660-6v64H0z"
        fill={palette.hillMid}
      />

      {/* Mái đình cổ điển trên đồi */}
      <g transform="translate(1012 94) scale(1.08)">
        <path d="M-56 18h112l-15-17H-41z" fill={palette.pavilionRoof} />
        <path d="M-62 20h124l-11 9H-51z" fill={palette.pavilionRoofDark} />
        <rect x="-36" y="29" width="72" height="46" fill={palette.pavilionWall} />
        <rect
          x="-19"
          y="47"
          width="38"
          height="28"
          fill={period === 'evening' ? '#FBBF24' : '#CFC5F7'}
          opacity={period === 'evening' ? 0.85 : 1}
        />
        <path d="M-42 75h84v7h-84z" fill={palette.pavilionRoof} />
      </g>

      {/* Lớp đồi gần nhất */}
      <path
        d="M0 244c210-24 420-24 630 0s360 24 570 0v36H0z"
        fill={palette.hillNear}
      />

      {/* Lớp 4: Khóm trúc đung đưa nhẹ bên sườn đồi */}
      <g className="banner-bamboo-sway" opacity={period === 'evening' ? 0.65 : 0.85}>
        <path d="M652 260V152" stroke={palette.bambooStalk} strokeWidth="5" strokeLinecap="round" />
        <path d="M668 264V168" stroke={palette.bambooStalk} strokeWidth="4" strokeLinecap="round" />
        <path d="M648 182h8M648 212h8M665 196h6M665 224h6" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.6" />
        <path d="M652 166c-12-6-20-2-24 4 8 4 16 2 24-4z" fill={palette.bambooLeaf} />
        <path d="M652 192c12-6 20-2 24 4-8 4-16 2-24-4z" fill={palette.bambooLeaf} />
        <path d="M668 178c11-5 18-1 22 4-7 3-15 2-22-4z" fill={palette.bambooLeaf} />
      </g>

      <g className="banner-bamboo-sway" opacity={period === 'evening' ? 0.7 : 0.9}>
        <path d="M1134 264V138" stroke={palette.bambooStalk} strokeWidth="5.5" strokeLinecap="round" />
        <path d="M1152 268V158" stroke={palette.bambooStalk} strokeWidth="4" strokeLinecap="round" />
        <path d="M1130 168h8M1130 202h8M1149 186h6" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.6" />
        <path d="M1134 150c-14-6-22-2-26 5 9 4 18 2 26-5z" fill={palette.bambooLeaf} />
        <path d="M1134 178c-12-5-19-1-23 5 8 3 15 1 23-5z" fill={palette.bambooLeaf} />
        <path d="M1152 168c12-5 19-1 23 5-8 3-15 1-23-5z" fill={palette.bambooLeaf} />
      </g>

      {/* Lớp 5: Cây hoa đào & cánh hoa đào rơi nhẹ */}
      <g transform="translate(792 148) scale(0.82)">
        <path d="M0 74V22" stroke="#9A7458" strokeWidth="8" strokeLinecap="round" />
        <path d="M0 42l-19-14M0 34l19-16" stroke="#9A7458" strokeWidth="6" strokeLinecap="round" />
        <g fill="#F9BDD3">
          <circle cx="-26" cy="18" r="17" />
          <circle cx="5" cy="4" r="20" />
          <circle cx="28" cy="20" r="15" />
          <circle cx="-7" cy="28" r="14" />
        </g>
        <g fill="#FFDCE9">
          <circle cx="-19" cy="11" r="7" />
          <circle cx="12" cy="2" r="6" />
        </g>
      </g>

      {/* Cánh hoa đào rơi nhẹ (Falling sakura petals) */}
      {[
        { cx: 690, cy: 78, rx: 5.5, ry: 3.2, dur: '6.5s', delay: '0s' },
        { cx: 748, cy: 112, rx: 4.8, ry: 2.8, dur: '7.4s', delay: '1.2s' },
        { cx: 835, cy: 66, rx: 5.2, ry: 3.0, dur: '6.8s', delay: '2.1s' },
        { cx: 892, cy: 118, rx: 4.5, ry: 2.6, dur: '8.0s', delay: '0.7s' },
        { cx: 960, cy: 84, rx: 5.0, ry: 2.9, dur: '7.1s', delay: '1.7s' },
        { cx: 1068, cy: 102, rx: 4.4, ry: 2.5, dur: '7.6s', delay: '2.8s' },
      ].map((p, idx) => (
        <ellipse
          key={idx}
          cx={p.cx}
          cy={p.cy}
          rx={p.rx}
          ry={p.ry}
          fill="#F9A8D4"
          className="banner-petal"
          style={
            {
              '--petal-dur': p.dur,
              '--petal-delay': p.delay,
            } as React.CSSProperties
          }
        />
      ))}
    </svg>
  );
}

