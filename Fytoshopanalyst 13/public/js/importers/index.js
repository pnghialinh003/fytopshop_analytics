/**
 * IMPORTERS — Bộ đọc & xuất file mẫu Excel (.xlsx) khớp báo cáo Shopee Seller Centre.
 */
import { importOrdersXlsx } from './ordersImporter.js';
import { importProductsXlsx } from './productsImporter.js';
import { importStatsXlsx } from './statsImporter.js';
import { importShopeeAdsFile } from './adsImporter.js';
import { downloadTemplate } from './templates.js';

export const Importers = {
  importOrdersXlsx,
  importProductsXlsx,
  importStatsXlsx,
  importShopeeAdsFile,
  downloadTemplate
};

window.OmniImporters = Importers;
