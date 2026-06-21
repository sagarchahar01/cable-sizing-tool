import PDFDocument from "pdfkit";
import type { CalcInput, CalcResult } from "./cableCalc";

export function generatePdfReport(
  input: CalcInput,
  result: CalcResult,
  createdAt: Date,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: "A4" });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const BLUE = "#1D4ED8";
    const DARK = "#1E293B";
    const GRAY = "#64748B";
    const GREEN = "#16A34A";
    const RED = "#DC2626";
    const LIGHT_BG = "#F8FAFC";
    const pageWidth = doc.page.width - 100;

    doc.rect(0, 0, doc.page.width, 80).fill(BLUE);
    doc
      .fillColor("#FFFFFF")
      .fontSize(20)
      .font("Helvetica-Bold")
      .text("Cable Sizing & Voltage Drop Calculator", 50, 22);
    doc
      .fillColor("rgba(255,255,255,0.75)")
      .fontSize(10)
      .font("Helvetica")
      .text("IS 732 Standard | Electrical Design Tool", 50, 50);

    doc.fillColor(DARK);

    doc.moveDown(4);
    const topY = 100;

    doc
      .fillColor(GRAY)
      .fontSize(8)
      .font("Helvetica-Bold")
      .text("REPORT GENERATED", 50, topY, { continued: true })
      .font("Helvetica")
      .fillColor(DARK)
      .text(`  ${createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST`);

    doc.moveDown(1.5);

    doc
      .fontSize(13)
      .font("Helvetica-Bold")
      .fillColor(DARK)
      .text("Calculation Results", 50);
    doc.moveDown(0.5);

    const resultY = doc.y;
    doc.rect(50, resultY, pageWidth, 120).fill(LIGHT_BG);

    const isPass = result.capacityCheck === "pass";
    const badgeColor = isPass ? GREEN : RED;
    const badgeText = isPass ? "PASS" : "FAIL";

    doc.rect(50 + pageWidth - 80, resultY + 10, 70, 24).fill(badgeColor);
    doc
      .fillColor("#FFFFFF")
      .fontSize(10)
      .font("Helvetica-Bold")
      .text(badgeText, 50 + pageWidth - 80, resultY + 16, { width: 70, align: "center" });

    doc
      .fillColor(GRAY)
      .fontSize(8)
      .font("Helvetica-Bold")
      .text("RECOMMENDED CABLE SIZE", 65, resultY + 12);
    doc
      .fillColor(BLUE)
      .fontSize(28)
      .font("Helvetica-Bold")
      .text(`${result.recommendedCableSizeMm2} mm²`, 65, resultY + 25);

    doc
      .fillColor(GRAY)
      .fontSize(8)
      .font("Helvetica-Bold")
      .text("VOLTAGE DROP", 65, resultY + 70);
    const vdColor = result.voltageDropPct <= result.permissibleVoltageDropPct ? GREEN : RED;
    doc
      .fillColor(vdColor)
      .fontSize(14)
      .font("Helvetica-Bold")
      .text(`${result.voltageDropVolts.toFixed(2)} V  (${result.voltageDropPct.toFixed(2)}%)`, 65, resultY + 82);

    doc
      .fillColor(GRAY)
      .fontSize(8)
      .font("Helvetica-Bold")
      .text("CURRENT CAPACITY", 230, resultY + 70);
    doc
      .fillColor(DARK)
      .fontSize(14)
      .font("Helvetica-Bold")
      .text(`${result.capacityAmps} A  (load: ${result.calculatedCurrentAmps.toFixed(2)} A)`, 230, resultY + 82);

    doc.y = resultY + 130;

    doc.moveDown(0.5);
    doc
      .fillColor(GRAY)
      .fontSize(9)
      .font("Helvetica-Oblique")
      .text(result.summary, 50, doc.y, { width: pageWidth });

    doc.moveDown(1.5);

    doc.fontSize(13).font("Helvetica-Bold").fillColor(DARK).text("Input Parameters");
    doc.moveDown(0.5);

    const inputFields: Array<[string, string]> = [
      ["Load Type", input.loadType === "current" ? "Direct Current Input" : "Power Input"],
      [
        "Load Current",
        `${result.calculatedCurrentAmps.toFixed(2)} A${
          input.loadType === "power"
            ? ` (calculated from ${input.powerKw != null ? input.powerKw + " kW" : (input.powerHp ?? 0) + " HP"})`
            : ""
        }`,
      ],
      [
        "System Type",
        input.systemType === "single_phase"
          ? `Single-phase (${result.systemVoltage}V)`
          : `Three-phase (${result.systemVoltage}V)`,
      ],
      ["Cable Length (one-way)", `${input.cableLength} m`],
      [
        "Conductor Material",
        input.conductorMaterial === "copper" ? "Copper" : "Aluminum",
      ],
      [
        "Permissible Voltage Drop",
        `${input.permissibleVoltageDropPct}% (${input.permissibleVoltageDropPct === 3 ? "Lighting circuits" : "Power circuits"})`,
      ],
    ];

    for (const [label, value] of inputFields) {
      const rowY = doc.y;
      doc
        .fillColor(GRAY)
        .fontSize(9)
        .font("Helvetica-Bold")
        .text(label, 50, rowY, { width: 180 });
      doc
        .fillColor(DARK)
        .fontSize(9)
        .font("Helvetica")
        .text(value, 240, rowY, { width: pageWidth - 190 });
      doc.moveDown(0.5);
    }

    doc.moveDown(1);

    doc.fontSize(13).font("Helvetica-Bold").fillColor(DARK).text("All Cable Sizes Evaluated");
    doc.moveDown(0.5);

    const tableTop = doc.y;
    const colWidths = [70, 80, 85, 85, 80, 80];
    const headers = ["Size (mm²)", "Capacity (A)", "VD (V)", "VD (%)", "Current OK", "VD OK"];

    doc.rect(50, tableTop, pageWidth, 20).fill(BLUE);
    let xPos = 55;
    headers.forEach((h, i) => {
      doc
        .fillColor("#FFFFFF")
        .fontSize(8)
        .font("Helvetica-Bold")
        .text(h, xPos, tableTop + 6, { width: colWidths[i], align: "center" });
      xPos += colWidths[i];
    });

    let rowY = tableTop + 20;
    result.allSizesEvaluated.forEach((row, idx) => {
      const isRecommended = row.sizeMm2 === result.recommendedCableSizeMm2;
      const bgColor = isRecommended ? "#EFF6FF" : idx % 2 === 0 ? "#FFFFFF" : LIGHT_BG;
      doc.rect(50, rowY, pageWidth, 18).fill(bgColor);

      const cells = [
        {
          text: isRecommended ? `${row.sizeMm2} ★` : `${row.sizeMm2}`,
          color: isRecommended ? BLUE : DARK,
        },
        { text: `${row.capacityAmps}`, color: DARK },
        { text: `${row.voltageDropVolts.toFixed(3)}`, color: DARK },
        {
          text: `${row.voltageDropPct.toFixed(2)}`,
          color: row.voltageDropPct <= input.permissibleVoltageDropPct ? GREEN : RED,
        },
        {
          text: row.meetsCurrentRating ? "Yes" : "No",
          color: row.meetsCurrentRating ? GREEN : RED,
        },
        {
          text: row.meetsVoltageDrop ? "Yes" : "No",
          color: row.meetsVoltageDrop ? GREEN : RED,
        },
      ];

      xPos = 55;
      cells.forEach((cell, i) => {
        doc
          .fillColor(cell.color)
          .fontSize(8)
          .font(isRecommended && i === 0 ? "Helvetica-Bold" : "Helvetica")
          .text(cell.text, xPos, rowY + 5, { width: colWidths[i], align: "center" });
        xPos += colWidths[i];
      });

      rowY += 18;
    });

    doc.y = rowY + 10;
    doc.moveDown(1.5);

    doc.rect(50, doc.y, pageWidth, 1).fill("#E2E8F0");
    doc.moveDown(0.5);

    doc
      .fillColor(GRAY)
      .fontSize(8)
      .font("Helvetica-Bold")
      .text("Formula Assumptions & Standards", 50);
    doc.moveDown(0.3);
    const assumptions = [
      "Standard: IS 732 (Code of Practice for Electrical Wiring Installations)",
      "Copper resistivity (ρ): 0.0175 Ω·mm²/m",
      "Aluminum resistivity (ρ): 0.0282 Ω·mm²/m",
      "Single-phase VD formula: VD = (2 × I × L × ρ) / A",
      "Three-phase VD formula: VD = (√3 × I × L × ρ) / A",
      "Current ratings: PVC insulated copper cables in conduit (Table 1, IS 732)",
      "Aluminum capacity = 80% of equivalent copper cable rating",
      "L = one-way cable length in meters, A = cross-sectional area in mm²",
    ];
    for (const note of assumptions) {
      doc
        .fillColor(GRAY)
        .fontSize(8)
        .font("Helvetica")
        .text(`• ${note}`, 55, doc.y, { width: pageWidth - 10 });
    }

    doc.end();
  });
}
