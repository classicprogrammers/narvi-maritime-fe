import React from "react";
import { Button } from "@chakra-ui/react";

// "Select all N matching" button for the ledger list toolbars (see useLedgerSelectAll).
const LedgerSelectAllButton = ({ totalCount, isLoading = false, isDisabled = false, onClick }) => (
  <Button
    size="sm"
    variant="outline"
    colorScheme="blue"
    onClick={onClick}
    isLoading={isLoading}
    loadingText="Selecting..."
    isDisabled={isDisabled || !(totalCount > 0)}
  >
    Select all {Number(totalCount || 0).toLocaleString()} matching
  </Button>
);

export default LedgerSelectAllButton;
