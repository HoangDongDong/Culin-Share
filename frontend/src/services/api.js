import axios from 'axios'
import toast from 'react-hot-toast'
import { sessionRequest } from './sessionApi'

let onAuthExpired = () => {}
let onAuthRenewed = () => {}
let renewal = null
let lastRenewal = null
export const setAuthExpiredHandler = (handler) => { onAuthExpired = handler }
export const setAuthRenewedHandler = (handler) => { onAuthRenewed = handler }

const isAuthRequest = (url = '') =>
  /\/(?:login|register|verify-otp|auth\/(?:google|forgot-password|reset-password))\/?$/.test(url.split('?')[0])

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000',
  headers: {
    'Content-Type': 'application/json',
  },
})

// Tự động thêm Token JWT vào header nếu có trong localStorage
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = window.localStorage.getItem('token')
    if (config.sessionRetried && config.sessionRetryToken !== token) {
      throw new Error('Phiên đăng nhập đã thay đổi. Vui lòng thực hiện lại thao tác.')
    }
    if (token && !isAuthRequest(config.url)) {
      config.headers.Authorization = `Bearer ${token}`
    }
  }
  return config
})

// Tự động xử lý lỗi 401 (Unauthorized / Token hết hạn)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && !isAuthRequest(error.config?.url)) {
      if (typeof window !== 'undefined') {
        const token = window.localStorage.getItem('token')
        const sentToken = error.config?.headers?.Authorization
        if (token && !error.config?.sessionRetried && error.response.data?.code === 'ACCESS_TOKEN_EXPIRED' &&
            window.localStorage.getItem('renewableSession') === '1') {
          if (lastRenewal?.previous === sentToken && lastRenewal.token === token) {
            return api({ ...error.config, sessionRetried: true, sessionRetryToken: token })
          }
          if (sentToken === `Bearer ${token}`) {
            if (!renewal || renewal.previous !== sentToken) {
              const request = (async () => {
                const response = await sessionRequest('refresh', sentToken)
                if (response.status === 401) return false
                if (!response.ok) throw new Error('Chưa thể gia hạn phiên đăng nhập.')
                const { token: renewedToken } = await response.json()
                if (typeof renewedToken !== 'string' || !renewedToken) throw new Error('Mã truy cập mới không hợp lệ.')
                if (window.localStorage.getItem('token') !== token) return false
                window.localStorage.setItem('token', renewedToken)
                lastRenewal = { previous: sentToken, token: renewedToken }
                onAuthRenewed(renewedToken)
                return renewedToken
              })()
              renewal = { previous: sentToken, request }
              const clear = () => { if (renewal?.request === request) renewal = null }
              request.then(clear, clear)
            }
            const renewedToken = await renewal.request
            if (renewedToken) return api({ ...error.config, sessionRetried: true, sessionRetryToken: renewedToken })
            if (window.localStorage.getItem('token') !== token) throw error
          }
        }
        // Ignore failures from requests belonging to an older session.
        if (!token || error.config?.headers?.Authorization !== `Bearer ${token}`) {
          return Promise.reject(error)
        }
        // Xóa token và user khỏi localStorage để tự động logout
        window.localStorage.removeItem('token')
        window.localStorage.removeItem('user')
        window.localStorage.removeItem('fridgeItems')
        window.localStorage.removeItem('fridgeSuggestions')
        window.localStorage.removeItem('fridgeShoppingList')
        window.localStorage.removeItem('renewableSession')
        onAuthExpired()
        
        // Hiển thị thông báo đẹp mắt bằng react-hot-toast
        const msg = error.response.data?.message || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
        toast.error(msg, { id: 'auth-error' }); // Sử dụng ID cố định để tránh hiển thị nhiều Toast trùng lặp
        
        window.location.replace('/login');
      }
    }
    return Promise.reject(error)
  }
)

export const getImageUrl = (url) => {
  if (typeof url!=='string'||!url.trim()) return "";
  url=url.trim();
  if(Array.from(url).some(char=>char.charCodeAt(0)<=32)||url.startsWith('//')||url.includes('\\'))return '';
  if(/^[a-z][a-z0-9+.-]*:/i.test(url)&&!/^https?:/i.test(url)&&!/^blob:/i.test(url)&&!/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(url))return '';
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:") || url.startsWith("blob:")) {
    return url;
  }
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';
  const cleanBase = baseUrl.replace(/\/$/, "");
  const cleanUrl = url.startsWith("/") ? url : `/${url}`;
  return `${cleanBase}${cleanUrl}`;
};

export default api
