import React, { useEffect, useMemo, useRef, useState } from "react";
import { createLatestGuard } from "../../../utils/searchableSelect";
import { getShippingOrderOptionsApi } from "../../../api/shippingOrders";
import {
  Box,
  Button,
  Checkbox,
  Flex,
  FormControl,
  FormLabel,
  Input,
  Select,
  Text,
  Textarea,
  VStack,
  useColorModeValue,
  useDisclosure,
} from "@chakra-ui/react";
import { Link } from "react-router-dom";
import SearchableSelect from "../../../components/forms/SearchableSelect";
import ShippingOrderStatusChangeModal from "../../../components/shipping-order/ShippingOrderStatusChangeModal";
import { needsStatusChangePopup, resolveStatusFromPod } from "../../../utils/shippingOrderStatusChange";
import ShippingOrderAttachmentsField from "../../../components/shipping-order/ShippingOrderAttachmentsField";
import ShippingOrderCiplFilesField from "../../../components/shipping-order/ShippingOrderCiplFilesField";
import { useClientVesselFilterOptions } from "../../../hooks/useClientVesselFilterOptions";
import useLedgerAgentOptions from "../../../hooks/useLedgerAgentOptions";
import { agentOptionLabel } from "../../../utils/ledgerDisplay";
import { isCostConfirmationNeeded, isDeliveryViaServiceBoat, resolveRelationId } from "./shippingOrderUtils";
import DateField from "components/forms/DateField";

const DESTINATION_TYPE_OPTIONS = [
  { id: "port_country", name: "Port Name + Country" },
  { id: "city_country", name: "City + Country" },
  { id: "airport_country", name: "Airport + Country" },
  { id: "country", name: "Country" },
];

/**
 * Shared form body for shipping order (used in modal and edit page).
 * Parent owns formData state and passes onOpenVslsAgentDtlsModal to open the VSLS editor modal.
 */
export default function ShippingOrderFormFields({
  formData,
  setFormData,
  isEditMode,
  clients,
  vessels,
  countries,
  pics,
  quotations,
  isLoadingQuotations,
  onOpenVslsAgentDtlsModal,
  showVesselDbLink = true,
  originalDone,
  originalCaseCloseDate,
}) {
  const statusModal = useDisclosure();
  const inputBg = useColorModeValue("white", "navy.900");
  const editModeBg = useColorModeValue("red.50", "red.900");
  const editFieldBg = isEditMode ? editModeBg : inputBg;
  const inputText = useColorModeValue("gray.800", "gray.100");
  const borderColor = useColorModeValue("gray.200", "gray.700");

  // Show all vessels when no client; filter to that client's vessels when client is set.
  const { vesselOptions, isLoadingVessels, onVesselSearchChange } = useClientVesselFilterOptions(
    formData?.client_id,
    formData?.vessel_id,
    vessels
  );

  // Agent IDs from the ledger agent list (same records the cost agent uses)
  const agentOptions = useLedgerAgentOptions();
  const agentSelectOptions = useMemo(
    () => agentOptions.options.map((a) => ({ ...a, name: agentOptionLabel(a) })),
    [agentOptions.options]
  );

  const [destinationOptions, setDestinationOptions] = useState([]);
  const [locationOptions, setLocationOptions] = useState([]);
  const [isLoadingDestOptions, setIsLoadingDestOptions] = useState(false);

  const destGuardRef = useRef(createLatestGuard());
  const loadDestinationOptions = (q_destination = "", q_location = "") => {
    const token = destGuardRef.current.next();
    setIsLoadingDestOptions(true);
    getShippingOrderOptionsApi({ q_destination, q_location })
      .then(({ destinations, locations }) => {
        if (!destGuardRef.current.isLatest(token)) return;
        setDestinationOptions(destinations);
        setLocationOptions(locations);
      })
      .catch(() => { })
      .finally(() => {
        if (destGuardRef.current.isLatest(token)) setIsLoadingDestOptions(false);
      });
  };

  useEffect(() => {
    loadDestinationOptions();
  }, []);

  if (!formData) return null;

  const etbVal = formData.etb && formData.etb !== false
    ? (typeof formData.etb === "string" ? formData.etb.split(" ")[0] : formData.etb)
    : "";
  const etdVal = formData.etd && formData.etd !== false
    ? (typeof formData.etd === "string" ? formData.etd.split(" ")[0] : formData.etd)
    : "";
  const soDeliveryDateVal = formData.so_delivery_date && formData.so_delivery_date !== false
    ? (typeof formData.so_delivery_date === "string"
      ? formData.so_delivery_date.split(" ")[0]
      : formData.so_delivery_date)
    : "";
  const etaDateVal = formData.eta_date && formData.eta_date !== false
    ? (typeof formData.eta_date === "string" ? formData.eta_date.split(" ")[0] : formData.eta_date)
    : "";
  const nextActionVal = formData.next_action && formData.next_action !== false
    ? (typeof formData.next_action === "string"
      ? formData.next_action.split(" ")[0]
      : formData.next_action)
    : "";

  return (
    <VStack spacing="6" align="stretch">
      {/* Basic Information */}
      <Box>
        <Flex gap="4" flexWrap="wrap">
          {isEditMode && (
            <FormControl flex="1">
              <FormLabel>SO Number</FormLabel>
              <Input
                value={formData.so_number || "-"}
                isReadOnly
                bg={editFieldBg}
                cursor="not-allowed"
              />
            </FormControl>
          )}
          <FormControl flex="1" minW="220px">
            <FormLabel>Date Created</FormLabel>
            <DateField
              value={formData.date_created || ""}
              isReadOnly={!!isEditMode}
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, date_created: e.target.value }))
              }
            />
          </FormControl>
          <FormControl flex="1" minW="220px">
            <FormLabel>Status</FormLabel>
            <Select
              size="sm"
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              value={formData.done || "active"}
              onChange={(e) => {
                const nextDone = e.target.value;
                if (needsStatusChangePopup(originalDone, nextDone)) {
                  statusModal.onOpen();
                  return;
                }
                setFormData((prev) => ({
                  ...prev,
                  done: nextDone,
                  ...(nextDone !== "cancelled" ? { cancel_text: "" } : null),
                  // Cancelling empties both dates, so saving clears them.
                  ...(nextDone === "cancelled" ? { next_action: false, so_delivery_date: false } : null),
                  // POD arrived after Pending POD: the update sends pod_received: true.
                  ...(originalDone === "pending_pod" && nextDone === "ready_for_invoice"
                    ? { pod_received: true }
                    : null),
                }));
              }}
            >
              <option value="active">Active</option>
              <option value="archive">Archive</option>
              <option value="cancelled">Cancelled</option>
              <option value="done">Done</option>
              <option value="pending_pod">Pending POD</option>
              <option value="ready_for_invoice">Ready for Invoice</option>
              <option value="pending_billing_ref">Pending Billing Ref / PO#</option>
            </Select>
          </FormControl>
          <FormControl flex="1" minW="220px">
            <FormLabel>SO Case Closed Date</FormLabel>
            <DateField
              value={soDeliveryDateVal}
              isReadOnly={formData.done === "cancelled"}
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  so_delivery_date: e.target.value || false,
                }))
              }
            />
          </FormControl>
        </Flex>
        <ShippingOrderStatusChangeModal
          isOpen={statusModal.isOpen}
          onClose={statusModal.onClose}
          originalCaseCloseDate={originalCaseCloseDate}
          initialCaseCloseDate={formData.so_case_close_date || formData.so_delivery_date}
          initialPodReceived={formData.pod_received}
          onConfirm={({ caseCloseDate, podReceived }) => {
            setFormData((prev) => ({
              ...prev,
              done: resolveStatusFromPod(podReceived),
              cancel_text: "",
              so_case_close_date: caseCloseDate,
              // "SO Case Closed Date" field above is the same date; keep them equal.
              so_delivery_date: caseCloseDate,
              pod_received: podReceived,
            }));
            statusModal.onClose();
          }}
        />
        {formData.done === "cancelled" && (
          <FormControl mt="4">
            <FormLabel>Cancel Reason</FormLabel>
            <Textarea
              value={formData.cancel_text || ""}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, cancel_text: e.target.value }))
              }
              placeholder="Reason for cancellation..."
              rows={3}
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
            />
          </FormControl>
        )}
      </Box>

      {/* Party & Vessel */}
      <Box>
        <Flex gap="4" flexWrap="wrap">
          <FormControl flex="1" minW="220px">
            <FormLabel>Person in Charge</FormLabel>
            <SearchableSelect
              value={formData.pic_new}
              onChange={(value) =>
                setFormData((prev) => ({ ...prev, pic_new: value }))
              }
              options={pics}
              placeholder="Select person in charge"
              displayKey="name"
              valueKey="id"
              isLoading={false}
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              size="sm"
            />
          </FormControl>
          <FormControl flex="1" isRequired minW="260px">
            <FormLabel>Client</FormLabel>
            <SearchableSelect
              value={formData.client_id}
              onChange={(value) =>
                setFormData((prev) => {
                  const nextClientId = value || null;
                  const clientChanged =
                    resolveRelationId(prev.client_id) !== resolveRelationId(nextClientId);
                  return {
                    ...prev,
                    client_id: nextClientId,
                    ...(clientChanged ? { vessel_id: null, vessel_name: "" } : {}),
                  };
                })
              }
              options={clients}
              placeholder="Select client"
              displayKey="name"
              valueKey="id"
              isLoading={false}
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              size="sm"
            />
          </FormControl>
          <FormControl flex="1" isRequired minW="260px">
            <Flex justify="space-between" align="center" mb={1}>
              <FormLabel mb={0}>Vessel</FormLabel>
              {showVesselDbLink && !isEditMode && (
                <Button
                  as={Link}
                  to="/admin/configurations/vessels"
                  target="_blank"
                  size="xs"
                  variant="link"
                  colorScheme="blue"
                  onClick={() => { }}
                >
                  Open Vessel DB →
                </Button>
              )}
            </Flex>
            <SearchableSelect
              value={formData.vessel_id}
              onChange={(value) => {
                const selected = vesselOptions.find((v) => String(v.id) === String(value));
                setFormData((prev) => ({
                  ...prev,
                  vessel_id: value,
                  vessel_name: selected?.name || prev.vessel_name || "",
                }));
              }}
              options={vesselOptions}
              onSearchChange={onVesselSearchChange}
              serverSideSearch={Boolean(formData.client_id)}
              placeholder={
                isLoadingVessels
                  ? "Loading vessels..."
                  : formData.client_id
                    ? vesselOptions.length === 0
                      ? "No vessels for this client"
                      : "Select vessel"
                    : "Select vessel"
              }
              displayKey="name"
              valueKey="id"
              isLoading={isLoadingVessels}
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              size="sm"
            />
          </FormControl>
          {/* Not asked for when creating an SO (client) */}
          {isEditMode && (
            <FormControl flex="1" minW="260px">
              <FormLabel>Agent</FormLabel>
              <SearchableSelect
                value={formData.agent_id == null ? "" : String(formData.agent_id)}
                onChange={(value) => {
                  const selected = agentSelectOptions.find((a) => String(a.id) === String(value));
                  setFormData((prev) => ({
                    ...prev,
                    agent_id: value ? Number(value) : null,
                    agent_name: selected?.name || "",
                  }));
                }}
                options={agentSelectOptions}
                placeholder="Select agent"
                displayKey="name"
                valueKey="id"
                serverSideSearch
                onSearchChange={agentOptions.onSearchChange}
                isLoading={agentOptions.isLoading}
                fallbackDisplay={formData.agent_name || ""}
                bg={editFieldBg}
                color={inputText}
                borderColor={borderColor}
                size="sm"
              />
              {agentOptions.error ? (
                <Text fontSize="xs" color="red.500" mt={1}>
                  Could not load agents.{" "}
                  <Button variant="link" size="xs" colorScheme="blue" onClick={agentOptions.retry}>
                    Retry
                  </Button>
                </Text>
              ) : null}
            </FormControl>
          )}
        </Flex>
        <Flex gap="4" flexWrap="wrap" mt="4">
          <FormControl flex="1" isRequired minW="260px">
            <FormLabel>Destination Type</FormLabel>
            {/* Custom list instead of a native <select>: its options rendered blank in Chrome */}
            <SearchableSelect
              value={formData.destination_type || ""}
              onChange={(value) =>
                setFormData((prev) =>
                  prev.destination_type === value
                    ? prev
                    : { ...prev, destination_type: value, destination: "", country_id: null }
                )
              }
              options={DESTINATION_TYPE_OPTIONS}
              placeholder="Select destination type"
              prefillOnFocus={false}
              isClearable={false}
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
            />
          </FormControl>
          {formData.destination_type && formData.destination_type !== "country" && (
            <FormControl flex="1" minW="260px">
              <FormLabel>
                {formData.destination_type === "port_country"
                  ? "Port Name"
                  : formData.destination_type === "city_country"
                    ? "City"
                    : formData.destination_type === "airport_country"
                      ? "Airport"
                      : "Destination"}
              </FormLabel>
              {formData.destination_type === "port_country" ||
              formData.destination_type === "airport_country" ? (
                <SearchableSelect
                  value={formData.destination}
                  onChange={(value) =>
                    setFormData((prev) => ({ ...prev, destination: value }))
                  }
                  options={
                    formData.destination_type === "port_country"
                      ? destinationOptions
                      : locationOptions
                  }
                  onSearchChange={(q) =>
                    formData.destination_type === "port_country"
                      ? loadDestinationOptions(q, "")
                      : loadDestinationOptions("", q)
                  }
                  serverSideSearch
                  placeholder={
                    formData.destination_type === "port_country"
                      ? "Select port name"
                      : "Select airport"
                  }
                  displayKey="name"
                  valueKey="name"
                  fallbackDisplay={formData.destination || ""}
                  isLoading={isLoadingDestOptions}
                  bg={editFieldBg}
                  color={inputText}
                  borderColor={borderColor}
                  size="sm"
                />
              ) : (
                <Input
                  size="sm"
                  bg={editFieldBg}
                  color={inputText}
                  borderColor={borderColor}
                  value={formData.destination || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, destination: e.target.value }))
                  }
                  placeholder={
                    formData.destination_type === "city_country"
                      ? "Enter city name"
                      : "Enter destination"
                  }
                />
              )}
            </FormControl>
          )}
          {formData.destination_type && (
            <FormControl flex="1" minW="260px">
              <FormLabel>Country</FormLabel>
              <SearchableSelect
                value={formData.country_id}
                onChange={(value) => {
                  setFormData((prev) => ({
                    ...prev,
                    country_id: value,
                  }));
                }}
                options={countries}
                placeholder="Select country"
                displayKey="name"
                valueKey="id"
                isLoading={false}
                bg={editFieldBg}
                color={inputText}
                borderColor={borderColor}
                size="sm"
              />
            </FormControl>
          )}
        </Flex>
      </Box>

      {/* Next Action */}
      <Box>
        <Flex gap="4" flexWrap="wrap">
          <FormControl flex="1" minW="180px">
            <FormLabel>Next Action</FormLabel>
            <DateField
              value={nextActionVal}
              isReadOnly={formData.done === "cancelled"}
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  next_action: e.target.value || false,
                }))
              }
            />
          </FormControl>
        </Flex>
      </Box>

      {/* Schedule */}
      <Box>
        <Flex gap="4" flexWrap="wrap">
          <FormControl flex="1" minW="180px">
            <FormLabel>ETA</FormLabel>
            <DateField
              value={etaDateVal}
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  eta_date: e.target.value || false,
                }))
              }
            />
          </FormControl>
          <FormControl flex="1" minW="180px">
            <FormLabel>ETB</FormLabel>
            <DateField
              value={etbVal}
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, etb: e.target.value || false }))
              }
            />
          </FormControl>
          <FormControl flex="1" minW="180px">
            <FormLabel>ETD</FormLabel>
            <DateField
              value={etdVal}
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, etd: e.target.value || false }))
              }
            />
          </FormControl>
        </Flex>
      </Box>

      {/* Delivery via service boat / launch */}
      <Box>
        <FormControl>
          <Checkbox
            isChecked={isDeliveryViaServiceBoat(formData.delivery_via_service_boat)}
            onChange={(e) => {
              setFormData((prev) => ({
                ...prev,
                delivery_via_service_boat: e.target.checked,
                ...(e.target.checked ? null : { service_boat_paid_by: "", cost_confirmed_to_client: "" }),
              }));
            }}
          >
            Delivery via Service boat / launch
          </Checkbox>
        </FormControl>
        <Flex gap="4" flexWrap="wrap" mt="4" pl="6">
          <FormControl
            flex="1"
            minW="240px"
            isRequired={isDeliveryViaServiceBoat(formData.delivery_via_service_boat)}
            isDisabled={!isDeliveryViaServiceBoat(formData.delivery_via_service_boat)}
          >
            <FormLabel>Service boat / Launch paid by</FormLabel>
            <Select
              size="sm"
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              value={formData.service_boat_paid_by || ""}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  service_boat_paid_by: e.target.value,
                }))
              }
              placeholder="Select"
            >
              <option value="others">Others</option>
              <option value="narvi">Narvi</option>
            </Select>
          </FormControl>
          {isCostConfirmationNeeded(formData.service_boat_paid_by) && (
            <FormControl
              flex="1"
              minW="240px"
              isRequired={isDeliveryViaServiceBoat(formData.delivery_via_service_boat)}
              isDisabled={!isDeliveryViaServiceBoat(formData.delivery_via_service_boat)}
              alignSelf="flex-end"
              pb="1"
            >
              <Checkbox
                isChecked={formData.cost_confirmed_to_client === "yes"}
                isDisabled={!isDeliveryViaServiceBoat(formData.delivery_via_service_boat)}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    cost_confirmed_to_client: e.target.checked ? "yes" : "",
                  }))
                }
              >
                Cost been confirmed to the client
              </Checkbox>
            </FormControl>
          )}
        </Flex>
      </Box>

      {/* Remarks */}
      <Box>
        <FormControl mb="3">
          <FormLabel>Internal Remark</FormLabel>
          <Textarea
            value={formData.internal_remark}
            bg={editFieldBg}
            color={inputText}
            borderColor={borderColor}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, internal_remark: e.target.value }))
            }
          />
        </FormControl>
        <FormControl mb="3">
          <FormLabel>VSLS Agent Details</FormLabel>
          <VStack align="stretch" spacing="2">
            <Textarea
              value={formData.vsls_agent_dtls || ""}
              isReadOnly
              rows={2}
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              cursor="pointer"
              onClick={() =>
                onOpenVslsAgentDtlsModal?.(
                  formData.vsls_agent_dtls || "",
                  "edit",
                  `Edit VSLS Agent Details — ${formData.so_number || "SO"}`,
                  "vsls_agent_dtls"
                )
              }
            />

          </VStack>
        </FormControl>
        <FormControl>
          <FormLabel>Client Case Invoice Ref</FormLabel>
          <Textarea
            value={formData.client_case_invoice_ref}
            bg={editFieldBg}
            color={inputText}
            borderColor={borderColor}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, client_case_invoice_ref: e.target.value }))
            }
          />
        </FormControl>
      </Box>

      {/* Attachments */}
      <Box>
        <ShippingOrderAttachmentsField
          formData={formData}
          setFormData={setFormData}
          orderId={isEditMode ? formData.id : null}
        />
      </Box>

      {/* CIPL form report */}
      <Box>
        <ShippingOrderCiplFilesField
          formData={formData}
          setFormData={setFormData}
          orderId={isEditMode ? formData.id : null}
        />
      </Box>

      {/* Quotation */}
      <Box>
        <Flex gap="4" flexWrap="wrap">
          <FormControl flex="1" minW="260px" isDisabled>
            <FormLabel>Quotation</FormLabel>
            <SearchableSelect
              value={formData.quotation_id}
              onChange={(value) =>
                setFormData((prev) => {
                  const selected = quotations.find((q) => q.id === value);
                  return {
                    ...prev,
                    quotation_id: value,
                    quotation: selected ? selected.name : "",
                  };
                })
              }
              options={quotations}
              placeholder="Select quotation"
              displayKey="name"
              valueKey="id"
              isLoading={isLoadingQuotations}
              isDisabled
              bg={editFieldBg}
              color={inputText}
              borderColor={borderColor}
              size="sm"
            />
          </FormControl>
        </Flex>
      </Box>
    </VStack>
  );
}
