import { z } from "zod";
import type { StudioData } from "./stats";

const clean = (text: string) => text.replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
const tagText = (text: string) => clean(text).replace(/[,#"]/g, " ").replace(/\s+/g, " ").trim();
export const tagCost = (tags: string[]) => tags.map(tag => tag.includes(" ") ? '"' + tag + '"' : tag).join(",").length;
export const statsSeoSchema = z.object({
  title: z.string().trim().min(1).max(100).regex(/^[^<>\r\n]+$/),
  description: z.string().trim().min(1).max(5000).regex(/^[^<>]+$/)
    .refine(value => new TextEncoder().encode(value).length <= 5000),
  tags: z.array(z.string().trim().min(1).max(60).regex(/^[^,<>#"\r\n]+$/)).max(15)
    .refine(tags => tagCost(tags) <= 500),
});
export type StatsSeo = z.infer<typeof statsSeoSchema>;

export function statsSeo(data: StudioData): StatsSeo {
  const race = "years" in data;
  const count = race ? Math.min(data.topN, data.items.length) : data.items.length;
  const topic = clean(data.title) || "Ranking";
  const unit = clean(data.unit);
  const channel = clean(data.channelName);
  const years = race ? data.years[0] + "–" + data.years.at(-1) : "";
  const style = race ? "Bar Chart Race" : "3D Comparison";
  const ranked = data.items.map(item => ({
    name: clean(item.name), value: "values" in item ? item.values.at(-1)! : item.value,
  })).sort((a,b) => b.value - a.value);
  const names = ranked.slice(0, count).map(item => item.name).filter(Boolean);
  const range = years && !topic.includes(years) && !topic.includes(years.replace("–", "-")) ? " (" + years + ")" : "";
  const suffix = topic.toLowerCase().includes(style.toLowerCase()) ? "" : " | " + style;
  const prefix = /^(most|least|largest|biggest|richest|fastest|tallest|highest|best[ -]selling)\s/i.test(topic)
    ? "Top " + count + " " : "";
  const heading = prefix + (prefix ? topic.replace(/\b[a-z]/g, letter => letter.toUpperCase()) : topic);
  const title = heading + range + suffix;
  const list = names.slice(0, 3).sort().map(name => /^(United States|United Kingdom|Philippines|Netherlands)$/.test(name) ? "the " + name : name)
    .join(", ").replace(/, ([^,]+)$/, " and $1");
  const metric = /^[A-Z][a-z]+$/.test(unit) ? unit.toLowerCase() : unit;
  const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 4 });
  const low = ranked.at(-1)!.value;
  const high = ranked[0].value;
  const span = (low === high ? "Tied at " + low.toLocaleString("en-US") :
    "From " + compact.format(low) + " to " + compact.format(high)) + (metric ? " " + metric : "");
  const intro = race
    ? heading + range + ". Follow the top " + count + " in this animated bar chart race. Who finishes first?"
    : span + " — see how " + count + " entries stack up in this 3D comparison.";
  const description = [
    race ? intro : heading + "\n" + intro,
    list && "Featuring " + list + ". Which ranking surprised you most?",
    data.source && clean(data.source) && "Data source: " + clean(data.source),
    channel ? "Subscribe to " + channel + " for more animated rankings." : "Subscribe for more animated rankings.",
    (race ? "#BarChartRace" : "#3DComparison") + " #DataVisualization #Shorts",
  ].filter(Boolean).join("\n\n");
  const tags: string[] = [];
  const seen = new Set<string>();
  const subject = topic.replace(/^top\s+\d+\s+/i, "");
  const topicTags = [
    [/\b(population|populated|populous)\b/i, "population ranking", "population comparison"],
    [/\b(gdp|gross domestic product)\b/i, "GDP ranking", "gross domestic product"],
    [/\b(subscribers?|subscribed)\b/i, "subscriber count", "subscriber rankings"],
    [/\b(countries|nations)\b/i, "country comparison", "country rankings"],
  ] as const;
  const related = topicTags.flatMap(([pattern, ...terms]) => pattern.test(topic + " " + unit) ? terms : []);
  for (const phrase of [topic, subject, unit, style, ...related, years && subject + " " + years,
    names.length >= 2 && names[0] + " vs " + names[1], ...names.slice(0, 3),
    channel, "data visualization", race ? "historical rankings" : "3D towers",
    "animated rankings", "statistics shorts", "top " + count]) {
    const tag = tagText(phrase || "");
    if (!tag || tag.length > 60 || seen.has(tag.toLowerCase()) || tagCost([...tags, tag]) > 500) continue;
    seen.add(tag.toLowerCase());
    tags.push(tag);
    if (tags.length === 15) break;
  }
  return { title, description, tags };
}
