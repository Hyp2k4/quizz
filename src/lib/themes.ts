export const THEME_IDS = [
  "lustio",
  "anonymous",
  "ocean",
  "catppuccin",
  "tokyo-night",
  "nord",
  "rose-pine",
  "dracula",
  "shadcn",
] as const;

export type ThemeTemplateId = (typeof THEME_IDS)[number];

export interface ThemeDefinition {
  id: ThemeTemplateId;
  name: string;
  source: string;
  descriptionVi: string;
  descriptionEn: string;
  /** Preview swatches: [background, card, primary, secondary, border] */
  swatchesLight: [string, string, string, string, string];
  swatchesDark: [string, string, string, string, string];
  badge?: "Original" | "Classic" | "Library";
}

export const THEME_DEFINITIONS: readonly ThemeDefinition[] = [
  {
    id: "lustio",
    name: "Lustio Arcade",
    source: "Original",
    badge: "Original",
    descriptionVi: "Theme gốc đặc trưng của Monkey Quizzes với nền xanh trời dịu, thẻ kem ấm và viền arcade nổi khối.",
    descriptionEn: "Signature Monkey Quizzes theme with soft sky backdrop, warm cream cards, and tactile arcade outlines.",
    swatchesLight: ["#e0ebf7", "#fffae0", "#ef4444", "#f5cb54", "#31375b"],
    swatchesDark: ["#121830", "#262c52", "#ef4444", "#4a3a26", "#f5cb54"],
  },
  {
    id: "anonymous",
    name: "Anonymous",
    source: "Classic",
    badge: "Classic",
    descriptionVi: "Tông xám chì sắc nét kết hợp điểm nhấn vàng hổ phách tương phản cao.",
    descriptionEn: "Crisp slate-graphite surfaces paired with high-contrast amber highlights.",
    swatchesLight: ["#e2e4e8", "#f8f8fa", "#31375b", "#f2cf58", "#31375b"],
    swatchesDark: ["#131620", "#1e2230", "#818cf8", "#3b3220", "#f2cf58"],
  },
  {
    id: "ocean",
    name: "Ocean Pixel",
    source: "Classic",
    badge: "Classic",
    descriptionVi: "Sắc xanh đại dương thanh mát với bạc hà dịu mắt cho giờ học tập trung.",
    descriptionEn: "Refreshing ocean teal and soft seafoam accents crafted for calm focus.",
    swatchesLight: ["#d5ecf0", "#f6fdfc", "#0e7490", "#a8e6cf", "#1d4e58"],
    swatchesDark: ["#0b1c24", "#122c36", "#22d3ee", "#16424a", "#5eead4"],
  },
  {
    id: "catppuccin",
    name: "Catppuccin",
    source: "Catppuccin Latte / Mocha",
    badge: "Library",
    descriptionVi: "Bảng màu pastel dịu mắt nổi tiếng (Latte sáng & Mocha tối) với sắc tím lavender.",
    descriptionEn: "Soothing pastel palette (Latte light & Mocha dark) with warm lavender accents.",
    swatchesLight: ["#eff1f5", "#ffffff", "#8839ef", "#f9e2af", "#5c5f77"],
    swatchesDark: ["#1e1e2e", "#28283d", "#cba6f7", "#453e5c", "#89b4fa"],
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    source: "Tokyo Night",
    badge: "Library",
    descriptionVi: "Cảm hứng Neon Tokyo hiện đại với xanh lam điện và tím indigo sắc sảo.",
    descriptionEn: "Modern Tokyo Night palette featuring electric sky-blue and deep indigo contrast.",
    swatchesLight: ["#e1e6f2", "#f6f8fd", "#3d59a1", "#d6e0f5", "#2e3c64"],
    swatchesDark: ["#161822", "#1f2335", "#7aa2f7", "#292e42", "#7dcfff"],
  },
  {
    id: "nord",
    name: "Nord Frost",
    source: "Nord Theme",
    badge: "Library",
    descriptionVi: "Phong cách Bắc Âu tối giản, êm dịu với xanh băng giá và xám tuyết.",
    descriptionEn: "Arctic-inspired calm palette blending polar slate with crisp frost cyan.",
    swatchesLight: ["#eceff4", "#f8fafc", "#5e81ac", "#d8dee9", "#3b4252"],
    swatchesDark: ["#242933", "#2e3440", "#88c0d0", "#3b4252", "#81a1c1"],
  },
  {
    id: "rose-pine",
    name: "Rosé Pine",
    source: "Rosé Pine Dawn / Moon",
    badge: "Library",
    descriptionVi: "Gam giấy ngà tinh tế vào ban ngày và tím mận ấm áp vào ban đêm.",
    descriptionEn: "Warm editorial parchment by day and velvety twilight plum by night.",
    swatchesLight: ["#faf4ed", "#fffaf3", "#d7827e", "#f2e9e1", "#575279"],
    swatchesDark: ["#191724", "#232136", "#eb6f92", "#393552", "#c4a7e7"],
  },
  {
    id: "dracula",
    name: "Dracula",
    source: "Dracula UI",
    badge: "Library",
    descriptionVi: "Tương phản nổi bật với sắc tím ma mị, hồng neon và xanh ngọc.",
    descriptionEn: "High-clarity contrast with signature violet, neon pink, and cyan highlights.",
    swatchesLight: ["#f5f4fa", "#ffffff", "#7c3aed", "#ede9fe", "#3b3355"],
    swatchesDark: ["#21222c", "#282a36", "#bd93f9", "#44475a", "#ff79c6"],
  },
  {
    id: "shadcn",
    name: "Minimal Zinc",
    source: "shadcn/ui Zinc",
    badge: "Library",
    descriptionVi: "Thiết kế tối giản chuẩn hiện đại với đường viền mảnh và độ tương phản sạch sẽ.",
    descriptionEn: "Clean modern minimal UI with crisp hairline borders and neutral zinc balance.",
    swatchesLight: ["#f4f4f5", "#ffffff", "#18181b", "#e4e4e7", "#3f3f46"],
    swatchesDark: ["#09090b", "#18181b", "#fafafa", "#27272a", "#52525b"],
  },
];

export const DEFAULT_THEME_TEMPLATE: ThemeTemplateId = "lustio";

export function isThemeTemplateId(value: unknown): value is ThemeTemplateId {
  return typeof value === "string" && (THEME_IDS as readonly string[]).includes(value);
}

export function getThemeDefinition(id: unknown): ThemeDefinition {
  if (isThemeTemplateId(id)) {
    return THEME_DEFINITIONS.find((t) => t.id === id) ?? THEME_DEFINITIONS[0];
  }
  return THEME_DEFINITIONS[0];
}
