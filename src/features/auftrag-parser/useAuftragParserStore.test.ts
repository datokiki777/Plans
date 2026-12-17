import { beforeEach, describe, expect, it } from "vitest";
import { useAuftragParserStore } from "./useAuftragParserStore";
import type { FileParseResult } from "./types";

const fakeFile = { fileName: "a.pdf" } as unknown as FileParseResult;

describe("useAuftragParserStore - ticked-off rest lines", () => {
  beforeEach(() => {
    useAuftragParserStore.setState({ files: [], checkedRest: [] });
  });

  it("toggleRest ticks a line and a second toggle unticks it", () => {
    const { toggleRest } = useAuftragParserStore.getState();
    toggleRest("Brauseset — 3");
    toggleRest("Mischbatterie — 1");
    expect(useAuftragParserStore.getState().checkedRest).toEqual(["Brauseset — 3", "Mischbatterie — 1"]);
    toggleRest("Brauseset — 3");
    expect(useAuftragParserStore.getState().checkedRest).toEqual(["Mischbatterie — 1"]);
  });

  it("ticks survive while files remain, and are cleared when the last file is removed", () => {
    const s = useAuftragParserStore.getState();
    s.setFiles([fakeFile]);
    s.toggleRest("Brauseset — 3");
    s.setFiles((prev) => [...prev, fakeFile]);
    expect(useAuftragParserStore.getState().checkedRest).toEqual(["Brauseset — 3"]);
    s.setFiles([]);
    expect(useAuftragParserStore.getState().checkedRest).toEqual([]);
  });
});
