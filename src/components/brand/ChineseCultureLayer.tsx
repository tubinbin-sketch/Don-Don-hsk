import React, { useId } from 'react';

/**
 * Lớp trang trí văn hoá Trung Hoa cho banner: núi thuỷ mặc, mây tường vân trôi,
 * đèn lồng đung đưa và cánh hoa mai rơi. Thuần SVG + CSS, chỉ để trang trí
 * (aria-hidden). Chuyển động tắt khi người dùng bật prefers-reduced-motion.
 */
const PETALS = [
  { left: '8%', delay: '0s', dur: '11s', size: 9 },
  { left: '22%', delay: '3.5s', dur: '13s', size: 7 },
  { left: '41%', delay: '6s', dur: '12s', size: 8 },
  { left: '58%', delay: '1.5s', dur: '14s', size: 6 },
  { left: '73%', delay: '8s', dur: '12.5s', size: 9 },
  { left: '88%', delay: '4.5s', dur: '15s', size: 7 },
];

function Lantern({ x, delay, scale = 1 }: { x: string; delay: string; scale?: number }) {
  return (
    <div
      className="cc-lantern absolute top-0"
      style={{ left: x, animationDelay: delay, transform: `scale(${scale})` }}
    >
      <svg width="34" height="74" viewBox="0 0 34 74">
        <line x1="17" y1="0" x2="17" y2="14" stroke="#7a1f1f" strokeWidth="1.2" />
        <rect x="11" y="13" width="12" height="4" rx="1" fill="#c99a2e" />
        <ellipse cx="17" cy="33" rx="15" ry="16" fill="#d62f2f" />
        <path d="M17 17 Q9 33 17 49 M17 17 Q25 33 17 49" stroke="#a51d1d" strokeWidth="1" fill="none" />
        <ellipse cx="13" cy="28" rx="4" ry="6" fill="#ff7a5c" opacity="0.45" />
        <rect x="11" y="48" width="12" height="4" rx="1" fill="#c99a2e" />
        <path d="M14 52 L13 70 M17 52 L17 72 M20 52 L21 70" stroke="#e0b440" strokeWidth="1.2" />
      </svg>
    </div>
  );
}

export function ChineseCultureLayer({ evening = false }: { evening?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const inkId = `cc-ink-${uid}`;
  const ink = evening ? '#ffffff' : '#1f3b3a';

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Núi thuỷ mặc xa – gần */}
      <svg className="absolute bottom-0 left-0 h-[55%] w-full" viewBox="0 0 800 200" preserveAspectRatio="none">
        <defs>
          <linearGradient id={inkId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={ink} stopOpacity="0.16" />
            <stop offset="1" stopColor={ink} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d="M0 200 L0 120 Q80 60 160 110 T330 90 Q420 40 500 100 T680 80 Q750 60 800 95 L800 200 Z" fill={`url(#${inkId})`} />
        <path d="M0 200 L0 160 Q120 110 240 150 T470 140 Q600 105 800 150 L800 200 Z" fill={ink} opacity="0.07" />
      </svg>

      {/* Mây tường vân trôi chậm */}
      {[{ top: '14%', delay: '0s', dur: '48s' }, { top: '42%', delay: '-20s', dur: '64s' }].map((c, i) => (
        <svg
          key={i}
          className="cc-cloud absolute"
          style={{ top: c.top, animationDelay: c.delay, animationDuration: c.dur }}
          width="120"
          height="40"
          viewBox="0 0 120 40"
        >
          <path
            d="M10 30 Q10 16 26 18 Q30 6 46 10 Q56 0 70 10 Q86 6 90 20 Q108 18 110 30 Z M40 24 q6 -8 12 0 M70 22 q6 -8 12 0"
            fill={evening ? '#ffffff' : '#ffffff'}
            fillOpacity={evening ? 0.12 : 0.55}
            stroke={evening ? '#ffe6a8' : '#c99a2e'}
            strokeOpacity="0.35"
            strokeWidth="1.2"
          />
        </svg>
      ))}

      {/* Đèn lồng – chỉ hiện từ tablet trở lên để không đè nội dung trên điện thoại */}
      <div className="absolute inset-y-0 right-0 hidden w-1/3 sm:block">
        <Lantern x="18%" delay="0s" scale={0.85} />
        <Lantern x="52%" delay="-1.2s" />
        <Lantern x="82%" delay="-2.1s" scale={0.75} />
      </div>

      {/* Cánh hoa mai rơi */}
      {PETALS.map((p, i) => (
        <span
          key={i}
          className="cc-petal absolute -top-4 rounded-[60%_0_60%_0]"
          style={{
            left: p.left,
            width: p.size,
            height: p.size,
            animationDelay: p.delay,
            animationDuration: p.dur,
            background: evening ? '#ffb7c5' : '#f48fa8',
          }}
        />
      ))}
    </div>
  );
}
