import React, { useState } from "react";
import { Box, Button, HStack, Icon, IconButton, Input, Text, VStack } from "@chakra-ui/react";
import { MdAttachFile, MdDownload } from "react-icons/md";

// Compact Files cell of the Invoice DB list: each file previews on its name and can be downloaded;
// Upload adds more. Removing a file stays on the edit form.
// onUpload(File[]) / onDownload(file) are async and report their own errors. onPreview(index) opens the files.
export default function LedgerInvoiceFilesCell({ files, inputId, canEdit = true, onPreview, onDownload, onUpload }) {
  const [busyKey, setBusyKey] = useState(null);

  const run = async (key, action) => {
    setBusyKey(key);
    try {
      await action();
    } finally {
      setBusyKey(null);
    }
  };

  if (!files.length && !canEdit) return <Text color="gray.400">—</Text>;

  return (
    <VStack align="flex-start" spacing={1} minW="150px">
      {files.map((file, index) => (
        <HStack key={file.id} spacing={0.5}>
          <Button
            variant="link"
            size="xs"
            colorScheme="blue"
            maxW="130px"
            justifyContent="flex-start"
            onClick={() => onPreview(index)}
            title={file.filename}
          >
            <Text as="span" isTruncated>
              {file.filename || `File ${file.id}`}
            </Text>
          </Button>
          <IconButton
            aria-label={`Download ${file.filename || "file"}`}
            icon={<Icon as={MdDownload} />}
            size="xs"
            variant="ghost"
            colorScheme="green"
            isLoading={busyKey === `download-${file.id}`}
            onClick={() => run(`download-${file.id}`, () => onDownload(file))}
          />
        </HStack>
      ))}
      {canEdit && (
        <Box>
          <Input
            type="file"
            multiple
            accept="application/pdf,image/*,.doc,.docx,.xls,.xlsx"
            display="none"
            id={inputId}
            onChange={(e) => {
              // Copy first: clearing the input empties its live FileList
              const picked = Array.from(e.target.files || []);
              e.target.value = "";
              if (picked.length) run("upload", () => onUpload(picked));
            }}
          />
          <label htmlFor={inputId} style={{ cursor: "pointer", display: "inline-block" }}>
            <Button
              as="span"
              size="xs"
              variant="outline"
              colorScheme="blue"
              leftIcon={<Icon as={MdAttachFile} />}
              isLoading={busyKey === "upload"}
              cursor="pointer"
            >
              Upload
            </Button>
          </label>
        </Box>
      )}
    </VStack>
  );
}
