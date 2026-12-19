"use strict";
const PriceDiff = (() => {
  function parse(text) {
    text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const first = text.split("\n", 1)[0],
      delim = first.replace(/"(?:[^"]|"")*"/g, "").includes(";") ? ";" : ",";
    if (text.includes("\x00")) throw Error("Unexpected null byte.");
    let lines = [],
      row = [],
      field = "",
      inQuotes = false,
      closed = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c !== '"') field += c;
        else if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
          closed = true;
        }
        continue;
      }
      if (c === delim || c === "\n") {
        if (row.length >= 256 || lines.length > 5000)
          throw Error("Too many columns or records.");
        row.push(field.trim());
        field = "";
        closed = false;
        if (c === "\n") {
          if (row.length > 1 || row[0]) lines.push(row);
          row = [];
        }
      } else if (closed) throw Error("Unexpected text after closing quote.");
      else if (c === '"') {
        if (field) throw Error("Unexpected quote.");
        inQuotes = true;
      } else field += c;
    }
    if (inQuotes) throw Error("Unclosed quote.");
    if (field || closed || row.length) {
      row.push(field.trim());
      lines.push(row);
    }
    if (lines.length < 2 || lines.length > 5001)
      throw Error("Expected a header and 1–5,000 data rows.");
    const header = lines.shift().map((x) => x.toLowerCase());
    for (const col of ["sku", "price"])
      if (header.filter((x) => x === col).length !== 1)
        throw Error("Expected one sku column and one price column.");
    if (header.length > 256) throw Error("Too many columns.");
    const skuIndex = header.indexOf("sku"),
      priceIndex = header.indexOf("price");
    const map = new Map();
    lines.forEach((r, i) => {
      if (r.length !== header.length)
        throw Error("Column count mismatch in record " + (i + 1) + ".");
      const sku = r[skuIndex],
        s = r[priceIndex].replace(",", ".");
      if (!sku || sku.length > 80 || /[\x00-\x1f]/.test(sku))
        throw Error("Invalid SKU in record " + (i + 1) + ".");
      let cents = null;
      if (/^\d{1,10}(\.\d{1,2})?$/.test(s)) {
        let [whole, frac = ""] = s.split(".");
        cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
      }
      map.set(
        sku,
        map.has(sku) ? "Duplicate" : cents === null ? "Invalid price" : cents,
      );
    });
    return map;
  }

  function classify(previous, current) {
    if (typeof previous === "string" || typeof current === "string")
      return "Review";
    if (previous === undefined) return "Added";
    if (current === undefined) return "Missing";
    if (current > previous) return "Increase";
    if (current < previous) return "Decrease";
    return "Unchanged";
  }

  function compare(before, after) {
    const money = (cents) =>
      Number.isInteger(cents) ? (cents / 100).toFixed(2) : null;
    const output = [];
    for (const sku of new Set([...before.keys(), ...after.keys()])) {
      const previous = before.get(sku),
        current = after.get(sku);
      const issues = [];
      if (typeof previous === "string") issues.push("Previous: " + previous);
      if (typeof current === "string") issues.push("New: " + current);
      output.push({
        sku,
        previous_price: money(previous),
        new_price: money(current),
        change:
          Number.isInteger(previous) && Number.isInteger(current)
            ? money(current - previous)
            : null,
        status: classify(previous, current),
        note: issues.join(" / "),
      });
    }
    return output;
  }

  function asCSV(records) {
    const fields = [
      "sku",
      "previous_price",
      "new_price",
      "change",
      "status",
      "note",
    ];
    const quote = (value) => '"' + value.replaceAll('"', '""') + '"';
    const rows = [fields.map(quote).join(",")];
    for (const record of records) {
      const values = fields.map((field) => {
        let value = record[field] ?? "";
        if (field === "sku" && /^[=+@\-]/.test(value)) value = "'" + value;
        return quote(value);
      });
      rows.push(values.join(","));
    }
    return "\uFEFF" + rows.join("\r\n");
  }

  function matches(records, status, text) {
    const key = text.trim().toLowerCase();
    return records.filter(
      (row) =>
        (status === "All" || row.status === status) &&
        row.sku.toLowerCase().includes(key),
    );
  }
  const asJSON = (records) => JSON.stringify(records, null, 2);
  return { parse, compare, matches, asCSV, asJSON };
})();
if (typeof module !== "undefined") module.exports = PriceDiff;
