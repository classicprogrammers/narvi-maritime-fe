import React from "react";
import { Button, Flex, HStack, Text } from "@chakra-ui/react";
import { soDonePageInfo } from "utils/ledgerSoDone";

// Same footer as the Cost DB: Previous / up to 5 numbered pages / Next / Last, plus "Showing a-b of N".
export default function DashboardPager({ page, totalCount, pageSize, onPage, mutedColor }) {
  const { totalPages, from, to, hasPrevious, hasNext } = soDonePageInfo(totalCount, page, pageSize);
  if (totalPages <= 1) return null;
  const count = Math.min(5, totalPages);
  return (
    <Flex mt={3} align="center" justify="space-between" wrap="wrap" gap={2}>
      <Text fontSize="sm" color={mutedColor}>
        Showing {from}-{to} of {totalCount} · Page {page} of {totalPages}
      </Text>
      <HStack spacing={1} wrap="wrap">
        <Button size="sm" variant="outline" onClick={() => onPage(1)} isDisabled={!hasPrevious}>
          First
        </Button>
        <Button size="sm" variant="outline" onClick={() => onPage(page - 1)} isDisabled={!hasPrevious}>
          Previous
        </Button>
        {Array.from({ length: count }, (_, i) => {
          let pageNum;
          if (totalPages <= 5 || page <= 3) pageNum = i + 1;
          else if (page >= totalPages - 2) pageNum = totalPages - 4 + i;
          else pageNum = page - 2 + i;
          return (
            <Button
              key={pageNum}
              size="sm"
              variant={page === pageNum ? "solid" : "outline"}
              colorScheme={page === pageNum ? "blue" : "gray"}
              onClick={() => onPage(pageNum)}
            >
              {pageNum}
            </Button>
          );
        })}
        <Button size="sm" variant="outline" onClick={() => onPage(page + 1)} isDisabled={!hasNext}>
          Next
        </Button>
        <Button size="sm" variant="outline" onClick={() => onPage(totalPages)} isDisabled={!hasNext}>
          Last
        </Button>
      </HStack>
    </Flex>
  );
}
