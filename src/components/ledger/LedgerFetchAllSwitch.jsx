import React from "react";
import { Box, Tooltip } from "@chakra-ui/react";
import FetchAllSwitch from "views/admin/quotations/FetchAllSwitch";
import { canFetchAll, LEDGER_FETCH_ALL_MAX } from "utils/ledgerSelection";

// "Fetch all" for the ledger lists (Cost DB / Invoice DB): FetchAllSwitch plus the filter / max guard.
// hasFilters: a search or filter is applied. totalCount: last known number of matching records.
// onChange(checked). The tooltip says why the switch is disabled.
const LedgerFetchAllSwitch = ({ isChecked, hasFilters, totalCount, onChange }) => {
  const { allowed, reason } = canFetchAll({ hasFilters, totalCount });
  const label =
    reason === "too-many"
      ? `Too many matching records (${Number(totalCount).toLocaleString()}). Narrow the filters to under ${LEDGER_FETCH_ALL_MAX.toLocaleString()}.`
      : reason === "no-filter"
        ? "Apply a search or filter to load all matching records at once."
        : "";
  return (
    <Tooltip label={label} isDisabled={allowed} hasArrow placement="top">
      <Box>
        <FetchAllSwitch isChecked={isChecked && allowed} isEnabled={allowed} onChange={onChange} />
      </Box>
    </Tooltip>
  );
};

export default LedgerFetchAllSwitch;
