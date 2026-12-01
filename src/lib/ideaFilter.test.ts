import { describe, expect, it } from "vitest";
import { cleanIdeaDescription, filterBusinessIdeas, looksLikeBusinessIdea } from "./ideaFilter";

const idea = (source: string, title: string, description = "", extra: object = {}) => ({
  id: `${source}-${title}`,
  source,
  title,
  link: "",
  description,
  ...extra,
});

describe("looksLikeBusinessIdea", () => {
  it("keeps real ideas and launches", () => {
    expect(looksLikeBusinessIdea(idea("r/SideProject", "I built a tool that turns 3D garments into products shoppers can customize"))).toBe(true);
    expect(looksLikeBusinessIdea(idea("r/Entrepreneur", "Would you use a platform that connects your business with vetted consultants?"))).toBe(true);
    expect(looksLikeBusinessIdea(idea("Product Hunt", "Obsiva", "Turn site pics + voice notes into a PDF inspection report"))).toBe(true);
  });

  it("drops weekly threads", () => {
    expect(looksLikeBusinessIdea(idea("r/Entrepreneur", "Talent Tuesday: Services and Collabs | November 10, 2026"))).toBe(false);
    expect(looksLikeBusinessIdea(idea("r/Entrepreneur", "Feedback Friday: Rate My Ideas | November 06, 2026"))).toBe(false);
    expect(looksLikeBusinessIdea(idea("r/smallbusiness", "Promote your business thread for Q4 2026"))).toBe(false);
  });

  it("drops help requests and venting", () => {
    expect(looksLikeBusinessIdea(idea("r/smallbusiness", "Is my business doing well?"))).toBe(false);
    expect(looksLikeBusinessIdea(idea("r/Entrepreneur", "How do I land a startup internship this spring?"))).toBe(false);
    expect(looksLikeBusinessIdea(idea("r/Entrepreneur", "Keep alternating between wanting to fight for my life and throw in the towel"))).toBe(false);
  });

  it("drops research and hobby demos", () => {
    expect(looksLikeBusinessIdea(idea("Show HN", "Show HN: Patchlag – Kernel CVE fix delay"))).toBe(false);
    expect(looksLikeBusinessIdea(idea("Show HN", "Show HN: A fan-made GTA 6 radio wheel with 12 playable stations"))).toBe(false);
    expect(looksLikeBusinessIdea(idea("r/SideProject", "I built a multiplayer minesweeper where everyone digs the same board"))).toBe(false);
  });
});

describe("filterBusinessIdeas", () => {
  it("removes duplicates and trusts AI-tagged items", () => {
    const a = idea("Product Hunt", "Seldon", "Behavioral QA agents for your product");
    const dup = { ...a, id: "other-id" };
    const ai = idea("r/Entrepreneur", "Is my business doing well?", "", { aiTagged: true });
    const rejected = idea("Product Hunt", "Levo", "x", { isBusinessIdea: false });
    const out = filterBusinessIdeas([a, dup, ai, rejected]);
    expect(out.map((i) => i.title)).toEqual(["Seldon", "Is my business doing well?"]);
  });

  it("cleans feed leftovers", () => {
    expect(cleanIdeaDescription("An app Discussion | Link")).toBe("An app");
  });
});
