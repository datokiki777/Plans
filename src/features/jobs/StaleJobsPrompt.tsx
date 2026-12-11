import { useCallback, useEffect, useState } from "react";
import { Dialog, Button, useToast } from "@/shared/ui";
import { jobRepository } from "@/db/repositories";
import { isJobExpired, jobLastDay, type Job } from "@/entities/job";
import { formatDateOnly, todayDateOnly } from "@/shared/lib/date";
import "./StaleJobsPrompt.css";

/** The day we last checked for finished-but-unarchived jobs. Module-level on
 * purpose (like the app's other nav-surviving UI state): the check runs once
 * per app launch and then once per new calendar day, and answering "later"
 * doesn't re-ask until tomorrow or the next launch. */
let lastCheckedDay: string | null = null;

function periodLabel(job: Job): string {
  const start = job.jobDate ? formatDateOnly(job.jobDate) : "";
  const end = jobLastDay(job);
  return end && end !== job.jobDate ? `${start} – ${formatDateOnly(end)}` : start;
}

/** Offers to archive jobs whose scheduled period is over but that are still
 * not archived. Archiving goes through jobRepository.archive, so it is
 * reversible (restore brings back the previous status). */
export function StaleJobsPrompt({ onArchived }: { onArchived: () => void }) {
  const showToast = useToast();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const check = useCallback(async () => {
    const today = todayDateOnly();
    if (lastCheckedDay === today) return;
    lastCheckedDay = today;
    const groups = await Promise.all((["planned", "active", "completed"] as const).map((status) => jobRepository.list({ status })));
    const expired = groups
      .flat()
      .filter((j) => isJobExpired(j, today))
      .sort((a, b) => (a.jobDate ?? "").localeCompare(b.jobDate ?? ""));
    if (expired.length === 0) return;
    setJobs(expired);
    setSelected(new Set(expired.map((j) => j.id)));
  }, []);

  useEffect(() => {
    void check();
    // A PWA can stay alive in the background for days: re-check when the app
    // comes back to the foreground on a different day than the last check.
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [check]);

  const close = () => setJobs([]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const archiveSelected = async () => {
    if (selected.size === 0) return;
    setBusy(true);
    try {
      for (const id of selected) await jobRepository.archive(id);
      showToast(`დაარქივდა: ${selected.size}`, "ok");
      close();
      onArchived();
    } catch {
      showToast("დაარქივება ვერ მოხერხდა", "warn");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={jobs.length > 0}
      onClose={close}
      title="დასრულებული სამუშაოები"
      footer={
        <>
          <Button onClick={close} disabled={busy}>
            მოგვიანებით
          </Button>
          <Button variant="primary" onClick={archiveSelected} disabled={busy || selected.size === 0}>
            დაარქივება ({selected.size})
          </Button>
        </>
      }
    >
      <p className="stale-jobs__intro">ამ სამუშაოების დრო გავიდა, მაგრამ დაარქივებული არ არის. დაარქივდეს?</p>
      <ul className="stale-jobs__list">
        {jobs.map((job) => (
          <li key={job.id}>
            <label className="stale-jobs__item">
              <input type="checkbox" checked={selected.has(job.id)} onChange={() => toggle(job.id)} />
              <span className="stale-jobs__text">
                <strong>{job.clientSnapshot.fullName || "უსახელო"}</strong>
                <span>{periodLabel(job)}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
