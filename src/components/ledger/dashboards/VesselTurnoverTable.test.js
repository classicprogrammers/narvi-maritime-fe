import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import VesselTurnoverTable from "./VesselTurnoverTable";

// Chakra subpath exports do not resolve under Jest
jest.mock("@chakra-ui/react", () => {
  const react = require("react");
  const Plain = ({ children }) => react.createElement("div", null, children);
  const Button = ({ children, onClick, "aria-pressed": pressed }) =>
    react.createElement("button", { onClick, "aria-pressed": pressed }, children);
  return new Proxy(
    { __esModule: true, Button, useColorModeValue: (light) => light },
    { get: (target, name) => (name in target ? target[name] : Plain) }
  );
});

const data = { rows: [], vessels: [], totals: null };

test("opens on By vessel, with By destination as the second choice", () => {
  render(<VesselTurnoverTable data={data} includeCost={false} />);
  const [first, second] = screen.getAllByRole("button");
  expect(first.textContent).toBe("By vessel");
  expect(first.getAttribute("aria-pressed")).toBe("true");
  expect(second.textContent).toBe("By destination");

  fireEvent.click(second);
  expect(document.body.textContent).toContain("SO Destination");
});
