import { listServices } from "./repository";
import { listCatalog, saveCatalog } from "./commerce";

// Stable IDs make repeating the import safe and preserve edits in the new catalog.
export async function importLegacyServices(): Promise<{
  imported: number;
  skipped: number;
}> {
  const [legacy, current] = await Promise.all([listServices(), listCatalog()]);
  const ids = new Set(current.map((entry) => entry.id));
  let imported = 0,
    skipped = 0;
  for (const service of legacy) {
    const id = `legacy-${service.id}`;
    if (ids.has(id)) {
      skipped++;
      continue;
    }
    await saveCatalog(
      {
        kind: "service",
        name: service.name,
        description: service.description,
        category: "Layanan lama",
        price: service.price,
        cost: 0,
        active: service.active,
        serviceIds: [],
      },
      id,
    );
    imported++;
  }
  return { imported, skipped };
}
