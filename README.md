# Price List Diff

Compare two supplier CSV exports by SKU before updating a store. Find price changes, separate missing items from new ones, and export just the rows that need attention. The app runs locally in the browser, with no server or runtime dependencies.

![Sample report showing three price changes and two records for review](preview.png)

## Try it

Download and extract the project, then open **index.html** in a modern browser. The example loads automatically.

1. Choose **Review**. SKU `B-200` appears twice in the new file, and `C-220` has an invalid price.
2. Download CSV or JSON. Only those two records are exported. The summary above the table always describes the full comparison.
3. Switch to **All results** and search for `A-`. The table shows one increase, one decrease and one unchanged price.

Choose two local CSV files to replace the sample. **Load sample** clears the file selections. Closing the page discards the comparison.

## Input

Each UTF-8 file needs one `sku` column and one `price` column. Additional fields are ignored. Column order can differ. Use a comma or semicolon separator and a single-line header.

Previous list

```csv
sku,price
001,40.00
002,11.95
```

New list

```csv
price;sku
11,95;002
44,00;001
```

The result for `001` is an increase of 4.00. Leading zeros are part of the SKU. Matching trims surrounding whitespace and respects case. Search ignores case.

- Use one currency and nonnegative prices with up to ten integer digits and two fractional digits. No currency symbols or thousands separators.
- The parser accepts a UTF-8 BOM, quoted fields, escaped quotes, and newlines in quoted notes. Empty or malformed SKU fields stop the import.
- Limits per file are 5,000 data rows, 256 columns and 2 MiB. Each SKU can contain up to 80 UTF-16 code units.
- A duplicate SKU or invalid price is marked for review. No difference is computed for that pair. A missing item might simply have been left out of the export.

## Design

`diff.js` parses the lists into maps and joins the union of SKU keys. Monetary arithmetic uses integer cents. `app.js` renders 50 rows at a time and exports every match across pages. File reads carry a version number so an old read cannot overwrite a newer selection.

JSON stores amounts as fixed-point decimal strings, with `null` for absent amounts. CSV uses empty fields for these values and prefixes SKUs starting with `=`, `+`, `-` or `@` with an apostrophe. Import the SKU column as text when using a spreadsheet. Choose JSON when exact SKU text matters.

## Tests

Use Node.js 22 or newer. The unit suite uses Node's built-in test runner. The browser suite uses Playwright and Chromium.

```sh
npm test
npm ci
npx playwright install chromium
npm run test:browser
```

The browser test opens the app offline, imports synthetic data, downloads both formats, checks pagination and error recovery, and checks layout at a 360-pixel viewport. Set `CHROME_PATH` to use a locally installed Chromium executable.
