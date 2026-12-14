// src/api/bikes.ts
// Uses the shared api client, so the auth token and session-expiry handling apply.
import { api } from './client';

export interface Bike {
  id: string;
  registration_number: string;
  purchase_year: number;
  company_name: string;
  model_name: string;
  fuel_type: string;
}

export interface BikeUpdatePayload {
  registration_number: string;
  purchase_year: number;
  company_name: string;
  model_name: string;
  fuel_type: string;
}

export const fetchMyBikes = async (): Promise<Bike[]> => {
  const res = await api.get<Bike[]>('/user/my-bikes');
  return res.data;
};

export const updateBike = async (bike_id: string, payload: BikeUpdatePayload): Promise<string> => {
  const res = await api.put<string>(`/bikes/${bike_id}`, payload);
  return res.data;
};
