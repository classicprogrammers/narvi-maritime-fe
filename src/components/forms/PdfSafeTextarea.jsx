import React, { useMemo } from "react";
import { Alert, AlertIcon, Box, Text, Textarea } from "@chakra-ui/react";
import { applyPasteToValue, describeChar, findUnsupportedChars } from "utils/pdfSafeText";

// Textarea for text that is printed in a PDF. Pasted text is cleaned (odd spaces, zero-width
// characters, fancy dashes...) and a warning lists any character the PDF still cannot draw.
// onChange receives the same event shape as a normal textarea (only event.target.value is set on a paste).
export default function PdfSafeTextarea({ value, onChange, onPaste, ...rest }) {
  const unsupported = useMemo(() => findUnsupportedChars(value), [value]);

  const handlePaste = (event) => {
    if (typeof onPaste === "function") onPaste(event);
    const pasted = event.clipboardData?.getData("text");
    if (pasted == null || typeof onChange !== "function") return;
    event.preventDefault();
    const target = event.target;
    const { value: next, caret } = applyPasteToValue(
      target.value,
      target.selectionStart,
      target.selectionEnd,
      pasted
    );
    onChange({ target: { value: next } });
    window.requestAnimationFrame(() => {
      try {
        target.setSelectionRange(caret, caret);
      } catch (_err) {
        /* textarea may be gone */
      }
    });
  };

  return (
    <>
      <Textarea value={value} onChange={onChange} onPaste={handlePaste} {...rest} />
      {unsupported.length > 0 && (
        <Alert status="warning" mt={2} py={2} fontSize="xs" borderRadius="md" alignItems="flex-start">
          <AlertIcon boxSize="14px" mt="2px" />
          <Box>
            <Text fontWeight="bold">The PDF cannot print these characters and they will look wrong:</Text>
            <Text>{unsupported.map(describeChar).join("   ")}</Text>
            <Text>Please remove or retype them.</Text>
          </Box>
        </Alert>
      )}
    </>
  );
}
