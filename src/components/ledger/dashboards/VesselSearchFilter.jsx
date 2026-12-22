import React, { useId } from "react";
import {
  FormControl,
  FormLabel,
  IconButton,
  Input,
  InputGroup,
  InputLeftElement,
  InputRightElement,
  useColorModeValue,
} from "@chakra-ui/react";
import { CloseIcon, SearchIcon } from "@chakra-ui/icons";
import { vesselLabel } from "utils/vesselTurnover";

// Vessel filter of Vessel Turnover (admin tab + client portal): type a name or pick one from the list.
export default function VesselSearchFilter({ vessels = [], value, onChange }) {
  const listId = useId();
  const mutedColor = useColorModeValue("secondaryGray.600", "secondaryGray.400");
  const inputBg = useColorModeValue("white", "navy.900");

  return (
    <FormControl maxW="360px" mb={4}>
      <FormLabel fontSize="sm" fontWeight="600" mb={2}>
        Vessel
      </FormLabel>
      <InputGroup>
        <InputLeftElement pointerEvents="none">
          <SearchIcon color={mutedColor} boxSize={3} />
        </InputLeftElement>
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Search vessel name"
          aria-label="Search vessel name"
          list={listId}
          autoComplete="off"
          bg={inputBg}
        />
        {value ? (
          <InputRightElement>
            <IconButton
              size="xs"
              variant="ghost"
              icon={<CloseIcon boxSize={2} />}
              aria-label="Clear vessel search"
              onClick={() => onChange("")}
            />
          </InputRightElement>
        ) : null}
      </InputGroup>
      <datalist id={listId}>
        {vessels.map((vessel) => (
          <option key={vessel.vessel_id ?? "no-vessel"} value={vesselLabel(vessel)} />
        ))}
      </datalist>
    </FormControl>
  );
}
