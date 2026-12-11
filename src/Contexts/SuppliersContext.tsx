import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { fetchWithAuth } from "../Utils/fetchWithAuth"

const BASE_PATH = "/suppliers/suppliers"

export type Supplier = {
  id: number
  name: string
  address_snapshot: string | null
  phone: string | null
  email: string | null
  contact_name: string | null
  city: string | null
  province: string | null
  postal_code: string | null
  country: string | null
  is_active: boolean
  created_at: string
  updated_at: string | null
}

type SuppliersContextValue = {
  suppliers: Supplier[]
  loadingSuppliers: boolean
  supplierError: string | null
  hasSupplierAccess: boolean

  fetchSuppliers: () => Promise<Supplier[]>
  clearSupplierError: () => void
}

const SuppliersContext =
  createContext<SuppliersContextValue | null>(null)

export const SuppliersProvider = ({
  children,
}: {
  children: ReactNode
}) => {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [loadingSuppliers, setLoadingSuppliers] = useState(false)
  const [supplierError, setSupplierError] = useState<string | null>(null)
  const [hasSupplierAccess, setHasSupplierAccess] = useState(false)

  const clearSupplierError = useCallback(() => {
    setSupplierError(null)
  }, [])

  const fetchSuppliers = useCallback(async (): Promise<Supplier[]> => {
    setLoadingSuppliers(true)
    setSupplierError(null)

    try {
      const data = await fetchWithAuth<Supplier[]>(BASE_PATH, {
        optionalAuth: true,
      })

      // Unauthenticated or unauthorized user
      if (data === null) {
        setHasSupplierAccess(false)
        setSuppliers([])
        return []
      }

      const sortedSuppliers = [...data].sort((a, b) =>
        a.name.localeCompare(b.name, "fr-CA", {
          sensitivity: "base",
        }),
      )

      setHasSupplierAccess(true)
      setSuppliers(sortedSuppliers)

      return sortedSuppliers
    } catch (error) {
      setHasSupplierAccess(false)
      setSuppliers([])

      setSupplierError(
        error instanceof Error
          ? error.message
          : "Impossible de récupérer les fournisseurs.",
      )

      return []
    } finally {
      setLoadingSuppliers(false)
    }
  }, [])

  const value = useMemo(
    () => ({
      suppliers,
      loadingSuppliers,
      supplierError,
      hasSupplierAccess,
      fetchSuppliers,
      clearSupplierError,
    }),
    [
      suppliers,
      loadingSuppliers,
      supplierError,
      hasSupplierAccess,
      fetchSuppliers,
      clearSupplierError,
    ],
  )

  return (
    <SuppliersContext.Provider value={value}>
      {children}
    </SuppliersContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useSuppliers = () => {
  const context = useContext(SuppliersContext)

  if (!context) {
    throw new Error(
      "useSuppliers must be used inside a SuppliersProvider",
    )
  }

  return context
}