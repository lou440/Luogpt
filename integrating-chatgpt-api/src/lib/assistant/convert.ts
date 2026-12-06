/** Unit conversion for the built-in engine. */

interface UnitDef {
  id: string;
  symbol: string;
  toBase: number;
  aliases: string[];
}

const UNITS: Record<string, UnitDef[]> = {
  length: [
    { id: "mm", symbol: "mm", toBase: 0.001, aliases: ["mm", "millimeter", "millimeters", "millimetre", "millimetres"] },
    { id: "cm", symbol: "cm", toBase: 0.01, aliases: ["cm", "centimeter", "centimeters", "centimetre", "centimetres"] },
    { id: "m", symbol: "m", toBase: 1, aliases: ["m", "meter", "meters", "metre", "metres"] },
    { id: "km", symbol: "km", toBase: 1000, aliases: ["km", "kms", "kilometer", "kilometers", "kilometre", "kilometres"] },
    { id: "in", symbol: "in", toBase: 0.0254, aliases: ["in", "inch", "inches", '"'] },
    { id: "ft", symbol: "ft", toBase: 0.3048, aliases: ["ft", "foot", "feet"] },
    { id: "yd", symbol: "yd", toBase: 0.9144, aliases: ["yd", "yds", "yard", "yards"] },
    { id: "mi", symbol: "mi", toBase: 1609.344, aliases: ["mi", "mile", "miles"] },
    { id: "nmi", symbol: "nmi", toBase: 1852, aliases: ["nmi", "nautical mile", "nautical miles"] },
  ],
  mass: [
    { id: "mg", symbol: "mg", toBase: 0.001, aliases: ["mg", "milligram", "milligrams"] },
    { id: "g", symbol: "g", toBase: 1, aliases: ["g", "gram", "grams", "gramme", "grammes"] },
    { id: "kg", symbol: "kg", toBase: 1000, aliases: ["kg", "kgs", "kilo", "kilos", "kilogram", "kilograms"] },
    { id: "t", symbol: "t", toBase: 1_000_000, aliases: ["t", "tonne", "tonnes", "metric ton", "metric tons"] },
    { id: "oz", symbol: "oz", toBase: 28.3495, aliases: ["oz", "ounce", "ounces"] },
    { id: "lb", symbol: "lb", toBase: 453.592, aliases: ["lb", "lbs", "pound", "pounds"] },
    { id: "st", symbol: "st", toBase: 6350.29, aliases: ["st", "stone", "stones"] },
  ],
  volume: [
    { id: "ml", symbol: "mL", toBase: 0.001, aliases: ["ml", "milliliter", "milliliters", "millilitre", "millilitres"] },
    { id: "l", symbol: "L", toBase: 1, aliases: ["l", "liter", "liters", "litre", "litres"] },
    { id: "tsp", symbol: "tsp", toBase: 0.00492892, aliases: ["tsp", "teaspoon", "teaspoons"] },
    { id: "tbsp", symbol: "tbsp", toBase: 0.0147868, aliases: ["tbsp", "tablespoon", "tablespoons"] },
    { id: "floz", symbol: "fl oz", toBase: 0.0295735, aliases: ["floz", "fluid ounce", "fluid ounces"] },
    { id: "cup", symbol: "cups", toBase: 0.236588, aliases: ["cup", "cups"] },
    { id: "pint", symbol: "pints", toBase: 0.473176, aliases: ["pint", "pints", "pt"] },
    { id: "quart", symbol: "quarts", toBase: 0.946353, aliases: ["quart", "quarts", "qt"] },
    { id: "gallon", symbol: "gal", toBase: 3.78541, aliases: ["gallon", "gallons", "gal"] },
    { id: "m3", symbol: "m³", toBase: 1000, aliases: ["m3", "cubic meter", "cubic meters", "cubic metre", "cubic metres"] },
  ],
  speed: [
    { id: "mps", symbol: "m/s", toBase: 1, aliases: ["m/s", "mps", "meter per second", "meters per second", "metres per second"] },
    { id: "kmh", symbol: "km/h", toBase: 0.277778, aliases: ["km/h", "kmh", "kph", "kmph", "kilometer per hour", "kilometers per hour"] },
    { id: "mph", symbol: "mph", toBase: 0.44704, aliases: ["mph", "mile per hour", "miles per hour"] },
    { id: "kn", symbol: "kn", toBase: 0.514444, aliases: ["kn", "knot", "knots"] },
  ],
  time: [
    { id: "ms", symbol: "ms", toBase: 0.001, aliases: ["ms", "millisecond", "milliseconds"] },
    { id: "s", symbol: "s", toBase: 1, aliases: ["s", "sec", "secs", "second", "seconds"] },
    { id: "min", symbol: "min", toBase: 60, aliases: ["min", "mins", "minute", "minutes"] },
    { id: "h", symbol: "h", toBase: 3600, aliases: ["h", "hr", "hrs", "hour", "hours"] },
    { id: "day", symbol: "days", toBase: 86400, aliases: ["day", "days", "d"] },
    { id: "week", symbol: "weeks", toBase: 604800, aliases: ["week", "weeks", "wk"] },
    { id: "month", symbol: "months", toBase: 2_629_800, aliases: ["month", "months"] },
    { id: "year", symbol: "years", toBase: 31_557_600, aliases: ["year", "years", "yr", "yrs"] },
  ],
  area: [
    { id: "cm2", symbol: "cm²", toBase: 0.0001, aliases: ["cm2", "square centimeter", "square centimeters"] },
    { id: "m2", symbol: "m²", toBase: 1, aliases: ["m2", "sqm", "square meter", "square meters", "square metre", "square metres"] },
    { id: "ha", symbol: "ha", toBase: 10000, aliases: ["ha", "hectare", "hectares"] },
    { id: "km2", symbol: "km²", toBase: 1_000_000, aliases: ["km2", "square kilometer", "square kilometers", "square kilometre"] },
    { id: "in2", symbol: "in²", toBase: 0.00064516, aliases: ["in2", "square inch", "square inches"] },
    { id: "ft2", symbol: "ft²", toBase: 0.092903, aliases: ["ft2", "sqft", "square foot", "square feet"] },
    { id: "yd2", symbol: "yd²", toBase: 0.836127, aliases: ["yd2", "square yard", "square yards"] },
    { id: "acre", symbol: "acres", toBase: 4046.86, aliases: ["acre", "acres"] },
    { id: "mi2", symbol: "mi²", toBase: 2_589_988, aliases: ["mi2", "square mile", "square miles"] },
  ],
  data: [
    { id: "bit", symbol: "bits", toBase: 0.125, aliases: ["bit", "bits"] },
    { id: "byte", symbol: "bytes", toBase: 1, aliases: ["byte", "bytes"] },
    { id: "kb", symbol: "KB", toBase: 1024, aliases: ["kb", "kilobyte", "kilobytes"] },
    { id: "mb", symbol: "MB", toBase: 1024 ** 2, aliases: ["mb", "megabyte", "megabytes"] },
    { id: "gb", symbol: "GB", toBase: 1024 ** 3, aliases: ["gb", "gigabyte", "gigabytes"] },
    { id: "tb", symbol: "TB", toBase: 1024 ** 4, aliases: ["tb", "terabyte", "terabytes"] },
    { id: "pb", symbol: "PB", toBase: 1024 ** 5, aliases: ["pb", "petabyte", "petabytes"] },
  ],
  temperature: [
    { id: "c", symbol: "°C", toBase: 1, aliases: ["c", "celsius", "centigrade"] },
    { id: "f", symbol: "°F", toBase: 1, aliases: ["f", "fahrenheit"] },
    { id: "k", symbol: "K", toBase: 1, aliases: ["k", "kelvin", "kelvins"] },
  ],
};

function normalizeUnit(s: string): string {
  return s
    .toLowerCase()
    .replace(/°/g, "")
    .replace(/²/g, "2")
    .replace(/³/g, "3")
    .replace(/\s+/g, "")
    .trim();
}

const LOOKUP = new Map<string, { category: string; unit: UnitDef }>();
for (const [category, defs] of Object.entries(UNITS)) {
  for (const unit of defs) {
    for (const alias of unit.aliases) LOOKUP.set(normalizeUnit(alias), { category, unit });
  }
}

function convertTemp(v: number, from: string, to: string): number {
  const c = from === "c" ? v : from === "f" ? ((v - 32) * 5) / 9 : v - 273.15;
  return to === "c" ? c : to === "f" ? (c * 9) / 5 + 32 : c + 273.15;
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return "undefined";
  const rounded = Number(n.toPrecision(7));
  return rounded.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

const VALUE = "(-?\\d[\\d,]*(?:\\.\\d+)?)";
const UNIT = "([a-zA-Zµ°\"][a-zA-Zµ°\\/\\s²³]{0,24}?)";

const PATTERNS: Array<{ re: RegExp; order: "vft" | "ftv" | "ft" }> = [
  { re: new RegExp(`(?:convert\\s+)?${VALUE}\\s*°?\\s*${UNIT}\\s*(?:to|in|into|as|=|->|→|=>)\\s*°?\\s*${UNIT}\\s*(?:please)?\\s*\\??$`, "i"), order: "vft" },
  { re: new RegExp(`how many\\s+${UNIT}\\s+(?:is|are|in|are in|are there in|to)\\s+${VALUE}\\s*°?\\s*${UNIT}\\s*\\??$`, "i"), order: "ftv" },
  { re: new RegExp(`how many\\s+${UNIT}\\s+(?:is|are|in|are in|are there in)\\s+(?:a|an|one)\\s+${UNIT}\\s*\\??$`, "i"), order: "ft" },
];

export function tryConvert(input: string): string | null {
  const s = input.trim();
  for (const { re, order } of PATTERNS) {
    const m = re.exec(s);
    if (!m) continue;
    let value = 1;
    let fromRaw: string;
    let toRaw: string;
    if (order === "vft") {
      value = parseFloat(m[1].replace(/,/g, ""));
      fromRaw = m[2];
      toRaw = m[3];
    } else if (order === "ftv") {
      toRaw = m[1];
      value = parseFloat(m[2].replace(/,/g, ""));
      fromRaw = m[3];
    } else {
      toRaw = m[1];
      fromRaw = m[2];
    }
    const from = LOOKUP.get(normalizeUnit(fromRaw));
    const to = LOOKUP.get(normalizeUnit(toRaw));
    if (!from || !to || !Number.isFinite(value)) continue;
    if (from.category !== to.category) {
      return `Those units measure different things (${from.category} vs ${to.category}).`;
    }
    const base = value * from.unit.toBase;
    const result = from.category === "temperature" ? convertTemp(value, from.unit.id, to.unit.id) : base / to.unit.toBase;
    return `${fmt(value)} ${from.unit.symbol} = **${fmt(result)} ${to.unit.symbol}**`;
  }
  return null;
}
