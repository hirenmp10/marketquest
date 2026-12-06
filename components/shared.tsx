"use client";
import { createContext, useContext, useEffect, useRef } from "react";
import type { State } from "@/lib/state";
import type { View } from "./navigation";
import { X, ChevronRight } from "lucide-react";
export type Command = <T = unknown>(
  op: string,
  data?: unknown,
) => Promise<{ result: T } | null>;
type GameContext = {
  s: State;
  go: (v: View) => void;
  cmd: Command;
  notify: (s: string) => void;
  busy: boolean;
  message: string;
  installApp?: () => Promise<void>;
  standalone: boolean;
};
export const Context = createContext<GameContext | null>(null);
export function useGame() {
  return useContext(Context)!;
}
export function Dialog({
  title,
  children,
  close,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => {
      d?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-inner">
        <div className="sectionhead">
          <h2>{title}</h2>
          <button
            type="button"
            className="iconbtn"
            aria-label="Close dialog"
            onClick={close}
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function PageHead({
  eyebrow,
  title,
  sub,
}: {
  eyebrow: string;
  title: string;
  sub: string;
}) {
  return (
    <header className="pagehead">
      <div className="eyebrow">
        <i />
        {eyebrow}
      </div>
      <h1>{title}</h1>
      <p>{sub}</p>
    </header>
  );
}
export function TextLink({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button className="textlink" onClick={onClick}>
      {children}
      <ChevronRight size={15} />
    </button>
  );
}
export function Chip({
  children,
  tone = "mint",
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return <span className={"chip " + tone}>{children}</span>;
}
export function Spark({
  values,
  color = "var(--mint)",
  label = "Simulated price trend",
}: {
  values: number[];
  color?: string;
  label?: string;
}) {
  const lo = Math.min(...values),
    hi = Math.max(...values);
  return (
    <svg
      className="spark"
      viewBox="0 0 100 32"
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        points={values
          .map(
            (v, i) =>
              (i * 100) / (values.length - 1) +
              "," +
              (29 - (26 * (v - lo)) / (hi - lo || 1)),
          )
          .join(" ")}
      />
    </svg>
  );
}
export const art = ["explorer", "village", "district"];
export function Island({
  index = 0,
  className = "",
}: {
  index?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={"island " + className}
      style={{ backgroundImage: "url(/art/" + art[index % 3] + ".webp)" }}
    />
  );
}
