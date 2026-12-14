// src/api/addresses.ts
// Uses the shared api client, so the auth token and session-expiry handling apply.
import { api } from './client';

export interface Address {
  id: string;
  label: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
}

export interface AddressUpdatePayload {
  label: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
}

export const fetchMyAddresses = async (): Promise<Address[]> => {
  const res = await api.get<Address[]>('/address/my-addresses');
  return res.data;
};

export const updateAddress = async (address_id: string, payload: AddressUpdatePayload): Promise<string> => {
  const res = await api.put<string>(`/address/${address_id}`, payload);
  return res.data;
};
