"use client";

import { docxXmlLines } from "@/core/import/docx-lines";
import { pdfLines, type PdfItem } from "@/core/import/pdf-lines";

export class UnsupportedFileError extends Error {}
export class NoTextError extends Error {}

/** Reads the text lines of a PDF or Word file, entirely in the browser. */
export async function extractLines(file: File): Promise<string[]> {
  const name = file.name.toLowerCase();
  const data = new Uint8Array(await file.arrayBuffer());
  let lines: string[];
  if (name.endsWith(".pdf") || file.type === "application/pdf") lines = await pdfFileLines(data);
  else if (name.endsWith(".docx")) lines = await docxFileLines(data);
  else throw new UnsupportedFileError(file.name);
  if (lines.join("").replace(/\s/g, "").length < 20) throw new NoTextError(file.name);
  return lines;
}

async function pdfFileLines(data: Uint8Array): Promise<string[]> {
  // Importing the worker module runs pdf.js in this page: no worker file to serve.
  await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data, disableFontFace: true, useSystemFonts: false });
  const pdf = await task.promise;
  const pages: Array<{ items: PdfItem[]; width: number }> = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const { width } = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items: PdfItem[] = [];
    for (const it of content.items) {
      if (!("str" in it) || it.str === "") continue;
      items.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]) || 10 });
    }
    pages.push({ items, width });
  }
  await task.destroy();
  return pdfLines(pages);
}

async function docxFileLines(data: Uint8Array): Promise<string[]> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(data);
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) throw new UnsupportedFileError("word/document.xml");
  return docxXmlLines(xml);
}
