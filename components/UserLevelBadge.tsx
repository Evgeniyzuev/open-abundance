import { Triangle } from "lucide-react";
import type { ReactNode } from "react";

export function UserLevelBadge({
  label,
  level
}: {
  label: string;
  level: number;
}) {
  const normalizedLevel = Math.max(0, Math.floor(Number.isFinite(level) ? level : 0));

  return (
    <span className="user-level-badge" aria-label={label} title={label}>
      <Triangle size={10} fill="currentColor" strokeWidth={1} aria-hidden="true" />
      <span aria-hidden="true">{normalizedLevel}</span>
    </span>
  );
}

export function UserNameWithLevel({
  children,
  label,
  level
}: {
  children: ReactNode;
  label?: string;
  level?: number | null;
}) {
  return (
    <span className="user-name-with-level">
      <span className="user-name-text">{children}</span>
      {typeof level === "number" && label ? <UserLevelBadge label={label} level={level} /> : null}
    </span>
  );
}
