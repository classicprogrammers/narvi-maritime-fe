import React from "react";
import { render, screen, waitFor, fireEvent, cleanup } from "@testing-library/react";
import useStockHubOptions from "./useStockHubOptions";
import stockListLocationsAPI from "../api/stockListLocations";

jest.mock("../api/stockListLocations", () => ({
  __esModule: true,
  default: { listLocations: jest.fn() },
}));

const Probe = ({ enabled }) => {
  const { viaHub1Options, setQViaHub1 } = useStockHubOptions({ enabled });
  return (
    <div>
      <button type="button" onClick={() => setQViaHub1("FCO")}>
        search
      </button>
      <div data-testid="hub1">{viaHub1Options.map((o) => `${o.id}:${o.name}`).join(",")}</div>
    </div>
  );
};

describe("useStockHubOptions", () => {
  beforeEach(() => {
    stockListLocationsAPI.listLocations.mockReset();
    stockListLocationsAPI.listLocations.mockImplementation(async ({ search }) => ({
      items: search === "FCO" ? [{ id: 7, name: "FCO" }] : [{ id: 1, name: "SIN" }],
    }));
  });

  afterEach(cleanup);

  test("offers a configured location, searched in Configurations > Locations", async () => {
    render(<Probe />);
    await waitFor(() => expect(screen.getByTestId("hub1").textContent).toBe("1:SIN"));

    fireEvent.click(screen.getByText("search"));

    await waitFor(() => expect(screen.getByTestId("hub1").textContent).toBe("7:FCO"));
    expect(stockListLocationsAPI.listLocations).toHaveBeenCalledWith({
      search: "FCO",
      page: 1,
      page_size: 100,
    });
  });

  test("does not load while disabled", async () => {
    render(<Probe enabled={false} />);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(stockListLocationsAPI.listLocations).not.toHaveBeenCalled();
  });
});

describe("useStockHubOptions AP Destination", () => {
  afterEach(cleanup);

  test("offers a configured location that no stock uses yet", async () => {
    stockListLocationsAPI.listLocations.mockReset();
    stockListLocationsAPI.listLocations.mockImplementation(async ({ search }) => ({
      items: search === "ADB" ? [{ id: 9, name: "ADB" }] : [],
    }));
    const ApProbe = () => {
      const { apDestinationOptions, setQApDestination } = useStockHubOptions();
      return (
        <div>
          <button type="button" onClick={() => setQApDestination("ADB")}>
            search ap
          </button>
          <div data-testid="ap">{apDestinationOptions.map((o) => `${o.id}:${o.name}`).join(",")}</div>
        </div>
      );
    };
    render(<ApProbe />);

    fireEvent.click(screen.getByText("search ap"));

    await waitFor(() => expect(screen.getByTestId("ap").textContent).toBe("9:ADB"));
  });
});
