import type { CanonicalMachineCategory } from './catalogCategories';
import type {
  MachineCounterDef,
  MachineInfoUrls,
  MachineQuickSpec,
} from './types';

export interface CatalogMachineEntry {
  catalogId: string;
  category: CanonicalMachineCategory;
  name: string;
  aliases: string[];
  maker?: string;
  releaseMonth?: string;
  tags?: string[];
  infoUrls?: MachineInfoUrls;
  quickSpec?: MachineQuickSpec;
  memo: string;
  counterDefs: MachineCounterDef[];
}

export interface MachineCatalogPayload {
  version: number;
  updatedAt: string;
  machines: CatalogMachineEntry[];
}
