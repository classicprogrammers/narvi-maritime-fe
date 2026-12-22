import React, { useState } from "react";
import { Button, Icon, useToast } from "@chakra-ui/react";
import { MdFileDownload } from "react-icons/md";
import { downloadLedgerExcel, fetchLedgerExportRows } from "utils/ledgerExcel";

// "Export Excel" for the Cost DB / Invoice DB lists.
// fetchList + params: the list request. selectedIds: when not empty only those rows are exported.
// isDisabled: params do not match what is typed yet.
const LedgerExportButton = ({ fetchList, params, selectedIds, columns, overrides, sheetName, fileName, isDisabled }) => {
  const toast = useToast();
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const rows = await fetchLedgerExportRows(fetchList, params, selectedIds);
      if (!rows.length) {
        toast({ title: "No records to export", status: "info", duration: 4000, isClosable: true });
        return;
      }
      const now = new Date();
      const stamp = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      downloadLedgerExcel({ columns, rows, overrides, sheetName, fileName: `${fileName}_${stamp}` });
      toast({
        title: `${rows.length.toLocaleString()} records exported to Excel`,
        status: "success",
        duration: 5000,
        isClosable: true,
      });
    } catch (error) {
      toast({
        title: "Export failed",
        description: error?.response?.data?.message || error?.message || "Could not export the records.",
        status: "error",
        duration: 8000,
        isClosable: true,
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Button
      size="sm"
      variant="outline"
      colorScheme="green"
      leftIcon={<Icon as={MdFileDownload} />}
      isDisabled={isDisabled}
      isLoading={isExporting}
      loadingText="Exporting"
      onClick={handleExport}
    >
      {selectedIds.length > 0 ? `Export selected (${selectedIds.length})` : "Export Excel"}
    </Button>
  );
};

export default LedgerExportButton;
