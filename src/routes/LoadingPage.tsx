import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { PageHeader } from "@/shared/ui/PageHeader";
import { SearchInput } from "@/shared/ui/SearchInput";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Button } from "@/shared/ui/Button";
import { Card } from "@/shared/ui/Card";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useToast } from "@/shared/ui/Toast";
import { useConfirm } from "@/shared/ui/ConfirmDialog";
import { ShareIconButton } from "@/shared/ui/ShareIconButton";
import { GroupPill } from "@/shared/ui/GroupPill";
import { loadingRepository, groupRepository } from "@/db/repositories";
import { useLoadingLists } from "@/features/loading/useLoadingLists";
import { LoadingListDialog } from "@/features/loading/LoadingListDialog";
import { useLoadingDialogDraftStore } from "@/features/loading/useLoadingDialogDraftStore";
import { LoadingListViewDialog } from "@/features/loading/LoadingListViewDialog";
import { LoadingShareCard } from "@/features/loading/LoadingShareCard";
import { useLoadingShare } from "@/features/loading/useLoadingShare";
import type { LoadingList } from "@/entities/loading-list";
import type { Group } from "@/entities/group";
import { formatDateOnly } from "@/shared/lib/date";
import "./LoadingPage.css";

export default function LoadingPage() {
  const [query, setQuery] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const { lists, reload } = useLoadingLists(query, { includeArchived });
  const [editTarget, setEditTarget] = useState<LoadingList | null | undefined>(undefined);
  const setOpenTarget = useLoadingDialogDraftStore((s) => s.setOpenTarget);
  const [viewTarget, setViewTarget] = useState<LoadingList | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const groupsById = new Map(groups.map((g) => [g.id, g]));
  const showToast = useToast();
  const confirm = useConfirm();
  const { cardRef, activeList, activeItems, sharing, share } = useLoadingShare();
  const location = useLocation();
  const navigate = useNavigate();

  const openDialogFor = (target: LoadingList | null) => {
    setEditTarget(target);
    setOpenTarget(target ? target.id : "new");
  };
  const closeDialog = () => {
    setEditTarget(undefined);
    setOpenTarget(null);
  };

  useEffect(() => {
    groupRepository.list({ includeArchived: true }).then(setGroups);
  }, []);

  // Reopen the "ახალი/რედაქტირება" dialog automatically if it was open
  // before navigating away (e.g. to "ამოკითხვა") and back, instead of
  // leaving the user to tap "+ სია"/"რედაქტირება" again every time.
  useEffect(() => {
    const target = useLoadingDialogDraftStore.getState().openTarget;
    if (target === null) return;
    if (target === "new") {
      setEditTarget(null);
      return;
    }
    loadingRepository.getList(target).then((list) => {
      if (list) setEditTarget(list);
      else setOpenTarget(null);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A "🚚" job card on the Jobs page links here with the specific list's id
  // in router state - open that list's view dialog directly instead of
  // just landing on the generic Loading page. Cleared from history state
  // immediately after so it doesn't re-trigger on back/forward navigation.
  useEffect(() => {
    const openListId = (location.state as { openListId?: string } | null)?.openListId;
    if (!openListId) return;
    loadingRepository.getList(openListId).then((list) => {
      if (list) setViewTarget(list);
    });
    navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  const handleArchive = async (list: LoadingList) => {
    await loadingRepository.archiveList(list.id);
    reload();
  };

  const handleRestore = async (list: LoadingList) => {
    await loadingRepository.restoreList(list.id);
    reload();
  };

  const handleDelete = async (list: LoadingList) => {
    const ok = await confirm({
      title: "სიის სამუდამო წაშლა",
      message: `„${list.title}“ სამუდამოდ წაიშლება - ეს ქმედება ვერ გაუქმდება.`,
      danger: true
    });
    if (!ok) return;
    await loadingRepository.deleteList(list.id);
    showToast("სია წაიშალა.", "ok");
    reload();
  };

  const handleShare = async (list: LoadingList) => {
    try {
      const outcome = await share(list);
      if (outcome === "shared") showToast("გაზიარება გაიხსნა.", "ok");
      else if (outcome === "downloaded-only")
        showToast("სურათი ჩამოიტვირთა. ეს მოწყობილობა/ბრაუზერი პირდაპირ გაზიარებას ვერ უჭერს მხარს.", "warn");
    } catch (error) {
      console.error("Loading share failed:", error);
      showToast("გაზიარება ვერ განხორციელდა, სცადე თავიდან.", "warn");
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Plans"
        title="დატვირთვა"
        actions={
          <Button variant="primary" onClick={() => openDialogFor(null)}>
            + სია
          </Button>
        }
      />

      <div className="loading-page__controls">
        <SearchInput placeholder="მოძებნე სათაურით…" onSearch={setQuery} />
        <label className="loading-page__archived-toggle">
          <input type="checkbox" checked={includeArchived} onChange={(e) => setIncludeArchived(e.target.checked)} />
          დაარქივებულების ჩვენება
        </label>
      </div>

      {lists.length === 0 && <EmptyState title="სია არ მოიძებნა" description="დაამატე პირველი დატვირთვის სია ზემოთა ღილაკით." />}

      <div className="loading-page__list">
        {lists.map((list) => (
          <Card key={list.id} className="loading-page__row">
            <button type="button" className="loading-page__row-tap" onClick={() => setViewTarget(list)}>
              <div className="loading-page__row-head">
                <strong>{list.title}</strong>
                {list.archivedAt && <StatusBadge label="დაარქივებული" tone="danger" />}
              </div>
              <div className="loading-page__row-sub">
                {list.loadingDate && <span className="loading-page__row-meta">{formatDateOnly(list.loadingDate)} · დატვირთვა</span>}
                {list.groupId && groupsById.get(list.groupId) && (
                  <GroupPill
                    group={groupsById.get(list.groupId)!}
                    className="loading-page__row-group"
                    longClassName="loading-page__row-group--long"
                  />
                )}
              </div>
            </button>
            <div className="loading-page__row-actions">
              <ShareIconButton onClick={() => void handleShare(list)} disabled={sharing} />
              <Button onClick={() => openDialogFor(list)}>რედაქტირება</Button>
              {list.archivedAt ? (
                <>
                  <Button onClick={() => void handleRestore(list)}>აღდგენა</Button>
                  <Button variant="danger" onClick={() => void handleDelete(list)}>
                    სამუდამო წაშლა
                  </Button>
                </>
              ) : (
                <Button variant="danger" onClick={() => void handleArchive(list)}>
                  დაარქივება
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      <LoadingListViewDialog list={viewTarget} onClose={() => setViewTarget(null)} onEdit={(list) => openDialogFor(list)} />
      <LoadingListDialog open={editTarget !== undefined} onClose={closeDialog} list={editTarget} onSaved={reload} />

      {/* Offscreen - only used as html2canvas's rasterization source when sharing. */}
      <LoadingShareCard ref={cardRef} title={activeList?.title ?? ""} items={activeItems} specialNote={activeList?.specialNote} />
    </div>
  );
}
