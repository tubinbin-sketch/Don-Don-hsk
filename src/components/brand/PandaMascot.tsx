import React, { useId } from 'react';
import { PANDA_MOOD_LABEL, type PandaMood } from './pandaMood';

export type { PandaMood } from './pandaMood';

/* -------------------------------------------------------------------------- */
/* Các bộ phận đổi theo tâm trạng                                              */
/* -------------------------------------------------------------------------- */

/** Mắt mở, có đốm sáng — dùng cho trạng thái tỉnh táo. */
function OpenEyes() {
  return (
    <>
      <circle cx="79" cy="92" r="7" fill="#FFFFFF" />
      <circle cx="121" cy="92" r="7" fill="#FFFFFF" />
      <circle cx="80" cy="93" r="3.4" fill="#1B1B29" />
      <circle cx="122" cy="93" r="3.4" fill="#1B1B29" />
      <circle cx="77.6" cy="90" r="1.6" fill="#FFFFFF" />
      <circle cx="119.6" cy="90" r="1.6" fill="#FFFFFF" />
    </>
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
      ) : mood === 'happy' || mood === 'cheering' || mood === 'winning' ? (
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

      {/* Tay: giơ cao khi cổ vũ, ôm đạo cụ khi còn lại */}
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
          <ellipse cx="160" cy="104" rx="12" ry="22" fill="#2B2B38" transform="rotate(-26 160 104)" />
          <ellipse cx="34" cy="86" rx="10" ry="9" fill="#2B2B38" />
          <ellipse cx="166" cy="86" rx="10" ry="9" fill="#2B2B38" />
        </>
      ) : (
        <>
          <ellipse cx="62" cy="152" rx="11" ry="9" fill="#2B2B38" transform="rotate(-18 62 152)" />
          <ellipse cx="138" cy="152" rx="11" ry="9" fill="#2B2B38" transform="rotate(18 138 152)" />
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

/**
 * Nền trang trí cho banner chào mừng: bầu trời, mái đình và hoa đào.
 * Chỉ để trang trí nên ẩn với screen reader.
 */
export function WelcomeBannerArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1200 280"
      aria-hidden="true"
      className={className}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="banner-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D7E7FF" />
          <stop offset="100%" stopColor="#EFEBFE" />
        </linearGradient>
      </defs>
      <rect width="1200" height="280" fill="url(#banner-sky)" />

      <g fill="#FFFFFF" opacity="0.7">
        <ellipse cx="620" cy="52" rx="42" ry="17" />
        <ellipse cx="652" cy="46" rx="30" ry="14" />
        <ellipse cx="1010" cy="40" rx="48" ry="19" />
        <ellipse cx="1050" cy="46" rx="32" ry="14" />
      </g>

      <g transform="translate(1012 92) scale(1.1)">
        <path d="M-56 18h112l-15-17H-41z" fill="#5468C8" />
        <path d="M-62 20h124l-11 9H-51z" fill="#4454AB" />
        <rect x="-36" y="29" width="72" height="46" fill="#F3F0FF" />
        <rect x="-19" y="47" width="38" height="28" fill="#CFC5F7" />
        <path d="M-42 75h84v7h-84z" fill="#5468C8" />
      </g>

      <path d="M0 214c180-34 360-34 540 0s360 34 660 0v66H0z" fill="#D4EEDE" />
      <path d="M0 244c210-24 420-24 630 0s360 24 570 0v36H0z" fill="#BCE4CC" />

      <g transform="translate(792 150) scale(0.78)">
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

      <g fill="#F9BDD3" opacity="0.85">
        <circle cx="700" cy="96" r="5" />
        <circle cx="880" cy="70" r="4" />
        <circle cx="742" cy="178" r="4" />
        <circle cx="952" cy="150" r="3.5" />
      </g>
    </svg>
  );
}
