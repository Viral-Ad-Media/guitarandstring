export const site = {
  name: "Guitar and String",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://guitarandstring.com",
  description:
    "Guitar gear guides, string advice and how-tos for players of every level.",
  logo: "/uploads/2023/01/guitarandstring.png",
  nav: [
    { href: "/acoustic", label: "Acoustic" },
    { href: "/electric", label: "Electric" },
    { href: "/reviews", label: "Reviews" },
    { href: "/blog", label: "Blog" },
    { href: "/spanish", label: "Español" },
  ],
} as const;

/** The string-care how-tos, in the order a new player should read them. */
export const stringCareSlugs = [
  "how-to-change-guitar-strings-beginners",
  "how-to-change-guitar-strings",
  "how-to-choose-guitar-string-gauge",
  "coated-vs-uncoated-guitar-strings",
];
