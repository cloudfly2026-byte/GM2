'use client'

import { useEffect, useState } from 'react'
import { userMethods } from '@/utils/userMethods'
import { emptyProductPreferences, readProductPreferences, saveProductPreferences } from '@/utils/productTablePreferences'

export function useProductPreferences() {
  const [preferences, setPreferences] = useState(emptyProductPreferences)
  const [userKey, setUserKey] = useState<string | null>(null)

  useEffect(() => {
    try {
      const user = userMethods.getUserLogin()
      const key = String(user?.id ?? user?.username ?? '')
      setPreferences(readProductPreferences(localStorage, key))
      setUserKey(key)
    } catch { setUserKey('') }
  }, [])

  useEffect(() => {
    if (!userKey) return
    try { saveProductPreferences(localStorage, userKey, preferences) } catch { /* Navegador sin almacenamiento. */ }
  }, [preferences, userKey])

  return { preferences, setPreferences, preferencesReady: userKey !== null }
}
