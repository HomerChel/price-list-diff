const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, compare, matches, asCSV, asJSON } = require("./diff.js");
test("handles BOM, reordered fields, escaped quotes and quoted line breaks", () => {
  const m = parse(
    '\uFEFFprice,sku,"note;meta"\r\n0.01,"A""1","x,\ny"\r\n0,001,ok',
  );
  assert.deepEqual(
    [...m],
    [
      ['A"1', 1],
      ["001", 0],
    ],
  );
});
test("subtracts in integer cents and accepts decimal commas", () => {
  const a = parse("sku;price\n A ;0,1\nb;2,30");
  const b = parse("price,sku\n0.30,A\n1.5,b");
  assert.deepEqual(
    compare(a, b).map(
      ({ sku, previous_price, new_price, change, status, note }) => [
        sku,
        previous_price,
        new_price,
        change,
        status,
        note,
      ],
    ),
    [
      ["A", "0.10", "0.30", "0.20", "Increase", ""],
      ["b", "2.30", "1.50", "-0.80", "Decrease", ""],
    ],
  );
});
test("added, missing and unchanged are distinct, even at zero", () => {
  const rows = compare(
    parse("sku,price\nA,0\nB,0"),
    parse("sku,price\na,0\nB,0.00"),
  );
  assert.deepEqual(
    rows.map((r) => r.status),
    ["Missing", "Unchanged", "Added"],
  );
  assert.equal(JSON.parse(asJSON(rows))[0].new_price, null);
  assert.equal(JSON.parse(asJSON(rows))[1].change, "0.00");
});
test("does not choose between duplicate prices or guess invalid amounts", () => {
  const rows = compare(
    parse("sku,price\nx,4\nx,5\ny,-1"),
    parse("sku,price\nx,?\ny,0.789"),
  );
  assert.ok(rows.every((r) => r.status === "Review" && r.change === null));
  assert.match(rows[0].note, /Duplicate.*Invalid price/);
});
test("CSV quotes values and prefixes formula-like SKUs, JSON retains their original text", () => {
  const a = parse('sku,price\n"=A""B,C",3\n@x,1\n-9,2\n+7,4');
  const v = compare(a, a);
  assert.ok(asCSV(v).includes('"\'=A""B,C"'));
  assert.equal(
    asCSV(v)
      .split("\r\n")
      .slice(1)
      .filter((x) => x.startsWith("\"'")).length,
    4,
  );
  assert.equal(JSON.parse(asJSON(v))[0].sku, '=A"B,C');
});
test("rejects malformed text, missing columns, blank SKUs and inconsistent rows", () => {
  for (const x of [
    "sku,price\nA,2,3",
    "sku,sku,price\nx,y,1",
    "sku,name\nA,b",
    "sku,price\n,1",
    'sku,price\n"a,1',
    'sku,price\n"x"y,2',
    "sku,price\na\0b,2",
  ])
    assert.throws(() => parse(x));
});
test("5,000 rows, exact upper bound and combined filters", () => {
  const text =
    "sku,price\n" +
    Array.from({ length: 5000 }, (_, i) => "SKU-" + i + ",1").join("\n");
  const a = parse(text);
  assert.equal(a.size, 5000);
  assert.throws(() => parse(text + "\nZ,2"));
  const r = compare(a, a);
  assert.equal(matches(r, "Unchanged", " sku-49 ").length, 111);
  assert.equal(matches(r, "Increase", "49").length, 0);
});
