import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  AlertIcon,
  Box,
  Button,
  Checkbox,
  Flex,
  FormControl,
  FormLabel,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
} from "@chakra-ui/react";
import SearchableSelect from "components/forms/SearchableSelect";
import { getShippingOrderOptionsApi } from "api/shippingOrders";
import { createLatestGuard } from "utils/searchableSelect";
import { buildBulkDestinationValues } from "utils/shippingOrderBulk";

const DESTINATION_TYPE_OPTIONS = [
  { id: "port_country", name: "Port Name + Country" },
  { id: "city_country", name: "City + Country" },
  { id: "airport_country", name: "Airport + Country" },
  { id: "country", name: "Country" },
];
const TEXT_LABELS = { port_country: "Port Name", city_country: "City", airport_country: "Airport" };
const EMPTY_DRAFT = { destination_type: "", destination: "", country_id: null };

/**
 * "Set same value" for the destination of the ticked shipping orders.
 * rows: [{ id, soNumber, client, type, destination }]. onUntick removes a record from the selection.
 */
export default function ShippingOrderBulkDestinationModal({
  isOpen,
  onClose,
  rows,
  countries,
  onUntick,
  onApply,
  progress,
}) {
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [ports, setPorts] = useState([]);
  const [airports, setAirports] = useState([]);
  const guardRef = useRef(createLatestGuard());
  const isSaving = Boolean(progress);
  const type = draft.destination_type;
  const { values, error } = buildBulkDestinationValues(draft, countries);

  const loadOptions = (q_destination = "", q_location = "") => {
    const token = guardRef.current.next();
    getShippingOrderOptionsApi({ q_destination, q_location })
      .then(({ destinations, locations }) => {
        if (!guardRef.current.isLatest(token)) return;
        setPorts(destinations);
        setAirports(locations);
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (!isOpen) return;
    setDraft(EMPTY_DRAFT);
    loadOptions();
  }, [isOpen]);

  const set = (patch) => setDraft((prev) => ({ ...prev, ...patch }));

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="4xl" scrollBehavior="inside" closeOnOverlayClick={false}>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Set same destination</ModalHeader>
        <ModalCloseButton isDisabled={isSaving} />
        <ModalBody>
          <Flex gap={4} wrap="wrap" mb={3}>
            <FormControl flex="1" minW="200px" isRequired>
              <FormLabel fontSize="sm">Destination Type</FormLabel>
              <SearchableSelect
                value={type}
                onChange={(value) => set({ destination_type: value || "", destination: "" })}
                options={DESTINATION_TYPE_OPTIONS}
                placeholder="Select destination type"
                isDisabled={isSaving}
              />
            </FormControl>
            {type && type !== "country" ? (
              <FormControl flex="1" minW="200px" isRequired>
                <FormLabel fontSize="sm">{TEXT_LABELS[type]}</FormLabel>
                {type === "city_country" ? (
                  <Input
                    size="sm"
                    value={draft.destination}
                    onChange={(e) => set({ destination: e.target.value })}
                    placeholder="Enter city name"
                    isDisabled={isSaving}
                  />
                ) : (
                  <SearchableSelect
                    value={draft.destination}
                    onChange={(value) => set({ destination: value || "" })}
                    options={type === "port_country" ? ports : airports}
                    onSearchChange={(q) => (type === "port_country" ? loadOptions(q, "") : loadOptions("", q))}
                    serverSideSearch
                    valueKey="name"
                    fallbackDisplay={draft.destination}
                    placeholder={type === "port_country" ? "Select port name" : "Select airport"}
                    isDisabled={isSaving}
                  />
                )}
              </FormControl>
            ) : null}
            <FormControl flex="1" minW="200px" isRequired>
              <FormLabel fontSize="sm">Country</FormLabel>
              <SearchableSelect
                value={draft.country_id}
                onChange={(value) => set({ country_id: value || null })}
                options={countries}
                placeholder="Select country"
                isDisabled={isSaving}
              />
            </FormControl>
          </Flex>
          <Alert status="warning" borderRadius="md" mb={3} fontSize="sm">
            <AlertIcon />
            The destination type, destination and country of every record below are replaced. This cannot be
            undone here.
          </Alert>
          <Box overflowX="auto">
            <Table size="sm">
              <Thead>
                <Tr>
                  <Th w="40px" />
                  <Th>SO</Th>
                  <Th>Client</Th>
                  <Th>Current type</Th>
                  <Th>Current destination</Th>
                </Tr>
              </Thead>
              <Tbody>
                {rows.map((row) => (
                  <Tr key={row.id}>
                    <Td>
                      <Checkbox
                        isChecked
                        isDisabled={isSaving}
                        onChange={() => onUntick(row.id)}
                        aria-label={`Leave out ${row.soNumber}`}
                      />
                    </Td>
                    <Td whiteSpace="nowrap">{row.soNumber}</Td>
                    <Td>{row.client}</Td>
                    <Td>{row.type}</Td>
                    <Td>{row.destination}</Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Box>
        </ModalBody>
        <ModalFooter gap={3}>
          <Text fontSize="sm" flex="1">
            {isSaving ? `Saving ${progress.done} of ${progress.total}...` : error || ""}
          </Text>
          <Button size="sm" variant="ghost" onClick={onClose} isDisabled={isSaving}>
            Cancel
          </Button>
          <Button
            size="sm"
            colorScheme="blue"
            onClick={() => onApply(values)}
            isDisabled={!values || rows.length === 0}
            isLoading={isSaving}
          >
            Update {rows.length} record{rows.length === 1 ? "" : "s"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
