import type { AssetCategory, AssetManifestEntry } from "./assetTypes";

/**
 * Runtime asset registry. The first implementation accepts a manifest;
 * importing and managing user-created asset packs will be added later.
 */
export class AssetRegistry {
  private assets = new Map<string, AssetManifestEntry>();

  register(entry: AssetManifestEntry): void {
    if (this.assets.has(entry.id)) {
      throw new Error(`Asset id already registered: ${entry.id}`);
    }
    this.assets.set(entry.id, entry);
  }

  get(id: string): AssetManifestEntry | undefined {
    return this.assets.get(id);
  }

  list(category?: AssetCategory): AssetManifestEntry[] {
    const all = [...this.assets.values()];
    return category ? all.filter((asset) => asset.category === category) : all;
  }
}

export const assetRegistry = new AssetRegistry();
