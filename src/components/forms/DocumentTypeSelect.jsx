import React from "react";
import { Select } from "@chakra-ui/react";
import useDocumentTypes from "../../hooks/useDocumentTypes";
import { DEFAULT_DOCUMENT_TYPE, selectableDocumentTypes } from "../../utils/documentTypes";

// Document type dropdown for uploaded files. value is the type value ("other" when empty).
// excludeTypes: type values that cannot be picked (a file already of that type keeps it).
export default function DocumentTypeSelect({
  value,
  onChange,
  isDisabled = false,
  ariaLabel = "Document type",
  excludeTypes = [],
  ...rest
}) {
  const allTypes = useDocumentTypes();
  const current = value || DEFAULT_DOCUMENT_TYPE;
  const types = selectableDocumentTypes(allTypes, excludeTypes, current);
  const known = types.some((t) => t.value === current);
  return (
    <Select
      size="xs"
      value={current}
      onChange={(e) => onChange(e.target.value)}
      isDisabled={isDisabled}
      aria-label={ariaLabel}
      borderRadius="md"
      {...rest}
    >
      {!known && <option value={current}>{current}</option>}
      {types.map((t) => (
        <option key={t.value} value={t.value}>
          {t.label}
        </option>
      ))}
    </Select>
  );
}
