import axios from 'axios'
import { apiBaseUrl } from '@/env'

export const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
})
