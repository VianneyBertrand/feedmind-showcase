import { describe, it, expect } from "vitest";
import { cn } from "@/lib/utils";

/** `cn` has to know the names of DESIGN.md, or a caller cannot override a base class. */
describe("cn", () => {
  it("lets a caller override a named spacing", () => {
    expect(cn("w-72 p-md", "p-0")).toBe("w-72 p-0");
    expect(cn("px-sm py-xs", "px-0")).toBe("py-xs px-0");
    expect(cn("gap-md", "gap-xl")).toBe("gap-xl");
  });

  it("keeps a colour next to a type composite", () => {
    expect(cn("text-title-xl text-foreground")).toBe("text-title-xl text-foreground");
  });
});
