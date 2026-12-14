import React from "react";
import { Box, Flex, Text, VStack, useColorModeValue } from "@chakra-ui/react";

import { useMasterData } from "hooks/useMasterData";
import { formatIsoToDdMmYy } from "utils/salesNotes";
import { quotationVesselName } from "utils/soQuotations";

/**
 * Quotations linked to a Shipping Order. Staff also see remarks, to-do remarks and the author
 * (`showInternal`); the client portal gets only date, vessel and quotation text from the backend.
 */
export default function ShippingOrderQuotations({ quotations = [], showInternal = false, title = "Quotations" }) {
  const { vessels } = useMasterData();
  const headingColor = useColorModeValue("gray.700", "white");
  const muted = useColorModeValue("gray.500", "gray.400");
  const borderColor = useColorModeValue("gray.200", "whiteAlpha.200");
  const boxBg = useColorModeValue("gray.50", "whiteAlpha.50");

  if (!quotations.length) return null;

  const block = (label, value) =>
    value ? (
      <Box>
        <Text fontSize="xs" fontWeight="600" color={muted} mb={1}>
          {label}
        </Text>
        <Text fontSize="sm" whiteSpace="pre-wrap">
          {value}
        </Text>
      </Box>
    ) : null;

  return (
    <Box>
      <Flex align="baseline" gap={2} mb={3}>
        <Text fontSize="md" fontWeight="700" color={headingColor}>
          {title}
        </Text>
        <Text fontSize="sm" color={muted}>
          {quotations.length}
        </Text>
      </Flex>
      <VStack align="stretch" spacing={3}>
        {quotations.map((q, index) => {
          const vessel = quotationVesselName(q, vessels);
          const meta = [
            formatIsoToDdMmYy(q.entry_date),
            vessel,
            showInternal && q.created_by ? `by ${q.created_by?.name ?? q.created_by}` : "",
          ].filter(Boolean);
          return (
            <Box key={q.id ?? index} border="1px solid" borderColor={borderColor} borderRadius="md" p={4} bg={boxBg}>
              <Text fontSize="sm" fontWeight="600" color={headingColor} mb={2}>
                {meta.join(" · ") || "Quotation"}
              </Text>
              <VStack align="stretch" spacing={3}>
                {block("Quotation", q.quotation_text)}
                {showInternal ? block("Remarks", q.remarks) : null}
                {showInternal ? block("To-do remarks", q.todo_remarks) : null}
              </VStack>
            </Box>
          );
        })}
      </VStack>
    </Box>
  );
}
