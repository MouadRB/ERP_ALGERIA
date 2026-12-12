import type { OrderState } from '../constants/orderStates';

export interface OrderItem {
  productId:    string;
  sku:          string;
  nameFr:       string;
  nameAr:       string;
  quantity:     number;
  unitPriceHT:  number;
  unitPriceTTC: number;
  tvaRate:      'standard' | 'reduced' | 'exempt';
}

export interface Order {
  id:                   string;
  reference:            string;
  customerPhone:        string;
  customerNameFr:       string;
  customerNameAr:       string;
  wilayaCode:           string;
  address:              string;
  commune?:             string;
  items:                OrderItem[];
  totalHT:              number;
  totalTVA:             number;
  totalTTC:             number;
  codAmount:            number;
  status:               OrderState;
  engineStatus?:        string;   // exact engine-a status in real mode (status is the mapped UI state)
  carrier:              string | null;
  trackingNumber?:      string | null;   // carrier tracking number, once shipped
  source?:              string;          // sales channel the order came from
  deliveryAttempts:     number;
  autoCancelAt:         string | null;
  riskLevel:            'LOW' | 'MEDIUM' | 'HIGH' | null;   // null: not scored (engine-a has no risk scoring yet)
  fraudScore:           number | null;
  createdBy:            string;
  createdAt:            string;
  updatedAt:            string;
  revenueRecognizedAt:  string | null;
  returnOutcome?:       'resalable' | 'resent' | 'destroyed';
}