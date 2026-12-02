import { useState } from "react";
import { Dialog } from "@/shared/ui/Dialog";
import { Button } from "@/shared/ui/Button";
import { SelectField } from "@/shared/ui/SelectField";
import type { AggregatedRow } from "./types";
import "./dialogs.css";

export interface MergeDialogProps {
  open: boolean;
  row: AggregatedRow | null;
  /** The other candidate groups this one could merge into. */
  candidates: AggregatedRow[];
  onClose: () => void;
  onSave: (canonicalName: string) => void;
}

/** "გააერთიანე…" - points this position at an existing canonical name so
 * future parses of either wording land in the same aggregated group. */
export function MergeDialog({ open, row, candidates, onClose, onSave }: MergeDialogProps) {
  const [target, setTarget] = useState("");

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={row ? `გაერთიანება: ${row.name || row.id}` : "გაერთიანება"}
      footer={
        <>
          <Button onClick={onClose}>გაუქმება</Button>
          <Button variant="primary" disabled={!target} onClick={() => target && onSave(target)}>
            გაერთიანება
          </Button>
        </>
      }
    >
      <p className="auftrag-parser__dialog-hint">აირჩიე, რომელ პოზიციასთან გაერთიანდეს „{row?.name || row?.id}“ ყოველთვის.</p>
      <SelectField
        value={target}
        onChange={setTarget}
        placeholder="— აირჩიე პოზიცია —"
        title="გაერთიანების სამიზნე"
        options={candidates.filter((c) => c.key !== row?.key).map((c) => ({ value: c.name || c.id, label: `${c.name || c.id} (${c.unit || "—"})` }))}
      />
    </Dialog>
  );
}
