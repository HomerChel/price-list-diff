"use strict";
const el = (id) => document.getElementById(id);
const sample = [
  "sku,price\nA-100,40\nA-200,18.50\nA-300,21\nB-150,35\nB-200,32\nC-100,12.90\nC-220,60\nD-340,45",
  "sku;price\nA-100;44\nA-200;18,50\nA-300;19\nB-150;42\nB-200;32\nB-200;33\nC-220;TBC\nD-340;45\nE-400;11",
];
const { parse, compare, matches, asCSV, asJSON } = PriceDiff;
const pageSize = 50;
let data = [],
  version = 0,
  offset = 0,
  view = [];

function paint() {
  const stats = el("stats"),
    rows = el("rows"),
    filter = el("filter").value;
  stats.replaceChildren();
  rows.replaceChildren();
  for (const [title, total] of [
    ["Unique SKUs", data.length],
    [
      "Price changes",
      data.filter((r) => ["Increase", "Decrease"].includes(r.status)).length,
    ],
    [
      "Added / missing",
      data.filter((r) => ["Added", "Missing"].includes(r.status)).length,
    ],
    ["Needs review", data.filter((r) => r.status === "Review").length],
  ]) {
    const box = document.createElement("div"),
      b = document.createElement("b");
    b.textContent = total;
    box.append(b, title);
    stats.append(box);
  }
  view = matches(data, filter, el("search").value);
  for (const r of view.slice(offset, offset + pageSize)) {
    const tr = rows.insertRow();
    tr.dataset.type = r.status;
    const delta = r.status === "Increase" ? "+" + r.change : r.change;
    for (const val of [
      r.sku,
      r.previous_price,
      r.new_price,
      delta,
      r.note || r.status,
    ])
      tr.insertCell().textContent = val || "—";
  }

  const end = Math.min(offset + pageSize, view.length);
  el("count").textContent = view.length
    ? offset +
      1 +
      "–" +
      end +
      " of " +
      view.length +
      " matches · Downloads include all matches"
    : "No matching SKUs. Clear the search or change the filter.";
  el("pager").hidden = view.length <= pageSize;
  el("back").disabled = offset === 0;
  el("more").disabled = end >= view.length;
  el("json").disabled = el("download").disabled = !view.length;
}
async function refresh(demo = false) {
  const ticket = ++version;
  data = [];
  el("alert").textContent = "";
  document.querySelector("main").hidden = true;
  el("filter").value = "All";
  el("search").value = "";
  offset = 0;
  view = [];
  const files = [el("old").files[0], el("next").files[0]];
  el("mode").textContent = demo
    ? "SAMPLE DATA · Two supplier lists"
    : "YOUR FILES · Select both lists";
  if (!demo && !files.every(Boolean)) return;
  try {
    const maps = await Promise.all(
      files.map(async (f, i) => {
        try {
          if (!demo && f.size > 2 * 1024 * 1024)
            throw Error("Maximum size is 2 MiB.");
          return parse(
            demo
              ? sample[i]
              : new TextDecoder("utf-8", { fatal: true }).decode(
                  await f.arrayBuffer(),
                ),
          );
        } catch (e) {
          throw Error((i ? "New" : "Previous") + " list — " + e.message);
        }
      }),
    );
    if (ticket !== version) return;
    data = compare(...maps);
    paint();
    document.querySelector("main").hidden = false;
    if (!demo) el("mode").textContent = "YOUR FILES · Comparison ready";
  } catch (e) {
    if (ticket === version) el("alert").textContent = e.message;
  }
}

function download(format) {
  if (!view.length) return;
  const csv = format === "csv";
  const file = new Blob([csv ? asCSV(view) : asJSON(view)], {
    type: csv ? "text/csv;charset=utf-8" : "application/json",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "price-diff." + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
el("download").onclick = () => download("csv");
el("json").onclick = () => download("json");
el("filter").onchange = el("search").oninput = () => {
  offset = 0;
  paint();
};
el("back").onclick = () => {
  offset -= pageSize;
  paint();
};
el("more").onclick = () => {
  offset += pageSize;
  paint();
};
el("old").onchange = el("next").onchange = () => refresh();
el("reset").onclick = () => {
  el("old").value = el("next").value = "";
  refresh(true);
};
el("reset").click();
