/**
 * Packages & pricing for the public portal landing page and the
 * self-service booking flow. Prices in USD cents.
 *
 * Manager assignment rule (per business spec):
 *   - Caribbean event    -> Marcus
 *   - Non-Caribbean event -> Jelani
 */
const USD = {
  500: "$5.00",
  5000: "$50",
  10000: "$100",
  15000: "$150",
  25000: "$250",
  50000: "$500",
  100000: "$1,000",
  150000: "$1,500",
  250000: "$2,500",
  350000: "$3,500",
  200000: "$2,000",
};
const fmt = (c) => USD[c] || (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

const SUBSCRIPTION = {
  price_cents: 1000, // $10/year nonrefundable
  label: "Priority Booking Member",
  term_days: 365,
};

const PACKAGES = [
  {
    slug: "mixer",
    name: "The Mixer",
    best: "Private parties, rooftops, small venues",
    duration: "2 hours",
    price_cents: 150000,
    deposit_cents: 50000,
    final_cents: 100000,
    features: [
      "2-hour open-format set (Soca, Dancehall, Bouyon, Hip Hop)",
      "Pro mixer, DJ controller + backup deck",
      "Bluetooth / USB / record sources",
      "On time in your zone",
    ],
  },
  {
    slug: "block",
    name: "The Block",
    best: "Clubs, festivals, weddings",
    duration: "4 hours",
    price_cents: 250000,
    deposit_cents: 100000,
    final_cents: 150000,
    popular: true,
    features: [
      "4-hour curated DJ set",
      "Pro mixer, DJ rig + full backup",
      "Bespoke request list & must-play list",
      "Social media teaser post (where permitted)",
      "Dedicated manager (Jelani or Marcus)",
    ],
  },
  {
    slug: "takeover",
    name: "The Takeover",
    best: "Cruise ship events, large stage shows, roadmarches",
    duration: "4+ hours / full show",
    price_cents: 350000,
    deposit_cents: 150000,
    final_cents: 200000,
    features: [
      "Full show concept & run-of-show",
      "Custom intro / roadmarch production included",
      "Stage PA / lighting coordination",
      "On-island travel within scope; out-of-island travel quoted",
      "Dedicated manager + A&R support",
    ],
  },
];

const CARIBBEAN = [
  "virgin islands", "u.s. virgin", "usvi", "st. thomas", "st. john", "st. croix", "virgin gorda",
  "tortola", "british virgin", "bvi", "jamaica", "trinidad", "tobago", "barbados", "grenada",
  "st. vincent", "the grenadines", "st. lucia", "dominica", "guadeloupe", "martinique",
  "dominican republic", "haiti", "panama", "aruba", "cures", "barbuda", "antigua", "st. kitts",
  "nevis", "sint maarten", "saba", "sink", "kitts",
];

/**
 * Determine the assigned manager for an event location.
 *   Caribbean  -> Marcus
 *   Otherwise  -> Jelani
 */
function managerFor(location) {
  const l = (location || "").toLowerCase();
  const isCaribbean = CARIBBEAN.some((c) => l.includes(c));
  return { manager: isCaribbean ? "Marcus" : "Jelani", isCaribbean };
}

function packageBySlug(slug) {
  return PACKAGES.find((p) => p.slug === slug) || null;
}

module.exports = { PACKAGES, SUBSCRIPTION, managerFor, packageBySlug, fmtUSD: fmt };
