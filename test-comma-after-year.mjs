// A comma between a case's year and its volume, and a cite giving a volume and
// an "at" page with no first page. Run: node test-comma-after-year.mjs
import { findAllCitations, resolveUrl } from "./viewer/citation-linker.js";

let failures = 0;
const eq = (got, want, what) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`}`);
};
const keys = (t) => findAllCitations(t).map((c) => c.key);

const DREW = "City of Sacramento v. Drew (1989) 207 Cal.App.3d";

eq(keys("(Akins v. Enterprise Rent-\nA-Car Co. (2000), 79 Cal.App.4th 1127, 1133.)"),
  ["Akins v. Enterprise Rent-A-Car Co. (2000) 79 Cal.App.4th 1127"],
  "the year stays out of the defendant, and a wrapped hyphen is joined");
eq(keys("Madrigal v. Hyundai Motor America (2025), 17 Cal.5th 592, 606"),
  ["Madrigal v. Hyundai Motor America (2025) 17 Cal.5th 592"], "Madrigal");
eq(keys(`(Doppes v. Bentley Motors, Inc. (2009), 174 Cal.App.4th 967, 975,
981; Ford Motor Warranty Cases (2017), 11 Cal.App.5th 626, 640-646; Schreidel v. American
Honda Motor Co. (1995), 34 Cal.App.4th 1242, 1254-1255; Niedermeier v. FCA US LLC (2024),
15 Cal.5th 792, 806-817.)`), [
  "Doppes v. Bentley Motors, Inc. (2009) 174 Cal.App.4th 967",
  "Ford Motor Warranty Cases (2017) 11 Cal.App.5th 626",
  "Schreidel v. American Honda Motor Co. (1995) 34 Cal.App.4th 1242",
  "Niedermeier v. FCA US LLC (2024) 15 Cal.5th 792",
], "a string cite, a title with no \"v.\" in it included");
eq(keys("In re Quarrington (2019), 40 Cal.App.5th 1"),
  ["In re Quarrington (2019) 40 Cal.App.5th 1"], "In re");

const drew = "(Ibid., citing City of Sacramento v. Drew (1989), 207 Cal.App.3d at\n1303.)";
eq(keys(drew), [DREW], "a pin-only cite is read");
const [d] = findAllCitations(drew);
eq(resolveUrl(d, {}, "westlaw").includes("Results.html?query=City%20of%20Sacramento%20v.%20Drew&"),
  true, "and searched by its name on Westlaw");
eq(resolveUrl(d, {}, "lexis").endsWith("City%20of%20Sacramento%20v.%20Drew"),
  true, "and on Lexis");
eq(keys(`${DREW} 1287, 1290. (City of Sacramento v. Drew (1989), 207 Cal.App.3d at 1303.)`),
  [`${DREW} 1287`, `${DREW} 1287`], "it takes the key of the case cited in full");
eq(keys("Smith v. Jones, 20 Cal.4th at p. 105"), ["Smith v. Jones 20 Cal.4th"], "no year either");
eq(keys("Doe v. Roe held, at 42 Cal.4th at 531, that").filter((k) => / v\. /.test(k)), [],
  "prose is no defendant");

console.log(`FAILURES: ${failures}`);
process.exit(failures ? 1 : 0);
