import { useStockAttachmentsGallery } from "./useStockAttachmentsGallery";
import { downloadLedgerCostInvoiceFile } from "../api/ledgerCost";
import { downloadLedgerInvoiceFileApi } from "../api/ledgerInvoice";
import { toLedgerFilePreview } from "../utils/ledgerFilePreview";

// The stock list preview window for Master Ledger invoice files.
// openGallery(files, recordId, index) shows them; render galleryModal once on the page.
const resolveCostFile = async (file, costId) =>
  toLedgerFilePreview(await downloadLedgerCostInvoiceFile(file, costId), file);

const resolveInvoiceFile = async (file, invoiceId) =>
  toLedgerFilePreview(await downloadLedgerInvoiceFileApi(file, invoiceId), file);

export const useCostFilePreview = () => useStockAttachmentsGallery({ resolvePreviewUrl: resolveCostFile });

export const useInvoiceFilePreview = () => useStockAttachmentsGallery({ resolvePreviewUrl: resolveInvoiceFile });
