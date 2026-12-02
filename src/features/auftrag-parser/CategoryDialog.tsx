import { useState } from "react";
import { Dialog } from "@/shared/ui/Dialog";
import { Button } from "@/shared/ui/Button";
import { SelectField } from "@/shared/ui/SelectField";
import { CATEGORY_LABELS, type AuftragCategory } from "./categorize";
import type { AggregatedRow } from "./types";
import "./dialogs.css";

export interface CategoryDialogProps {
  open: boolean;
  row: AggregatedRow | null;
  /** The category this row currently resolves to (automatic guess or an
   * existing taught rule), pre-selected so editing feels like "correct
   * this" rather than "start from scratch". */
  current: AuftragCategory | null;
  onClose: () => void;
  /** null clears any taught rule for this position (falls back to the
   * automatic guess again). */
  onSave: (category: AuftragCategory | null) => void;
}

const OPTIONS: Array<{ value: string; label: string }> = (Object.entries(CATEGORY_LABELS) as Array<[AuftragCategory, string]>).map(([value, label]) => ({
  value,
  label
}));

/** "კატეგორია" - teaches the app that this position (by id/name) is a
 * Duschtasse/Glas/Kari item for the "დატვირთვის ტექსტი" tab, for PDFs
 * whose wording the automatic recognizer doesn't catch. */
export function CategoryDialog({ open, row, current, onClose, onSave }: CategoryDialogProps) {
  const [value, setValue] = useState<string>(current ?? "");

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={row ? `კატეგორია: ${row.name || row.id}` : "კატეგორია"}
      footer={
        <>
          <Button onClick={onClose}>გაუქმება</Button>
          <Button variant="primary" onClick={() => onSave(value ? (value as AuftragCategory) : null)}>
            შენახვა
          </Button>
        </>
      }
    >
      <p className="auftrag-parser__dialog-hint">
        აირჩიე, რომელ კატეგორიას ეკუთვნის „{row?.name || row?.id}“ — ეს გამოიყენება „დატვირთვის ტექსტის“ ჩამონათვალში და ყოველთვის დაიმახსოვრება იგივე სახელის/ID-ის მქონე პოზიციებისთვის.
      </p>
      <SelectField value={value} onChange={setValue} placeholder="— არცერთი —" title="კატეგორია" options={OPTIONS} />
    </Dialog>
  );
}
