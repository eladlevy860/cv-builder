/**
 * Text lines from a Word document's `word/document.xml`. Pure (works on the
 * XML string), so it runs in the browser and in tests. Paragraphs become
 * lines; list paragraphs get a "• " prefix; tabs stay as "\t" (Word CVs put
 * dates after a tab); line breaks split lines. Directional marks are removed.
 */
const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&amp;": "&" };

function decode(s: string): string {
  return s
    .replace(/&(lt|gt|quot|apos|amp);/g, (m) => ENTITIES[m])
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
}

export function docxXmlLines(xml: string): string[] {
  const lines: string[] = [];
  const body = xml.match(/<w:body>([\s\S]*)<\/w:body>/)?.[1] ?? xml;
  for (const p of body.match(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g) ?? []) {
    const isList = /<w:numPr>/.test(p);
    let text = "";
    // Text, tabs and breaks, in order.
    for (const m of p.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>|<w:br [^>]*\/>|<w:cr\/>/g)) {
      if (m[0].startsWith("<w:t")) text += decode(m[1]);
      else if (m[0] === "<w:tab/>") text += "\t";
      else text += "\n";
    }
    text = text.replace(/[‎‏⁠‪-‮⁦-⁩]/g, "").replace(/ /g, " ");
    for (const part of text.split("\n")) {
      const t = part.replace(/[ ]+/g, " ").replace(/ *\t+ */g, "\t").trim();
      if (t) lines.push(isList ? `• ${t}` : t);
    }
  }
  return lines;
}
