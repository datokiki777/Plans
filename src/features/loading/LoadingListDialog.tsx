import { useEffect, useState } from "react";
import { Dialog } from "@/shared/ui/Dialog";
import { Button } from "@/shared/ui/Button";
import { IconButton } from "@/shared/ui/IconButton";
import { Input, Textarea } from "@/shared/ui/fields";
import { FormField } from "@/shared/ui/fields";
import { SelectField } from "@/shared/ui/SelectField";
import { useToast } from "@/shared/ui/Toast";
import { loadingRepository, groupRepository } from "@/db/repositories";
import type { LoadingList } from "@/entities/loading-list";
import type { LoadingCategory } from "@/entities/loading-item";
import type { Group } from "@/entities/group";
import { formatGroupLabel } from "@/entities/group";
import { useFieldTemplates } from "@/features/templates/useFieldTemplates";
import { TemplateFieldButton } from "@/features/templates/TemplateFieldButton";
import { normalizeMapsLink } from "@/shared/lib/maps";
import { getDefaultLoadingMapsLink, setDefaultLoadingMapsLink } from "@/shared/lib/loadingMapsLinkDefault";
import { emptyLoadingDraftRow, useLoadingDialogDraftStore, type LoadingDraftRow } from "@/features/loading/useLoadingDialogDraftStore";
import "./LoadingListDialog.css";

type Draft = LoadingDraftRow;
const emptyDraft = emptyLoadingDraftRow;

/** A persistent label above the field (matches the existing "კარი" pattern) -
 * unlike a placeholder, this stays visible once the user has typed
 * something, so it's still clear what each field is for. */
function LabeledField({
  label,
  className,
  value,
  onChange
}: {
  label: string;
  className?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="loading-dialog__field">
      <span className="loading-dialog__field-label">{label}</span>
      <Input className={className} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** Small, icon-only "insert a new row here" control - lets a material be
 * added between two existing entries so the order never has to be fixed
 * up by hand afterward, not just appended at the end. */
function InsertRowButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="loading-dialog__insert" onClick={onClick} aria-label="ჩამატება აქ">
      +
    </button>
  );
}

const CATEGORIES: Array<{ key: LoadingCategory; label: string; hasName: boolean; hasNote: boolean; hasDoor: boolean }> = [
  { key: "trays", label: "დუშთასე", hasName: false, hasNote: true, hasDoor: false },
  { key: "glass", label: "შუშა", hasName: false, hasNote: true, hasDoor: true },
  { key: "panels", label: "პანელები", hasName: true, hasNote: false, hasDoor: false },
  { key: "extras", label: "დამატებითი", hasName: true, hasNote: false, hasDoor: false }
];

export interface LoadingListDialogProps {
  open: boolean;
  onClose: () => void;
  list?: LoadingList | null;
  onSaved: () => void;
}

export function LoadingListDialog({ open, onClose, list, onSaved }: LoadingListDialogProps) {
  const showToast = useToast();
  const [groups, setGroups] = useState<Group[]>([]);
  // Lifted into a module-level store (instead of local useState) so an
  // in-progress draft survives navigating away to another route (e.g.
  // "ამოკითხვა", to re-check a PDF measurement) and back, instead of
  // resetting every time this component remounts.
  const groupId = useLoadingDialogDraftStore((s) => s.groupId);
  const setGroupId = useLoadingDialogDraftStore((s) => s.setGroupId);
  const title = useLoadingDialogDraftStore((s) => s.title);
  const setTitle = useLoadingDialogDraftStore((s) => s.setTitle);
  const loadingDate = useLoadingDialogDraftStore((s) => s.loadingDate);
  const setLoadingDate = useLoadingDialogDraftStore((s) => s.setLoadingDate);
  const mapsLink = useLoadingDialogDraftStore((s) => s.mapsLink);
  const setMapsLink = useLoadingDialogDraftStore((s) => s.setMapsLink);
  const specialNote = useLoadingDialogDraftStore((s) => s.specialNote);
  const setSpecialNote = useLoadingDialogDraftStore((s) => s.setSpecialNote);
  const drafts = useLoadingDialogDraftStore((s) => s.drafts);
  const setDrafts = useLoadingDialogDraftStore((s) => s.setDrafts);
  const loadDraft = useLoadingDialogDraftStore((s) => s.load);
  const clearDraft = useLoadingDialogDraftStore((s) => s.clear);
  const scrollTop = useLoadingDialogDraftStore((s) => s.scrollTop);
  const setScrollTop = useLoadingDialogDraftStore((s) => s.setScrollTop);
  const [saving, setSaving] = useState(false);
  const { templates: specialNoteTemplates } = useFieldTemplates("loadingSpecialNote");
  const { templates: panelNameTemplates } = useFieldTemplates("loadingPanelName");
  const { templates: floorPanelNameTemplates } = useFieldTemplates("loadingFloorPanelName");

  useEffect(() => {
    if (!open) return;
    groupRepository.list({ includeArchived: true }).then(setGroups);
    const key = list ? list.id : "new";
    // Only (re)load when a genuinely different list was opened than the
    // one this draft already belongs to - this is what lets an
    // in-progress draft survive the dialog being closed, the route
    // navigated away from and back, and the dialog reopened for the same
    // (still-unsaved) list, without wiping what was already typed.
    if (useLoadingDialogDraftStore.getState().loadedKey === key) return;
    if (!list) {
      loadDraft(key, {
        groupId: "",
        title: "",
        loadingDate: "",
        mapsLink: getDefaultLoadingMapsLink(),
        specialNote: "",
        drafts: { trays: [], glass: [], panels: [], extras: [] }
      });
      return;
    }
    loadingRepository.listItems(list.id).then((items) => {
      const grouped: Record<LoadingCategory, Draft[]> = { trays: [], glass: [], panels: [], extras: [] };
      for (const item of items) {
        const bucket = grouped[item.category as "trays" | "glass" | "panels" | "extras"];
        if (bucket) {
          bucket.push({
            key: item.id,
            name: item.name,
            note: item.note,
            quantity: item.quantity ?? "",
            doorInfo: item.doorInfo ?? "",
            checked: item.checked
          });
        }
      }
      loadDraft(key, {
        groupId: list.groupId ?? "",
        title: list.title,
        loadingDate: list.loadingDate ?? "",
        mapsLink: list.mapsLink,
        specialNote: list.specialNote,
        drafts: grouped
      });
    });
  }, [open, list, loadDraft]);

  const insertRowAt = (category: LoadingCategory, index: number) => {
    setDrafts((prev) => {
      const list = [...prev[category as "trays"]];
      list.splice(index, 0, emptyDraft());
      return { ...prev, [category]: list };
    });
  };
  const removeRow = (category: LoadingCategory, key: string) => {
    setDrafts((prev) => ({ ...prev, [category]: prev[category as "trays"].filter((d) => d.key !== key) }));
  };
  const patchRow = (category: LoadingCategory, key: string, patch: Partial<Draft>) => {
    setDrafts((prev) => ({
      ...prev,
      [category]: prev[category as "trays"].map((d) => (d.key === key ? { ...d, ...patch } : d))
    }));
  };

  const handleSave = async () => {
    const trimmedTitle = title.trim() || groups.find((g) => g.id === groupId)?.name || "დატვირთვა";
    const normalizedMapsLink = normalizeMapsLink(mapsLink);
    setSaving(true);
    try {
      let listId = list?.id ?? null;
      if (!listId) {
        const created = await loadingRepository.createList({
          title: trimmedTitle,
          specialNote: specialNote.trim(),
          groupId: groupId || null,
          loadingDate: loadingDate || null,
          mapsLink: normalizedMapsLink
        });
        listId = created.id;
      } else {
        await loadingRepository.renameList(listId, trimmedTitle);
        await loadingRepository.setSpecialNote(listId, specialNote.trim());
        await loadingRepository.setGroupId(listId, groupId || null);
        await loadingRepository.setLoadingDate(listId, loadingDate || null);
        await loadingRepository.setMapsLink(listId, normalizedMapsLink);
        const existing = await loadingRepository.listItems(listId);
        await Promise.all(existing.map((it) => loadingRepository.deleteItem(it.id)));
      }
      if (normalizedMapsLink) setDefaultLoadingMapsLink(normalizedMapsLink);
      for (const category of CATEGORIES) {
        for (const draft of drafts[category.key as "trays"]) {
          if (!draft.name.trim() && !draft.note.trim()) continue; // skip fully-empty rows
          await loadingRepository.addItem({
            loadingListId: listId,
            category: category.key,
            name: draft.name.trim(),
            note: draft.note.trim(),
            quantity: draft.quantity.trim() || null,
            doorInfo: draft.doorInfo.trim() || null,
            checked: draft.checked
          });
        }
      }
      showToast(list ? "სია განახლდა." : "სია დაემატა.", "ok");
      clearDraft();
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={list ? "დატვირთვის სიის რედაქტირება" : "ახალი დატვირთვის სია"}
      scrollTop={scrollTop}
      onScroll={setScrollTop}
      footer={
        <>
          <Button onClick={onClose}>გაუქმება</Button>
          <Button variant="primary" onClick={() => void handleSave()} disabled={saving}>
            შენახვა
          </Button>
        </>
      }
    >
      <FormField label="ჯგუფი">
        <SelectField
          value={groupId}
          onChange={setGroupId}
          placeholder="— აირჩიე ჯგუფი —"
          title="ჯგუფის არჩევა"
          options={groups.map((g) => ({ value: g.id, label: formatGroupLabel(g) }))}
        />
      </FormField>

      <label className="ui-form-field">
        <span className="ui-form-field__label">სათაური</span>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="მაგ. კლიენტის სახელი ან მისამართი" />
      </label>

      <FormField label="თარიღი" hint="არჩევის შემთხვევაში ეს სია სამუშაოების გვერდზეც გამოჩნდება">
        <Input type="date" value={loadingDate} onChange={(e) => setLoadingDate(e.target.value)} />
      </FormField>

      {CATEGORIES.map((cat) => (
        <div key={cat.key} className="loading-dialog__category">
          <h3>{cat.label}</h3>
          <InsertRowButton onClick={() => insertRowAt(cat.key, 0)} />
          {drafts[cat.key as "trays"].map((draft, index) => (
            <div key={draft.key} className="loading-dialog__row">
              <div className="loading-dialog__fields">
                {cat.hasName && cat.key === "panels" ? (
                  <div className="loading-dialog__field">
                    <div className="loading-dialog__field-head">
                      <span className="loading-dialog__field-label">დასახელება</span>
                      <div className="loading-dialog__field-templates">
                        <TemplateFieldButton
                          fieldKey="loadingPanelName"
                          label="ჩვეულებრივი"
                          templates={panelNameTemplates}
                          value={draft.name}
                          onChange={(v) => patchRow(cat.key, draft.key, { name: v })}
                        />
                        <TemplateFieldButton
                          fieldKey="loadingFloorPanelName"
                          label="იატაკის"
                          templates={floorPanelNameTemplates}
                          value={draft.name}
                          onChange={(v) => patchRow(cat.key, draft.key, { name: v })}
                        />
                      </div>
                    </div>
                    <Input
                      className="loading-dialog__name"
                      value={draft.name}
                      onChange={(e) => patchRow(cat.key, draft.key, { name: e.target.value })}
                    />
                  </div>
                ) : (
                  cat.hasName && (
                    <LabeledField
                      label="დასახელება"
                      className="loading-dialog__name"
                      value={draft.name}
                      onChange={(v) => patchRow(cat.key, draft.key, { name: v })}
                    />
                  )
                )}
                {cat.hasNote && (
                  <LabeledField
                    label={cat.label}
                    className="loading-dialog__note"
                    value={draft.note}
                    onChange={(v) => patchRow(cat.key, draft.key, { note: v })}
                  />
                )}
                {cat.hasDoor && (
                  <LabeledField
                    label="კარი"
                    className="loading-dialog__door"
                    value={draft.doorInfo}
                    onChange={(v) => patchRow(cat.key, draft.key, { doorInfo: v })}
                  />
                )}
                {cat.hasName && (
                  <LabeledField
                    label="რაოდენობა"
                    className="loading-dialog__qty"
                    value={draft.quantity}
                    onChange={(v) => patchRow(cat.key, draft.key, { quantity: v })}
                  />
                )}
              </div>
              <div className="loading-dialog__row-actions">
                <IconButton label="წაშლა" onClick={() => removeRow(cat.key, draft.key)}>
                  ×
                </IconButton>
                <InsertRowButton onClick={() => insertRowAt(cat.key, index + 1)} />
              </div>
            </div>
          ))}
          {cat.key === "extras" && (
            <div className="loading-dialog__special-note">
              <div className="loading-dialog__special-note-head">
                <span className="loading-dialog__field-label">მნიშვნელოვანი შენიშვნა</span>
                <TemplateFieldButton
                  fieldKey="loadingSpecialNote"
                  templates={specialNoteTemplates}
                  value={specialNote}
                  onChange={setSpecialNote}
                />
              </div>
              <Textarea rows={2} value={specialNote} onChange={(e) => setSpecialNote(e.target.value)} />
            </div>
          )}
        </div>
      ))}

      <FormField label="Google Maps ლინკი" hint="დამახსოვრდება, როგორც ავტომატური მნიშვნელობა შემდეგი ახალი სიისთვის">
        <Input type="url" value={mapsLink} onChange={(e) => setMapsLink(e.target.value)} placeholder="მაგ. საწყობის მისამართი ან რუკის ლინკი" />
      </FormField>
    </Dialog>
  );
}
