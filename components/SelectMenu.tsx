"use client";

import { useApp } from "@/lib/store";
import { airportOptions } from "@/lib/records";

export function SelectMenu({
  kind,
  top,
  onClose,
}: {
  kind: "airport" | "terminal";
  top: number;
  onClose: () => void;
}) {
  const airport = useApp((state) => state.draft.airport);
  const setDraft = useApp((state) => state.setDraft);
  const terminal = useApp((state) => state.draft.terminal);
  const current = airportOptions.find((option) => option.short === airport) ?? airportOptions[0];
  const rows =
    kind === "airport"
      ? airportOptions.map((option) => ({ label: option.short, detail: option.name, value: option.short }))
      : current.terminals.map((terminal) => ({ label: terminal, detail: "", value: terminal }));

  return (
    <>
      <button type="button" className="live-sheet-dismiss" aria-label="Close options" onClick={onClose} />
      <div className="live-select" style={{ top }}>
        {rows.map((row) => (
          <button
            key={row.value}
            type="button"
            className={row.value === (kind === "airport" ? airport : terminal) ? "live-select-row live-select-row-active" : "live-select-row"}
            onClick={() => {
              if (kind === "airport") {
                const option = airportOptions.find((entry) => entry.short === row.value);
                const terminal = option?.terminals.includes(useApp.getState().draft.terminal)
                  ? useApp.getState().draft.terminal
                  : option?.terminals[0] ?? "";
                setDraft({ airport: row.value, terminal });
              } else {
                setDraft({ airport: airport || current.short, terminal: row.value });
              }
              onClose();
            }}
          >
            <span>{row.label}</span>
            {kind === "airport" ? <small>{row.detail}</small> : null}
          </button>
        ))}
      </div>
    </>
  );
}
