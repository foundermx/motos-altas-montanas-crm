import { describe, expect, it } from "vitest";

import { pageWindow } from "../pagination";

describe("pageWindow", () => {
  it("lists every page when they fit", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("collapses the tail near the start", () => {
    expect(pageWindow(1, 9)).toEqual([1, 2, 3, 4, 5, "…", 9]);
    expect(pageWindow(4, 9)).toEqual([1, 2, 3, 4, 5, "…", 9]);
  });

  it("keeps a window around the current page in the middle", () => {
    expect(pageWindow(5, 9)).toEqual([1, "…", 4, 5, 6, "…", 9]);
    expect(pageWindow(50, 100)).toEqual([1, "…", 49, 50, 51, "…", 100]);
  });

  it("collapses the head near the end", () => {
    expect(pageWindow(6, 9)).toEqual([1, "…", 5, 6, 7, 8, 9]);
    expect(pageWindow(9, 9)).toEqual([1, "…", 5, 6, 7, 8, 9]);
  });
});
