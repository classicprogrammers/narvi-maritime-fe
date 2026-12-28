import React, { useEffect, useState } from "react";
import { Button, HStack, Icon, IconButton, Spinner, Text, VStack, useColorModeValue, useToast } from "@chakra-ui/react";
import { MdDownload, MdVisibility } from "react-icons/md";
import { downloadLedgerInvoiceFileApi, getLedgerInvoiceById } from "api/ledgerInvoice";
import { invoiceFilesOf, saveDownloadedFile } from "utils/ledgerEconomy";
import { useInvoiceFilePreview } from "hooks/useLedgerFilePreview";

// Read-only "Invoice Files" of one Invoice DB record for the View (eye) window. The list rows may not carry
// the files, so the record is loaded by id; each file previews on click and can be downloaded.
export default function LedgerInvoiceViewFiles({ invoiceId }) {
  const toast = useToast();
  const labelColor = useColorModeValue("gray.500", "gray.400");
  const [files, setFiles] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const { openGallery, galleryModal } = useInvoiceFilePreview();

  useEffect(() => {
    let cancelled = false;
    setFiles([]);
    setError("");
    if (invoiceId == null || invoiceId === "") return undefined;
    setIsLoading(true);
    getLedgerInvoiceById(invoiceId)
      .then((record) => {
        if (!cancelled) setFiles(invoiceFilesOf(record));
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || "Unable to load invoice files.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [invoiceId]);

  const handleDownload = async (file) => {
    setBusyId(file.id);
    try {
      saveDownloadedFile(await downloadLedgerInvoiceFileApi(file, invoiceId), file);
    } catch (err) {
      toast({
        title: "Download failed",
        description: err?.message || "Unable to download file.",
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <Text fontSize="xs" fontWeight="600" color={labelColor} mb={1}>
        Invoice Files
      </Text>
      {isLoading ? (
        <Spinner size="sm" color="blue.500" />
      ) : error ? (
        <Text fontSize="sm" color="red.500">
          {error}
        </Text>
      ) : files.length === 0 ? (
        <Text fontSize="sm">—</Text>
      ) : (
        <VStack align="flex-start" spacing={1}>
          {files.map((file, index) => (
            <HStack key={file.id} spacing={1} maxW="100%">
              <Button
                size="xs"
                variant="link"
                colorScheme="blue"
                leftIcon={<Icon as={MdVisibility} />}
                onClick={() => openGallery(files, invoiceId, index)}
                title={file.filename}
                minW={0}
              >
                <Text as="span" isTruncated>
                  {file.filename || `File ${file.id}`}
                </Text>
              </Button>
              <IconButton
                aria-label="Download file"
                icon={<Icon as={MdDownload} />}
                size="xs"
                variant="ghost"
                colorScheme="green"
                isLoading={busyId === file.id}
                onClick={() => handleDownload(file)}
              />
            </HStack>
          ))}
        </VStack>
      )}
      {galleryModal}
    </div>
  );
}
