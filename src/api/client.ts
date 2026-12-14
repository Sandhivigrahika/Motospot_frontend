import axios from 'axios';
import { API_URL } from '../config/api';
import * as SecureStore from 'expo-secure-store';

export const api = axios.create({
    baseURL: API_URL,
    timeout: 60000,
});

api.interceptors.request.use(
  async (config) => {
    const token = await SecureStore.getItemAsync('accessToken');

    if (token) {
      config.headers = config.headers ?? {};
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
},
(error) => Promise.reject(error)
);
