/**
 * Keeps the Business Ideas list on-topic.
 * Feeds (Reddit, Show HN, Product Hunt) mix real ideas with weekly threads, help requests,
 * venting, hobby demos and deep-tech posts. This pure scorer removes the noise without an AI key.
 * Items that were already tagged by AI are trusted and never re-judged here.
 */

export interface IdeaLike {
  id: string;
  source: string;
  title: string;
  link: string;
  description: string;
  aiTagged?: boolean;
  isBusinessIdea?: boolean;
}

// Recurring moderator / community threads – never an idea.
const META_THREAD =
  /(talent tuesday|monday mentorship|sunday steam|success saturday|feedback friday|thankful thursday|moderator applications|promote your business|self[- ]?promotion|megathread|weekly thread|monthly thread|share your .{0,40}(experience|projects?|successes)|drop your .{0,30}(apps?|websites?|projects?)|what'?s the project you|show off your|introduce yourself|^ever (feel|wonder)|ask anything|\bamas?\b|\bsubmit your tool\b|\|\s*(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},\s*\d{4})/i;

// Personal help requests, venting and generic discussion starters.
const HELP_OR_VENT =
  /^(how (are|do|does|did|can|should|would|to|much|many|long)\b|should (i|we)\b|is (my|it|this)\b|am i\b|can (i|someone|anyone)\b|anyone (else|know|sourced|here|have|using|tried)|does anyone|do you\b|what (are|is|do|does|would|should)\b|which\b|why\b|any (advice|tips|recommendations|suggestions)|need (help|advice)|help\b|a little guidance|i'?m \d+ months in)|(\bvent\b|\brant\b|throw in the towel|burn(ed|t)?[- ]?out|depress|get a regular job|pay off debt|internship|resume|slow ?down|falling off a cliff|charge ?back|lawsuit|\bleads\b|legit\b|a scam|overhyped|fight for my life|guidance or advice)/i;

// A question title on Reddit is a discussion unless it is validating a concrete idea.
const IDEA_SEEKING =
  /(business ideas?|startup ideas?|side hustles?|ideas? for|what business|business (which|that can)|would you (use|pay|buy)|validate)/i;

// Clear "someone made / launched / pitches a thing" signals.
const STRONG_SIGNAL =
  /(\bi (built|made|created|launched|developed|designed|started|founded)\b|\bwe (built|made|launched|created)\b|\b(i'?m|we'?re|just|finally) launch(ed|ing)\b|\blaunched my\b|introducing|\bmy (app|startup|saas|product|tool|platform|store)\b|business idea|startup idea|side hustle|would you (use|pay|buy)|validate|looking for (a )?co-?founder)/i;

// Words that describe something sellable.
const COMMERCIAL =
  /\b(saas|startup|subscription|customers?|clients?|revenue|mrr|arr|marketplace|platform|apps?|tool|ecommerce|e-commerce|stores?|shop|brand|pricing|b2b|b2c|agency|freelanc\w*|dropship\w*|newsletter|course|booking|invoice\w*|payments?|automat\w*|crm|workflow|dashboard|analytics|compliance|inventory|reports?|reminders?|marketing|sales|support|services?|products?|users?|teams?|finance|invest\w*|woocommerce|shopify|stripe|business)\b/gi;

// Research / infrastructure / hobby demos that are not business ideas.
const OFF_TOPIC =
  /\b(kernel|cve|gpu|inference|homomorphic|embedding|transformer|rust|c#|three\.js|postgres|modbus|scada|firmware|compiler|vulnerabilit\w*|physics engine|cheat ?sheet|case converter|fan-made|gta|steam|games?|movies?|minesweeper|aquarium|wallpaper|irc|radio wheel|alien|portfolio|personal (website|blog|site)|font|satellite|llms?|open[- ]hardware|robot)\b/gi;

const SOURCE_BONUS: Record<string, number> = {
  "Product Hunt": 3,
  "Show HN": 2,
  "r/SideProject": 1,
};

const count = (re: RegExp, text: string): number => (text.match(re) || []).length;

/** Removes feed leftovers such as "Discussion | Link" and stray whitespace. */
export function cleanIdeaDescription(text: string): string {
  return (text || "")
    .replace(/\bDiscussion\s*\|\s*Link\b/gi, "")
    .replace(/\b(Article|Comments) URL:\s*\S+/gi, "")
    .replace(/\bPoints:\s*\d+/gi, "")
    .replace(/#\s*Comments:\s*\d+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function looksLikeBusinessIdea(idea: Pick<IdeaLike, "source" | "title" | "description">): boolean {
  const title = (idea.title || "").trim();
  const description = cleanIdeaDescription(idea.description);
  if (title.split(/\s+/).filter(Boolean).length < 2 && idea.source !== "Product Hunt") return false;

  const text = `${title} ${description}`;
  if (META_THREAD.test(title)) return false;

  const isReddit = idea.source.startsWith("r/");
  const strong = STRONG_SIGNAL.test(title);
  const seeking = IDEA_SEEKING.test(title);

  if (HELP_OR_VENT.test(title) && !strong && !seeking) return false;
  if (isReddit && title.endsWith("?") && !strong && !seeking) return false;

  // General business subreddits are mostly advice/discussion: only concrete ideas or launches count.
  if ((idea.source === "r/Entrepreneur" || idea.source === "r/smallbusiness") && !strong && !seeking) {
    return false;
  }

  const commercial = Math.min(count(COMMERCIAL, text), 3);
  const offTopic = count(OFF_TOPIC, text);
  const score =
    (strong || seeking ? 3 : 0) + commercial + (SOURCE_BONUS[idea.source] || 0) - 2 * offTopic;

  return score >= (offTopic > 0 ? 4 : 3);
}

const normalise = (s: string): string =>
  s
    .toLowerCase()
    .replace(/^show hn:\s*/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Keeps real ideas only and drops duplicates (same link or same source + title). */
export function filterBusinessIdeas<T extends IdeaLike>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (item.isBusinessIdea === false) continue;
    if (!item.aiTagged && !looksLikeBusinessIdea(item)) continue;
    const key = `${item.source}::${item.link ? item.link.replace(/[?#].*$/, "") : normalise(item.title)}`;
    const titleKey = `${item.source}::t:${normalise(item.title)}`;
    if (seen.has(key) || seen.has(titleKey)) continue;
    seen.add(key);
    seen.add(titleKey);
    out.push(item);
  }
  return out;
}
