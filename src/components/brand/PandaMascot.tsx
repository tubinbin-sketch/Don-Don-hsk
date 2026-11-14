import React from 'react';

/**
 * Linh vật Đôn Đôn: gấu trúc đội băng đô "HSK", ôm quyển sách chữ 中文.
 *
 * Vẽ hoàn toàn bằng SVG gốc (không dùng ảnh bitmap) nên co giãn mọi kích cỡ,
 * nhẹ hơn ảnh vài trăm KB, và đổi màu theo chủ đề được.
 */
export function PandaMascot({
  className,
  title = 'Linh vật Đôn Đôn',
}: {
  className?: string;
  title?: string;
}) {
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={title} className={className}>
      <defs>
        <radialGradient id="panda-cheek" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF9FB4" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#FF9FB4" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Tai */}
      <circle cx="62" cy="52" r="20" fill="#2B2B38" />
      <circle cx="138" cy="52" r="20" fill="#2B2B38" />
      <circle cx="62" cy="52" r="10" fill="#4A4A5C" />
      <circle cx="138" cy="52" r="10" fill="#4A4A5C" />

      {/* Thân */}
      <path d="M58 150c0-20 19-32 42-32s42 12 42 32v18H58z" fill="#2B2B38" />
      <ellipse cx="100" cy="155" rx="27" ry="19" fill="#FFFFFF" />

      {/* Đầu */}
      <ellipse cx="100" cy="92" rx="52" ry="47" fill="#FFFFFF" />

      {/* Quầng mắt */}
      <ellipse cx="78" cy="92" rx="16" ry="19" fill="#2B2B38" transform="rotate(-12 78 92)" />
      <ellipse cx="122" cy="92" rx="16" ry="19" fill="#2B2B38" transform="rotate(12 122 92)" />

      {/* Mắt cười */}
      <path d="M71 92c3-5 11-5 14 0" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
      <path d="M115 92c3-5 11-5 14 0" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />

      {/* Má hồng */}
      <circle cx="66" cy="110" r="10" fill="url(#panda-cheek)" />
      <circle cx="134" cy="110" r="10" fill="url(#panda-cheek)" />

      {/* Mũi và miệng */}
      <ellipse cx="100" cy="108" rx="7" ry="5" fill="#2B2B38" />
      {/* Miệng cười hình ω: hai cung võng xuống rồi vểnh lên */}
      <path
        d="M100 113v3"
        fill="none"
        stroke="#2B2B38"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M90 116c1.5 6 8.5 6 10 0c1.5 6 8.5 6 10 0"
        fill="none"
        stroke="#2B2B38"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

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

      {/* Sách */}
      <path d="M62 150h76v30H62z" fill="#F3F0FF" />
      <path d="M62 150h76l-6 30H68z" fill="#FFFFFF" />
      <path d="M58 146h84v8H58z" fill="#6D4DE6" />
      <path d="M100 150v30" stroke="#D9D2FB" strokeWidth="2" />
      <text x="100" y="172" textAnchor="middle" fontSize="14" fontWeight="700" fill="#6D4DE6">
        中文
      </text>

      {/* Chân trước ôm sách */}
      <ellipse cx="62" cy="152" rx="11" ry="9" fill="#2B2B38" transform="rotate(-18 62 152)" />
      <ellipse cx="138" cy="152" rx="11" ry="9" fill="#2B2B38" transform="rotate(18 138 152)" />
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

      {/* Mây — tránh vùng chữ bên trái */}
      <g fill="#FFFFFF" opacity="0.7">
        <ellipse cx="620" cy="52" rx="42" ry="17" />
        <ellipse cx="652" cy="46" rx="30" ry="14" />
        <ellipse cx="1010" cy="40" rx="48" ry="19" />
        <ellipse cx="1050" cy="46" rx="32" ry="14" />
      </g>

      {/* Mái đình ở xa, góc phải */}
      <g transform="translate(1012 92) scale(1.1)">
        <path d="M-56 18h112l-15-17H-41z" fill="#5468C8" />
        <path d="M-62 20h124l-11 9H-51z" fill="#4454AB" />
        <rect x="-36" y="29" width="72" height="46" fill="#F3F0FF" />
        <rect x="-19" y="47" width="38" height="28" fill="#CFC5F7" />
        <path d="M-42 75h84v7h-84z" fill="#5468C8" />
      </g>

      {/* Đồi thoải */}
      <path d="M0 214c180-34 360-34 540 0s360 34 660 0v66H0z" fill="#D4EEDE" />
      <path d="M0 244c210-24 420-24 630 0s360 24 570 0v36H0z" fill="#BCE4CC" />

      {/* Cây hoa đào nhỏ, nằm sau khu vực giữa */}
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

      {/* Cánh hoa bay rải rác, không đè lên chữ */}
      <g fill="#F9BDD3" opacity="0.85">
        <circle cx="700" cy="96" r="5" />
        <circle cx="880" cy="70" r="4" />
        <circle cx="742" cy="178" r="4" />
        <circle cx="952" cy="150" r="3.5" />
      </g>
    </svg>
  );
}
