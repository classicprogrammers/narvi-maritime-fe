import { buildBulkDestinationValues, matchesDestinationType } from "./shippingOrderBulk";

const countries = [{ id: 5, name: "Greece" }];

test("sends all three destination fields", () => {
  const draft = { destination_type: "port_country", destination: " Piraeus ", country_id: "5" };
  expect(buildBulkDestinationValues(draft, countries).values).toEqual({
    destination_type: "port_country",
    destination: "Piraeus",
    country_id: 5,
  });
});

test("clears the text for a country destination or one that repeats the country", () => {
  const country = { destination_type: "country", destination: "old", country_id: 5 };
  expect(buildBulkDestinationValues(country, countries).values.destination).toBeNull();
  const repeated = { destination_type: "city_country", destination: "greece", country_id: 5 };
  expect(buildBulkDestinationValues(repeated, countries).values.destination).toBeNull();
});

test("reports what is missing", () => {
  expect(buildBulkDestinationValues({}).error).toMatch(/type/);
  expect(buildBulkDestinationValues({ destination_type: "country" }).error).toMatch(/country/);
  expect(buildBulkDestinationValues({ destination_type: "city_country", country_id: 5 }, countries).error).toMatch(
    /destination/
  );
});

test("matches the destination type filter", () => {
  expect(matchesDestinationType({ destination_type: "country" }, "")).toBe(true);
  expect(matchesDestinationType({ destination_type: "country" }, "country")).toBe(true);
  expect(matchesDestinationType({ destination_type: "country" }, "port_country")).toBe(false);
  expect(matchesDestinationType({ destination_type: false }, "empty")).toBe(true);
});
