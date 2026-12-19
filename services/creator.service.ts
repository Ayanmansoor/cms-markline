import apiClient from '@/lib/api/client'
import type { PayoutDetailsView } from '@/lib/creator/payout-details'

export const creatorService = {
  getOverview: async (params?: { range?: string; from?: string; to?: string }) => {
    const res = await apiClient.get('/api/creators/overview', { params })
    return res.data
  },

  getCreators: async (params?: {
    page?: number
    limit?: number
    search?: string
    status?: string
    sortBy?: string
    sortOrder?: string
  }) => {
    const res = await apiClient.get('/api/creators', { params })
    return res.data
  },

  getCreatorById: async (id: string) => {
    const res = await apiClient.get(`/api/creators/${id}`)
    return res.data
  },

  createCreator: async (payload: any) => {
    const res = await apiClient.post('/api/creators', payload)
    return res.data
  },

  updateCreator: async (id: string, payload: any) => {
    const res = await apiClient.put(`/api/creators/${id}`, payload)
    return res.data
  },

  /** Account number and PAN come back masked unless `reveal` is set. */
  getPayoutDetails: async (id: string, reveal = false): Promise<{ details: PayoutDetailsView | null }> => {
    const res = await apiClient.get(`/api/creators/${id}/payout-details`, {
      params: reveal ? { reveal: 1 } : undefined,
    })
    return res.data
  },

  savePayoutDetails: async (
    id: string,
    payload: Record<string, unknown>
  ): Promise<{ success: true; details: PayoutDetailsView }> => {
    const res = await apiClient.put(`/api/creators/${id}/payout-details`, payload)
    return res.data
  },

  deletePayoutDetails: async (id: string) => {
    const res = await apiClient.delete(`/api/creators/${id}/payout-details`)
    return res.data
  },

  toggleCreatorStatus: async (id: string, status: 'pending' | 'approved' | 'rejected' | 'suspended') => {
    const res = await apiClient.patch(`/api/creators/${id}`, { status })
    return res.data
  },

  getAssignments: async (params?: { creatorId?: string; status?: string; search?: string }) => {
    const res = await apiClient.get('/api/creators/assignments', { params })
    return res.data
  },

  getAssignmentsFilter: async (params?: { creatorId?: string; includeLinkId?: string }) => {
    const res = await apiClient.get('/api/creators/assignments/filter', { params })
    return res.data
  },

  createAssignment: async (payload: any) => {
    const res = await apiClient.post('/api/creators/assignments', payload)
    return res.data
  },

  updateAssignmentStatus: async (id: string, payload: { status: string; notes?: string }) => {
    const res = await apiClient.patch(`/api/creators/assignments/${id}`, payload)
    return res.data
  },

  getAssignableCoupons: async (params?: {
    coupon_type?: 'CREATOR' | 'PUBLIC' | 'ALL'
    search?: string
  }) => {
    const res = await apiClient.get('/api/creators/coupons', {
      params: { coupon_type: 'CREATOR', ...params },
    })
    return res.data
  },

  getReferralLinks: async (params?: { creatorId?: string; status?: string; search?: string }) => {
    const res = await apiClient.get('/api/creators/referral-links', { params })
    return res.data
  },

  createReferralLink: async (payload: any) => {
    const res = await apiClient.post('/api/creators/referral-links', payload)
    return res.data
  },

  updateReferralLink: async (id: string, payload: any) => {
    const res = await apiClient.patch(`/api/creators/referral-links/${id}`, payload)
    return res.data
  },

  deleteReferralLink: async (id: string) => {
    const res = await apiClient.delete(`/api/creators/referral-links/${id}`)
    return res.data
  },

  getAttributedOrders: async (params?: {
    creatorId?: string
    referralLinkId?: string
    paymentStatus?: string
    fulfillmentStatus?: string
    returnStatus?: string
    from?: string
    to?: string
    page?: number
    limit?: number
  }) => {
    const res = await apiClient.get('/api/creators/orders', { params })
    return res.data
  },

  getCommissions: async (params?: {
    creatorId?: string
    status?: string
    search?: string
    page?: number
    limit?: number
  }) => {
    const res = await apiClient.get('/api/creators/commissions', { params })
    return res.data
  },

  updateCommissionAction: async (
    id: string,
    payload: {
      action: 'approve' | 'reject' | 'mark_paid' | 'reverse' | 'hold'
      notes?: string
      cod_remittance_confirmed?: boolean
    }
  ) => {
    const res = await apiClient.patch(`/api/creators/commissions/${id}`, payload)
    return res.data
  },
}

