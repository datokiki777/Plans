import { useEffect, useState } from "react";
import { Dialog } from "@/shared/ui/Dialog";
import { Button } from "@/shared/ui/Button";
import { Input, FormField } from "@/shared/ui/fields";
import type { AggregatedRow } from "./types";
import "./dialogs.css";

export interface EditNameDialogProps {
  open: boolean;
  row: AggregatedRow | null;
  onClose: () => void;
  onSave: (name: string, unit: string) => void;
}

/** "შეასწორე" - a plain free-text correction of a position's name and/or
 * unit (as opposed to "გააერთიანე…", which points an alias at an EXISTING
 * canonical name - see MergeDialog). */
export function EditNameDialog({ open, row, onClose, onSave }: EditNameDialogProps) {
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");

  useEffect(() => {
    if (row) {
      setName(row.name);
      setUnit(row.unit);
    }
  }, [row]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="შესწორება"
      footer={
        <>
          <Button onClick={onClose}>გაუქმება</Button>
          <Button variant="primary" onClick={() => onSave(name.trim(), unit.trim())}>
            შენახვა
          </Button>
        </>
      }
    >
      <FormField label="დასახელება">
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <FormField label="ერთეული">
        <Input value={unit} onChange={(e) => setUnit(e.target.value)} />
      </FormField>
      <p className="auftrag-parser__dialog-hint">ეს წესად შეინახება და ავტომატურად გამოყენდება ყველა მომავალ ამოკითხვაზეც.</p>
    </Dialog>
  );
}
