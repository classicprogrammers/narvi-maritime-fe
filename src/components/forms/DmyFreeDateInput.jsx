import React from "react";
import { Box, Input, IconButton, Icon } from "@chakra-ui/react";
import { MdCalendarToday } from "react-icons/md";
import { toPickerDate } from "utils/dateFormat";
import { formatIsoToDisplayDate } from "./DmyDateInput";

/**
 * Date field that is also free text, for the orange header fields of the forms (Date, ETA, Deadline,
 * Delivery date): the user may type a date ("5/3/2026", shown as 05/03/2026), a note ("TBC", "ASAP", "End of June")
 * or pick a date from the calendar. Same look and DD/MM/YYYY display as DmyDateInput, but nothing is masked
 * or dropped: whatever is typed is kept and saved as text.
 * `value` may be YYYY-MM-DD, DD/MM/YYYY or any text; `onChange` receives the text (DD/MM/YYYY when a date is picked).
 */
export default function DmyFreeDateInput({
  id,
  value,
  onChange,
  placeholder = "dd/mm/yyyy or text",
  iconColor = "whiteAlpha.900",
  ...inputProps
}) {
  const pickerRef = React.useRef(null);

  const openPicker = () => {
    const pickerEl = pickerRef.current;
    if (!pickerEl) return;
    if (typeof pickerEl.showPicker === "function") {
      pickerEl.showPicker();
    } else {
      pickerEl.focus();
      pickerEl.click();
    }
  };

  return (
    <Box position="relative">
      <Input
        id={id}
        type="text"
        autoComplete="off"
        value={formatIsoToDisplayDate(value)}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        pr="28px"
        _placeholder={{ color: "whiteAlpha.800" }}
        {...inputProps}
      />
      <Input
        ref={pickerRef}
        type="date"
        value={toPickerDate(value)}
        onChange={(e) => onChange(e.target.value ? formatIsoToDisplayDate(e.target.value) : "")}
        position="absolute"
        opacity={0}
        pointerEvents="none"
        h="1px"
        w="1px"
        p={0}
        border={0}
        overflow="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />
      <IconButton
        aria-label="Open date calendar"
        icon={<Icon as={MdCalendarToday} />}
        size="xs"
        variant="ghost"
        color={iconColor}
        position="absolute"
        right="0"
        top="50%"
        transform="translateY(-50%)"
        onClick={openPicker}
      />
    </Box>
  );
}
