import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/shared/ui/PageHeader";
import { Button } from "@/shared/ui/Button";
import { Card } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/EmptyState";
import { useToast } from "@/shared/ui/Toast";
import { parserRuleRepository } from "@/db/repositories";
import type { ParserRule } from "@/entities/parser-rule";
import { parseAuftragPdf } from "@/features/auftrag-parser/parser";
import { applyRules, aggregateRows, findMatchingRule } from "@/features/auftrag-parser/rules";
import { buildLoadingCsv, downloadCsv } from "@/features/auftrag-parser/csv";
import { categorizeRow, type AuftragCategory } from "@/features/auftrag-parser/categorize";
import { buildClientLines, buildLoadingTextLines } from "@/features/auftrag-parser/loadingText";
import type { AggregatedRow, FileParseResult } from "@/features/auftrag-parser/types";
import { EditNameDialog } from "@/features/auftrag-parser/EditNameDialog";
import { MergeDialog } from "@/features/auftrag-parser/MergeDialog";
import { CategoryDialog } from "@/features/auftrag-parser/CategoryDialog";
import { RulesList } from "@/features/auftrag-parser/RulesList";
import { ReferenceFileViewer } from "@/features/auftrag-parser/ReferenceFileViewer";
import { useAuftragParserStore } from "@/features/auftrag-parser/useAuftragParserStore";
import "./AuftragParserPage.css";

export default function AuftragParserPage() {
  // Lifted into a module-level store (instead of local useState) so the
  // uploaded files and active tab survive navigating away to another
  // route (e.g. "დატვირთვა", to copy a measurement over by eye) and back,
  // rather than resetting on every remount.
  const files = useAuftragParserStore((s) => s.files);
  const setFiles = useAuftragParserStore((s) => s.setFiles);
  const checkedRest = useAuftragParserStore((s) => s.checkedRest);
  const toggleRest = useAuftragParserStore((s) => s.toggleRest);
  const tab = useAuftragParserStore((s) => s.tab);
  const setTab = useAuftragParserStore((s) => s.setTab);
  const refFiles = useAuftragParserStore((s) => s.refFiles);
  const setRefFiles = useAuftragParserStore((s) => s.setRefFiles);
  const [rules, setRules] = useState<ParserRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<AggregatedRow | null>(null);
  const [mergeTarget, setMergeTarget] = useState<AggregatedRow | null>(null);
  const [categoryTarget, setCategoryTarget] = useState<AggregatedRow | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const refInputRef = useRef<HTMLInputElement>(null);
  const showToast = useToast();

  const reloadRules = () => {
    parserRuleRepository.list().then(setRules);
  };

  useEffect(() => {
    reloadRules();
  }, []);

  // This page scrolls the whole window (no inner scroll container), so
  // scroll position is tracked and restored the same way the dialogs'
  // body scroll is - letting e.g. "დატვირთვის ტექსტი" resume where it
  // was left after navigating away (e.g. to "დატვირთვა") and back.
  useEffect(() => {
    const handleScroll = () => useAuftragParserStore.getState().setScrollY(window.scrollY);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const savedScrollY = useAuftragParserStore.getState().scrollY;
    if (!savedScrollY) return;
    const id = requestAnimationFrame(() => window.scrollTo(0, savedScrollY));
    return () => cancelAnimationFrame(id);
  }, []);

  const handleFiles = async (selected: FileList) => {
    setLoading(true);
    const results: FileParseResult[] = [];
    for (const file of Array.from(selected)) {
      try {
        const parsed = await parseAuftragPdf(file);
        results.push({ status: "ok", parsed });
      } catch (err) {
        results.push({ status: "error", fileName: file.name, message: err instanceof Error ? err.message : "უცნობი შეცდომა" });
      }
    }
    setFiles((prev) => [...prev, ...results]);
    setLoading(false);
  };

  const moveFile = (index: number, direction: -1 | 1) => {
    setFiles((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const a = next[index];
      const b = next[target];
      if (!a || !b) return prev;
      next[index] = b;
      next[target] = a;
      return next;
    });
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // "+ სხვა" files are only ever viewed on screen (see ReferenceFileViewer),
  // never parsed - a different-template order PDF or a photo/note the user
  // wants open alongside the parsed data while filling in a new job.
  const handleRefFiles = (selected: FileList) => {
    const added = Array.from(selected).map((file) => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, file, pageIndex: 0 }));
    setRefFiles((prev) => [...prev, ...added]);
  };

  const removeRefFile = (id: string) => {
    setRefFiles((prev) => prev.filter((r) => r.id !== id));
  };

  const setRefFilePage = (id: string, pageIndex: number) => {
    setRefFiles((prev) => prev.map((r) => (r.id === id ? { ...r, pageIndex } : r)));
  };

  const okFiles = useMemo(() => files.filter((f): f is Extract<FileParseResult, { status: "ok" }> => f.status === "ok").map((f) => f.parsed), [files]);

  const loadingText = useMemo(() => buildLoadingTextLines(okFiles, rules), [okFiles, rules]);
  const clientLines = useMemo(() => buildClientLines(okFiles), [okFiles]);

  const aggregated = useMemo(() => {
    const byFile = files
      .filter((f): f is Extract<FileParseResult, { status: "ok" }> => f.status === "ok")
      .map((f) => ({
        fileName: f.parsed.meta.fileName,
        rows: f.parsed.rows.map((r) => applyRules(r, rules))
      }));
    return aggregateRows(byFile);
  }, [files, rules]);

  const visible = showHidden ? aggregated : aggregated.filter((g) => !g.hidden);

  // Plain on-screen text of the rest of the material (everything not
  // already shown as a numbered duschtasse/glass+door line above) - the
  // CSV's table rows rendered as readable lines, so they can be copied
  // and transcribed by eye without exporting/opening a file.
  const restLines = useMemo(() => {
    return visible
      .filter((r) => categorizeRow(r, rules) === null)
      .map((r) => `${r.name}${r.unit ? ` — ${r.unit}` : ""} — ${r.qty}`);
  }, [visible, rules]);
  const hiddenCount = aggregated.length - aggregated.filter((g) => !g.hidden).length;

  const handleIgnore = async (row: AggregatedRow) => {
    await parserRuleRepository.create({ kind: "ignore", pattern: (row.id || row.name).toLowerCase() });
    reloadRules();
    showToast("პოზიცია დაიმალება.", "ok");
  };

  const handleRestore = async (row: AggregatedRow) => {
    const rule = findMatchingRule(rules, "ignore", row.id, row.name);
    if (!rule) return;
    await parserRuleRepository.delete(rule.id);
    reloadRules();
  };

  const handleSaveEdit = async (name: string, unit: string) => {
    if (!editTarget) return;
    if (name && name !== editTarget.name) {
      await parserRuleRepository.create({ kind: "rename", pattern: (editTarget.id || editTarget.name).toLowerCase(), replacement: name });
    }
    if (unit && unit !== editTarget.unit) {
      await parserRuleRepository.create({ kind: "unit", pattern: (editTarget.id || editTarget.name).toLowerCase(), replacement: unit });
    }
    setEditTarget(null);
    reloadRules();
    showToast("შესწორება შენახულია.", "ok");
  };

  const handleSaveMerge = async (canonicalName: string) => {
    if (!mergeTarget) return;
    const pattern = (mergeTarget.id || mergeTarget.name).toLowerCase();
    await parserRuleRepository.create({ kind: "merge", pattern, replacement: canonicalName });
    // A merge means "these ARE the same position" - but the aggregation key
    // also includes the unit, so two real-world entries that only differ
    // because one PDF left the Einheit column blank (or used a different
    // wording) would still end up in separate groups after only the name is
    // unified. Carry the chosen target's unit over too, the same way
    // "შეასწორე" already bundles a rename with a unit correction.
    const target = aggregated.find((c) => (c.name || c.id) === canonicalName);
    if (target && target.unit !== mergeTarget.unit) {
      await parserRuleRepository.create({ kind: "unit", pattern, replacement: target.unit });
    }
    setMergeTarget(null);
    reloadRules();
    showToast("გაერთიანებულია.", "ok");
  };

  const handleDeleteRule = async (id: string) => {
    await parserRuleRepository.delete(id);
    reloadRules();
  };

  const handleSaveCategory = async (category: AuftragCategory | null) => {
    if (!categoryTarget) return;
    const existing = findMatchingRule(rules, "category", categoryTarget.id, categoryTarget.name);
    if (existing) await parserRuleRepository.delete(existing.id);
    if (category) {
      await parserRuleRepository.create({ kind: "category", pattern: (categoryTarget.id || categoryTarget.name).toLowerCase(), replacement: category });
    }
    setCategoryTarget(null);
    reloadRules();
    showToast(category ? "კატეგორია შენახულია." : "კატეგორია მოხსნილია.", "ok");
  };

  const handleExport = () => {
    // Same numbered Duschtasse/glass+door lines as the "დატვირთვის ტექსტი"
    // tab, in client/job order, first - that's the order the truck is
    // actually loaded in - then the rest of the material as a normal table.
    // Those categorized positions are represented only as their numbered
    // line above, not duplicated again in the table below.
    const rest = visible.filter((r) => categorizeRow(r, rules) === null);
    downloadCsv(`masalebi-${new Date().toISOString().slice(0, 10)}.csv`, buildLoadingCsv(loadingText.duschtasseLines, loadingText.glasKariLines, rest));
  };

  const okCount = files.filter((f) => f.status === "ok").length;
  const errorCount = files.filter((f) => f.status === "error").length;

  return (
    <div className="auftrag-parser-page">
      <PageHeader eyebrow="Plans" title="PDF-ების ამოკითხვა" />
      <Link to="/loading" className="auftrag-parser-page__back-link">
        ← უკან დატვირთვაზე
      </Link>

      <Card className="auftrag-parser-page__upload">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={refInputRef}
          type="file"
          accept="application/pdf,image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) handleRefFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <div className="auftrag-parser-page__upload-buttons">
          <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={loading}>
            {loading ? "მუშავდება…" : "+ PDF-ების არჩევა"}
          </Button>
          <Button onClick={() => refInputRef.current?.click()}>+ სხვა</Button>
        </div>
        {files.length > 0 && (
          <p className="auftrag-parser-page__summary">
            არჩეულია {files.length} ფაილი - წარმატებული {okCount}
            {errorCount > 0 ? `, შეცდომით ${errorCount}` : ""}
          </p>
        )}
        {files.length > 0 && (
          <ul className="auftrag-parser-page__file-list">
            {files.map((f, i) => (
              <li key={i} className={f.status === "error" ? "auftrag-parser-page__file--error" : "auftrag-parser-page__file--ok"}>
                <span className="auftrag-parser-page__file-reorder">
                  <button type="button" disabled={i === 0} onClick={() => moveFile(i, -1)} aria-label="აწევა">
                    ↑
                  </button>
                  <button type="button" disabled={i === files.length - 1} onClick={() => moveFile(i, 1)} aria-label="დაწევა">
                    ↓
                  </button>
                </span>
                <button type="button" className="auftrag-parser-page__file-remove" onClick={() => removeFile(i)} aria-label="წაშლა">
                  ×
                </button>
                <span className="auftrag-parser-page__file-text">
                  {f.status === "ok" ? (
                    <>
                      ✓ {f.parsed.meta.fileName} - {f.parsed.rows.length} პოზიცია{f.parsed.meta.adresse ? ` (${f.parsed.meta.adresse})` : ""}
                    </>
                  ) : (
                    <>
                      ✕ {f.fileName} - {f.message}
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {files.some((f) => f.status === "ok") && (
        <div className="auftrag-parser-page__tabs">
          <button type="button" className={tab === "result" ? "auftrag-parser-page__tab--active" : ""} onClick={() => setTab("result")}>
            შედეგი
          </button>
          <button type="button" className={tab === "loading-text" ? "auftrag-parser-page__tab--active" : ""} onClick={() => setTab("loading-text")}>
            დატვირთვის ტექსტი
          </button>
          <button type="button" className={tab === "rules" ? "auftrag-parser-page__tab--active" : ""} onClick={() => setTab("rules")}>
            წესები{rules.length > 0 ? ` (${rules.length})` : ""}
          </button>
        </div>
      )}

      {tab === "result" && files.some((f) => f.status === "ok") && (
        <>
          <Card className="auftrag-parser-page__loading-text-block">
            <div className="auftrag-parser-page__loading-text-head">
              <h3>კლიენტები</h3>
              <Button
                disabled={clientLines.length === 0}
                onClick={() => void navigator.clipboard.writeText(clientLines.join("\n")).then(() => showToast("დაკოპირდა.", "ok"))}
              >
                კოპირება
              </Button>
            </div>
            {clientLines.length > 0 ? (
              <pre className="auftrag-parser-page__loading-text-pre">{clientLines.join("\n")}</pre>
            ) : (
              <p className="auftrag-parser-page__loading-text-empty">ვერაფერი მოიძებნა.</p>
            )}
          </Card>

          <div className="auftrag-parser-page__controls">
            <label className="auftrag-parser-page__hidden-toggle">
              <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
              აჩვენე დამალულებიც{hiddenCount > 0 ? ` (${hiddenCount})` : ""}
            </label>
            <Button onClick={handleExport} disabled={visible.length === 0}>
              CSV ექსპორტი
            </Button>
          </div>

          {visible.length === 0 ? (
            <EmptyState title="შედეგი არ არის" description="ან ყველა პოზიცია დამალულია." />
          ) : (
            <div className="auftrag-parser-page__rows">
              {visible.map((row) => (
                <Card key={row.key} className={`auftrag-parser-page__row${row.hidden ? " auftrag-parser-page__row--hidden" : ""}`}>
                  <button type="button" className="auftrag-parser-page__row-head" onClick={() => setExpanded(expanded === row.key ? null : row.key)}>
                    <span className="auftrag-parser-page__row-name">{row.name || row.id}</span>
                    <span className="auftrag-parser-page__row-qty">
                      {row.qty} {row.unit}
                    </span>
                  </button>
                  {expanded === row.key && (
                    <div className="auftrag-parser-page__sources">
                      {row.sources.map((s) => (
                        <div key={s.fileName} className="auftrag-parser-page__source-row">
                          <span>{s.fileName}</span>
                          <span>{s.qty}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="auftrag-parser-page__row-actions">
                    {row.hidden ? (
                      <Button onClick={() => void handleRestore(row)}>აღადგინე</Button>
                    ) : (
                      <Button onClick={() => void handleIgnore(row)}>დამალე ყოველთვის</Button>
                    )}
                    <Button onClick={() => setMergeTarget(row)}>გააერთიანე…</Button>
                    <Button onClick={() => setEditTarget(row)}>შეასწორე</Button>
                    <Button onClick={() => setCategoryTarget(row)}>კატეგორია</Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "loading-text" && (
        <div className="auftrag-parser-page__loading-text">
          <p className="auftrag-parser-page__loading-text-hint">
            რიგი შეესაბამება ზემოთ ფაილების სიაში მოწყობილ თანმიმდევრობას - გამოიყენეთ ↑/↓ რიგის შესაცვლელად. ნომერი ყოველთვის შეესაბამება PDF-ის რიგით ნომერს, თუნდაც კონკრეტულ ფაილს ეს ნივთი არ ჰქონდეს.
          </p>

          <Card className="auftrag-parser-page__loading-text-block">
            <div className="auftrag-parser-page__loading-text-head">
              <h3>კლიენტები</h3>
              <Button
                disabled={clientLines.length === 0}
                onClick={() => void navigator.clipboard.writeText(clientLines.join("\n")).then(() => showToast("დაკოპირდა.", "ok"))}
              >
                კოპირება
              </Button>
            </div>
            {clientLines.length > 0 ? (
              <pre className="auftrag-parser-page__loading-text-pre">{clientLines.join("\n")}</pre>
            ) : (
              <p className="auftrag-parser-page__loading-text-empty">ვერაფერი მოიძებნა.</p>
            )}
          </Card>

          <Card className="auftrag-parser-page__loading-text-block">
            <div className="auftrag-parser-page__loading-text-head">
              <h3>დუშთასეები</h3>
              <Button
                disabled={loadingText.duschtasseLines.length === 0}
                onClick={() => void navigator.clipboard.writeText(loadingText.duschtasseLines.join("\n")).then(() => showToast("დაკოპირდა.", "ok"))}
              >
                კოპირება
              </Button>
            </div>
            {loadingText.duschtasseLines.length > 0 ? (
              <pre className="auftrag-parser-page__loading-text-pre">{loadingText.duschtasseLines.join("\n")}</pre>
            ) : (
              <p className="auftrag-parser-page__loading-text-empty">ვერაფერი მოიძებნა.</p>
            )}
          </Card>

          <Card className="auftrag-parser-page__loading-text-block">
            <div className="auftrag-parser-page__loading-text-head">
              <h3>შუშა (+ კარი)</h3>
              <Button
                disabled={loadingText.glasKariLines.length === 0}
                onClick={() => void navigator.clipboard.writeText(loadingText.glasKariLines.join("\n")).then(() => showToast("დაკოპირდა.", "ok"))}
              >
                კოპირება
              </Button>
            </div>
            {loadingText.glasKariLines.length > 0 ? (
              <pre className="auftrag-parser-page__loading-text-pre">{loadingText.glasKariLines.join("\n")}</pre>
            ) : (
              <p className="auftrag-parser-page__loading-text-empty">ვერაფერი მოიძებნა.</p>
            )}
          </Card>

          <Card className="auftrag-parser-page__loading-text-block">
            <div className="auftrag-parser-page__loading-text-head">
              <h3>დანარჩენი მასალა</h3>
              <Button
                disabled={restLines.length === 0}
                onClick={() => void navigator.clipboard.writeText(restLines.join("\n")).then(() => showToast("დაკოპირდა.", "ok"))}
              >
                კოპირება
              </Button>
            </div>
            {restLines.length > 0 ? (
              <ul className="auftrag-parser-page__rest-list">
                {restLines.map((line) => {
                  const done = checkedRest.includes(line);
                  return (
                    <li key={line}>
                      <label className="auftrag-parser-page__rest-row">
                        <input type="checkbox" checked={done} onChange={() => toggleRest(line)} />
                        <span className={done ? "auftrag-parser-page__rest-text auftrag-parser-page__rest-text--done" : "auftrag-parser-page__rest-text"}>
                          {line}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="auftrag-parser-page__loading-text-empty">ვერაფერი მოიძებნა.</p>
            )}
          </Card>

          {refFiles.length > 0 && (
            <div className="auftrag-parser-page__ref-files">
              {refFiles.map((r) => (
                <Card key={r.id} className="auftrag-parser-page__loading-text-block">
                  <div className="auftrag-parser-page__loading-text-head">
                    <h3 className="auftrag-parser-page__ref-file-name">{r.file.name}</h3>
                    <button type="button" className="auftrag-parser-page__file-remove" onClick={() => removeRefFile(r.id)} aria-label="წაშლა">
                      ×
                    </button>
                  </div>
                  <ReferenceFileViewer file={r.file} pageIndex={r.pageIndex} onPageChange={(i) => setRefFilePage(r.id, i)} />
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "rules" && <RulesList rules={rules} onDelete={(id) => void handleDeleteRule(id)} />}

      <EditNameDialog open={editTarget !== null} row={editTarget} onClose={() => setEditTarget(null)} onSave={(name, unit) => void handleSaveEdit(name, unit)} />
      <MergeDialog open={mergeTarget !== null} row={mergeTarget} candidates={aggregated} onClose={() => setMergeTarget(null)} onSave={(name) => void handleSaveMerge(name)} />
      <CategoryDialog
        open={categoryTarget !== null}
        row={categoryTarget}
        current={categoryTarget ? categorizeRow(categoryTarget, rules) : null}
        onClose={() => setCategoryTarget(null)}
        onSave={(category) => void handleSaveCategory(category)}
      />
    </div>
  );
}
