import { esc, external, repositoryLink, route } from "./shared.mjs";

const minorTitleWords = new Set(
  "a an and as at but by for from in into nor of on onto or per so than the to via with without yet".split(" "),
);

export function titleCase(title) {
  const pattern = /[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g;
  const words = [...title.matchAll(pattern)];
  const last = words.at(-1)?.index;
  return title.replace(pattern, (word, offset) => {
    // Preserve acronyms and mixed-case research names such as LiDAR and MulDet3D.
    if (/[A-Z]/.test(word.slice(1))) return word;
    const lower = word.toLowerCase();
    const boundary = offset === words[0].index || offset === last || /[:.!?—–]\s*$/.test(title.slice(0, offset));
    return !boundary && minorTitleWords.has(lower) ? lower : lower[0].toUpperCase() + lower.slice(1);
  });
}

export function bibtex(record, lang = "en") {
  const fields = { ...record.fields };
  if (lang === "zh" && record.zh) {
    fields.title = record.zh.title;
    fields.author = record.zh.authors.join(" and ");
    if (fields.journal) fields.journal = record.zh.venue;
    if (fields.booktitle) fields.booktitle = record.zh.venue;
    if (fields.note === "In Chinese") fields.note = "中文";
  }
  return `@${record.type}{${record.id},\n${Object.entries(fields)
    .map(([key, value]) => `  ${key} = {${value}}`)
    .join(",\n")}\n}\n`;
}

export function publication(record) {
  const f = record.fields,
    venue = f.journal || f.booktitle || "";
  const category =
    /under review|submitted|submitting|in preparation|ongoing/i.test(f.note || "") || record.type === "unpublished"
      ? "manuscripts"
      : /arxiv|preprint/i.test(venue) || f.arxiv
        ? "preprints"
        : ["inproceedings", "incollection", "conference"].includes(record.type)
          ? "conferences"
          : "journals";
  const authors = f.author.split(/\s+and\s+/).map((author) => {
    const parts = author.split(",").map((p) => p.trim());
    const name = parts.length === 2 ? `${parts[1]} ${parts[0]}` : author;
    return { name, self: name === "Siyuan Meng" };
  });
  return {
    ...record,
    ...f,
    title: titleCase(f.title),
    venue,
    category,
    authors,
    url: f.doi
      ? `https://doi.org/${f.doi}`
      : record.url || f.html || (f.arxiv ? `https://arxiv.org/abs/${f.arxiv}` : null),
  };
}

export const sortedPapers = (data) =>
  data.publications.map(publication).sort((a, b) => Number(b.year) - Number(a.year));

export function publicationStatus(paper, lang) {
  const note = paper.note || "";
  let labels;
  if (/under review.*major revision/i.test(note)) labels = ["Under review after major revision", "大修后在审"];
  else if (/under review/i.test(note)) labels = ["Under review", "审稿中"];
  else if (/submitted/i.test(note)) labels = ["Submitted", "已投稿"];
  else if (/submitting/i.test(note)) labels = ["Preparing for submission", "准备投稿"];
  else if (/accepted/i.test(note)) labels = ["Accepted", "已接收"];
  else if (paper.category === "manuscripts") labels = ["In preparation", "研究准备中"];
  else if (paper.category === "preprints") labels = ["Preprint", "预印本"];
  else labels = ["Published", "已发表"];
  return labels[lang === "zh" ? 1 : 0];
}

export function paperCard(paper, ui, lang) {
  const zh = lang === "zh" && paper.zh;
  const title = zh ? zh.title : paper.title;
  const authors = zh ? zh.authors.map((name) => ({ name, self: name === "蒙思源" })) : paper.authors;
  const note = paper.category === "manuscripts" || /accepted/i.test(paper.note || "")
    ? publicationStatus(paper, lang)
    : paper.note;
  const venue = zh
    ? `${zh.venue}，${paper.year}${
        paper.volume ? `，${paper.volume}${paper.number ? `(${Number(paper.number)})` : ""}` : ""
      }${paper.pages ? `：${paper.pages.replaceAll("--", "–")}` : ""}`
    : `${paper.venue}${note ? ` · ${note}` : ""}`;
  return `<article class="pub" id="paper-${paper.id}" data-category="${paper.category}">
  <div class="year">${paper.year}</div><div class="pub-copy" id="${paper.id}"><h3>${esc(title)}</h3>
  <p>${authors.map((a) => (a.self ? `<strong>${esc(a.name)}</strong>` : esc(a.name))).join(zh ? "，" : ", ")}</p>
  <p class="venue">${esc(venue)}</p><div class="paper-resources"><details class="citation"><summary>BibTeX</summary><pre>${esc(
    bibtex(paper, lang),
  )}</pre></details>${repositoryLink(paper.repository, lang)}</div></div>
  ${
    paper.url ? external(paper.url, "↗", `class="paper-link" aria-label="${esc(`${ui.read}: ${title}`)}"`) : ""
  }</article>`;
}

export function publications(data, lang, { archive = false } = {}) {
  const ui = data.site[lang].publications,
    papers = sortedPapers(data);
  return `<section class="section" id="publications" ${
    archive ? `aria-label="${ui.search_label}"` : 'aria-labelledby="publications-title"'
  }>
  <div class="section-head">${
    archive ? "" : `<div><div class="eyebrow">${ui.eyebrow}</div><h2 id="publications-title">${ui.title}</h2></div>`
  }
  <div class="pub-controls" role="group" aria-label="${ui.filter_label}">${ui.filters
    .map(
      (f, i) =>
        `<button type="button" class="filter${i === 0 ? " active" : ""}" data-filter="${f.id}" aria-pressed="${
          i === 0
        }">${f.label}</button>`,
    )
    .join("")}</div></div>
  <div class="publication-search"><label for="paper-search">${
    ui.search_label
  }</label><input id="paper-search" type="search" placeholder="${
    ui.placeholder
  }" autocomplete="off"><span id="paper-count" role="status" data-suffix="${ui.count_suffix}">${papers.length} ${
    ui.count_suffix
  }</span></div>
  <div id="papers">${papers.map((p) => paperCard(p, ui, lang)).join("")}</div><p id="no-papers" hidden>${ui.empty}</p>
  <div class="actions"><a class="text-link" href="/assets/portfolio/publications${lang === "zh" ? "-zh" : ""}.bib" download>${
    ui.download
  }</a>${external(data.site.scholar, "Google Scholar ↗", 'class="text-link"')}
  ${archive ? "" : `<a class="text-link" href="${route(lang, "publications")}">${ui.archive}</a>`}</div></section>`;
}
