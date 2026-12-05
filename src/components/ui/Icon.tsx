import type { ReactNode } from "react";
import type { ComponentSpec } from "../../domain/catalog";

const marks = {
  chip: <><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3m6-3v3M9 18v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3"/><rect x="10" y="10" width="4" height="4" rx=".5"/></>,
  board: <><rect x="3" y="3" width="18" height="18" rx="3"/><rect x="7" y="7" width="6" height="6" rx="1"/><path d="M16 7h1m-1 4h1M7 17h10"/></>,
  gpu: <><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="9" cy="12" r="2"/><circle cx="16" cy="12" r="2"/><path d="M7 18v2m10-2v2"/></>,
  memory: <><rect x="3" y="7" width="18" height="9" rx="2"/><path d="M7 10v3m5-3v3m5-3v3M7 16v2m5-2v2m5-2v2"/></>,
  drive: <><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 13h16m-12 3h.01m4 0h.01"/></>,
  case: <><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M10 7h4m-2 10h.01"/></>,
  fan: <><circle cx="12" cy="12" r="2"/><path d="M10 11C5 9 8 3 12 3l1 7m1 1c4-3 8 1 6 5l-6-1m-2-1c1 5-5 8-7 4l5-5"/></>,
  boxes: <><path d="m12 3 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5m-9 5v8M7.5 5.5l9 5"/></>,
  wrench: <path d="M14 6a5 5 0 0 0-6 6L3.6 16.4a2.1 2.1 0 1 0 3 3L11 15a5 5 0 0 0 6-6l-3 3-3-3z"/>,
  upgrade: <path d="m5 12 7-7 7 7M12 5v14"/>,
  report: <><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/></>,
  jobs: <><rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V5h6v2M4 12h16m-9 0v2h2v-2"/></>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  back: <path d="M20 12H5m6-6-6 6 6 6"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  minus: <path d="M5 12h14"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  warning: <><path d="M10.3 4.8 3.2 17a1.8 1.8 0 0 0 1.6 2.7h14.4a1.8 1.8 0 0 0 1.6-2.7L13.7 4.8a2 2 0 0 0-3.4 0ZM12 9v4m0 3h.01"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
  power: <path d="M12 3v9M6.3 6.5a8 8 0 1 0 11.4 0"/>,
  scan: <><path d="M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4m4-4h8"/><circle cx="12" cy="12" r="3"/></>,
  focus: <><path d="M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4"/><circle cx="12" cy="12" r="2"/></>,
  expand: <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>,
  shrink: <path d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4"/>,
  layers: <><path d="m12 4 9 5-9 5-9-5zm-9 9 9 5 9-5M3 17l9 5 9-5"/></>,
  rotate: <><path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/></>,
  undo: <path d="m9 5-5 5 5 5M4 10h10a5 5 0 0 1 0 10"/>,
  sound: <><path d="M3 9h4l5-4v14l-5-4H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></>,
  mute: <path d="M3 9h4l5-4v14l-5-4H3zm13 1 5 5m0-5-5 5"/>,
  search: <><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/></>,
  plug: <path d="M9 3v5m6-5v5m-8 0h10v4a5 5 0 0 1-10 0zm5 9v4"/>,
  unplug: <path d="M9 3v5m6-5v5m-8 0h10v3a5 5 0 0 1-10 0zm-4 11h5m8 0h5"/>,
  remove: <path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13m-8 4v5m4-5v5"/>,
  compare: <path d="M5 7h14m-4-4 4 4-4 4M19 17H5m4-4-4 4 4 4"/>,
  play: <path d="m8 5 12 7-12 7z"/>,
  activity: <path d="M3 12h5l3-7 3 14 3-7h4"/>,
  heat: <><path d="M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0zm2-6v8"/><circle cx="12" cy="17" r="1"/></>,
  chevron: <path d="m6 9 6 6 6-6"/>,
  chat: <path d="M20 4H4v13h5v4l5-4h6zM8 9h8m-8 4h5"/>,
  bolt: <path d="m13 2-8 12h6l-1 8 9-12h-6z"/>,
  trophy: <path d="M8 4h8v6a4 4 0 0 1-8 0zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 2v5m-4 1h8"/>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof marks;

export const partIcon: Record<ComponentSpec["kind"], IconName> = {
  case: "case", motherboard: "board", cpu: "chip", gpu: "gpu",
  ram: "memory", psu: "plug", storage: "drive", cooler: "fan",
};

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="ui-icon">{marks[name]}</svg>;
}
