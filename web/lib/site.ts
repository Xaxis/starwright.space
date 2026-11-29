/** Where the site lives and what it is called. */
/** The site's own address. tools/deploy.sh sets it to the live production domain, starwright.space
 * once its DNS answers, else the project's vercel.app address. */
export const SITE = process.env.STARWRIGHT_SITE ?? "https://starwright.space";
export const REPO = "https://github.com/Xaxis/starwright.space";
export const NAME = "Starwright";
export const TAGLINE = "every technology and plan for the climb to Type I and Type II";
export const DESCRIPTION =
  "Every technology humanity needs to climb the Kardashev scale: what exists, what is missing, an invention for each gap, and a model that dates each rung.";

export const NAV: { href: string; label: string }[] = [
  { href: "/ladder", label: "The Ladder" },
  { href: "/tower", label: "The Tower" },
  { href: "/inventions", label: "Inventions" },
  { href: "/builder", label: "Builder" },
  { href: "/start", label: "Start Here" },
];

export const ALL_PAGES: { href: string; label: string }[] = [
  ...NAV,
  { href: "/domains", label: "Every Area" },
  { href: "/numbers", label: "Every Number" },
  { href: "/sources", label: "Every Source" },
  { href: "/about", label: "About" },
];

export const repoUrl = (path: string) => `${REPO}/blob/main/${path}`;
export const editUrl = (path: string) => `${REPO}/edit/main/${path}`;
