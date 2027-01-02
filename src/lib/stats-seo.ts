import { sizeText, diameter } from "./true-scale";
import { ruleText } from "./elimination";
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
  if ("trueScale" in data) {
    const topic=clean(data.title)||"True Scale";
    if(!data.autoSeo)return {title:topic,description:topic,tags:[]};
    return {title:topic+" | True Size Comparison #Shorts",
      description:[clean(data.hook),"Size comparison with illustrative spacing.",...data.items.map(o=>clean(o.name)+" · "+sizeText(o)+" "+(diameter(o.model)?"diameter":"height")),clean(data.source),data.branding&&clean(data.channelName),"#TrueScale #SizeComparison #Shorts"].filter(Boolean).join("\n"),
      tags:[...new Set(["size comparison","true scale","Shorts",...data.items.map(o=>tagText(o.name))])].filter(Boolean).slice(0,12)};
  }
  if ("elimination" in data) {
    const topic=clean(data.title)||"Elimination Battle";
    if (!data.autoSeo) return {title:topic,description:topic,tags:[]};
    const rules=data.rules.map((r,i)=>(i+1)+". "+clean(ruleText(r)));
    return {title:topic+" | Who survives? #Shorts",
      description:[data.items.length+" contenders. Only one can win.",clean(data.hook),...rules,clean(data.source),data.branding && clean(data.channelName),"#EliminationBattle #Shorts"].filter(Boolean).join("\n"),
      tags:[...new Set(["Elimination Battle","knockout","Shorts",...data.rules.map(r=>tagText(r.label))])].filter(Boolean).slice(0,7)};
  }
  if ("map" in data) {
    const topic=clean(data.title) || "Military timeline";
    if (!data.autoSeo) return {title:topic,description:topic,tags:[]};
    const range=data.items[0].year===data.items.at(-1)!.year ? String(data.items[0].year) : data.items[0].year+"–"+data.items.at(-1)!.year;
    const tags=[...new Set([data.actor,"history","geography","animated map",...data.items.map(e=>e.name)])].slice(0,12).map(tagText);
    const sources=[...new Set([data.reference,...data.items.map(e=>e.citation)].filter(Boolean))];
    const lines=[data.actor+" · Selected military actions. Modern borders and country markers are illustrative. Arcs show involvement, not actual routes.",
      ...data.items.map(e=>e.year+" · "+e.name+" · "+e.action+" — "+clean(e.caption)),
      clean(data.source),"Map data · Natural Earth",data.branding && clean(data.channelName),"#History #Geography #Shorts",...sources].filter(Boolean);
    let description="";
    for(const line of lines){
      const next=description ? description+"\n"+line : String(line);
      if(new TextEncoder().encode(next).length>5000) break;
      description=next;
    }
    return {title:topic+" | "+range,description,tags};
  }
  if ("quiz" in data) {
    const topic = clean(data.title) || "Quiz";
    if (!data.autoSeo) return { title: topic, description: topic, tags: [] };
    const names = data.items.map(item => clean(item.name));
    const count = names.length / 2;
    const tags: string[] = [];
    for (const text of ["higher or lower", topic, data.unit, "quiz", "shorts", ...names]) {
      const tag = tagText(text);
      if (tag && !tags.includes(tag) && tags.length < 15 && tagCost([...tags, tag]) <= 500) tags.push(tag);
    }
    const description = [topic, "Which has more? Compare each pair in " + clean(data.unit) + ". One point per correct answer.",
      names.join(", "), data.scorePrompt && "Can you score " + count + "/" + count + "? Comment your score!",
      data.source && "Source: " + clean(data.source), data.branding && clean(data.channelName),
      "#HigherOrLower #Quiz #Shorts"].filter(Boolean).join("\n\n");
    return { title: ("Higher or Lower? " + topic + " | " + count + (count === 1 ? " Round" : " Rounds")).slice(0,100).replace(/[\uD800-\uDBFF]$/, ""), description, tags };
  }
  if ("rounds" in data) {
    const title = clean(data.title) || "Head-to-head";
    if (!data.autoSeo) return { title, description: title, tags: [] };
    const names = data.items.map(item => clean(item.name));
    const match = names.join(" vs ");
    const rounds = data.multipleRounds ? data.rounds : data.rounds.slice(0, 1);
    const labels = rounds.map(round => clean(round.label));
    const tags: string[] = [];
    for (const value of [match, title, ...names, "head to head", "stats comparison", data.branding ? data.channelName : "",
      ...labels, ...rounds.map(r => r.unit)]) {
      const tag = tagText(value);
      if (tag && tag.length <= 60 && !tags.some(t => t.toLowerCase() === tag.toLowerCase()) && tagCost([...tags, tag]) <= 500) tags.push(tag);
      if (tags.length === 15) break;
    }
    const description = [match + " — " + title, "Who comes out on top? Compare " + labels.join(", ") + ".",
      "Each round is worth one point. Ties score zero.", data.source && "Data source: " + clean(data.source),
      data.branding && data.channelName && "Subscribe to " + clean(data.channelName) + " for more battles.",
      "#HeadToHead #Comparison #Shorts"].filter(Boolean).join("\n\n");
    return { title: title.includes(match) ? title : (match + " | " + title).slice(0, 100).replace(/[\uD800-\uDBFF]$/, ""), description, tags };
  }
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
