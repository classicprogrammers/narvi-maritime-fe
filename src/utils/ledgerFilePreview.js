// Turns a downloaded ledger invoice file into what the attachments preview window shows.

const PREVIEW_TYPES = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
};

// Type by file name, since the server may answer octet-stream. Anything the window cannot show stays
// octet-stream, so "Open file" saves it instead of rendering it inside the app.
export const ledgerPreviewType = (filename) => {
  const ext = String(filename || "").split(".").pop().toLowerCase();
  return PREVIEW_TYPES[ext] || "application/octet-stream";
};

// { data: Blob, filename } download response -> preview entry
export const toLedgerFilePreview = (response, file) => {
  if (!(response?.data instanceof Blob)) throw new Error("Could not load the file.");
  const filename = String(file?.filename || file?.name || response.filename || "File");
  const mimeType = ledgerPreviewType(filename);
  const blob = new Blob([response.data], { type: mimeType });
  return { fileUrl: URL.createObjectURL(blob), mimeType, filename, blob, shouldRevoke: true };
};
