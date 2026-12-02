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
import { buildCsv, downloadCsv } from "@/features/auftrag-parser/csv";
import type { AggregatedRow, FileParseResult } from "@/features/auftrag-parser/types";
import { EditNameDialog } from "@/features/auftrag-parser/EditNameDialog";
import { MergeDialog } from "@/features/auftrag-parser/MergeDialog";
import { RulesList } from "@/features/auftrag-parser/RulesList";
import "./AuftragParserPage.css";

type Tab = "result" | "rules";

export default function AuftragParserPage() {
  const [files, setFiles] = useState<FileParseResult[]>([]);
  const [rules, setRules] = useState<ParserRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("result");
  const [editTarget, setEditTarget] = useState<AggregatedRow | null>(null);
  const [mergeTarget, setMergeTarget] = useState<AggregatedRow | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const showToast = useToast();

  const reloadRules = () => {
    parserRuleRepository.list().then(setRules);
  };

  useEffect(() => {
    reloadRules();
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
    await parserRuleRepository.create({ kind: "merge", pattern: (mergeTarget.id || mergeTarget.name).toLowerCase(), replacement: canonicalName });
    setMergeTarget(null);
    reloadRules();
    showToast("გაერთიანებულია.", "ok");
  };

  const handleDeleteRule = async (id: string) => {
    await parserRuleRepository.delete(id);
    reloadRules();
  };

  const handleExport = () => {
    downloadCsv(`masalebi-${new Date().toISOString().slice(0, 10)}.csv`, buildCsv(visible));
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
        <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={loading}>
          {loading ? "მუშავდება…" : "+ PDF-ების არჩევა"}
        </Button>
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
                {f.status === "ok" ? (
                  <>
                    ✓ {f.parsed.meta.fileName} - {f.parsed.rows.length} პოზიცია{f.parsed.meta.adresse ? ` (${f.parsed.meta.adresse})` : ""}
                  </>
                ) : (
                  <>
                    ✕ {f.fileName} - {f.message}
                  </>
                )}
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
          <button type="button" className={tab === "rules" ? "auftrag-parser-page__tab--active" : ""} onClick={() => setTab("rules")}>
            წესები{rules.length > 0 ? ` (${rules.length})` : ""}
          </button>
        </div>
      )}

      {tab === "result" && files.some((f) => f.status === "ok") && (
        <>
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
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "rules" && <RulesList rules={rules} onDelete={(id) => void handleDeleteRule(id)} />}

      <EditNameDialog open={editTarget !== null} row={editTarget} onClose={() => setEditTarget(null)} onSave={(name, unit) => void handleSaveEdit(name, unit)} />
      <MergeDialog open={mergeTarget !== null} row={mergeTarget} candidates={aggregated} onClose={() => setMergeTarget(null)} onSave={(name) => void handleSaveMerge(name)} />
    </div>
  );
}
