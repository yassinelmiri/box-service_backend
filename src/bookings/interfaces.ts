// interfaces.ts
export interface ClientInformation {
  firstName: string;
  lastName: string;
  address: string;
  phone: string;
  email: string;
  isMonthly: boolean;
  signature: string;
}

export interface ContractTerms {
  boxNumber: string;
  surface: string;
  startDate: string;
  monthlyPrice: number;
  duration: number;
}

export interface StorageInformation {
  center: string;
  address: string;
  mapUrl: string;
  gpsCoordinates: string;
  availabilityDate: string;
  boxNumber: string;
  boxSize: string;
}

export interface AccessCodes {
  portal: string;
  keyboxCode: string;
  portalcenter: string;
  keyboxNumber: string;
}
