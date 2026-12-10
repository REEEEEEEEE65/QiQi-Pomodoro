export type AssetCategory =
  | "rooms"
  | "characters"
  | "poses"
  | "expressions"
  | "outfits"
  | "chibis"
  | "nature"
  | "weather"
  | "audio";

export interface AssetManifestEntry {
  id: string;
  category: AssetCategory;
  path: string;
  label: string;
  tags?: string[];
}
