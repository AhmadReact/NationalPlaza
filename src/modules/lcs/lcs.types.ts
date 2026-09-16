export type LcsCityApiItem = {
  id: number | string;
  name: string;
  allow_as_origin?: boolean | string;
  allow_as_destination?: boolean | string;
  shipment_type?: string[];
};

export type LcsCitiesApiResponse = {
  status?: number | string;
  error?: number | string;
  city_list?: LcsCityApiItem[];
};

export type LcsTariffCharges = {
  shipment_charges?: string | number;
  cash_handling?: string | number;
  insurance_charges?: string | number;
  gst_percentage?: string | number;
  gst_amount?: string | number;
  fuel_surcharge_percentage?: string | number;
  fuel_surcharge_amount?: string | number;
};

export type LcsTariffApiResponse = {
  status?: number | string;
  error?: number | string;
  packet_charges?: LcsTariffCharges;
};

export type LcsShippingBreakdown = {
  shipmentCharges: number;
  cashHandling: number;
  insuranceCharges: number;
  gstAmount: number;
  fuelSurchargeAmount: number;
  total: number;
};

export type LcsQuoteResult = {
  destinationCityId: number;
  destinationCityName: string;
  weightGrams: number;
  breakdown: LcsShippingBreakdown;
};
