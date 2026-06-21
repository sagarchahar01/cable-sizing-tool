import { Router, type IRouter } from "express";
import { desc, eq } from "drizzle-orm";
import { db, calculationsTable } from "@workspace/db";
import { CalculateBody, DownloadCalculationPdfParams } from "@workspace/api-zod";
import { validateInput, runCalculation } from "../lib/cableCalc";
import { generatePdfReport } from "../lib/pdfReport";

const router: IRouter = Router();

router.post("/calculate", async (req, res): Promise<void> => {
  const parsed = CalculateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const input = parsed.data as Parameters<typeof validateInput>[0];

  const validationError = validateInput(input);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  const result = runCalculation(input);

  const [record] = await db
    .insert(calculationsTable)
    .values({ input, result })
    .returning();

  res.json({
    id: record.id,
    createdAt: record.createdAt,
    input: record.input,
    result: record.result,
  });
});

router.get("/calculations/history", async (_req, res): Promise<void> => {
  const records = await db
    .select()
    .from(calculationsTable)
    .orderBy(desc(calculationsTable.createdAt))
    .limit(5);

  res.json(
    records.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      input: r.input,
      result: r.result,
    })),
  );
});

router.get("/calculations/:id/pdf", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DownloadCalculationPdfParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: "Invalid calculation ID" });
    return;
  }

  const [record] = await db
    .select()
    .from(calculationsTable)
    .where(eq(calculationsTable.id, params.data.id));

  if (!record) {
    res.status(404).json({ error: "Calculation not found" });
    return;
  }

  const input = record.input as Parameters<typeof validateInput>[0];
  const result = record.result as ReturnType<typeof runCalculation>;

  const pdfBuffer = await generatePdfReport(input, result, record.createdAt);

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="cable-sizing-report-${record.id}.pdf"`,
  );
  res.send(pdfBuffer);
});

export default router;
