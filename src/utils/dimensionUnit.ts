import { createContext, useContext } from 'react';
import type { DimensionUnit } from '../types/scene';

export const DimensionUnitContext = createContext<DimensionUnit>('cm');

export function metersToUnit(meters: number, unit: DimensionUnit): number {
  switch (unit) {
    case 'm':
      return Number(meters.toFixed(2));
    case 'mm':
      return Math.round(meters * 1000);
    case 'in':
      return Number((meters * 39.3700787).toFixed(1));
    case 'ft':
      return Number((meters * 3.2808399).toFixed(2));
    case 'cm':
    default:
      return Number((meters * 100).toFixed(1));
  }
}

export function unitToMeters(value: number, unit: DimensionUnit): number {
  switch (unit) {
    case 'm':
      return value;
    case 'mm':
      return value / 1000;
    case 'in':
      return value / 39.3700787;
    case 'ft':
      return value / 3.2808399;
    case 'cm':
    default:
      return value / 100;
  }
}

export function cmToUnit(cm: number, unit: DimensionUnit): number {
  return metersToUnit(cm / 100, unit);
}

export function unitToCm(value: number, unit: DimensionUnit): number {
  return unitToMeters(value, unit) * 100;
}

export function getUnitStep(unit: DimensionUnit, fine = false): number {
  switch (unit) {
    case 'm':
      return fine ? 0.01 : 0.1;
    case 'mm':
      return fine ? 5 : 10;
    case 'in':
      return fine ? 0.5 : 1;
    case 'ft':
      return fine ? 0.1 : 0.5;
    case 'cm':
    default:
      return fine ? 1 : 5;
  }
}

export function useDimensionUnit() {
  const unit = useContext(DimensionUnitContext);
  return {
    unit,
    step: getUnitStep(unit, false),
    fineStep: getUnitStep(unit, true),
    fromMeters: (m: number) => metersToUnit(m, unit),
    toMeters: (v: number) => unitToMeters(v, unit),
    fromCm: (cm: number) => cmToUnit(cm, unit),
    toCm: (v: number) => unitToCm(v, unit),
  };
}
