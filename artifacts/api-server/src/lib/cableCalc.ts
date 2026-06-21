export const STANDARD_SIZES_MM2 = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95];

const COPPER_CAPACITY: Record<number, number> = {
  1.5: 19,
  2.5: 27,
  4: 36,
  6: 46,
  10: 63,
  16: 85,
  25: 110,
  35: 137,
  50: 167,
  70: 213,
  95: 258,
};

const RESISTIVITY: Record<string, number> = {
  copper: 0.0175,
  aluminum: 0.0282,
};

export type LoadType = "current" | "power";
export type SystemType = "single_phase" | "three_phase";
export type ConductorMaterial = "copper" | "aluminum";

export interface CalcInput {
  loadType: LoadType;
  currentAmps?: number | null;
  powerKw?: number | null;
  powerHp?: number | null;
  voltage?: number | null;
  powerFactor?: number | null;
  systemType: SystemType;
  cableLength: number;
  conductorMaterial: ConductorMaterial;
  permissibleVoltageDropPct: 3 | 5;
}

export interface CableSizeOption {
  sizeMm2: number;
  capacityAmps: number;
  voltageDropVolts: number;
  voltageDropPct: number;
  meetsCurrentRating: boolean;
  meetsVoltageDrop: boolean;
}

export interface CalcResult {
  calculatedCurrentAmps: number;
  recommendedCableSizeMm2: number;
  voltageDropVolts: number;
  voltageDropPct: number;
  systemVoltage: number;
  capacityCheck: "pass" | "fail";
  capacityAmps: number;
  summary: string;
  conductorMaterial: ConductorMaterial;
  systemType: SystemType;
  cableLength: number;
  permissibleVoltageDropPct: number;
  allSizesEvaluated: CableSizeOption[];
}

function getSystemVoltage(systemType: SystemType): number {
  return systemType === "single_phase" ? 230 : 415;
}

function getCopperCapacity(sizeMm2: number): number {
  return COPPER_CAPACITY[sizeMm2] ?? 0;
}

function getCapacity(sizeMm2: number, material: ConductorMaterial): number {
  const base = getCopperCapacity(sizeMm2);
  return material === "aluminum" ? Math.floor(base * 0.8) : base;
}

function calcVoltageDropVolts(
  current: number,
  length: number,
  rho: number,
  sizeMm2: number,
  systemType: SystemType,
): number {
  if (systemType === "single_phase") {
    return (2 * current * length * rho) / sizeMm2;
  }
  return (Math.sqrt(3) * current * length * rho) / sizeMm2;
}

export function validateInput(input: CalcInput): string | null {
  if (input.cableLength <= 0) {
    return "Cable length must be greater than zero.";
  }
  if (input.loadType === "current") {
    if (input.currentAmps == null || input.currentAmps <= 0) {
      return "Current must be a positive number.";
    }
  } else {
    const hasPower =
      (input.powerKw != null && input.powerKw > 0) ||
      (input.powerHp != null && input.powerHp > 0);
    if (!hasPower) {
      return "Power (kW or HP) must be a positive number.";
    }
    if (input.voltage == null || input.voltage <= 0) {
      return "Voltage must be a positive number.";
    }
    const pf = input.powerFactor ?? 0.8;
    if (pf <= 0 || pf > 1) {
      return "Power factor must be between 0 and 1.";
    }
  }
  return null;
}

export function runCalculation(input: CalcInput): CalcResult {
  const systemVoltage = getSystemVoltage(input.systemType);
  const rho = RESISTIVITY[input.conductorMaterial];
  const pf = input.powerFactor ?? 0.8;

  let currentAmps: number;

  if (input.loadType === "current") {
    currentAmps = input.currentAmps!;
  } else {
    const voltage = input.voltage!;
    let powerW: number;
    if (input.powerKw != null && input.powerKw > 0) {
      powerW = input.powerKw * 1000;
    } else {
      powerW = input.powerHp! * 745.7;
    }

    if (input.systemType === "single_phase") {
      currentAmps = powerW / (voltage * pf);
    } else {
      currentAmps = powerW / (Math.sqrt(3) * voltage * pf);
    }
  }

  const allSizesEvaluated: CableSizeOption[] = STANDARD_SIZES_MM2.map((sizeMm2) => {
    const capacityAmps = getCapacity(sizeMm2, input.conductorMaterial);
    const vdV = calcVoltageDropVolts(currentAmps, input.cableLength, rho, sizeMm2, input.systemType);
    const vdPct = (vdV / systemVoltage) * 100;
    return {
      sizeMm2,
      capacityAmps,
      voltageDropVolts: parseFloat(vdV.toFixed(3)),
      voltageDropPct: parseFloat(vdPct.toFixed(2)),
      meetsCurrentRating: capacityAmps >= currentAmps,
      meetsVoltageDrop: vdPct <= input.permissibleVoltageDropPct,
    };
  });

  const recommended = allSizesEvaluated.find(
    (s) => s.meetsCurrentRating && s.meetsVoltageDrop,
  );

  const materialLabel = input.conductorMaterial === "copper" ? "copper" : "aluminum";
  const systemLabel = input.systemType === "single_phase" ? "single-phase" : "three-phase";

  if (recommended) {
    const summary =
      `Use a ${recommended.sizeMm2}mm² ${materialLabel} cable — ` +
      `voltage drop is ${recommended.voltageDropPct}%, safely within the ${input.permissibleVoltageDropPct}% limit. ` +
      `Current carrying capacity: ${recommended.capacityAmps}A (load: ${parseFloat(currentAmps.toFixed(2))}A).`;

    return {
      calculatedCurrentAmps: parseFloat(currentAmps.toFixed(3)),
      recommendedCableSizeMm2: recommended.sizeMm2,
      voltageDropVolts: recommended.voltageDropVolts,
      voltageDropPct: recommended.voltageDropPct,
      systemVoltage,
      capacityCheck: "pass",
      capacityAmps: recommended.capacityAmps,
      summary,
      conductorMaterial: input.conductorMaterial,
      systemType: input.systemType,
      cableLength: input.cableLength,
      permissibleVoltageDropPct: input.permissibleVoltageDropPct,
      allSizesEvaluated,
    };
  }

  const largestSize = allSizesEvaluated[allSizesEvaluated.length - 1];
  const capacityOk = largestSize.meetsCurrentRating;
  const summary = capacityOk
    ? `No standard cable size (up to 95mm²) meets the ${input.permissibleVoltageDropPct}% voltage drop limit for this circuit. Consider reducing cable length, increasing permissible drop, or splitting the load.`
    : `The load current (${parseFloat(currentAmps.toFixed(2))}A) exceeds the capacity of the largest standard ${materialLabel} cable (95mm² = ${largestSize.capacityAmps}A). Consider splitting the load into multiple circuits.`;

  return {
    calculatedCurrentAmps: parseFloat(currentAmps.toFixed(3)),
    recommendedCableSizeMm2: largestSize.sizeMm2,
    voltageDropVolts: largestSize.voltageDropVolts,
    voltageDropPct: largestSize.voltageDropPct,
    systemVoltage,
    capacityCheck: "fail",
    capacityAmps: largestSize.capacityAmps,
    summary,
    conductorMaterial: input.conductorMaterial,
    systemType: input.systemType,
    cableLength: input.cableLength,
    permissibleVoltageDropPct: input.permissibleVoltageDropPct,
    allSizesEvaluated,
  };
}
