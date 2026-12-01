import { useState } from "react";
import type { FieldTemplate, TemplateFieldKey } from "@/entities/template";
import { TEMPLATE_APPEND_FIELDS, TEMPLATE_FIELD_LABELS } from "@/entities/template";
import { TemplatePickerDialog } from "./TemplatePickerDialog";
import "./TemplateFieldButton.css";

export interface TemplateFieldButtonProps {
  fieldKey: TemplateFieldKey;
  templates: FieldTemplate[];
  value: string;
  onChange: (next: string) => void;
  /** Overrides the button's own text (default "შაბლონები") - used where
   * more than one template button sits on the same field and each needs
   * its own short label (e.g. "ჩვეულებრივი" / "იატაკის"). */
  label?: string;
}

export function TemplateFieldButton({ fieldKey, templates, value, onChange, label }: TemplateFieldButtonProps) {
  const [open, setOpen] = useState(false);
  const mode = TEMPLATE_APPEND_FIELDS.has(fieldKey) ? "append" : "single";

  return (
    <>
      <button type="button" className="template-field-button" onClick={() => setOpen(true)}>
        {label ?? "შაბლონები"}
      </button>
      <TemplatePickerDialog
        open={open}
        onClose={() => setOpen(false)}
        title={TEMPLATE_FIELD_LABELS[fieldKey]}
        templates={templates}
        mode={mode}
        currentValue={value}
        onChange={onChange}
      />
    </>
  );
}
