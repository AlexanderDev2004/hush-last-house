import { describe, expect, it } from "vitest";
import { prepareReport, ReportError } from "../src/server/reports.ts";

function dataUrl(bytes = [1, 2, 3], mime = "image/png") {
  return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
}

describe("bug report payloads", () => {
  it("builds a bug issue with a validated attachment", () => {
    const report = prepareReport({
      kind: "bug",
      title: "  The foyer door will not open  ",
      description: "I pressed E at the door.\nNothing happened.",
      attachments: [{ name: "screenshot.png", data: dataUrl() }],
    });

    expect(report.title).toBe("[Bug] The foyer door will not open");
    expect(report.body).toContain("**Type:** Bug");
    expect(report.body).toContain("I pressed E at the door.\nNothing happened.");
    expect(report.attachments).toHaveLength(1);
    expect(report.attachments[0].name).toBe("1-screenshot.png");
    expect(report.attachments[0].buffer).toEqual(Buffer.from([1, 2, 3]));
  });

  it("builds a feature request without attachments", () => {
    const report = prepareReport({
      kind: "feature",
      title: "Add a lobby timer",
      description: "Show how long everyone has been waiting.",
    });

    expect(report.title).toBe("[Feature] Add a lobby timer");
    expect(report.body).toContain("**Type:** Feature request");
    expect(report.attachments).toEqual([]);
  });

  it("rejects invalid reports and unsupported attachments", () => {
    expect(() => prepareReport({ kind: "other", title: "x", description: "y" })).toThrow(ReportError);
    expect(() => prepareReport({ kind: "bug", title: "", description: "y" })).toThrow(ReportError);
    expect(() => prepareReport({ kind: "bug", title: "x", description: "" })).toThrow(ReportError);
    expect(() => prepareReport({
      kind: "bug",
      title: "x",
      description: "y",
      attachments: [{ name: "notes.txt", data: dataUrl([1], "text/plain") }],
    })).toThrow(ReportError);
  });
});
