"use client";

import { useId } from "react";
import { motion, useReducedMotion } from "motion/react";

export type TracerState =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "success"
  | "alert"
  | "error";

type TracerMascotProps = {
  state?: TracerState;
  size?: number;
  className?: string;
};

const labels: Record<TracerState, string> = {
  idle: "Tracer, listo para explorar",
  listening: "Tracer está escuchando",
  thinking: "Tracer está analizando los datos",
  speaking: "Tracer está respondiendo",
  success: "Tracer encontró un resultado",
  alert: "Tracer encontró una anomalía",
  error: "Tracer no pudo completar la consulta",
};

/** Original vector mascot. No external images, APIs, or assets required. */
export default function TracerMascot({
  state = "idle",
  size = 200,
  className = "",
}: TracerMascotProps) {
  const id = useId().replace(/:/g, "");
  const reduced = useReducedMotion();
  const thinking = state === "thinking";
  const speaking = state === "speaking";
  const success = state === "success";
  const alert = state === "alert";
  const error = state === "error";

  const bodyAnimation = reduced
    ? { y: 0, rotate: 0 }
    : success
      ? { y: [0, -10, 0, -3, 0], rotate: [0, -4, 0, 2, 0] }
      : alert
        ? { y: [0, -4, 0], rotate: [0, -5, 5, 0] }
        : error
          ? { y: 0, rotate: -6 }
          : state === "listening"
            ? { y: -2, rotate: -4 }
            : { y: [0, -3, 0], rotate: 0 };

  const lensAnimation = reduced
    ? { x: 0, y: 0, rotate: 0 }
    : thinking
      ? { x: [0, -28, -45, -17, 0], y: [0, -6, -3, -8, 0], rotate: [0, -9, 7, -6, 0] }
      : success
        ? { x: 0, y: [0, -13, 0], rotate: [0, -18, 0] }
        : alert
          ? { x: 0, y: -5, rotate: [0, -7, 7, 0] }
          : state === "listening"
            ? { x: -8, y: -4, rotate: -8 }
            : { x: 0, y: 0, rotate: 0 };

  const mouth = error
    ? "M73 91 Q82 84 91 91"
    : alert
      ? "M77 92 Q82 83 87 92"
      : "M73 88 Q82 96 91 88";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 170"
      width={size}
      height={Math.round(size * 0.85)}
      className={className}
      role="img"
      aria-label={labels[state]}
    >
      <title>{labels[state]}</title>
      <defs>
        <radialGradient id={`${id}-body`} cx="32%" cy="22%" r="85%">
          <stop stopColor="#E1D7FF" />
          <stop offset=".65" stopColor="#BEA9F3" />
          <stop offset="1" stopColor="#A48ADF" />
        </radialGradient>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#FFFFFF" stopOpacity=".48" />
          <stop offset="1" stopColor="#DDD2FF" stopOpacity=".38" />
        </linearGradient>
      </defs>

      <motion.ellipse
        cx="87"
        cy="152"
        rx="48"
        ry="7"
        fill="#CFC1EF"
        opacity=".55"
        animate={reduced ? { scaleX: 1 } : { scaleX: [1, .94, 1] }}
        transition={{ duration: 2.8, repeat: reduced ? 0 : Infinity, ease: "easeInOut" }}
        style={{ transformOrigin: "87px 152px" }}
      />

      <motion.g
        animate={bodyAnimation}
        transition={{
          duration: success || alert ? .65 : error || state === "listening" ? .35 : 2.8,
          ease: "easeInOut",
          repeat: !reduced && (state === "idle" || thinking || speaking) ? Infinity : 0,
        }}
        style={{ transformOrigin: "84px 78px" }}
      >
        {/* Body and left arm */}
        <path d="M34 97 Q17 109 30 117" fill="none" stroke="#A48ADF" strokeWidth="11" strokeLinecap="round" />
        <circle cx="84" cy="78" r="59" fill={`url(#${id}-body)`} stroke="#9B86D6" strokeWidth="1.5" />
        <ellipse cx="62" cy="41" rx="21" ry="10" fill="#FFFFFF" opacity=".32" transform="rotate(-27 62 41)" />
        <ellipse cx="53" cy="84" rx="8" ry="4" fill="#E1A6D9" opacity=".65" />
        <ellipse cx="112" cy="84" rx="8" ry="4" fill="#E1A6D9" opacity=".65" />

        {/* Independent eyes: blink without moving the body */}
        {[65, 99].map((cx) => (
          <motion.ellipse
            key={cx}
            cx={cx}
            cy="70"
            rx={alert ? 7 : 6}
            ry="10"
            fill="#302442"
            animate={reduced ? { scaleY: 1 } : { scaleY: [1, 1, .12, 1, 1] }}
            transition={{ duration: 4.5, times: [0, .83, .86, .89, 1], repeat: reduced ? 0 : Infinity }}
            style={{ transformOrigin: `${cx}px 70px` }}
          />
        ))}
        {speaking ? (
          <motion.ellipse
            cx="82"
            cy="91"
            rx="6"
            ry="4"
            fill="#302442"
            animate={reduced ? { scaleY: 1 } : { scaleY: [.55, 1.4, .75, 1.1, .55] }}
            transition={{ duration: .8, repeat: reduced ? 0 : Infinity, ease: "easeInOut" }}
            style={{ transformOrigin: "82px 91px" }}
          />
        ) : (
          <path d={mouth} stroke="#302442" strokeWidth="3" fill="none" strokeLinecap="round" />
        )}

        {/* Magnifying glass: an independent assembly that scans the face. */}
        <motion.g
          animate={lensAnimation}
          transition={{ duration: thinking ? 2.2 : .65, repeat: thinking && !reduced ? Infinity : 0, ease: "easeInOut" }}
          style={{ transformOrigin: "126px 78px" }}
        >
          <path d="M146 101 L166 122" stroke="#483071" strokeWidth="13" strokeLinecap="round" />
          <circle cx="163" cy="119" r="9" fill="#BCAAF1" stroke="#A48ADF" strokeWidth="1.5" />
          <circle cx="126" cy="78" r="32" fill={`url(#${id}-glass)`} stroke="#483071" strokeWidth="7" />
          <path d="M109 66 Q113 53 126 53" fill="none" stroke="#FFF" strokeWidth="4" strokeLinecap="round" opacity=".9" />

          {success ? (
            <motion.path d="M114 78 L122 86 L140 68" fill="none" stroke="#218963" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
              initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: .35 }} />
          ) : alert ? (
            <g fill="#A1434D"><rect x="124" y="61" width="5" height="20" rx="2.5" /><circle cx="126.5" cy="88" r="3" /></g>
          ) : error ? (
            <g fill="none" stroke="#6846AB" strokeWidth="3.5" strokeLinecap="round">
              <path d="M118 68 Q119 61 127 61 Q136 61 136 69 Q136 74 129 77 Q125 79 125 83" /><circle cx="125" cy="90" r="1" fill="#6846AB" />
            </g>
          ) : thinking ? (
            <g stroke="#7955D9" strokeWidth="2.8" strokeLinecap="round">
              <motion.path d="M111 88 V80 M120 88 V72 M129 88 V77 M138 88 V64" fill="none"
                animate={reduced ? { opacity: 1 } : { opacity: [.35, 1, .35] }} transition={{ duration: 1.1, repeat: reduced ? 0 : Infinity }} />
            </g>
          ) : (
            <path d="M110 78 H120 L126 65 L134 88 L142 76" fill="none" stroke="#7955D9" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" />
          )}
        </motion.g>
      </motion.g>

      {success && (
        <motion.g fill="#7955D9" initial={reduced ? false : { opacity: 0, scale: .5 }}
          animate={{ opacity: 1, scale: 1 }} transition={{ duration: .3 }} style={{ transformOrigin: "164px 24px" }}>
          <path d="M164 13 L166 21 L174 24 L166 27 L164 35 L162 27 L154 24 L162 21Z" />
          <path d="M183 38 L184.5 42.5 L189 44 L184.5 45.5 L183 50 L181.5 45.5 L177 44 L181.5 42.5Z" />
        </motion.g>
      )}
    </svg>
  );
}
