import { getMissingStatusIssues } from "./stockStatusRequirements";

const fullStockRow = {
    stockStatus: "stock",
    client: "1",
    vessel: "1",
    pic: "1",
    supplier: "1",
    poNumber: "PO1",
    origin_text: "SG",
    narviStockViaHub1: "1",
    clientAccess: true,
    warehouseId: "W1",
    dateOnStock: "2026-12-01",
    item: "1",
    weightKgs: "120",
    volumeCbm: "1",
    value: "10",
    currency: "1",
    attachments: [{ name: "ci.pdf" }],
};

describe("stock status requirements: combined shipment sub-items", () => {
    it("passes a complete first line", () => {
        expect(getMissingStatusIssues([fullStockRow])).toEqual([]);
    });

    it("requires PCS and Weight when Warning is empty", () => {
        const [issue] = getMissingStatusIssues([{ ...fullStockRow, item: "", weightKgs: "" }]);
        expect(issue.missing).toHaveLength(2);
    });

    it("allows a sub-item without PCS/Weight when Warning explains it", () => {
        const row = { ...fullStockRow, item: "", weightKgs: "", value: "", currency: "", warning: "Part of combined shipment, see first line" };
        expect(getMissingStatusIssues([row])).toEqual([]);
    });
});
