import type { PRESETS } from "@/lib/crane-data";

type Pose = (typeof PRESETS)[number]["value"];

// Distinct silhouettes for the three shortcuts, drawn in side elevation.
const sketches = {
  0: { x: 39, boom: -71, end: 71, reach: 1.5, scale: 0.98 },
  58: { x: 20, boom: -54, end: 24, reach: 7, scale: 1.04 },
  100: { x: 17, boom: -39, end: -17, reach: 25, scale: 0.9 },
};

export function PoseSketch({ value }: { value: Pose }) {
  const { x, boom, end, reach, scale } = sketches[value];
  const steel = "#303640",
    red = "#d8342d",
    yellow = "#ffda32";
  return (
    <svg
      viewBox="0 0 80 44"
      width="80"
      height="44"
      aria-hidden="true"
      fill={steel}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g transform={`translate(${x} 42) scale(${scale})`}>
        {/* Outriggers and slewing column */}
        <path d="M-14-8H14v3H-14z" />
        {[-13, 13].map((offset) => (
          <g key={offset} transform={`translate(${offset} 0)`}>
            <path d="M-1-4H1V0H-1z" fill="#90979e" />
            <path d="M-2-9h4v6h-4zM-3.1 0l1-1.6h4.2l1 1.6z" />
            <path d="M-1.2-7.7h2.4v1.2h-2.4z" fill={yellow} />
          </g>
        ))}
        <path d="M-7.5-9h15v5h-15zM-4.5-10L-3-17l3-1.5 3 2 1.5 6.5z" fill={red} />
        <path d="M-5-10.7H5v1.8H-5zM-6.7-15h4.3v4.3h-4.3z" />
        <path d="M-7.5-5h15v1h-15z" fill="#ae2321" />
        <path d="M-3-7.5h6v2h-6z" fill={yellow} />
        <g transform={`translate(0 -16) rotate(${boom})`}>
          {/* Main arm, hose and lift ram */}
          <path d="M-1-2Q1-5 5-4.6L20-3.5 21-2" fill="none" stroke={steel} strokeWidth="1.1" />
          <path d="M-2-1L.5-3.8 22-2.6 24 0 22 2.4 1 3.6-2 2Z" fill={red} />
          <path d="M1 2.2L22 1.4V2.4L1 3.6Z" fill="#ab221f" />
          <path d="M6-1h8" stroke={yellow} strokeWidth="2.1" />
          <path d="M-1 6L17 2.4" stroke="#89929a" strokeWidth="1.5" />
          <path d="M6 4.6L17 2.4M0 0L-1 6 1 6" fill="none" stroke={steel} strokeWidth="2.6" />
          <circle r="2" />
          <circle r="0.85" fill="#bec6ce" />
          <g transform={`translate(23 0) rotate(${end - boom})`}>
            {/* Secondary arm with nested steel sections */}
            <path d="M0-2.8L19-2v4L0 3Z" fill={red} />
            <path d="M3-2.5L4-4.1H16L17-2" stroke={steel} strokeWidth="1.25" />
            <path d="M6-0.4H12" stroke={yellow} strokeWidth="1.65" />
            <path d={`M18-1.8L${19 + reach}-1.1V1.1L18 1.8Z`} />
            <path d="M17.5-2.5H20v5h-2.5Z" />
            {value === 100 && <path d="M26-1.9v3.8M33-1.7v3.4M39-1.4v2.8" stroke={steel} strokeWidth="2" />}
            <circle r="3.1" fill={red} />
            <circle r="1.95" />
            <circle r="0.85" fill="#bec6ce" />
            <g transform={`translate(${19 + reach} 0) rotate(${-end}) scale(${value === 0 ? 0.75 : 1})`}>
              <path d="M0 0V4C0 5-2 5-2 6.8A2 2 0 0 0 2 6.8" stroke={steel} strokeWidth="1.6" fill="none" />
              <rect x="-1.7" y="-1.3" width="3.4" height="3.5" rx=".7" fill={red} />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}
